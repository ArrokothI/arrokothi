"""Reading the accepted record (docs/architecture/rules/evidence.md). It changes nothing."""

from __future__ import annotations

import json
from typing import Any

from .consent import Policy, reach, whose_turn
from .store import Db, Row, as_id, value


def _plain(row: Row, *fields: str) -> dict[str, Any]:
    def show(value: Any) -> Any:
        if value is None or isinstance(value, bool | int | str):
            return value
        return value.isoformat() if hasattr(value, "isoformat") else str(value)

    return {field: show(row[field]) for field in fields}


def _json(text: str | None) -> Any:
    return None if text is None else json.loads(text)


async def inspect(db: Db, policy: Policy, caller: str, execution_id: str) -> dict:
    """One Execution as the Kernel knows it. Never the Runtime's progress, never a token."""
    async with db.transaction(isolation="repeatable_read", readonly=True):
        row = await db.fetchrow("select * from execution where id = $1", as_id(execution_id))
        execution = reach(policy, caller, row, "inspect")
        here = execution["id"]
        activation = await db.fetchrow(
            "select a.id, (select count(*) from runtime_attempt r where r.activation = a.id) runs "
            "from activation a where a.execution = $1 and a.state = 'open'",
            here,
        )
        wait = await db.fetchrow("select * from wait where id = $1", execution["wait"])
        program = await value(db, "select content from definition where id = $1", execution["definition"])
        actions = []
        for action in await db.fetch("select * from action where execution = $1 order by position", here):
            said = await db.fetchrow("select * from consent where action = $1", action["id"])
            tries = await db.fetch("select * from action_attempt where action = $1 order by position", action["id"])
            evidence = await db.fetch(
                "select e.* from evidence e join action_attempt t on t.id = e.attempt where t.action = $1 "
                "order by e.position",
                action["id"],
            )
            actions.append(
                {
                    **_plain(
                        action, "id", "activation", "proposal_key", "operation", "version", "request_hash",
                        "disposition", "reason", "certainty", "disputed", "responsible",
                    ),
                    "approver": whose_turn(policy, execution["scope"], program, action),
                    "arguments": _json(action["arguments"]),
                    "consent": said and _plain(said, "approver", "approved", "request_hash", "decided_at"),
                    "attempts": [_plain(t, "id", "certainty", "admitted_at") for t in tries],
                    "evidence": [
                        {
                            **_plain(e, "attempt", "reporter", "certainty", "result_valid", "note"),
                            "result": _json(e["result"]),
                        }
                        for e in evidence
                    ],
                }
            )  # fmt: skip
        events = await db.fetch("select * from event where execution = $1 order by position", here)
        emissions = await db.fetch("select * from emission where execution = $1 order by position", here)
        history = await db.fetch("select * from history where execution = $1 order by position", here)
        return {
            **_plain(execution, "id", "scope", "principal", "definition", "runtime_contract", "state",
                     "progress_revision", "deadline_at", "held", "end_reason"),
            "result": _json(execution["result"]),
            "permitted_next": ["cancel"] if execution["held"] else [],
            "activation": activation and _plain(activation, "id", "runs"),
            "waits_for": wait and execution["state"] == "WAITING"
            and {"inputs": wait["inputs"], "actions": [str(a) for a in wait["actions"]]} or None,
            "events": [
                {**_plain(e, "position", "source", "kind", "provenance", "action", "disposition"),
                 "payload": _json(e["payload"])}
                for e in events
            ],
            "emissions": [{**_plain(m, "position", "key", "kind"), "payload": _json(m["payload"])} for m in emissions],
            "actions": actions,
            "history": [{**_plain(h, "what", "at"), "detail": _json(h["detail"])} for h in history],
        }  # fmt: skip


async def executions(db: Db, policy: Policy, caller: str, limit: int = 50) -> list[dict]:
    """The Executions this caller may inspect, newest first."""
    scopes = [scope for scope, powers in policy.powers.items() if "inspect" in powers.get(caller, ())]
    rows = await db.fetch(
        "select * from execution where scope = any($1) order by created_at desc limit $2", scopes, limit
    )
    return [_plain(row, "id", "definition", "state", "held", "created_at") for row in rows]
