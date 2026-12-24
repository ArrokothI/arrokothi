"""How an Execution ends (docs/architecture/rules/lifecycle.md)."""

from __future__ import annotations

import uuid

from ..errors import Refused
from ..values import canonical
from .consent import Policy, reach
from .effects import CLOSED
from .store import LIVE, Db, Row, as_id, check_key, lock, record, remember, stored_answer
from .waits import dispose


async def _end(db: Db, execution: uuid.UUID, state: str, *, result: str | None, reason: str | None) -> None:
    await db.execute(
        "update execution set state = $2, result = $3, end_reason = $4, wait = null, held = null, "
        "changed_at = now() where id = $1",
        execution, state, result, reason,
    )  # fmt: skip
    await dispose(db, execution)
    await record(db, execution, state.lower(), reason=reason)


async def complete(db: Db, execution: uuid.UUID, result: object) -> None:
    """Accept `complete` only if every action has a known end that the Runtime was told about."""
    owed = await db.fetchrow(
        "select id, operation, disposition, certainty from action where execution = $1 "
        "and responsible = 'execution' and certainty not in ('success', 'failure') "
        "and not (certainty = 'no attempt' and disposition = any($2)) "
        "order by position limit 1",
        execution, list(CLOSED),
    )  # fmt: skip
    if owed is not None:
        raise Refused("invalid", f"{owed['operation']} {owed['id']} has no known end yet: {owed['certainty']}")
    if await db.fetchval(
        "select true from event where execution = $1 and disposition is null and action is not null limit 1", execution
    ):
        raise Refused("invalid", "news about an action has not been handled yet")
    await _end(db, execution, "COMPLETED", result=canonical(result), reason=None)


async def fail(db: Db, execution: uuid.UUID, error: object) -> None:
    """Accept `fail`. An action that waits for a yes stays open (owner, 2026-12-22)."""
    await _end(db, execution, "FAILED", result=canonical(error), reason="the program failed")


async def _cancel(db: Db, execution: Row, reason: str) -> None:
    await db.execute(
        "update activation set state = 'cancelled' where execution = $1 and state = 'open'", execution["id"]
    )
    # An action that nobody can send any more does not stay in the inbox (owner, 2026-12-24).
    await db.execute(
        "update action set reason = $2, disposition = case certainty when 'no attempt' then 'cancelled' "
        "else 'stopped' end where execution = $1 and disposition in ('waiting for approval', 'open')",
        execution["id"], f"Execution cancelled: {reason}",
    )  # fmt: skip
    await _end(db, execution["id"], "CANCELLED", result=None, reason=reason)


async def cancel(db: Db, policy: Policy, caller: str, execution_id: str, *, key: str, reason: str = "") -> dict:
    """End a live Execution now. One that has ended already keeps its result."""
    check_key(key)
    content = {"cancel": execution_id, "reason": reason}
    async with db.transaction():
        execution = reach(policy, caller, await lock(db, as_id(execution_id)), "cancel")
        if (answer := await stored_answer(db, caller, execution_id, key, content)) is not None:
            return answer
        if execution["state"] in LIVE:
            await _cancel(db, execution, f"{caller}: {reason}" if reason else caller)
            state = "CANCELLED"
        else:
            state = execution["state"]
        answer = {"execution_id": execution_id, "state": state}
        await remember(db, caller, execution_id, key, content, answer)
        return answer


async def expire(db: Db) -> int:
    """Cancel every Execution whose deadline has passed, by the same path as a request."""
    due = await db.fetch("select id from execution where state = any($1) and deadline_at <= now()", list(LIVE))
    for row in due:
        async with db.transaction():
            execution = await lock(db, row["id"])
            assert execution is not None
            if execution["state"] in LIVE and await db.fetchval("select $1 <= now()", execution["deadline_at"]):
                await _cancel(db, execution, "its deadline passed")
    return len(due)
