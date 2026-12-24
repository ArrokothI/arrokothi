"""Continuing work whose worker is gone (docs/architecture/rules/recovery.md).

Only for programs that act outside through Effects alone. Repeating one of them repeats model
calls and reads, and nothing else (owner, 2026-12-21).
"""

from __future__ import annotations

import uuid
from collections.abc import Collection, Sequence

from .exchange import Activation, hand_over, new_attempt
from .store import LIVE, Db, Row, lock, record, value

MAX_RERUNS = 3  # of one Activation; then its Execution is held
_MISSING = "The worker has no program for "  # with the contract: a hold that ends once a worker has it


async def hold_unknown(db: Db, contracts: Sequence[str]) -> int:
    """Hold the open Activations this worker has no program for. Returns how many live Executions need one."""
    rows = await db.fetch(
        "select a.id, a.execution from activation a join execution e on e.id = a.execution "
        "where a.state = 'open' and e.held is null and not e.runtime_contract = any($1)",
        list(contracts),
    )
    for row in rows:
        async with db.transaction():
            execution = await lock(db, row["execution"])
            assert execution is not None
            open_ = await db.fetchval("select state = 'open' from activation where id = $1", row["id"])
            if open_ and execution["held"] is None:
                await _hold(db, execution, row["id"], _MISSING + execution["runtime_contract"])
    return await value(
        db,
        "select count(*) from execution where state = any($1) and not runtime_contract = any($2)",
        list(LIVE), list(contracts),
    )  # fmt: skip


async def _hold(db: Db, execution: Row, activation: uuid.UUID, reason: str) -> None:
    await db.execute("update execution set held = $2 where id = $1", execution["id"], reason)
    await record(db, execution["id"], "held", activation=str(activation), reason=reason)


async def unanswered(db: Db, contracts: Sequence[str], mine: Collection[uuid.UUID]) -> list[uuid.UUID]:
    """Open Activations that this process does not run. With one worker, nobody runs them."""
    rows = await db.fetch(
        "select a.id from activation a join execution e on e.id = a.execution "
        "where a.state = 'open' and (e.held is null or e.held = $3 || e.runtime_contract) "
        "and e.runtime_contract = any($1) and not a.id = any($2) order by a.created_at",
        list(contracts), list(mine), _MISSING,
    )  # fmt: skip
    return [row["id"] for row in rows]


async def run_again(
    db: Db, activation_id: uuid.UUID, *, repeatable: bool, reason: str
) -> tuple[Activation, str] | None:
    """Replace the Runtime attempt, or hold the Execution with a visible reason. None if nothing is to run."""
    async with db.transaction():
        execution = await lock(db, await db.fetchval("select execution from activation where id = $1", activation_id))
        activation = await db.fetchrow("select * from activation where id = $1", activation_id)
        assert execution is not None and activation is not None
        if activation["state"] != "open" or execution["held"] not in (None, _MISSING + execution["runtime_contract"]):
            return None
        runs = await value(db, "select count(*) from runtime_attempt where activation = $1", activation_id)
        held = None
        if not repeatable:
            held = f"{reason}. This program may have acted outside by itself, so it is not run again"
        elif runs > MAX_RERUNS:
            held = f"{reason}. It was already run {runs} times"
        if held is not None:
            await _hold(db, execution, activation_id, held)
            return None
        await db.execute("update execution set held = null where id = $1", execution["id"])
        token = await new_attempt(db, activation_id, reason)
        await record(db, execution["id"], "run again", activation=str(activation_id), reason=reason)
        return await hand_over(db, execution, activation), token
