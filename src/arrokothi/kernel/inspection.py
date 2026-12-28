"""Reading the accepted record (docs/architecture/rules/evidence.md). It changes nothing."""

from __future__ import annotations

import json
from datetime import datetime
from typing import Any

from .consent import ACTS, Policy, everywhere, reach, role, shown, simulated, used, whose_turn
from .effects import CLOSED
from .store import Db, Row, as_id, value

LOOK = 50  # Emissions that one look returns at most
MESSAGE, FIELDS = "message", "fields"  # kinds of Emission: what an agent says, and what it has collected
SET_ASIDE = "set aside"  # in the history: a person has seen to the fields that were collected until then
_ACTIONS = (  # each with what it touches
    f"select a.*, coalesce(o.contract::json ->> 'touches', '{ACTS}') touches from action a "
    "left join operation o on o.name = a.operation and o.version = a.version "
)


def _plain(row: Row, *fields: str) -> dict[str, Any]:
    def show(value: Any) -> Any:
        if value is None or isinstance(value, bool | int | str):
            return value
        return value.isoformat() if hasattr(value, "isoformat") else str(value)

    return {field: show(row[field]) for field in fields}


def _json(text: str | None) -> Any:
    return None if text is None else json.loads(text)


def state_of(action: Row) -> str:
    """What became of an action: waits, done, not done or unknown (requests.md, what a visitor's token shows)."""
    if action["certainty"] in ("success", "unknown"):
        return "done" if action["certainty"] == "success" else "unknown"
    return "not done" if action["certainty"] == "failure" or action["disposition"] in CLOSED else "waits"


def _brief(action: Row) -> dict[str, Any]:
    fields = ("id", "operation", "touches", "disposition", "certainty", "responsible", "approver")
    return {"state": state_of(action), **_plain(action, *fields)}


def _waits_for(execution: Row, wait: Row | None) -> dict[str, Any] | None:
    if wait is None or execution["state"] != "WAITING":
        return None
    return {"inputs": wait["inputs"], "actions": [str(action) for action in wait["actions"]]}


def _emission(row: Row) -> dict[str, Any]:
    return {**_plain(row, "position", "accepted_at", "key", "kind"), "payload": _json(row["payload"])}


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
        for action in await db.fetch(f"{_ACTIONS}where a.execution = $1 order by a.position", here):
            said = await db.fetchrow("select * from consent where action = $1", action["id"])
            tries = await db.fetch("select * from action_attempt where action = $1 order by position", action["id"])
            evidence = await db.fetch(
                "select e.* from evidence e join action_attempt t on t.id = e.attempt where t.action = $1 "
                "order by e.position",
                action["id"],
            )
            actions.append(
                {
                    "state": state_of(action),
                    **_plain(
                        action, "id", "position", "created_at", "activation", "proposal_key", "operation", "version",
                        "touches", "request_hash", "disposition", "reason", "certainty", "disputed", "responsible",
                    ),
                    "simulated": simulated(execution, action),
                    "approver": whose_turn(policy, execution, program, action),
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
            **_plain(execution, "id", "scope", "principal", "preview", "definition", "runtime_contract", "state",
                     "progress_revision", "deadline_at", "held", "end_reason"),
            "result": _json(execution["result"]),
            "permitted_next": ["cancel"] if execution["held"] else [],
            "activation": activation and _plain(activation, "id", "runs"),
            "waits_for": _waits_for(execution, wait),
            "events": [
                {**_plain(e, "position", "accepted_at", "source", "kind", "provenance", "action", "disposition"),
                 "payload": _json(e["payload"])}
                for e in events
            ],
            "emissions": [_emission(m) for m in emissions],
            "actions": actions,
            "history": [{**_plain(h, "position", "what", "at"), "detail": _json(h["detail"])} for h in history],
        }  # fmt: skip


async def follow(db: Db, policy: Policy, caller: str, execution_id: str, after: int = 0) -> tuple[list[dict], dict]:
    """The accepted output after one position, and where the Execution stands (output.md, "Answering a read of output").

    Call it again with the last position to go on. A position gives no right to read: the caller is checked each time.
    Positions come from one order for the whole Execution, so the position of anything that was accepted will do.
    """
    async with db.transaction(isolation="repeatable_read", readonly=True):
        execution = await db.fetchrow("select * from execution where id = $1", as_id(execution_id))
        execution = reach(policy, caller, execution, "inspect")
        here = execution["id"]
        output = await db.fetch(
            "select * from emission where execution = $1 and position > $2 order by position limit $3",
            here,
            after,
            LOOK,
        )
        wait = await db.fetchrow("select * from wait where id = $1", execution["wait"])
        actions = await db.fetch(f"{_ACTIONS}where a.execution = $1 order by a.position", here)
        now = {
            # Every decision writes to the history, so this changes with each one.
            "position": await value(db, "select max(position) from history where execution = $1", here),
            **_plain(execution, "state", "held", "end_reason", "preview"),
            "waits_for": _waits_for(execution, wait),
            "actions": [_brief(action) for action in actions],
        }
        return [_emission(row) for row in output], now


async def for_visitor(db: Db, policy: Policy, caller: str, execution_id: str, after: int = 0) -> dict:
    """What the holder of a visitor token may see: the conversation after one position, and what became of the actions
    (requests.md, "Accepting a request through a website widget").

    It shows an action only if the blueprint has a label for it, and the content only if this visitor decides it now.
    Everything else is internal, such as a reason, a hold, what the agent has collected, or an input that somebody
    else sent.
    """
    async with db.transaction(isolation="repeatable_read", readonly=True):
        row = await db.fetchrow("select * from execution where id = $1", as_id(execution_id))
        execution = reach(policy, caller, row, "inspect")
        here = execution["id"]
        program = await value(db, "select content from definition where id = $1", execution["definition"])
        said = await db.fetch(
            "select position, accepted_at, payload, 'visitor' who from event where execution = $1 and position > $2 "
            "and source = 'input' and provenance = any($3) "
            "union all select position, accepted_at, payload, 'agent' from emission where execution = $1 "
            "and position > $2 and kind = $5 order by position limit $4",
            here, after, ["creation", f"input:{caller}"], LOOK, MESSAGE,
        )  # fmt: skip
        wait = await db.fetchrow("select * from wait where id = $1", execution["wait"])
        actions = []
        for action in await db.fetch("select * from action where execution = $1 order by position", here):
            label = (used(program, action["operation"], action["version"]) or {}).get("label")
            if label is None:
                continue
            mine = whose_turn(policy, execution, program, action) == role(caller)
            asked = None
            if mine and action["disposition"] == "waiting for approval":
                contract = await value(
                    db, "select contract from operation where name = $1 and version = $2",
                    action["operation"], action["version"],
                )  # fmt: skip
                asked = shown(action, program, contract, execution)
            actions.append(
                {"label": label, "state": state_of(action), "asked": asked, **_plain(action, "position", "created_at")}
            )
        return {
            "state": execution["state"],
            "waits_for_message": execution["state"] == "WAITING" and wait is not None and "message" in wait["inputs"],
            "messages": [{**_plain(m, "position", "accepted_at", "who"), "payload": _json(m["payload"])} for m in said],
            "actions": actions,
        }


async def executions(
    db: Db, policy: Policy, caller: str, limit: int = 50, *, definition: str | None = None, state: str | None = None,
    before: datetime | None = None, unknown: bool = False, held: bool = False, undelivered: bool = False,
) -> list[dict]:  # fmt: skip
    """The Executions this caller may inspect, newest first, each with the fields that its agent saved last.

    `before` goes on after an earlier list. `unknown` keeps those with an action whose result a person may have to
    find out, `held` those that go no further. `undelivered` keeps those whose newest fields still need somebody:
    no action is known to have passed them on, and no person has set them aside
    (docs/architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects). Previews are left out,
    because nobody has to look after them.
    """
    # Only in the question when it is asked, or Postgres looks through all rows for it. What comes after any fields
    # comes after older ones too, so it is enough to ask for some fields that nothing came after. An Outcome's fields
    # come before its actions. So an action passes on what was saved with it or earlier.
    only = (
        "and exists (select 1 from emission m where m.execution = e.id and m.kind = $8 "
        "  and not exists (select 1 from history h "
        "    where h.execution = e.id and h.what = $9 and h.position > m.position) "
        f"  and not exists (select 1 from ({_ACTIONS}) a where a.execution = e.id and a.position > m.position "
        f"    and a.certainty = 'success' and a.touches = '{ACTS}')) "
    )
    rows = await db.fetch(
        "select e.*, (select payload from event where execution = e.id order by position limit 1) first_input, "
        "f.position fields_position, f.accepted_at fields_accepted_at, f.payload fields, f.set_aside "
        "from ("  # first which ones, and only then the fields of these
        "  select * from execution e where scope = any($1) and not preview and ($3::text is null or definition = $3) "
        "  and ($4::text is null or state = $4) and ($5::timestamptz is null or created_at < $5) "
        "  and (not $6 or exists (select 1 from action a where a.execution = e.id and a.certainty = 'unknown' "
        "    and a.responsible = 'execution')) and (not $7 or held is not null) "
        f"  {only if undelivered else ''}order by created_at desc limit $2) e "
        "left join lateral ("
        "  select m.position, m.accepted_at, m.payload, exists (select 1 from history h "
        "    where h.execution = e.id and h.what = $9 and h.position > m.position) set_aside "
        "  from emission m where m.execution = e.id and m.kind = $8 order by m.position desc limit 1) f on true "
        "order by created_at desc",
        everywhere(policy, caller, "inspect"), limit, definition, state, before, unknown, held, FIELDS, SET_ASIDE,
    )  # fmt: skip
    actions = await db.fetch(f"{_ACTIONS}where a.execution = any($1) order by a.position", [row["id"] for row in rows])
    return [
        {
            **_plain(row, "id", "principal", "definition", "state", "held", "created_at", "changed_at"),
            "first_input": _json(row["first_input"]),
            "fields": None
            if row["fields"] is None
            else {
                "position": row["fields_position"],
                "accepted_at": row["fields_accepted_at"].isoformat(),
                "payload": _json(row["fields"]),
                "set_aside": row["set_aside"],
            },
            "actions": [_brief(action) for action in actions if action["execution"] == row["id"]],
        }
        for row in rows
    ]
