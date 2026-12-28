"""What model calls cost, and the cap that stops them (docs/architecture/rules/requests.md#rules-for-spending-caps).

A call is charged the most it can cost before it is sent, and corrected when its real cost is known.
"""

from __future__ import annotations

import json
import logging
import uuid
from collections.abc import Callable, Sequence
from decimal import Decimal, InvalidOperation
from importlib.resources import files
from typing import Any

from ..errors import CallRefused, Refused
from ..kernel.store import Db, Row, value
from ..websites import SITE, Website

log = logging.getLogger("arrokothi.gateway")

DOLLAR = 10**9  # in nano-dollars
TODAY = "(now() at time zone 'utc')::date"  # a website's day starts at 00:00 UTC


def dollars(amount: int, places: int = 4) -> str:
    return f"${amount / DOLLAR:.{places}f}"


def money(text: str) -> int:
    try:
        amount = Decimal(text)
    except InvalidOperation:
        amount = Decimal("nan")
    if not amount.is_finite() or not 0 < amount <= 100_000:
        raise Refused("invalid", f"{text} is not an amount in dollars, such as 0.10")
    return int(amount * DOLLAR)


def cents(text: str) -> int:
    """For the caps that a builder chooses, which people read with two places."""
    if (amount := money(text)) % (DOLLAR // 100):
        raise Refused("invalid", f"{text} is not a cap in whole cents, such as 0.10")
    return amount


async def create_tables(db: Db) -> None:
    async with db.transaction():
        await db.execute(files(__package__).joinpath("spending.sql").read_text("utf-8"))


async def _cap(db: Db, execution: uuid.UUID) -> int:
    """The cap in the blueprint version this Execution is pinned to."""
    content = await value(
        db, "select d.content from definition d join execution e on e.definition = d.id where e.id = $1", execution
    )
    cap = json.loads(content).get("spending_cap_usd")
    try:
        amount = Decimal(str(cap))
    except InvalidOperation:
        amount = Decimal("nan")
    if not amount.is_finite() or amount <= 0:
        raise CallRefused("the blueprint sets no spending cap, so its model calls are not sent")
    return int(amount * DOLLAR)


async def on_websites(db: Db, scope: str, key: str | None = None) -> list[Row]:
    """All websites of a scope or one of them, newest first. Each comes with the file of the agent that it shows, how
    many conversations it began, and what today's calls cost."""
    return await db.fetch(
        "select w.*, d.content, coalesce(t.charged, 0) charged, "
        "(select count(*) from execution e where e.principal = $1 || w.key) started "
        "from website w join definition d on d.id = w.definition "
        f"left join website_day t on t.website = w.key and t.day = {TODAY} "
        "where w.scope = $2 and ($3::text is null or w.key = $3) order by w.created_at desc",
        f"{SITE}:", scope, key,
    )  # fmt: skip


async def day_is_open(db: Db, website: Website) -> None:
    """Refuse a new conversation once today's calls have cost the website's cap for a day."""
    query = f"select charged from website_day where website = $1 and day = {TODAY}"
    if (await db.fetchval(query, website.key) or 0) >= website.day_cap:
        raise Refused("full", "no new conversations today: the website's cap for the day is reached")


async def charge(db: Db, execution: uuid.UUID, call: uuid.UUID, model: str, most: Callable[[int], int]) -> None:
    """Check that the call fits in what is left, and charge it, as one decision. Refused if it does not fit.

    It has to fit in the Execution's cap and, if a website started the Execution, in that website's hard stop today.

    `most` says what it can cost, given how many tokens the model has written for this Execution so far.
    Charging the same call again changes nothing.
    """
    async with db.transaction():
        await db.execute("insert into spending (execution) values ($1) on conflict do nothing", execution)
        spent = await db.fetchrow("select * from spending where execution = $1 for update", execution)
        assert spent is not None
        if await db.fetchval("select true from model_call where id = $1", call):
            return
        cap, amount = await _cap(db, execution), most(spent["written"])
        if spent["charged"] + amount > cap:
            raise CallRefused(
                f"the spending cap of {dollars(cap)} does not cover another model call: "
                f"{dollars(spent['charged'])} is charged, and the call can cost {dollars(amount)}"
            )
        site = await db.fetchrow(
            "select w.key, w.hard_stop from website w join execution e on e.principal = $2 || w.key where e.id = $1",
            execution, f"{SITE}:",
        )  # fmt: skip
        day = None
        if site is not None:
            today = await db.fetchrow(  # an update that changes nothing locks the row, and returns it
                f"insert into website_day as d (website, day) values ($1, {TODAY}) "
                "on conflict (website, day) do update set charged = d.charged returning day, charged",
                site["key"],
            )
            assert today is not None
            if today["charged"] + amount > site["hard_stop"]:
                raise CallRefused(
                    f"the website's hard stop of {dollars(site['hard_stop'])} a day does not cover another model call: "
                    f"{dollars(today['charged'])} is charged today, and the call can cost {dollars(amount)}"
                )
            day = today["day"]
            await _count(db, site["key"], day, amount)
        await db.execute("update spending set charged = charged + $2 where execution = $1", execution, amount)
        await db.execute(
            "insert into model_call (id, execution, model, charged, website, day) values ($1, $2, $3, $4, $5, $6)",
            call, execution, model, amount, site and site["key"], day,
        )  # fmt: skip


async def _count(db: Db, website: str, day: Any, amount: int) -> None:
    await db.execute(
        "update website_day set charged = charged + $3 where website = $1 and day = $2", website, day, amount
    )


async def settle(db: Db, call: uuid.UUID, *, cost: int | None, written: int = 0, failure: str | None = None) -> None:
    """Correct the charge to the real cost. Without a cost, the full charge stays. A repeat changes nothing."""
    async with db.transaction():
        execution = await value(db, "select execution from model_call where id = $1", call)
        await db.execute("select 1 from spending where execution = $1 for update", execution)
        row = await db.fetchrow("select * from model_call where id = $1 and state = 'sent'", call)
        if row is None:
            return
        charged = row["charged"]
        real = charged if cost is None else cost
        if real > charged:
            log.error("model call %s cost %s, more than the most it could: %s", call, dollars(real), dollars(charged))
        await db.execute(
            "update model_call set state = $2, charged = $3, detail = $4, ended_at = now() where id = $1",
            call, "answered" if failure is None else "failed", real, failure,
        )  # fmt: skip
        await db.execute(
            "update spending set charged = charged + $2, written = written + $3 where execution = $1",
            execution, real - charged, written,
        )  # fmt: skip
        if row["day"] is not None:  # the day on which it was charged, also if that is over
            await _count(db, row["website"], row["day"], real - charged)


async def report(db: Db, executions: Sequence[str]) -> dict[str, dict[str, Any]]:
    """For the people who run the deployment: what each Execution spent, and why its model does not answer now."""
    rows = await db.fetch(
        "select s.execution, s.charged, max(c.model) model, count(c.id) calls, f.times, f.since, f.reason "
        "from spending s join execution e on e.id = s.execution left join model_call c on c.execution = s.execution "
        "left join lateral ("
        "  select count(*) times, min(b.sent_at) since, (array_agg(b.detail order by b.position desc))[1] reason "
        "  from model_call b where b.execution = s.execution and b.state = 'failed' and e.state = 'RUNNING' "
        "  and b.position > coalesce((select max(a.position) from model_call a "
        "    where a.execution = s.execution and a.state = 'answered'), 0)) f on true "
        "where s.execution = any($1::text[]::uuid[]) group by s.execution, s.charged, f.times, f.since, f.reason",
        list(executions),
    )
    return {
        str(row["execution"]): {
            "name": row["model"],
            "calls": row["calls"],
            "charged": dollars(row["charged"]),
            "no_answer": None
            if not row["times"]
            else {"reason": row["reason"], "since": row["since"].isoformat(), "failed_calls": row["times"]},
        }
        for row in rows
    }
