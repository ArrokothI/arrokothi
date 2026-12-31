"""Try the execution layer from a terminal: story S1, with a scripted agent or a real model.

    arrokothi serve [--model NAME]      the same in your browser: a chat, and an inbox for your yes or no
    arrokothi play [--model NAME]       play the visitor and the business owner in the terminal
    arrokothi key gemini|claude         store your key for a real model. It asks for it, and does not show it
    arrokothi website add SITE...       put the agent on a website. `arrokothi website --help` says more

The other commands do one thing each and print JSON. Tests use them.

    arrokothi setup                     create the database and the lead agent's blueprint
    arrokothi new KEY TEXT [--deadline SECONDS]
    arrokothi say EXECUTION KEY TEXT
    arrokothi inbox                     the emails that wait for a yes, each exactly as it would be sent
    arrokothi decide ACTION KEY REQUEST_HASH yes|no
    arrokothi resolve ACTION KEY "it happened"|"the service rejected it"|"nobody can tell" WHAT_YOU_LOOKED_AT
    arrokothi cancel EXECUTION KEY
    arrokothi show EXECUTION
    arrokothi list
    arrokothi work [--until-idle]       run the one worker

ARROKOTHI_DATABASE names a Postgres, such as postgresql://USER:PASSWORD@HOST:5432/arrokothi. Without it, a Mac
uses one of its own, in ~/.config/arrokothi/postgres. It starts by itself, and stops with the last command.

More settings: ARROKOTHI_EMAIL_URL, ARROKOTHI_EMAIL_TIMEOUT, ARROKOTHI_RETRY_PAUSE,
ARROKOTHI_SEND_WITHIN (seconds after its admission in which a send may start),
and what the email service promises: ARROKOTHI_EMAIL_SAME_KEY_ONCE=1 (a repeat with the same key sends
once), ARROKOTHI_EMAIL_CAN_LOOK_UP=1 (it can be asked what it sent).

ARROKOTHI_MODEL=gemini-3.5-flash-lite puts a real model in the scripted agent's place, as `--model` does. A
conversation keeps the model that it started with.
ARROKOTHI_SPENDING_CAP is the most that the model calls of one conversation may cost, in dollars (0.50).
ARROKOTHI_FIELDS=0 makes an agent that saves no name and number of its own. It needs fewer model calls.
ARROKOTHI_VISITORS_ADDRESS is where the visitors of websites reach this program, such as https://chat.example.com.
The key is in a file (~/.config/arrokothi/gemini.key or claude.key), never in a setting. For the provider of
ARROKOTHI_MODEL, ARROKOTHI_MODEL_KEY_FILE names another file, and ARROKOTHI_MODEL_URL another address.
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import getpass
import json
import logging
import os
import signal
import socket
import subprocess
import sys
import urllib.request
import uuid
from collections.abc import Awaitable, Callable, Iterator
from datetime import timedelta
from functools import partial
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

import asyncpg

from . import websites
from .adapters.email import EmailAdapter
from .agents.scripted import ScriptedLeadAgent
from .errors import CallRefused, NoAnswer, Refused
from .factory import blueprints, program
from .gateway import spending
from .gateway.prices import MODELS, PROVIDERS
from .kernel import consent, effects, inspection, lifecycle, requests
from .kernel.store import LOST, Db, check_durable, create_tables, until_answered, upgrade_tables
from .values import fingerprint
from .worker import Program, Worker

HOME = Path("~/.config/arrokothi")
IN_DOCKER = "postgresql://postgres:dev@127.0.0.1:54330"  # what the Docker command in README.md starts
VISITORS_PORT = 8001
VISITOR, OWNER, SCOPE = "website", "business-owner", "leads"
ACCOUNT, RECIPIENT = "leads-mailbox", "owner@example.test"
INSTRUCTIONS = """You are the assistant on a small company's website. You talk with a visitor.

Your job is to find out what the visitor needs, and to pass it on to the company, so that somebody calls them back. \
For that you need a name, a phone number and what they need in a few words, such as "a new website". Ask for what is \
missing, in one short question. Do not ask for more: whoever calls back will. As soon as you have all three, request \
one email to the company that contains them, before you answer. Without that email the company does not know about the \
visitor, and nobody calls back.

You know nothing about the company, its prices or its opening hours. If the visitor asks, say so, and offer that \
somebody calls them back.

Write in the visitor's language. Write one to three short sentences, without headings or lists."""
AT_MOST = 2  # emails in one conversation: a value for this example. Every tool of a blueprint can have its own, or none

# What this agent collects. Every blueprint can have fields of its own, or none.
FIELDS = [
    {"name": "Name", "type": "text", "required": True},
    {"name": "Phone number", "type": "text", "required": True},
    {"name": "What they need", "type": "text", "required": True, "hint": 'In a few words, such as "a new website".'},
]


def visitors_address(port: int = VISITORS_PORT) -> str:
    """Where a visitor's browser reaches this program. Without the setting, only one on this computer does."""
    return os.environ.get("ARROKOTHI_VISITORS_ADDRESS", f"http://127.0.0.1:{port}").rstrip("/")


class Lab:
    """One deployment: one blueprint, one operation, two callers."""

    def __init__(self) -> None:
        env = os.environ.get
        self.dsn = env("ARROKOTHI_DATABASE", f"{IN_DOCKER}/arrokothi")
        self.email_url = env("ARROKOTHI_EMAIL_URL", "http://127.0.0.1:8025")
        self.timeout = float(env("ARROKOTHI_EMAIL_TIMEOUT", "10"))
        self.retry_pause = float(env("ARROKOTHI_RETRY_PAUSE", "1"))
        self.send_within = float(env("ARROKOTHI_SEND_WITHIN", "60"))
        once = env("ARROKOTHI_EMAIL_SAME_KEY_ONCE", "0") == "1"
        look_up = env("ARROKOTHI_EMAIL_CAN_LOOK_UP", "0") == "1"
        version = "2" + ("-once" if once else "") + ("-look-up" if look_up else "")
        text = {"type": "string"}
        self.operation = {
            "name": "send_email",
            "version": version,
            "input": {
                "type": "object",
                "description": "Send one email to the company.",
                "properties": {"to": text, "subject": text, "body": text},
                "required": ["to", "subject", "body"],
                "additionalProperties": False,
            },
            "output": {"type": "object", "properties": {"message_id": text}, "required": ["message_id"]},
            "adapter": "email",
            "account": ACCOUNT,
            "proves_failure": True,
            "can_look_up": look_up,
            "same_key_once_for": 86400 if once else 0,
        }
        self.definition = f"lead-agent@{version}"
        self.blueprint: dict[str, Any] = {
            "runtime_contract": ScriptedLeadAgent.contract,
            "operations": [{"name": "send_email", "version": version, "fixed": {"to": RECIPIENT}, "approver": OWNER}],
        }
        self.model = env("ARROKOTHI_MODEL")
        self.gateways: dict[str, Any] = {}  # by provider, once one is needed
        if self.model:
            if self.model not in MODELS:
                raise Refused("invalid", f"the model {self.model} is not on the price list: {', '.join(MODELS)}")
            [email] = self.blueprint["operations"]
            self.blueprint |= {
                "runtime_contract": "agent/1",
                "operations": [email | {"at_most": AT_MOST}],
                "instructions": INSTRUCTIONS,
                "fields": FIELDS if env("ARROKOTHI_FIELDS", "1") == "1" else [],
                "model": program.model(self.model),
                "spending_cap_usd": env("ARROKOTHI_SPENDING_CAP", "0.50"),
            }
            self.definition = f"lead-chat@{fingerprint(self.blueprint)[:12]}"  # changed content is a new version
        self.defaults = blueprints.Defaults(model=self.model or "gemini-3.5-flash-lite", approver=OWNER)
        self.policy = consent.Policy(
            name="lab/1",
            powers={
                SCOPE: {
                    VISITOR: {"create", "input", "inspect"},
                    OWNER: {"inspect", "cancel", "decide", "resolve", "set_aside"},
                    websites.SITE: {"create"},  # whoever comes with a website's key
                    consent.VISITOR: {"input", "inspect", "decide"},  # and then with the token of one conversation
                }
            },
            operations={SCOPE: {f"send_email@{version}"}},
        )

    def worker(self, *, every_agent: bool = False) -> Worker:
        adapter = EmailAdapter(self.email_url, ACCOUNT, timeout=self.timeout)
        return Worker(
            self.dsn, self.policy, self.programs(every_agent=every_agent), [adapter],
            retry_pause=self.retry_pause, send_within=self.send_within,
        )  # fmt: skip

    def programs(self, *, every_agent: bool = False) -> list[Program]:
        """With `every_agent`, also what goes on with conversations that started with a model, whatever it is now."""
        if not self.model and not every_agent:
            return [ScriptedLeadAgent()]
        from .agents.loop import AgentLoop  # slow to import, so only where a model runs
        from .agents.wizard import Wizard

        if self.model:
            self.gateway(MODELS[self.model])  # the same: better now than while something is being sent
        return [ScriptedLeadAgent(), AgentLoop(self.model_for), Wizard(self.model_for)]

    def model_for(self, execution: str, model: str) -> Any:
        """The model that this conversation started with. Others may have started with other ones."""
        if model not in MODELS:
            raise CallRefused(f"the model {model} is not on the price list")
        return self.gateway(MODELS[model]).model(execution, model)

    def gateway(self, provider: str) -> Any:
        if provider not in self.gateways:
            if provider == "claude":
                from .gateway.anthropic import Gateway
            else:
                from .gateway.google import Gateway
            url = self.setting("ARROKOTHI_MODEL_URL", provider)
            self.gateways[provider] = Gateway(self.dsn, self.key_file(provider), url=url)
        return self.gateways[provider]

    def setting(self, name: str, provider: str) -> str | None:
        """A setting for the provider of ARROKOTHI_MODEL. It must not send one provider's key to another."""
        return os.environ.get(name) if self.model and MODELS[self.model] == provider else None

    def key_file(self, provider: str) -> Path:
        own = self.setting("ARROKOTHI_MODEL_KEY_FILE", provider)
        return Path(own or HOME / f"{provider}.key").expanduser()

    def has_key(self, provider: str) -> bool:
        """Whether a key is stored. This does not read it."""
        place = self.key_file(provider)
        return place.is_file() and place.stat().st_size > 0

    def store_key(self, provider: str, key: str) -> dict:
        """Keep a model provider's key in a file that only this user can read."""
        if not key.strip():
            raise Refused("invalid", "no key was given, so nothing changed")
        place = self.key_file(provider)
        place.parent.mkdir(parents=True, exist_ok=True)
        with open(os.open(place, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as file:
            os.fchmod(file.fileno(), 0o600)  # also when the file was there before
            file.write(key.strip() + "\n")
        return {"key_file": str(place)}

    async def ask[T](self, decision: Callable[[Db], Awaitable[T]], dsn: str = "") -> T:
        """Ask the database, and again for half a minute if it gives no answer. Our own Postgres is back by then.

        What a command asks for has a key, so asking twice does nothing twice.
        """
        try:
            return await until_answered(dsn or self.dsn, decision, tries=12)
        except LOST as error:
            raise NoAnswer(
                f"The database gives no answer ({error}). Nobody knows whether it accepted this command. Once it "
                "answers, run exactly the same command again. src/arrokothi/README.md says how to start a Postgres."
            ) from None
        except (asyncpg.InvalidAuthorizationSpecificationError, asyncpg.InsufficientPrivilegeError) as error:
            raise Refused("invalid", f"Postgres does not allow it: {error}") from None

    async def setup(self) -> dict:
        """Make what is missing. Several commands can do this at the same time."""
        try:
            await self.ask(self._tables)
        except asyncpg.InvalidCatalogNameError:  # there is no such database yet
            await self.ask(self._new_database, urlsplit(self.dsn)._replace(path="/postgres").geturl())
            await self.ask(self._tables)
        return {"definition": self.definition}

    async def _new_database(self, admin: Db) -> None:
        name = unquote(urlsplit(self.dsn).path[1:])
        with contextlib.suppress(asyncpg.DuplicateDatabaseError, asyncpg.UniqueViolationError):  # by another command
            await admin.execute(f'create database "{name}"')

    async def _tables(self, db: Db) -> None:
        await db.execute("select pg_advisory_lock(hashtext('arrokothi setup'))")  # until this connection ends
        await check_durable(db)
        if await db.fetchval("select to_regclass('execution')") is None:
            await create_tables(db)
        await upgrade_tables(db)
        await websites.create_tables(db)
        await spending.create_tables(db)
        await blueprints.create_tables(db)
        await effects.declare_operation(db, self.operation)
        await effects.declare_definition(db, self.definition, self.blueprint)

    async def new(self, db: Db, key: str, text: str, deadline: float | None = None) -> dict:
        until = None if deadline is None else timedelta(seconds=deadline)
        return await requests.create(
            db, self.policy, VISITOR, key=key, scope=SCOPE, definition=self.definition,
            payload={"text": text}, deadline=until,
        )  # fmt: skip

    async def say(self, db: Db, execution: str, key: str, text: str) -> dict:
        return await requests.send_input(db, self.policy, VISITOR, execution, key=key, payload={"text": text})

    async def inbox(self, db: Db) -> list[dict]:
        return await consent.waiting(db, self.policy, OWNER)

    async def decide(self, db: Db, action: str, key: str, request_hash: str, yes: bool) -> dict:
        return await consent.decide(db, self.policy, OWNER, action, key=key, request_hash=request_hash, approve=yes)

    async def resolve(self, db: Db, action: str, key: str, answer: str, looked_at: str) -> dict:
        return await effects.resolve(db, self.policy, OWNER, action, key=key, answer=answer, looked_at=looked_at)

    async def cancel(self, db: Db, execution: str, key: str) -> dict:
        return await lifecycle.cancel(db, self.policy, OWNER, execution, key=key)

    async def show(self, db: Db, execution: str) -> dict:
        record = await inspection.inspect(db, self.policy, OWNER, execution)
        return record | {"model": (await spending.report(db, [record["id"]])).get(record["id"])}

    async def list(self, db: Db) -> Any:
        """The owner's conversations. One whose model does not answer says why."""
        records = await inspection.executions(db, self.policy, OWNER)
        model = await spending.report(db, [record["id"] for record in records])
        return [record | {"model": model.get(record["id"])} for record in records]


async def _command(lab: Lab, args: argparse.Namespace) -> Any:
    if args.command == "setup":
        return await lab.setup()
    try:
        return await _on_database(lab, args)
    except (asyncpg.InvalidCatalogNameError, asyncpg.UndefinedTableError, asyncpg.UndefinedColumnError):
        why = "the database is not set up for this program yet. Run `arrokothi setup` first"
        raise Refused("invalid", why) from None


async def _on_database(lab: Lab, args: argparse.Namespace) -> Any:
    if args.command == "work":
        await lab.worker().run(until_idle=args.until_idle)
        return {"idle": True}

    async def decision(db: Db) -> Any:
        match args.command:
            case "new":
                return await lab.new(db, args.key, args.text, args.deadline)
            case "say":
                return await lab.say(db, args.execution, args.key, args.text)
            case "inbox":
                return await lab.inbox(db)
            case "decide":
                return await lab.decide(db, args.action, args.key, args.request_hash, args.answer == "yes")
            case "resolve":
                return await lab.resolve(db, args.action, args.key, args.answer, args.looked_at)
            case "cancel":
                return await lab.cancel(db, args.execution, args.key)
            case "show":
                return await lab.show(db, args.execution)
            case _:
                return await lab.list(db)

    return await lab.ask(decision)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="arrokothi", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    commands = parser.add_subparsers(dest="command", required=True)
    for name, fields in {
        "serve": [], "play": [], "key": [], "setup": [], "inbox": [], "list": [], "show": ["execution"], "work": [],
        "new": ["key", "text"], "say": ["execution", "key", "text"], "cancel": ["execution", "key"],
        "decide": ["action", "key", "request_hash"], "resolve": ["action", "key"],
    }.items():  # fmt: skip
        command = commands.add_parser(name)
        for field in fields:
            command.add_argument(field)
        if name in ("play", "serve"):
            command.add_argument("--model", type=str.lower, choices=list(MODELS))
        if name == "serve":
            command.add_argument("--port", type=int, default=8000)
            command.add_argument("--visitors-port", type=int)
        if name == "key":
            command.add_argument("provider", choices=list(PROVIDERS))
        if name == "new":
            command.add_argument("--deadline", type=float)
        if name == "work":
            command.add_argument("--until-idle", action="store_true")
        if name == "decide":
            command.add_argument("answer", choices=["yes", "no"])
        if name == "resolve":
            command.add_argument("answer", choices=list(effects.ANSWERS))
            command.add_argument("looked_at")
    _website_parser(commands)
    return parser


def _website_parser(commands: Any) -> None:
    from . import embed

    website = commands.add_parser(
        "website", description=embed.__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).add_subparsers(dest="what", required=True)
    website.add_parser("list")
    website.add_parser("end").add_argument("key")
    add, deploy, example = (website.add_parser(name) for name in ("add", "deploy", "example"))
    add.add_argument("site", nargs="+")
    add.add_argument("--message", required=True, help="what a visitor reads when the chat cannot go on")
    add.add_argument("--a-day", default="1", help="dollars. After that no new conversations start (1)")
    add.add_argument("--hard-stop", help="dollars a day. After that the open ones stop too (twice --a-day)")
    add.add_argument("--an-hour", type=int, default=30, help="new conversations (30)")
    add.add_argument("--a-minute", type=int, default=10, help="messages in one conversation (10)")
    deploy.add_argument("key")
    for command in (add, deploy, example):
        command.add_argument("--model", type=str.lower, choices=list(MODELS))
        command.add_argument("--yes", choices=["visitor", "owner"], default="visitor", help="who approves the email")
        command.add_argument("--a-conversation", default="0.10", help="dollars, for its model calls (0.10)")
    deploy.set_defaults(yes=None, a_conversation=None)  # as before


def choose_model(name: str) -> None:
    """Set the model for this process and the ones that it starts."""
    before = os.environ.get("ARROKOTHI_MODEL")
    if before and MODELS.get(before) != MODELS[name]:  # these belong to another provider, which has another key
        os.environ.pop("ARROKOTHI_MODEL_KEY_FILE", None)
        os.environ.pop("ARROKOTHI_MODEL_URL", None)
    os.environ["ARROKOTHI_MODEL"] = name


@contextlib.contextmanager
def _database(name: str) -> Iterator[None]:
    """While this is open, ARROKOTHI_DATABASE names a database: the one that it named before, or our own."""
    if "ARROKOTHI_DATABASE" in os.environ or sys.platform != "darwin":
        os.environ.setdefault("ARROKOTHI_DATABASE", f"{IN_DOCKER}/{name}")
        yield
        return
    from .postgres import Postgres  # for a Mac only

    for number in (signal.SIGTERM, signal.SIGHUP):  # the second one: the terminal's window was closed
        if signal.getsignal(number) != signal.SIG_IGN:  # as with `nohup`, which wants the program to go on
            signal.signal(number, lambda *_: sys.exit(1))  # so that the last command stops the server also then
    with Postgres((HOME / "postgres").expanduser()).running() as server:
        os.environ["ARROKOTHI_DATABASE"] = f"{server}/{name}"
        try:
            yield
        finally:
            del os.environ["ARROKOTHI_DATABASE"]


def _run(args: argparse.Namespace) -> None:
    if args.command == "play":
        asyncio.run(_play())
    elif args.command == "serve":
        from . import serve  # slow to import, so only here

        serve.main(args.port, args.visitors_port)
    elif args.command == "website":
        from . import embed

        embed.main(args)
    else:
        print(json.dumps(asyncio.run(_command(Lab(), args)), ensure_ascii=False))


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(message)s", stream=sys.stderr)
    try:
        if getattr(args, "model", None):
            choose_model(args.model)
        if args.command == "key":
            key = getpass.getpass(f"Paste your {args.provider} key and press Enter (it is not shown): ")
            print(json.dumps(Lab().store_key(args.provider, key)))
        else:
            with _database("arrokothi_play" if args.command == "play" else "arrokothi"):
                _run(args)
    except Refused as refusal:
        answer = {"refused": refusal.code, "why": refusal.message}
        plain = args.command in ("serve", "website")
        print(refusal.message if plain else json.dumps(answer, ensure_ascii=False))
        return 2
    except NoAnswer as error:
        print(error, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    return 0


# --------------------------------------------------------------------------- playing

_HELP = """You are the visitor: type a message, for example "I am Zoe, call me on 555-0100".
You are also the business owner, and you can break things:
  /inbox   the email that waits, exactly as it would be sent
  /yes     approve it          /no      refuse it
  /kill    kill the program    /start   start it again
  /sent    what the email service really sent
  /lose    let the service send the next email but lose its answer
  /resolve it happened | the service rejected it | nobody can tell
  /show    the whole record    /cancel  end the conversation
  /new     a new conversation  /last    go on with the last one that has not ended
  /help    this text           /quit"""


class _Play:
    def __init__(self) -> None:
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        os.environ["ARROKOTHI_EMAIL_URL"] = f"http://127.0.0.1:{port}"
        os.environ.setdefault("ARROKOTHI_EMAIL_TIMEOUT", "2")
        self.lab = Lab()
        fake = Path(__file__).parents[2] / "tests/fakes/email/fake_email.py"
        self.email = subprocess.Popen(
            [sys.executable, str(fake), "--port", str(port), "--db", ":memory:", "--quiet"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )  # fmt: skip
        self.work: subprocess.Popen[bytes] | None = None
        self.execution: str | None = None
        self.seen, self.told = 0, ""

    def service(self, path: str, body: Any = None) -> Any:
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.lab.email_url + path, data, {"Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=5) as reply:
            return json.loads(reply.read())

    def runs(self) -> bool:
        return self.work is not None and self.work.poll() is None

    def start(self) -> str:
        if self.runs():
            return "The program is already running."
        self.work = subprocess.Popen([sys.executable, "-m", "arrokothi", "work"], stderr=subprocess.DEVNULL)
        return "The program runs."

    def kill(self) -> str:
        if self.work is None or self.work.poll() is not None:
            return "The program is not running."
        self.work.send_signal(signal.SIGKILL)
        self.work.wait()
        return "Killed. Nothing runs now. What was accepted is in the database."

    async def last(self, db: Db) -> dict | None:
        """The newest conversation that has not ended, apart from the one on the screen."""
        for record in await self.lab.list(db):
            if record["state"] in ("READY", "RUNNING", "WAITING") and record["id"] != self.execution:
                return record
        return None

    async def news(self, db: Db) -> None:
        """Print what is new, until nothing happens for a moment. A model that thinks is something happening."""
        quiet = 0
        while self.execution and quiet < 6:
            record = await self.lab.show(db, self.execution)
            new = [m for m in record["emissions"] if m["position"] > self.seen]
            for emission in new:
                if emission["kind"] == inspection.FIELDS:
                    known = [f"{field['name']}: {field['value']}" for field in emission["payload"]]
                    print(f"  noted: {', '.join(known)}".replace(": None", ": -"))
                else:
                    print(f"  agent: {emission['payload']['text']}")
                self.seen = emission["position"]
            told = record["state"]
            thinks = told in ("READY", "RUNNING") and not record["held"] and self.runs()
            if record["state"] == "FAILED":
                told += f" ({record['result']['reason']})"
            if record["actions"]:
                last = record["actions"][-1]
                tried = last["certainty"] != "no attempt"
                told += f", email: {last['certainty'] if tried else last['disposition']}"
            if model := record["model"]:
                told += f", {model['name']}: {model['calls']} call{'s'[: model['calls'] != 1]} for {model['charged']}"
                if problem := model["no_answer"]:
                    again = ", and is asked again" if self.runs() else ""
                    told, thinks = f"{told}. The model does not answer{again}: {problem['reason']}", False
            told = f"  [{told}{', HELD: ' + record['held'] if record['held'] else ''}]"
            quiet = 0 if new or told != self.told or thinks else quiet + 1
            self.told = told
            await asyncio.sleep(0.15)
        if self.execution:
            print(self.told)

    async def do(self, db: Db, line: str, key: str) -> str:
        command, _, rest = line.partition(" ")
        if not line.startswith("/"):
            if self.execution is None:
                self.execution, self.seen = (await self.lab.new(db, key, line))["execution_id"], 0
            else:
                await self.lab.say(db, self.execution, key, line)
            return ""
        if command in ("/yes", "/no"):
            waiting = [i["request"] | {"hash": i["request_hash"]} for i in await self.lab.inbox(db)]
            mine = [request for request in waiting if request["execution_id"] == self.execution]
            if not mine:
                return "No email waits for a yes."
            await self.lab.decide(db, mine[-1]["action_id"], key, mine[-1]["hash"], command == "/yes")
            return "Recorded."
        if command == "/resolve":
            record = await self.lab.show(db, self.execution or "")
            unknown = [a["id"] for a in record["actions"] if a["certainty"] == "unknown"]
            if not unknown:
                return "Nothing is unknown."
            await self.lab.resolve(db, unknown[-1], key, rest, "looked at the service's own list")
            return "Recorded."
        match command:
            case "/inbox":
                return json.dumps(await self.lab.inbox(db), indent=2, ensure_ascii=False)
            case "/show":
                return json.dumps(await self.lab.show(db, self.execution or ""), indent=2, ensure_ascii=False)
            case "/sent":
                return json.dumps(self.service("/ledger")["sends"], indent=2, ensure_ascii=False)
            case "/lose":
                self.service("/control", {"mode": "commit_then_drop", "count": 1})
                return "The next email goes out, and its answer gets lost."
            case "/kill":
                return self.kill()
            case "/start":
                return self.start()
            case "/cancel":
                return json.dumps(await self.lab.cancel(db, self.execution or "", key))
            case "/new":
                self.execution, self.told = None, ""
                return "Type the visitor's first message."
            case "/last":
                if (last := await self.last(db)) is None:
                    return "There is no other conversation that has not ended."
                self.execution, self.seen, self.told = last["id"], 0, ""
                return "What the agent said so far:"
            case _:
                return _HELP


async def _play() -> None:
    play = _Play()
    try:
        await play.lab.setup()
        print(_HELP)
        print(play.start())
        if await play.lab.ask(play.last):
            print("Your last conversation has not ended. /last goes on with it.")
        while True:
            try:
                line = (await asyncio.to_thread(input, "> ")).strip()
            except EOFError:
                break
            if line == "/quit":
                break
            if line:
                try:
                    if answer := await play.lab.ask(partial(play.do, line=line, key=str(uuid.uuid4()))):
                        print(answer)
                except Refused as refusal:
                    print(f"Refused: {refusal.message}")
                await play.lab.ask(play.news)
    finally:
        if play.work is not None:
            play.work.kill()
        play.email.kill()
