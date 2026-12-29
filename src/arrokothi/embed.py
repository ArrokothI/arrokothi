"""Put the lab's own agent on a website: the commands of `arrokothi website`. An agent that somebody built on the page
gets there with the factory's `deploy.embed` instead.

    arrokothi website add SITE... --message TEXT     make a key, and print the line for the website's code
    arrokothi website list                           the keys, their limits, and what each one spent today
    arrokothi website deploy KEY                     new conversations get the agent as it is now. Open ones keep theirs
    arrokothi website end KEY                        refuse every request with this key from now on
    arrokothi website example                        show a made-up website with the chat on this computer. If you put
                                                     an agent from the page on http://localhost:8002, it shows that one

SITE is an address such as https://www.example.com. MESSAGE is what visitors read when the chat cannot go on, such as
a number to call. The model is the one of --model or ARROKOTHI_MODEL, as for the other commands. With `deploy`, --yes
and --a-conversation stay as they were, unless you name them.
"""

from __future__ import annotations

import argparse
import asyncio
import json
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from typing import Any

from . import websites
from .agents.estimate import covered
from .errors import NoAnswer, Refused
from .factory import deploy
from .factory.blueprints import Factory
from .gateway.spending import DOLLAR, dollars, money
from .kernel import consent, effects
from .kernel.store import Db, Row
from .lab import OWNER, SCOPE, Lab, visitors_address
from .values import fingerprint

LABEL = "Your message to the company"
NAME = "website-chat"  # of the lab's agent, as a website shows it

EXAMPLE = "http://localhost:8002"
LOOK = 3  # seconds that the made-up website waits for the database


def blueprint(lab: Lab, yes: str, cap: int) -> tuple[str, dict[str, Any]]:
    """The lab's agent as a website shows it: who says yes to its email, and what one conversation may cost."""
    [use] = lab.blueprint["operations"]
    content = lab.blueprint | {
        "operations": [use | {"approver": consent.VISITOR if yes == "visitor" else OWNER, "label": LABEL}]
    }
    if lab.model:
        content["spending_cap_usd"] = str(Decimal(cap) / DOLLAR)
    return f"{NAME}@{fingerprint(content)[:12]}", content


def estimate(content: dict[str, Any], day: int) -> list[str]:
    """How far the limits go with the blueprint's model, and a warning if that is not far."""
    said, warnings = covered(content, day)
    change = ["You can name more with --a-conversation and --a-day, or a smaller model with --model."]
    return [said, *(f"WARNING: {warning}" for warning in warnings), *(change if warnings else [])]


def snippet(key: str) -> str:
    return websites.snippet(visitors_address(), key)


def main(args: argparse.Namespace) -> None:
    said = asyncio.run(run(Lab(), args))
    if args.what == "example":
        _show_example(said)
    else:
        print(said)


def _show_example(line: str) -> None:
    port = int(EXAMPLE.rpartition(":")[2])
    try:
        server = _website(line, port)
    except OSError:
        raise Refused("invalid", f"port {port} is not free, so the example cannot be shown") from None
    with server:
        print(f"Open {EXAMPLE} while `arrokothi serve` runs. Press Ctrl-C to stop.", flush=True)
        server.serve_forever()


def _website(line: str, port: int) -> ThreadingHTTPServer:
    """A website of another address than the chat's, as in reality. All its pages look the same.

    Somebody can put another agent on this address at any time. So each page looks for the newest one, and shows `line`
    if there is none, or if the database gives no answer.
    """
    empty = files(__package__).joinpath("example.html").read_text("utf-8")

    async def newest() -> str:
        there = await Lab().ask(_there)
        return snippet(there["key"]) if there else line

    def now() -> str:
        try:
            return asyncio.run(asyncio.wait_for(newest(), LOOK))
        except (NoAnswer, Refused, TimeoutError):
            return line

    class Website(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            page = empty.replace("<!-- the chat -->", now()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(page)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, format: str, *args: Any) -> None:
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Website)


async def run(lab: Lab, args: argparse.Namespace) -> str:
    """Do what one command says, and return what the person reads.

    If the database dies just after it made a key, and before it says so, a second one is made. Nobody uses the first.
    """
    await lab.setup()

    async def decision(db: Db) -> str:
        match args.what:
            case "add":
                return await _add(lab, db, args)
            case "list":
                return await _list(lab, db)
            case "deploy":
                return await _deploy(lab, db, args)
            case "example":
                return snippet(await _example(lab, db, args))
            case _:
                await websites.end(db, args.key)
                return "Requests with this key are refused from now on. Remove its line from the website."

    return await lab.ask(decision)


def _who(yes: str) -> str:
    return "The visitor says yes to the email." if yes == "visitor" else "You say yes to each email in the inbox."


async def _deploy(lab: Lab, db: Db, args: argparse.Namespace) -> str:
    """Whoever says yes now goes on doing so, unless the command says otherwise. The same for a conversation's money."""
    row = await db.fetchrow(
        "select w.day_cap, w.definition, d.content from website w join definition d on d.id = w.definition "
        "where w.key = $1",
        args.key,
    )
    if row is None:
        raise Refused("not_found", f"no website uses the key {args.key}")
    if not row["definition"].startswith(f"{NAME}@"):
        raise Refused("invalid", "this website shows an agent that was built on the page. Give it a new version there")
    before = json.loads(row["content"])
    yes = args.yes or ("visitor" if before["operations"][0].get("approver") == consent.VISITOR else "owner")
    name, content = blueprint(lab, yes, money(args.a_conversation or before.get("spending_cap_usd", "0.10")))
    await effects.declare_definition(db, name, content)
    await websites.deploy(db, args.key, name)
    return "\n\n".join(
        [f"New conversations start with it from now on. {_who(yes)}", *estimate(content, row["day_cap"])]
    )


async def _add(lab: Lab, db: Db, args: argparse.Namespace) -> str:
    day = money(args.a_day)
    name, content = blueprint(lab, args.yes, money(args.a_conversation))
    await effects.declare_definition(db, name, content)
    new = await websites.add(
        db, scope=SCOPE, sites=args.site, definition=name, day_cap=day,
        hard_stop=money(args.hard_stop) if args.hard_stop else 2 * day,
        an_hour=args.an_hour, a_minute=args.a_minute, message=args.message,
    )  # fmt: skip
    return "\n\n".join(
        [
            f"Only these websites can show the chat: {', '.join(new.sites)}. {_who(args.yes)}",
            f"Put this line at the end of each of their pages, before </body>:\n\n  {snippet(new.key)}",
            f"It starts at most {new.an_hour} conversations an hour. After {dollars(new.day_cap, 2)} of model calls in "
            f"a day it starts no new ones, and after {dollars(new.hard_stop, 2)} the open ones stop too. A new day "
            "starts at 00:00 UTC.",
            *estimate(content, day),
        ]
    )


async def _there(db: Db) -> Row | None:
    """What was put on the address of the made-up website last."""
    query = "select key, definition from website where $1 = any(sites) and ended_at is null order by created_at desc"
    return await db.fetchrow(query, EXAMPLE)


async def _example(lab: Lab, db: Db, args: argparse.Namespace) -> str:
    """The key of the made-up website: the same one each time, with the lab's agent as it is now. If somebody has put
    an agent from the page there since, it is that one's key."""
    there = await _there(db)
    if there is not None and not there["definition"].startswith(f"{NAME}@"):
        print("It shows the agent that was put on this address on the page.")
        return there["key"]
    name, content = blueprint(lab, args.yes, money(args.a_conversation))
    await effects.declare_definition(db, name, content)
    print(*estimate(content, DOLLAR), sep="\n")
    if there is not None:
        await websites.deploy(db, there["key"], name)
        return there["key"]
    new = await websites.add(
        db, scope=SCOPE, sites=[EXAMPLE], definition=name, day_cap=DOLLAR, hard_stop=2 * DOLLAR, an_hour=30,
        a_minute=10, message="Please call us: 555-0100",
    )  # fmt: skip
    return new.key


async def _list(lab: Lab, db: Db) -> str:
    def agent(site: dict[str, Any]) -> str:
        return f"{site['name']}, version {site['version']}" if site["blueprint"] else site["definition"]

    return (
        "\n\n".join(
            f"{site['key']}  {', '.join(site['sites'])}{'  (no longer used)' if site['ended_at'] else ''}\n"
            f"  {agent(site)}, {site['conversations']} conversations, ${site['today_usd']} of ${site['a_day_usd']} "
            "spent today"
            for site in await deploy.listed(Factory(db, lab.policy, OWNER, SCOPE, lab.defaults))
        )
        or "No website has a key yet."
    )
