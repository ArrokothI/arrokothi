"""What people and applications ask of an Execution: create it, send it input, set aside what its agent collected
(docs/architecture/rules/requests.md)."""

from __future__ import annotations

import json
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from ..errors import Refused
from ..values import accept
from .consent import Policy, check_scope, reach
from .inspection import FIELDS, SET_ASIDE
from .store import LIVE, Db, as_id, check_key, lock, record, remember, stored_answer
from .waits import add_event, is_full


def _kind(kind: Any) -> str:
    if not isinstance(kind, str) or not 0 < len(kind) <= 100:
        raise Refused("invalid", "a kind is a text of 1 to 100 characters")
    return kind


async def create(
    db: Db, policy: Policy, caller: str, *, key: str, scope: str, definition: str, payload: Any,
    kind: str = "message", principal: str | None = None, deadline: datetime | timedelta | None = None,
    deployed: bool = False, preview: bool = False, check: Callable[[Db], Awaitable[None]] | None = None,
) -> dict:  # fmt: skip
    """Create one Execution. The same request under the same key returns the same one.

    A deadline is a point in time, or a time counted from now. A repeat does not start the count again.
    With `deployed`, the caller's publishable key chose the Definition, and not the request. So a repeat gets its answer
    although a newer version was deployed meanwhile. `check` may refuse a new request, but never a repeat.
    A `preview` stays one for good: nothing that it asks for is sent, and whoever created it decides for everybody.
    """
    check_scope(policy, caller, scope, "create")
    check_key(key)
    content: dict[str, Any] = {"kind": _kind(kind), "payload": accept(payload)}
    if not deployed:
        content["definition"] = definition
    if principal is not None:
        content["principal"] = principal
    if preview:
        content["preview"] = True
    if isinstance(deadline, timedelta):
        content["deadline_after"] = deadline.total_seconds()
        deadline = datetime.now(UTC) + deadline
    elif deadline is not None:
        if deadline.tzinfo is None:
            raise Refused("invalid", "a deadline needs a time zone")
        content["deadline"] = deadline.astimezone(UTC).isoformat()
    target = f"create:{scope}"
    async with db.transaction():
        if (answer := await stored_answer(db, caller, target, key, content)) is not None:
            return answer
        if check is not None:
            await check(db)
        new = uuid.uuid4()
        answer = {"execution_id": str(new)}
        # Two equal requests at the same moment: the second waits here for the first, then finds its answer.
        if not await remember(db, caller, target, key, content, answer):
            return await stored_answer(db, caller, target, key, content)  # type: ignore[return-value]
        program = await db.fetchrow("select content, published from definition where id = $1", definition)
        if program is None:
            raise Refused("invalid", f"no Definition {definition}")
        if not (preview or program["published"]):
            raise Refused("invalid", "this is the copy of a draft, which only runs in a preview. Publish it first")
        contract = json.loads(program["content"])["runtime_contract"]
        execution = await db.fetchrow(
            "insert into execution (id, scope, principal, definition, runtime_contract, state, deadline_at, preview) "
            "values ($1, $2, $3, $4, $5, 'READY', $6, $7) returning *",
            new, scope, principal or caller, definition, contract, deadline, preview,
        )  # fmt: skip
        assert execution is not None
        await add_event(db, execution, source="input", kind=kind, payload=payload, provenance="creation")
        await record(db, new, "created", caller=caller, definition=definition)
        return answer


async def send_input(
    db: Db, policy: Policy, caller: str, execution_id: str, *, key: str, payload: Any, kind: str = "message"
) -> dict:
    """Add one input to a live Execution."""
    check_key(key)
    content = {"input": _kind(kind), "payload": accept(payload)}
    async with db.transaction():
        execution = reach(policy, caller, await lock(db, as_id(execution_id)), "input")
        answer = await stored_answer(db, caller, execution_id, key, content)
        if answer is None:
            if execution["state"] not in LIVE:
                raise Refused("ended", f"this Execution has ended: {execution['state']}")
            if await is_full(db, execution["id"]):
                raise Refused("full", "this Execution has too much unhandled input")
            event = await add_event(
                db, execution, source="input", kind=kind, payload=payload, provenance=f"input:{caller}"
            )
            answer = {"event_id": event}
            await remember(db, caller, execution_id, key, content, answer)
            await record(db, execution["id"], "input accepted", event=event, caller=caller, kind=kind)
        disposition = await db.fetchval("select disposition from event where position = $1", answer["event_id"])
        return {**answer, "disposition": disposition}


async def set_aside(db: Db, policy: Policy, caller: str, execution_id: str, *, key: str, fields: int) -> dict:
    """Record that a person has seen to what an agent collected (question 16 in QUESTIONS.md).

    `fields` is the position of the fields that the person saw. If the agent has saved newer ones since, this is
    refused. If it saves newer ones later, these are not set aside.
    """
    check_key(key)
    content = {"set_aside": execution_id, "fields": fields}
    async with db.transaction():
        execution = reach(policy, caller, await lock(db, as_id(execution_id)), "set_aside")
        if (answer := await stored_answer(db, caller, execution_id, key, content)) is not None:
            return answer
        newest = await db.fetchval(
            "select max(position) from emission where execution = $1 and kind = $2", execution["id"], FIELDS
        )
        if newest is None:
            raise Refused("invalid", "the agent has collected nothing here")
        if newest != fields:
            raise Refused("conflict", "these are not the fields that the agent saved last. Look at the newest ones")
        await record(db, execution["id"], SET_ASIDE, caller=caller, fields=fields)
        answer = {"execution_id": execution_id, "fields": fields}
        await remember(db, caller, execution_id, key, content, answer)
        return answer
