"""Put the agent on a website: the commands of `arrokothi website`. The factory's `deploy.embed` will take this over.

    arrokothi website add SITE... --message TEXT     make a key, and print the line for the website's code
    arrokothi website list                           the keys, their limits, and what each one spent today
    arrokothi website deploy KEY                     new conversations get the agent as it is now. Open ones keep theirs
    arrokothi website end KEY                        refuse every request with this key from now on

SITE is an address such as https://www.example.com. MESSAGE is what visitors read when the chat cannot go on, such as
a number to call. The model is the one of --model or ARROKOTHI_MODEL, as for the other commands.
"""

from __future__ import annotations

import argparse
import html
import os
from decimal import Decimal, InvalidOperation
from typing import Any

from . import websites
from .errors import Refused
from .gateway import spending
from .gateway.prices import MODELS, PROVIDERS, Price
from .gateway.spending import DOLLAR, dollars
from .kernel import consent, effects
from .kernel.store import Db, value
from .lab import INSTRUCTIONS, OWNER, SCOPE, Lab
from .values import fingerprint

LABEL = "Your message to the company"
CONFIRM = """

The visitor sees the exact email next to this chat, and has to confirm it there before it goes out. After you have \
requested it, ask the visitor to look at it and to confirm it."""

# An ordinary conversation of the lead agent, measured on 2026-12-25: a request has 3 to 6 thousand bytes, which the
# gateway counts as so many tokens before it knows better. In the end it has about 1,500 tokens, and the answer 150.
_REQUEST, _REAL_REQUEST, _REAL_ANSWER, _MESSAGES = 7000, 1500, 150, 6
_FEW = 10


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
        content["instructions"] = INSTRUCTIONS + (CONFIRM if yes == "visitor" else "")
    return f"website-chat@{fingerprint(content)[:12]}", content


def room(price: Price, limit: int, cap: int) -> int:
    """About how many model calls fit in a cap. Each one costs little in the end, but is first charged the most."""
    most, real = price.most(_REQUEST, limit), price.real(fresh=_REAL_REQUEST, output=_REAL_ANSWER)
    return 0 if most > cap else 1 + (cap - most) // real


def estimate(content: dict[str, Any], day: int) -> list[str]:
    """How far the limits go with the blueprint's model, and a warning if that is not far."""
    if "model" not in content:
        return ["This agent follows a script and calls no model, so it costs nothing."]
    name, limit = content["model"]["name"], content["model"]["max_tokens"]
    price, cap = PROVIDERS[MODELS[name]].prices[name], money(content["spending_cap_usd"])
    messages, real = room(price, limit, cap), price.real(fresh=_REAL_REQUEST, output=_REAL_ANSWER)
    chats = day // (_MESSAGES * real)
    said = [
        f"With {name}, {dollars(cap, 2)} covers about {messages} messages of a visitor in one conversation, and "
        f"{dollars(day, 2)} about {chats} short conversations a day. These are estimates."
    ]
    if messages < _FEW:
        enough = dollars(price.most(_REQUEST, limit) + 20 * real, 2)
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


async def run(lab: Lab, args: argparse.Namespace) -> str:
    """Do what one command says, and return what the person reads."""
    await lab.setup()
    async with lab.database() as db:
        match args.what:
            case "add":
                return await _add(lab, db, args)
            case "list":
                return await _list(db)
            case "deploy":
                name, content = blueprint(lab, args.yes, money(args.a_conversation))
                await effects.declare_definition(db, name, content)
                await websites.deploy(db, args.key, name)
                day = await value(db, "select day_cap from website where key = $1", args.key)
                return "\n\n".join(["New conversations start with it from now on.", *estimate(content, day)])
            case _:
                await websites.end(db, args.key)
                return "Requests with this key are refused from now on. Remove its line from the website."


async def _add(lab: Lab, db: Db, args: argparse.Namespace) -> str:
    day = money(args.a_day)
    name, content = blueprint(lab, args.yes, money(args.a_conversation))
    await effects.declare_definition(db, name, content)
    new = await websites.add(
        db, scope=SCOPE, sites=args.site, definition=name, day_cap=day,
        hard_stop=money(args.hard_stop) if args.hard_stop else 2 * day,
        an_hour=args.an_hour, a_minute=args.a_minute, message=args.message,
    )  # fmt: skip
    who = "The visitor says yes to the email." if args.yes == "visitor" else "You say yes to each email in the inbox."
    return "\n\n".join(
        [
            f"Only these websites can show the chat: {', '.join(new.sites)}. {who}",
            f"Put this line at the end of each of their pages, before </body>:\n\n  {snippet(new.key)}",
            f"It starts at most {new.an_hour} conversations an hour. After {dollars(new.day_cap, 2)} of model calls in "
            f"a day it starts no new ones, and after {dollars(new.hard_stop, 2)} the open ones stop too. A new day "
            "starts at 00:00 UTC.",
            *estimate(content, day),
        ]
    )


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
