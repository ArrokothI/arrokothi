"""The mailbox, waits and batches (docs/architecture/rules/waits.md).

A wait names kinds of input, actions, or both. Version 1 has no other alternatives and no
deadline on a wait, and refuses a wait that asks for one.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from ..values import accept, canonical
from .store import LIVE, Db, Row, value

BATCH_BOUND = 16
MAILBOX_CAPACITY = 100  # unhandled input; the Kernel's own Events are never refused

# Decided by the path an Event came through first, and only then by what the wait names.
_ENDS = "((e.source = 'input' and e.kind = any(w.inputs)) or (e.source = 'kernel' and e.action = any(w.actions)))"


async def add_event(
    db: Db, execution: Row, *, source: str, kind: str, payload: Any, provenance: str,
    action: uuid.UUID | None = None,
) -> int | None:  # fmt: skip
    """Accept one Event, and wake the Execution if the Event ends its wait. None if the Execution ended."""
    if execution["state"] not in LIVE:
        return None
    position = await db.fetchval(
        "insert into event (execution, source, kind, payload, provenance, action) "
        "values ($1, $2, $3, $4, $5, $6) returning position",
        execution["id"], source, kind, canonical(accept(payload)), provenance, action,
    )  # fmt: skip
    await db.execute(
        "update execution x set state = 'READY', changed_at = now() from wait w, event e "
        f"where x.id = $1 and x.state = 'WAITING' and w.id = x.wait and e.position = $2 and {_ENDS}",
        execution["id"], position,
    )  # fmt: skip
    return position


async def is_full(db: Db, execution: uuid.UUID) -> bool:
    count = await value(
        db, "select count(*) from event where execution = $1 and disposition is null and source = 'input'", execution
    )
    return count >= MAILBOX_CAPACITY


async def register(
    db: Db, execution: uuid.UUID, activation: uuid.UUID, inputs: Sequence[str], actions: Sequence[uuid.UUID]
) -> str:
    """Register a wait after its Outcome's batch is acknowledged. Returns READY if it ended at once."""
    wait = uuid.uuid4()
    await db.execute(
        "insert into wait (id, execution, activation, inputs, actions) values ($1, $2, $3, $4, $5)",
        wait, execution, activation, list(inputs), list(actions),
    )  # fmt: skip
    ended = await db.fetchval(
        "select exists (select 1 from event e, wait w "
        f"where w.id = $2 and e.execution = $1 and e.disposition is null and {_ENDS})",
        execution, wait,
    )  # fmt: skip
    state = "READY" if ended else "WAITING"
    await db.execute("update execution set state = $2, wait = $3 where id = $1", execution, state, wait)
    return state


async def select_batch(db: Db, execution: Row) -> list[int]:
    """The Events of the next Activation. After a wait, only those the wait named."""
    rows = await db.fetch(
        "select e.position from event e where e.execution = $1 and e.disposition is null "
        f"and ($2::uuid is null or exists (select 1 from wait w where w.id = $2 and {_ENDS})) "
        "order by e.position limit $3",
        execution["id"], execution["wait"], BATCH_BOUND,
    )  # fmt: skip
    return [row["position"] for row in rows]


async def acknowledge(db: Db, batch: Sequence[int]) -> None:
    await db.execute("update event set disposition = 'acknowledged' where position = any($1)", list(batch))


async def dispose(db: Db, execution: uuid.UUID) -> None:
    """The Execution ended: nobody will handle what is left."""
    await db.execute(
        "update event set disposition = 'terminal' where execution = $1 and disposition is null", execution
    )
