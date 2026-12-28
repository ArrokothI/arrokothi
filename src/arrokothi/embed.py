"""Put the agent on a website: the commands of `arrokothi website`. The factory's `deploy.embed` will take this over.

    arrokothi website add SITE... --message TEXT     make a key, and print the line for the website's code
    arrokothi website list                           the keys, their limits, and what each one spent today
    arrokothi website deploy KEY                     new conversations get the agent as it is now. Open ones keep theirs
    arrokothi website end KEY                        refuse every request with this key from now on
    arrokothi website example                        show a made-up website with the chat on this computer

SITE is an address such as https://www.example.com. MESSAGE is what visitors read when the chat cannot go on, such as
a number to call. The model is the one of --model or ARROKOTHI_MODEL, as for the other commands. With `deploy`, --yes
and --a-conversation stay as they were, unless you name them.
"""

from __future__ import annotations

import argparse
import asyncio
import html
import json
import os
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from typing import Any

from . import websites
from .agents import fields
from .errors import Refused
from .gateway import spending
from .gateway.prices import MODELS, PROVIDERS
from .gateway.spending import DOLLAR, dollars
from .kernel import consent, effects
from .kernel.store import Db
from .lab import OWNER, SCOPE, Lab
from .values import fingerprint

LABEL = "Your message to the company"

# An ordinary conversation of the lead agent, measured on 2026-12-25: a request has 3 to 6 thousand bytes, which the
# gateway counts as so many tokens before it knows better. In the end it has about 1,500 tokens. The answer has 150, or
# 300 when the model thinks more.
_REQUEST, _REAL_REQUEST, _REAL_ANSWER, _MESSAGES = 7000, 1500, {"low": 150, "medium": 300}, 6
# Beside each answer, a call saves the details. With Gemini 3.5 Flash-Lite it had about 2,000 bytes on 2026-12-28, which
# were 300 tokens, and an answer of 35. These numbers leave room for longer conversations, and for models that think.
_FORM, _REAL_FORM, _REAL_FORM_ANSWER = 4000, 500, 100
_FEW = 10

EXAMPLE = "http://localhost:8002"


def money(text: str) -> int:
    try:
        amount = Decimal(text)
    except InvalidOperation:
        amount = Decimal("nan")
    if not amount.is_finite() or not 0 < amount <= 100_000:
        raise Refused("invalid", f"{text} is not an amount in dollars, such as 0.10")
    return int(amount * DOLLAR)


def blueprint(lab: Lab, yes: str, cap: int) -> tuple[str, dict[str, Any]]:
    """The lab's agent as a website shows it: who says yes to its email, and what one conversation may cost."""
    [use] = lab.blueprint["operations"]
    content = lab.blueprint | {
        "operations": [use | {"approver": consent.VISITOR if yes == "visitor" else OWNER, "label": LABEL}]
    }
    if lab.model:
        content["spending_cap_usd"] = str(Decimal(cap) / DOLLAR)
    return f"website-chat@{fingerprint(content)[:12]}", content


def room(cap: int, most: int, real: int) -> int:
    """About how many answers fit in a cap. Each one costs little in the end, but is first charged the most."""
    return 0 if most > cap else 1 + (cap - most) // real


def estimate(content: dict[str, Any], day: int) -> list[str]:
    """How far the limits go with the blueprint's model, and a warning if that is not far."""
    if "model" not in content:
        return ["This agent follows a script and calls no model, so it costs nothing."]
    name, limit = content["model"]["name"], content["model"]["max_tokens"]
    price, cap = PROVIDERS[MODELS[name]].prices[name], money(content["spending_cap_usd"])
    most = price.most(_REQUEST, limit)
    real = price.real(fresh=_REAL_REQUEST, output=_REAL_ANSWER[content["model"]["effort"]])
    if content.get("fields"):
        most += price.most(_FORM, min(fields.TOKENS, limit))
        real += price.real(fresh=_REAL_FORM, output=_REAL_FORM_ANSWER)
    messages = room(cap, most, real)
    chats = day // (_MESSAGES * real)
    said = [
        f"With {name}, {dollars(cap, 2)} covers about {messages} messages of a visitor in one conversation, and "
        f"{dollars(day, 2)} about {chats} short conversations a day. These are estimates."
    ]
    if messages < _FEW:
        enough = dollars(most + 20 * real, 2)
        said.append(
            f"WARNING: {dollars(cap, 2)} is too little for a conversation with {name}. It would end after very few "
            f"messages. About {enough} covers 20 (--a-conversation), or choose a smaller model (--model)."
        )
    if chats < _FEW:
        enough = dollars(2 * _FEW * _MESSAGES * real, 2)
        said.append(
            f"WARNING: {dollars(day, 2)} a day is too little for {name}. New visitors would soon be refused until the "
            f"next day. About {enough} covers {2 * _FEW} short conversations (--a-day)."
        )
    return said


def snippet(key: str) -> str:
    address = os.environ.get("ARROKOTHI_VISITORS_ADDRESS", "http://127.0.0.1:8001").rstrip("/")
    return f'<script src="{html.escape(address)}/widget.js" data-key="{html.escape(key)}" async></script>'


def main(args: argparse.Namespace) -> None:
    said = asyncio.run(run(Lab(), args))
    if args.what == "example":
        _show_example(said)
    else:
        print(said)


def _show_example(line: str) -> None:
    """A website of another address than the chat's, as in reality. All its pages look the same."""
    page = files(__package__).joinpath("example.html").read_text("utf-8").replace("<!-- the chat -->", line).encode()

    class Website(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, format: str, *args: Any) -> None:
            pass

    port = int(EXAMPLE.rpartition(":")[2])
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), Website)
    except OSError:
        raise Refused("invalid", f"port {port} is not free, so the example cannot be shown") from None
    with server:
        print(f"Open {EXAMPLE} while `arrokothi serve` runs. Press Ctrl-C to stop.", flush=True)
        server.serve_forever()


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
                return await _list(db)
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
        "select w.day_cap, d.content from website w join definition d on d.id = w.definition where w.key = $1", args.key
    )
    if row is None:
        raise Refused("not_found", f"no website uses the key {args.key}")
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


async def _example(lab: Lab, db: Db, args: argparse.Namespace) -> str:
    """The key of the made-up website: the same one each time, with the agent as it is now."""
    name, content = blueprint(lab, args.yes, money(args.a_conversation))
    await effects.declare_definition(db, name, content)
    print(*estimate(content, DOLLAR), sep="\n")
    query = "select key from website where sites = $1 and ended_at is null order by created_at desc limit 1"
    if (key := await db.fetchval(query, [EXAMPLE])) is not None:
        await websites.deploy(db, key, name)
        return key
    new = await websites.add(
        db, scope=SCOPE, sites=[EXAMPLE], definition=name, day_cap=DOLLAR, hard_stop=2 * DOLLAR, an_hour=30,
        a_minute=10, message="Please call us: 555-0100",
    )  # fmt: skip
    return new.key


async def _list(db: Db) -> str:
    rows = await db.fetch(
        "select w.*, coalesce(d.charged, 0) charged, "
        "(select count(*) from execution e where e.principal = $1 || w.key) started "
        f"from website w left join website_day d on d.website = w.key and d.day = {spending.TODAY} "
        "order by w.created_at",
        f"{websites.SITE}:",
    )
    return (
        "\n\n".join(
            f"{row['key']}  {', '.join(row['sites'])}{'  (no longer used)' if row['ended_at'] else ''}\n"
            f"  {row['definition']}, {row['started']} conversations, {dollars(row['charged'])} of "
            f"{dollars(row['day_cap'], 2)} spent today"
            for row in rows
        )
        or "No website has a key yet."
    )
