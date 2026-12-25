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

from ..errors import CallRefused
from ..kernel.store import Db, value

log = logging.getLogger("arrokothi.gateway")

DOLLAR = 10**9  # in nano-dollars


def dollars(amount: int) -> str:
    return f"${amount / DOLLAR:.4f}"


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


async def charge(db: Db, execution: uuid.UUID, call: uuid.UUID, model: str, most: Callable[[int], int]) -> None:
    """Check that the call fits in what is left of the cap, and charge it, as one decision. Refused if not.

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
        await db.execute("update spending set charged = charged + $2 where execution = $1", execution, amount)
        await db.execute(
            "insert into model_call (id, execution, model, charged) values ($1, $2, $3, $4)",
            call, execution, model, amount,
        )  # fmt: skip


async def settle(db: Db, call: uuid.UUID, *, cost: int | None, written: int = 0, failure: str | None = None) -> None:
    """Correct the charge to the real cost. Without a cost, the full charge stays. A repeat changes nothing."""
    async with db.transaction():
        execution = await value(db, "select execution from model_call where id = $1", call)
        await db.execute("select 1 from spending where execution = $1 for update", execution)
        charged = await db.fetchval("select charged from model_call where id = $1 and state = 'sent'", call)
        if charged is None:
            return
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
