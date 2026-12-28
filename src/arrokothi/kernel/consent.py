"""Who may do what: powers, current policy and exact consent. The only place that decides it.

Rules: docs/architecture/rules/authority.md. The owner is still reading that page, so nothing
outside this file repeats a rule from it.
"""

from __future__ import annotations

import json
import uuid
from collections.abc import Collection, Mapping
from dataclasses import dataclass, field
from typing import Any

from ..errors import Refused
from .store import Db, Row, as_id, check_key, lock, record, remember, stored_answer, value
from .waits import add_event

POWERS = ("create", "input", "inspect", "cancel", "decide", "resolve", "set_aside")
VISITOR = "visitor"  # the approver that a blueprint names if the visitor of the conversation decides


@dataclass(frozen=True)
class Policy:
    """The deployment's current rules, as plain data. It is read again at every decision."""

    name: str
    powers: Mapping[str, Mapping[str, Collection[str]]]  # scope -> caller -> powers
    operations: Mapping[str, Collection[str]]  # scope -> the operations it may use now, "name@version"
    approvers: Mapping[str, str] = field(default_factory=dict)  # "name@version" -> whose yes policy requires


# ------------------------------------------------------------------ who is asking


def visitor_of(execution: str) -> str:
    """The caller who holds the visitor token of this Execution. To every other Execution it is nobody."""
    return f"{VISITOR}:{execution}"


def role(caller: str) -> str:
    """The name under which the policy knows a caller. A website's key and a visitor say after it which one they are."""
    return caller.partition(":")[0]


def check_scope(policy: Policy, caller: str, scope: str, power: str) -> None:
    if power not in policy.powers.get(scope, {}).get(role(caller), ()):
        raise Refused("not_allowed", f"{caller} may not {power} here")


def everywhere(policy: Policy, caller: str, power: str) -> list[str]:
    """The scopes in which this caller may do this to every Execution. For a visitor there is none."""
    if role(caller) == VISITOR:
        return []
    return [scope for scope, powers in policy.powers.items() if power in powers.get(caller, ())]


def approvers(policy: Policy, scope: str) -> list[str]:
    """Whom a blueprint may name to say yes in this scope."""
    return sorted(caller for caller, powers in policy.powers.get(scope, {}).items() if "decide" in powers)


def reach(policy: Policy, caller: str, execution: Row | None, power: str) -> Row:
    """The Execution, if this caller may do this to it. A hidden one looks like one that does not exist."""
    if execution is None or not policy.powers.get(execution["scope"], {}).get(role(caller)):
        raise Refused("not_found", "no such Execution")
    if role(caller) == VISITOR and caller != visitor_of(str(execution["id"])):
        raise Refused("not_found", "no such Execution")
    check_scope(policy, caller, execution["scope"], power)
    return execution


# ------------------------------------------------------------ one concrete request

# What carrying out an operation touches. Its contract says so, and nobody but its developer can check that
# (docs/architecture/rules/effects.md#what-an-operation-touches). It loosens no check in this module.
ACTS, READS, STAYS = KINDS = ("acts outside", "reads outside", "stays inside")


def kind(contract: Mapping[str, Any] | Row) -> str:
    return contract.get("touches", ACTS)


def simulated(execution: Mapping[str, Any] | Row, contract: Mapping[str, Any] | Row) -> bool:
    """Whether the Kernel answers an action itself. A preview really carries out only what stays inside."""
    return execution["preview"] and kind(contract) != STAYS


def whose_yes(policy: Policy, execution: Mapping[str, Any] | Row, operation: str, wanted: str | None) -> str | None:
    """Check one operation against current policy. Returns whose yes it needs, or None.

    `wanted` is the approver the blueprint names. Policy can ask for more, never for less. In a preview, whoever runs
    it says yes in that person's place, because nothing is sent.
    """
    if operation not in policy.operations.get(execution["scope"], ()):
        raise Refused("not_allowed", f"current policy does not allow {operation}")
    required = policy.approvers.get(operation)
    if required and wanted and required != wanted:
        raise Refused("not_allowed", f"{operation} needs a yes from two people, which is not supported")
    approver = required or wanted
    return role(execution["principal"]) if approver and execution["preview"] else approver


def used(program: str, operation: str, version: str) -> dict[str, Any] | None:
    """What a Definition says about one operation it declares."""
    uses = json.loads(program)["operations"]
    return next((use for use in uses if (use["name"], use["version"]) == (operation, version)), None)


def whose_turn(policy: Policy, execution: Mapping[str, Any] | Row, program: str, action: Row) -> str | None:
    """Who decides this action now. While it waits, that follows current policy, which may have changed."""
    if action["disposition"] == "waiting for approval":
        use = used(program, action["operation"], action["version"]) or {}
        try:
            now = whose_yes(policy, execution, f"{action['operation']}@{action['version']}", use.get("approver"))
        except Refused:
            now = None  # admission will say why it may not go
        return now or action["approver"]
    return action["approver"]


def exact_request(
    execution: Mapping[str, Any] | Row, action: uuid.UUID, contract: Mapping[str, Any], arguments: Any
) -> dict:
    """Everything a yes binds to, and everything the approver is shown. A yes to a simulated action says so, too."""
    return ({"simulated": True} if simulated(execution, contract) else {}) | {
        "execution_id": str(execution["id"]),
        "principal": execution["principal"],
        "action_id": str(action),
        "operation": contract["name"],
        "version": contract["version"],
        "account": contract["account"],
        "arguments": arguments,
    }


def _power(execution: Mapping[str, Any] | Row | None, who: str) -> str:
    """What it takes to decide here. Whoever runs a preview decides in everybody's place, and needs no more than the
    power to begin one."""
    runs_it = execution is not None and execution["preview"] and who == role(execution["principal"])
    return "create" if runs_it else "decide"


async def given(db: Db, policy: Policy, execution: Row, action: Row, approver: str | None) -> uuid.UUID | None:
    """The yes that covers this action now, or None if it needs none or has none yet."""
    row = await db.fetchrow("select * from consent where action = $1", action["id"])
    if row is None:
        return None
    covers = row["approved"] and row["request_hash"] == action["request_hash"]
    powers = policy.powers.get(execution["scope"], {}).get(row["approver"], ())
    still = _power(execution, row["approver"]) in powers
    if approver is not None and not (covers and still and row["approver"] == approver):
        raise Refused("not_allowed", "the yes that was given no longer satisfies current policy")
    return row["id"]


def shown(action: Row, program: str, contract: str, execution: Mapping[str, Any] | Row) -> dict:
    """What an approver is shown of an action that waits."""
    use = used(program, action["operation"], action["version"]) or {}
    return {
        "request": exact_request(execution, action["id"], json.loads(contract), json.loads(action["arguments"])),
        "request_hash": action["request_hash"],
        "fixed_arguments": sorted(use.get("fixed", {})),
        "asked_at": action["created_at"].isoformat(),
    }


async def waiting(db: Db, policy: Policy, caller: str) -> list[dict]:
    """The actions that wait for this caller's decision, each with its exact request. Not for a visitor's token.

    Those of a preview are left out. Whoever runs it decides them there.
    """
    rows = await db.fetch(
        "select a.*, e.scope, e.principal, e.preview, o.contract, d.content from action a "
        "join execution e on e.id = a.execution join definition d on d.id = e.definition "
        "join operation o on o.name = a.operation and o.version = a.version "
        "where a.disposition = 'waiting for approval' and e.scope = any($1) and not e.preview order by a.position",
        everywhere(policy, caller, "decide"),
    )
    return [
        shown(row, row["content"], row["contract"], {**row, "id": row["execution"]})
        for row in rows
        if whose_turn(policy, row, row["content"], row) == caller
    ]


async def decide(
    db: Db, policy: Policy, caller: str, action_id: str, *, key: str, request_hash: str, approve: bool
) -> dict:
    """Record an approver's yes or no to one exact request."""
    check_key(key)
    content = {"decide": action_id, "request_hash": request_hash, "approve": approve}
    async with db.transaction():
        found = await db.fetchval("select execution from action where id = $1", as_id(action_id))
        row = await lock(db, found)
        execution = reach(policy, caller, row, _power(row, role(caller)))
        if (answer := await stored_answer(db, caller, action_id, key, content)) is not None:
            return answer
        action = await db.fetchrow("select * from action where id = $1", as_id(action_id))
        assert action is not None
        if action["approver"] is None and action["disposition"] == "refused":  # nobody was ever asked
            raise Refused("ended", f"this action was refused: {action['reason']}")
        program = await value(db, "select content from definition where id = $1", execution["definition"])
        approver = role(caller)  # a visitor: of this Execution, or `reach` would have refused
        if whose_turn(policy, execution, program, action) != approver:
            raise Refused("not_allowed", "this action is not yours to decide")
        first = await db.fetchrow("select * from consent where action = $1", action["id"])
        if first is None:
            if action["disposition"] != "waiting for approval":
                why = action["reason"] or f"what is known about it is {action['certainty']}"
                raise Refused("ended", f"this action no longer waits for a decision: {why}")
            if request_hash != action["request_hash"]:
                raise Refused("conflict", "this is not the exact request that waits for a decision")
            decision = uuid.uuid4()
            await db.execute(
                "insert into consent (id, action, approver, approved, request_hash, policy) "
                "values ($1, $2, $3, $4, $5, $6)",
                decision, action["id"], approver, approve, request_hash, policy.name,
            )  # fmt: skip
            await record(db, execution["id"], "decided", action=action_id, approver=approver, approved=approve)
            tried, no = action["certainty"] != "no attempt", f"{approver} said no"
            disposition = "open" if approve else "stopped" if tried else "denied"
            await db.execute(
                "update action set disposition = $2, reason = $3, approver = $4 where id = $1",
                action["id"], disposition, None if approve else no, approver,
            )  # fmt: skip
            if not approve:  # a no to another attempt says nothing about the first one, which may have run
                payload = (
                    {"certainty": action["certainty"], "disputed": action["disputed"], "note": f"{no} to trying again"}
                    if tried
                    else {"disposition": disposition, "reason": no}
                )
                await add_event(
                    db, execution, source="kernel", kind="action.result" if tried else "action.closed",
                    provenance="consent", payload=payload, action=action["id"],
                )  # fmt: skip
            answer = {"action_id": action_id, "approved": approve, "decision_id": str(decision)}
        else:  # the first decision is final
            answer = {"action_id": action_id, "approved": first["approved"], "decision_id": str(first["id"])}
        await remember(db, caller, action_id, key, content, answer)
        return answer
