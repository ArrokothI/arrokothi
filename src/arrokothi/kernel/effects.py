"""Acting on the outside world (docs/architecture/rules/effects.md).

declare -> propose (in an accepted Outcome) -> a person's yes -> admit -> send -> settle.
Nothing here sends anything. `admit` returns a send only to the worker that recorded it, and never one of a preview.
"""

from __future__ import annotations

import json
import uuid
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from typing import Any

from jsonschema import Draft202012Validator
from jsonschema.exceptions import SchemaError

from ..errors import Refused
from ..values import accept, canonical, equal, example, fingerprint, misfit
from . import consent
from .consent import Policy
from .store import Db, Row, as_id, check_key, lock, record, remember, stored_answer, value
from .waits import add_event

ADMISSION_LOCK = (0x41524B, 1)  # one worker at a time holds it, for as long as its connection lives
MAX_RETRY_PAUSE = 300  # seconds

CLOSED = ("refused", "denied", "withdrawn", "cancelled")  # closed with no action attempt, ever
SIMULATED = "simulated"  # in the place of an adapter, for the actions of a preview
_CERTAINTIES = ("success", "failure", "unknown", "not started")

# ------------------------------------------------------------- declaring an operation

_ANNOTATIONS = {"title", "description"}
_ENFORCED = {
    "type", "properties", "required", "additionalProperties", "items", "enum", "const",
    "minLength", "maxLength", "minimum", "maximum", "minItems", "maxItems",
}  # fmt: skip
_CONTRACT = {
    "name": str,  # stays the same across versions
    "version": str,
    "input": dict,  # JSON Schema, only the features above
    "output": dict,
    "adapter": str,  # the trusted adapter that sends it
    "account": str,  # the account it acts from
    "proves_failure": bool,  # can the service ever prove that it did not act?
    "can_look_up": bool,  # can the service be asked about an earlier request?
    "same_key_once_for": int,  # seconds for which a repeat with the same key acts once; 0 if never
}
_OPTIONAL = {
    "reason": dict,  # JSON Schema of what the service says when it refuses. The agent reads a reason that fits it
    "touches": str,  # one of `consent.KINDS`. Without it, the operation counts as one that acts outside
}
_CHANGED = "is already declared with different content. Give the changed one a new version"


def _check_schema(schema: Any, where: str) -> None:
    try:
        Draft202012Validator.check_schema(schema)
    except SchemaError as error:
        raise Refused("invalid", f"{where} is not a valid schema: {error.message}"[:300]) from None
    if not isinstance(schema, dict):
        raise Refused("invalid", f"{where} is not an object")
    if unknown := set(schema) - _ENFORCED - _ANNOTATIONS:
        raise Refused("invalid", f"{where} uses {sorted(unknown)}, which is not enforced")
    if not isinstance(schema.get("additionalProperties", False), bool):
        raise Refused("invalid", f"{where}: additionalProperties must be true or false")
    for name, inner in schema.get("properties", {}).items():
        _check_schema(inner, f"{where}.{name}")
    if "items" in schema:
        _check_schema(schema["items"], f"{where}[]")


async def declare_operation(db: Db, contract: Mapping[str, Any]) -> None:
    contract = accept(dict(contract))  # type: ignore[assignment]
    parts = _CONTRACT | {name: type_ for name, type_ in _OPTIONAL.items() if name in contract}
    if set(contract) != set(parts) or any(type(contract[name]) is not type_ for name, type_ in parts.items()):
        raise Refused("invalid", f"a contract has these fields: {', '.join(_CONTRACT)}. {' and '.join(_OPTIONAL)} can "
                      "come in addition")  # fmt: skip
    for name in ("input", "output", "reason"):
        if name in contract:
            _check_schema(contract[name], name)
    if consent.kind(contract) not in consent.KINDS:
        raise Refused("invalid", f"what an operation touches is one of: {', '.join(consent.KINDS)}")
    names, text = (contract["name"], contract["version"]), canonical(contract)
    await db.execute("insert into operation values ($1, $2, $3) on conflict do nothing", *names, text)
    if await db.fetchval("select contract from operation where name = $1 and version = $2", *names) != text:
        raise Refused("conflict", f"{'@'.join(names)} {_CHANGED}")


def check_use(use: Mapping[str, Any]) -> None:
    """Refuse what is not a blueprint's use of an operation.

    It can fix arguments, name the approver, limit how often one Execution may use the operation, and give a label
    under which a visitor sees the action.
    """
    if not {"name", "version"} <= set(use) <= {"name", "version", "fixed", "approver", "at_most", "label"}:
        raise Refused("invalid", "an operation is given by name, version, fixed, approver, at_most and label")
    if "at_most" in use and not (type(use["at_most"]) is int and use["at_most"] > 0):
        raise Refused("invalid", "a limit on how often is a whole number from 1")
    if "label" in use and not (isinstance(use["label"], str) and 0 < len(use["label"]) <= 100):
        raise Refused("invalid", "a label for visitors is a text of 1 to 100 characters")
    if use.get("approver") == consent.VISITOR and "label" not in use:
        raise Refused("invalid", "what a visitor decides needs a label, or the visitor does not see it")


async def declare_definition(db: Db, name: str, content: Mapping[str, Any], *, published: bool = True) -> None:
    """Store one blueprint version, with its program and how it uses each operation. It never changes.

    With `published` false, it is the copy of a draft. Only previews can run it, until somebody publishes it.
    """
    content = accept(dict(content))  # type: ignore[assignment]
    if not isinstance(content.get("runtime_contract"), str) or not isinstance(content.get("operations"), list):
        raise Refused("invalid", "a Definition names its runtime_contract and its operations")
    for use in content["operations"]:
        check_use(use)
        if not await db.fetchval(
            "select true from operation where name = $1 and version = $2", use["name"], use["version"]
        ):
            raise Refused("invalid", f"no operation {use['name']}@{use['version']}")
    text = canonical(content)
    await db.execute("insert into definition values ($1, $2, $3) on conflict do nothing", name, text, published)
    if await db.fetchval("select content from definition where id = $1", name) != text:
        raise Refused("conflict", f"{name} {_CHANGED}")
    if published:
        await db.execute("update definition set published = true where id = $1 and not published", name)


async def contracts(db: Db, operations: Collection[str]) -> list[dict[str, Any]]:
    """The contracts of declared operations, each named as "name@version"."""
    query = "select contract from operation where name || '@' || version = any($1) order by name, version"
    return [json.loads(row["contract"]) for row in await db.fetch(query, list(operations))]


# ------------------------------------------------------------------ checking a request


async def _examine(
    db: Db, policy: Policy, execution: Row, name: str, version: str, arguments: Any, position: int | None = None
) -> tuple[dict, str | None]:
    """The checks of admission that need no person. Returns the contract and whose yes it needs.

    An action that was accepted before has a `position`. Only what was accepted before it counts against its limit.
    """
    program = await value(db, "select content from definition where id = $1", execution["definition"])
    use = consent.used(program, name, version)
    if use is None:
        raise Refused("invalid", f"the blueprint does not declare {name}@{version}")
    contract = json.loads(
        await value(db, "select contract from operation where name = $1 and version = $2", name, version)
    )
    if why := misfit(contract["input"], arguments):
        raise Refused("invalid", f"the arguments do not fit: {why}")
    for key, fixed in use.get("fixed", {}).items():
        if not isinstance(arguments, dict) or key not in arguments or not equal(arguments[key], fixed):
            raise Refused("invalid", f"the blueprint fixes {key}, and the request changes it")
    if "at_most" in use:
        others = await value(
            db,
            "select count(*) from action where execution = $1 and operation = $2 and certainty <> 'failure' "
            "and disposition <> all($3) and ($4::bigint is null or position < $4)",
            execution["id"], name, list(CLOSED), position,
        )  # fmt: skip
        if others >= use["at_most"]:
            raise Refused("invalid", f"{name} has a limit of {use['at_most']} in one Execution")
    approver = consent.whose_yes(policy, execution, f"{name}@{version}", use.get("approver"))
    return contract, approver


async def _close(db: Db, execution: Row, action: uuid.UUID, disposition: str, reason: str) -> None:
    """Close an action that made no attempt, and tell the Execution."""
    await db.execute("update action set disposition = $2, reason = $3 where id = $1", action, disposition, reason)
    await record(db, execution["id"], f"action {disposition}", action=str(action), reason=reason)
    await add_event(
        db, execution, source="kernel", kind="action.closed", provenance="kernel",
        payload={"disposition": disposition, "reason": reason}, action=action,
    )  # fmt: skip


async def propose(db: Db, policy: Policy, execution: Row, activation: uuid.UUID, effect: Mapping) -> uuid.UUID:
    """Record one accepted Effect as an action. An Effect that cannot be admitted is refused by itself."""
    action, name, version = uuid.uuid4(), effect["operation"], effect["version"]
    approver, refusal, request_hash = None, None, ""
    try:
        contract, approver = await _examine(db, policy, execution, name, version, effect["arguments"])
        request_hash = fingerprint(consent.exact_request(execution, action, contract, effect["arguments"]))
    except Refused as error:
        refusal = error.message
    await db.execute(
        "insert into action (id, execution, activation, proposal_key, operation, version, arguments, "
        "request_hash, approver, disposition) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        action, execution["id"], activation, effect["key"], name, version, canonical(effect["arguments"]),
        request_hash, approver, "waiting for approval" if approver else "open",
    )  # fmt: skip
    await record(db, execution["id"], "action accepted", action=str(action), operation=f"{name}@{version}")
    if refusal is not None:
        await _close(db, execution, action, "refused", refusal)
    return action


async def withdraw(db: Db, execution: Row, action: Row) -> str:
    """Take back an action, for an Outcome of its own Execution. Says which decision came first."""
    if action["disposition"] in CLOSED:
        return "already closed"
    if action["certainty"] != "no attempt":
        return "too late"
    await _close(db, execution, action["id"], "withdrawn", "the agent took it back")
    return "withdrawn"


# ------------------------------------------------------------------------- admission


@dataclass(frozen=True)
class Send:
    """One recorded attempt. Only the worker that got this from `admit` may send it, once."""

    attempt: uuid.UUID
    action: uuid.UUID  # also the idempotency key at the service
    adapter: str
    account: str
    payload: str
    can_look_up: bool


async def take_admission_lock(db: Db) -> None:
    """Become the admitting worker. Waits until the last one's connection has ended."""
    await db.execute("select pg_advisory_lock($1, $2)", *ADMISSION_LOCK)


async def _holds_lock(db: Db) -> bool:
    return await value(
        db,
        "select exists (select 1 from pg_locks where locktype = 'advisory' and granted and objsubid = 2 "
        "and pid = pg_backend_pid() and classid = $1::int8::oid and objid = $2::int8::oid "
        "and database = (select oid from pg_database where datname = current_database()))",
        *ADMISSION_LOCK,
    )


# A first attempt, another one if no earlier one was ever started, or a retry that the service itself promises
# to treat as the same request. $4 is how much of that promise's time must be left for the retry to arrive.
# An action that is only simulated needs no adapter.
_DUE = (
    "select a.id, a.execution from action a join operation o on o.name = a.operation and o.version = a.version "
    "join execution e on e.id = a.execution "
    "left join lateral (select count(*) n, min(admitted_at) first, max(admitted_at) last, "
    "  bool_or(certainty = 'may have run') busy from action_attempt t where t.action = a.id) t on true "
    "where a.disposition = 'open' and not a.disputed and (a.certainty = 'no attempt' or ("
    "  a.certainty = 'unknown' and not t.busy "
    "  and now() < t.first + make_interval(secs => (o.contract::json ->> 'same_key_once_for')::int - $4::float8))) "
    "and (t.n = 0 or now() >= t.last + make_interval(secs => least($1 * 2 ^ (t.n - 1), $2))) "
    "and (e.preview and (o.contract::json ->> 'touches') is distinct from $5 "
    "  or (o.contract::json ->> 'adapter') || ':' || (o.contract::json ->> 'account') = any($3)) "
    "order by a.position limit 1"
)


async def admit(
    db: Db, policy: Policy, worker: uuid.UUID, adapters: Collection[str], retry_pause: float = 1.0, *, margin: float
) -> Send | str | None:
    """Admit one due action, on the connection that holds the admission lock.

    `adapters` are the ones this worker can use, as "adapter:account". Other actions stay open.
    `margin` is the longest a send may take to start and to be answered, in seconds. A service that treats
    repeats as one request does so only for a time, and no retry is admitted with less than this left of it.

    Returns what to send, "closed" or "held" if the action may not go, "simulated" if the Kernel answered it for a
    preview, or None if nothing is due.
    """
    async with db.transaction():
        if not await _holds_lock(db):
            raise Refused("not_allowed", "only the worker that holds the admission lock admits actions")
        due = await db.fetchrow(_DUE, retry_pause, MAX_RETRY_PAUSE, list(adapters), margin, consent.STAYS)
        if due is None:
            return None
        execution = await lock(db, due["execution"])
        assert execution is not None
        # Before we had the lock, something may have closed the action or changed what is known about it.
        action = await db.fetchrow(
            "select * from action where id = $1 and disposition = 'open' and not disputed "
            "and certainty in ('no attempt', 'unknown')",
            due["id"],
        )
        if action is None:
            return "closed"
        if execution["state"] == "CANCELLED":  # its cancellation already closed the action
            return "closed"
        arguments = json.loads(action["arguments"])
        try:
            contract, approver = await _examine(
                db, policy, execution, action["operation"], action["version"], arguments, action["position"]
            )
            request = consent.exact_request(execution, action["id"], contract, arguments)
            if fingerprint(request) != action["request_hash"]:
                raise Refused("conflict", "the request changed after it was accepted")
            decision = await consent.given(db, policy, execution, action, approver)
        except Refused as error:
            if action["certainty"] == "no attempt":
                await _close(db, execution, action["id"], "refused", error.message)
            else:
                await _stop(db, execution, action["id"], error.message)
            return "closed"
        if approver is not None and decision is None:  # policy now asks for a yes that it did not before
            await db.execute(
                "update action set disposition = 'waiting for approval', approver = $2 where id = $1",
                action["id"], approver,
            )  # fmt: skip
            return "held"
        attempt, simulated = uuid.uuid4(), consent.simulated(execution, contract)
        await db.execute(
            "insert into action_attempt (id, action, worker, adapter, account, payload, permitted_by) "
            "values ($1, $2, $3, $4, $5, $6, $7)",
            attempt, action["id"], worker, SIMULATED if simulated else contract["adapter"],
            contract["account"], action["arguments"],
            canonical({"policy": policy.name, "consent": str(decision) if decision else None}),
        )  # fmt: skip
        await db.execute(
            "update action set certainty = 'may have run' where id = $1 and certainty = 'no attempt'", action["id"]
        )
        await record(db, execution["id"], "attempt admitted", action=str(action["id"]), attempt=str(attempt))
        if simulated:  # the answer comes here and now, so there is nothing that anybody could send
            row = await db.fetchrow("select * from action_attempt where id = $1", attempt)
            assert row is not None
            evidence = Evidence("success", example(contract["output"]), "simulated in a preview, so nothing was sent")
            await _accept_evidence(
                db, execution, row, contract, key=SIMULATED, reporter="simulation", evidence=evidence
            )  # fmt: skip
            return SIMULATED
        return Send(
            attempt,
            action["id"],
            contract["adapter"],
            contract["account"],
            action["arguments"],
            contract["can_look_up"],
        )


async def _stop(db: Db, execution: Row, action: uuid.UUID, reason: str) -> None:
    """No further attempt at an action that already made one. What is known about it stays."""
    await db.execute("update action set disposition = 'stopped', reason = $2 where id = $1", action, reason)
    await record(db, execution["id"], "action stopped", action=str(action), reason=reason)


# ------------------------------------------------------------ settling and reconciling


@dataclass(frozen=True)
class Evidence:
    """What a trusted reporter established about one attempt. Silence is `unknown`, never `failure`.

    `not started` is the adapter's own knowledge: it never sent this attempt, and never will.
    """

    certainty: str  # success, failure, unknown or not started
    result: Any = None  # what the service answered: a success brings its result, a failure can bring its reason
    note: str | None = None  # for the people who look after the deployment. No agent gets it


NOT_STARTED = Evidence("not started", note="the time to start this send had passed, so nothing was sent")


def _learn(before: str, disputed: bool, report: str) -> tuple[str, bool]:
    """What is known about one attempt after one more report. The last report does not win.

    A service knows the key, not the attempt. So it can confirm the email for an attempt that never started,
    because another attempt sent it. That is no disagreement.
    """
    if report == "not started":
        return (before if before in ("success", "failure") else report), disputed
    if before == "not started":
        return (report if report == "success" else before), disputed
    if disputed or report == "unknown":
        return ("unknown" if before == "may have run" else before), disputed
    if before in ("may have run", "unknown", report):
        return report, False
    return "unknown", True


async def _accept_evidence(
    db: Db, execution: Row, attempt: Row, contract: Mapping, *, key: str, reporter: str, evidence: Evidence
) -> str:
    """Store one report, work out what is known now, and tell the Execution if that changed."""
    action = await db.fetchrow("select * from action where id = $1", attempt["action"])
    assert action is not None
    certainty, note = evidence.certainty, evidence.note
    if certainty not in _CERTAINTIES:
        raise Refused("invalid", f"{certainty} is not a certainty")
    content = canonical({"certainty": certainty, "result": evidence.result, "note": note, "reporter": reporter})
    mark = fingerprint(json.loads(content))
    old = await db.fetchrow("select fingerprint from evidence where attempt = $1 and key = $2", attempt["id"], key)
    if old is not None:
        if old["fingerprint"] != mark:
            raise Refused("conflict", "this report was already made with different content")
        return action["certainty"]
    if certainty == "failure" and not contract["proves_failure"]:
        certainty, note = "unknown", f"{note or ''} (this service cannot prove a failure)".strip()
    shape, valid = {"success": contract["output"], "failure": contract.get("reason")}.get(certainty), None
    if shape is not None and (certainty == "success" or evidence.result is not None):
        valid = misfit(shape, evidence.result) is None
    await db.execute(
        "insert into evidence (attempt, key, fingerprint, reporter, certainty, result, result_valid, note) "
        "values ($1, $2, $3, $4, $5, $6, $7, $8)",
        attempt["id"], key, mark, reporter, certainty, canonical(evidence.result), valid, note,
    )  # fmt: skip
    known, disputed = _learn(attempt["certainty"], action["disputed"], certainty)
    await db.execute("update action_attempt set certainty = $2 where id = $1", attempt["id"], known)
    others = await db.fetch("select certainty from action_attempt where action = $1", action["id"])
    every = {row["certainty"] for row in others} - {"not started"}
    if disputed:
        now = "unknown"
    elif "success" in every:
        now = "success"
    elif not every:  # nothing ran: it can go again under the same yes, unless somebody stopped it
        now = "no attempt" if action["disposition"] in ("open", "waiting for approval") else "failure"
    else:
        now = "failure" if every == {"failure"} else "unknown"
    # An attempt that waited for a yes is not needed any more once the result is known or disputed.
    await db.execute(
        "update action set certainty = $2, disputed = $3, disposition = case "
        "when disposition = 'waiting for approval' and $4 then 'open' else disposition end where id = $1",
        action["id"], now, disputed, disputed or now in ("success", "failure"),
    )  # fmt: skip
    await record(
        db, execution["id"], "evidence", action=str(action["id"]), attempt=str(attempt["id"]),
        reporter=reporter, certainty=certainty, known=now,
    )  # fmt: skip
    if now != "no attempt" and (now != action["certainty"] or disputed != action["disputed"]):
        payload = {"certainty": now, "disputed": disputed}
        if now == "success":
            payload |= {"result": evidence.result, "result_valid": valid}
        elif now == "failure" and valid:  # one that does not have the promised form stays in the evidence
            payload |= {"reason": evidence.result}
        await add_event(
            db, execution, source="kernel", kind="action.result", provenance=reporter, payload=payload,
            action=action["id"],
        )  # fmt: skip
    return now


async def _attempt(db: Db, attempt: uuid.UUID) -> tuple[Row, Row, dict]:
    """Lock the attempt's Execution, then read the attempt and its contract."""
    execution = await lock(
        db,
        await db.fetchval(
            "select a.execution from action a join action_attempt t on t.action = a.id where t.id = $1", attempt
        ),
    )
    row = await db.fetchrow("select * from action_attempt where id = $1", attempt)
    if execution is None or row is None:
        raise Refused("not_found", "no such action attempt")
    contract = await value(
        db,
        "select o.contract from operation o join action a on a.operation = o.name and a.version = o.version "
        "where a.id = $1",
        row["action"],
    )
    return execution, row, json.loads(contract)


async def settle(db: Db, attempt: uuid.UUID, *, key: str, adapter: str, account: str, evidence: Evidence) -> str:
    """Accept a trusted adapter's report. Also after the Execution ended. Returns what is known now."""
    async with db.transaction():
        execution, row, contract = await _attempt(db, attempt)
        if (row["adapter"], row["account"]) != (adapter, account):
            raise Refused("not_allowed", "this adapter did not make that attempt")
        return await _accept_evidence(
            db, execution, row, contract, key=key, reporter=f"adapter:{adapter}:{account}", evidence=evidence
        )


async def lose(db: Db, attempt: uuid.UUID) -> str:
    """No report will come: the worker that admitted this attempt is gone, and nobody could be asked."""
    async with db.transaction():
        execution, row, contract = await _attempt(db, attempt)
        if row["certainty"] != "may have run":
            return row["certainty"]
        evidence = Evidence("unknown", note="the answer was lost")
        return await _accept_evidence(db, execution, row, contract, key="lost", reporter="kernel", evidence=evidence)


async def uncertain(db: Db) -> list[Row]:
    """Attempts whose result is not known and still matters, for reconciliation. It asks, it never sends."""
    return await db.fetch(
        "select t.id, t.certainty, t.adapter, t.account, t.payload, t.action, "
        "(o.contract::json ->> 'can_look_up')::boolean can_look_up "
        "from action_attempt t join action a on a.id = t.action "
        "join operation o on o.name = a.operation and o.version = a.version "
        "where t.certainty in ('may have run', 'unknown') and a.certainty in ('may have run', 'unknown') "
        "and not a.disputed and (a.responsible = 'execution' or t.certainty = 'may have run') order by t.position"
    )


# What a person can report, and the certainty it stands for (effects.md, "What a person can report").
ANSWERS = {"it happened": "success", "the service rejected it": "failure", "nobody can tell": "unknown"}


async def resolve(
    db: Db, policy: Policy, caller: str, action_id: str, *, key: str, answer: str, looked_at: str, result: Any = None
) -> dict:  # fmt: skip
    """Record what a person found out about an unknown action. No answer sends anything.

    Not finding the action is "nobody can tell": it stays unknown, and the Execution stops answering for it.
    """
    check_key(key)
    if answer not in ANSWERS or not isinstance(looked_at, str) or not looked_at.strip():
        raise Refused("invalid", f"say one of {list(ANSWERS)}, and what you looked at")
    content = {"resolve": action_id, "answer": answer, "looked_at": looked_at, "result": accept(result)}
    async with db.transaction():
        found = await db.fetchval("select execution from action where id = $1", as_id(action_id))
        execution = consent.reach(policy, caller, await lock(db, found), "resolve")
        if (stored := await stored_answer(db, caller, action_id, key, content)) is not None:
            return stored
        action = await db.fetchrow("select * from action where id = $1", as_id(action_id))
        assert action is not None
        if action["certainty"] != "unknown" or action["responsible"] != "execution":
            raise Refused("ended", "this action's result is not an open question")
        if await db.fetchval(
            "select true from action_attempt where action = $1 and certainty = 'may have run' limit 1", action["id"]
        ):
            raise Refused("ended", "another attempt is under way, and its answer comes first; try again shortly")
        certainty, by = ANSWERS[answer], f"person:{caller}"
        if action["disputed"] and certainty != "unknown":
            raise Refused("ended", "trusted reports disagree about this action; only nobody can tell is left")
        attempts = await db.fetch(
            "select id from action_attempt where action = $1 and certainty = 'unknown' order by position desc",
            action["id"],
        )
        for row in attempts if certainty == "failure" else attempts[:1]:
            _, attempt, contract = await _attempt(db, row["id"])
            evidence = Evidence(certainty, result, looked_at)
            await _accept_evidence(db, execution, attempt, contract, key=f"{by}:{key}", reporter=by, evidence=evidence)
        if certainty == "unknown":
            await db.execute(
                "update action set responsible = 'abandoned', disposition = 'stopped', reason = $2 where id = $1",
                action["id"], f"{caller}: nobody can tell",
            )  # fmt: skip
            await record(db, execution["id"], "abandoned", action=action_id, by=caller, looked_at=looked_at)
        now = await db.fetchrow("select certainty, responsible from action where id = $1", action["id"])
        assert now is not None
        if now["certainty"] == "unknown":  # nothing new is known, and the Execution still hears of the answer
            kind = "action.abandoned" if certainty == "unknown" else "action.result"
            payload = {"certainty": "unknown", "disputed": action["disputed"]}
            await add_event(
                db, execution, source="kernel", kind=kind, provenance=by, payload=payload, action=action["id"]
            )
        reply = {"action_id": action_id, "certainty": now["certainty"], "responsible": now["responsible"]}
        await remember(db, caller, action_id, key, content, reply)
        return reply
