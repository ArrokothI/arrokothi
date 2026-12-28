"""One exchange: hand over an Activation, accept one Outcome (docs/architecture/rules/exchange.md)."""

from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

from ..errors import Refused
from ..values import MAX_PROGRESS_BYTES, Value, accept, canonical, fingerprint
from . import effects, lifecycle, waits
from .consent import Policy, kind
from .store import Db, Row, as_id, lock, record, value

MAX_PARTS = 32  # Emissions, Effects or withdrawals in one Outcome


@dataclass(frozen=True)
class Activation:
    """One fixed question to the Runtime. The attempt token travels beside it, never inside."""

    execution_id: str
    activation_id: str
    base_progress_revision: int
    runtime_contract: str
    definition: str
    program: dict[str, Any]  # the Definition's content
    progress: Value
    events: tuple[dict[str, Any], ...]
    inputs: dict[str, Any] = field(default_factory=dict)  # the input schema of each declared operation, by name@version
    touches: dict[str, str] = field(default_factory=dict)  # and what each of them touches: one of `consent.KINDS`


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8", "replace")).hexdigest()


async def new_attempt(db: Db, activation: uuid.UUID, reason: str) -> str:
    """Give the right to answer to a new Runtime attempt. Its token exists only in the reply."""
    token = secrets.token_urlsafe(32)
    await db.execute(
        "insert into runtime_attempt (activation, number, token_hash, reason) "
        "select $1, count(*) + 1, $2, $3 from runtime_attempt where activation = $1",
        activation, _hash(token), reason,
    )  # fmt: skip
    return token


async def hand_over(db: Db, execution: Row, activation: Row) -> Activation:
    rows = await db.fetch(
        "select e.*, a.activation, a.proposal_key from event e left join action a on a.id = e.action "
        "where e.position = any($1) order by e.position",
        activation["batch"],
    )
    events = tuple(
        {
            "id": row["position"],
            "source": row["source"],
            "kind": row["kind"],
            "payload": json.loads(row["payload"]),
            "effect": {"activation_id": str(row["activation"]), "key": row["proposal_key"]} if row["action"] else None,
        }
        for row in rows
    )
    program = json.loads(await value(db, "select content from definition where id = $1", execution["definition"]))
    inputs, touches = {}, {}
    for contract in await effects.contracts(db, [f"{use['name']}@{use['version']}" for use in program["operations"]]):
        name = f"{contract['name']}@{contract['version']}"
        inputs[name], touches[name] = contract["input"], kind(contract)
    progress = execution["progress"]
    return Activation(
        execution_id=str(execution["id"]),
        activation_id=str(activation["id"]),
        base_progress_revision=activation["base_revision"],
        runtime_contract=execution["runtime_contract"],
        definition=execution["definition"],
        program=program,
        progress=None if progress is None else json.loads(progress),
        events=events,
        inputs=inputs,
        touches=touches,
    )


async def dispatch(db: Db, contracts: Sequence[str]) -> tuple[Activation, str] | None:
    """Record the next Activation of one READY Execution, and return it with its token. None if none is ready."""
    async with db.transaction():
        execution = await db.fetchrow(
            "select * from execution where state = 'READY' and runtime_contract = any($1) "
            "order by changed_at limit 1 for update skip locked",
            list(contracts),
        )
        if execution is None:
            return None
        batch = await waits.select_batch(db, execution)
        activation = await db.fetchrow(
            "insert into activation (id, execution, base_revision, batch, state) values ($1, $2, $3, $4, 'open') "
            "returning *",
            uuid.uuid4(), execution["id"], execution["progress_revision"], batch,
        )  # fmt: skip
        assert activation is not None
        token = await new_attempt(db, activation["id"], "dispatch")
        await db.execute(
            "update execution set state = 'RUNNING', wait = null, changed_at = now() where id = $1", execution["id"]
        )
        await record(db, execution["id"], "dispatched", activation=str(activation["id"]), events=batch)
        return await hand_over(db, execution, activation), token


# ------------------------------------------------------------------- accepting an Outcome


def _fields(value: Any, required: set[str], optional: set[str], what: str) -> dict:
    if not isinstance(value, dict) or not required <= set(value) <= required | optional:
        raise Refused("invalid", f"{what} has the fields {sorted(required | optional)}")
    return value


def _parts(outcome: dict, name: str, fields: set[str]) -> list[dict]:
    parts = outcome.get(name, [])
    if not isinstance(parts, list) or len(parts) > MAX_PARTS:
        raise Refused("invalid", f"{name} is a list of at most {MAX_PARTS}")
    texts = fields - {"payload", "arguments"}
    for part in parts:
        _fields(part, fields, set(), f"each of {name}")
        if not all(isinstance(part[f], str) and 0 < len(part[f]) <= 200 for f in texts):
            raise Refused("invalid", f"{name}: {sorted(texts)} are texts of 1 to 200 characters")
        for f in fields - texts:
            accept(part[f])
    keys = [canonical({f: part[f] for f in {"activation_id", "key"} & fields}) for part in parts]
    if len(set(keys)) != len(keys):
        raise Refused("invalid", f"{name} uses the same key twice")
    return parts


def _check_content(outcome: Any) -> dict:
    """The Outcome's own form. What it refers to is checked while it is applied."""
    _fields(
        outcome,
        {"execution_id", "activation_id", "base_progress_revision", "progress", "next"},
        {"emissions", "effects", "withdrawals"},
        "an Outcome",
    )
    accept(outcome["progress"], MAX_PROGRESS_BYTES)
    step = outcome["next"].get("step") if isinstance(outcome["next"], dict) else None
    parts = {
        "emissions": _parts(outcome, "emissions", {"key", "kind", "payload"}),
        "effects": _parts(outcome, "effects", {"key", "operation", "version", "arguments"}),
        "withdrawals": _parts(outcome, "withdrawals", {"activation_id", "key"}),
    }
    if step == "continue":
        _fields(outcome["next"], {"step"}, set(), "continue")
    elif step == "await":
        wait = _fields(outcome["next"], {"step", "wait"}, set(), "await")["wait"]
        _fields(wait, set(), {"inputs", "effects"}, "a wait")
        inputs, named = wait.get("inputs", []), wait.get("effects", [])
        if not isinstance(inputs, list) or not all(isinstance(kind, str) and kind for kind in inputs):
            raise Refused("invalid", "a wait's inputs are kinds of input")
        if not isinstance(named, list) or not inputs and not named:
            raise Refused("invalid", "a wait names at least one kind of input or one Effect")
        for name in named:
            _fields(name, {"key"}, {"activation_id"}, "an Effect in a wait")
    elif step == "complete":
        accept(_fields(outcome["next"], {"step", "result"}, set(), "complete")["result"])
        if parts["effects"]:
            raise Refused("invalid", "an Outcome that completes proposes no new Effect")
    elif step == "fail":
        accept(_fields(outcome["next"], {"step", "error"}, set(), "fail")["error"])
    else:
        raise Refused("invalid", "next is continue, await, complete or fail")
    return parts


async def _named(db: Db, execution: uuid.UUID, name: dict) -> Row:
    """An action this Execution proposed in an earlier Outcome."""
    row = await db.fetchrow(
        "select * from action where execution = $1 and activation = $2 and proposal_key = $3",
        execution, as_id(name["activation_id"]), name["key"],
    )  # fmt: skip
    if row is None:
        raise Refused("invalid", f"no Effect {name['key']} of an earlier Outcome")
    return row


async def _apply(db: Db, policy: Policy, execution: Row, activation: Row, outcome: dict) -> dict:
    """Everything an Outcome says, or nothing. The caller holds the lock and a savepoint."""
    parts = _check_content(outcome)
    here, this = execution["id"], activation["id"]
    revision = execution["progress_revision"] + 1
    await waits.acknowledge(db, activation["batch"])
    await db.execute(
        "update execution set progress = $2, progress_revision = $3, held = null, changed_at = now() where id = $1",
        here, canonical(outcome["progress"]), revision,
    )  # fmt: skip
    for emission in parts["emissions"]:
        await db.execute(
            "insert into emission (execution, activation, key, kind, payload) values ($1, $2, $3, $4, $5)",
            here, this, emission["key"], emission["kind"], canonical(emission["payload"]),
        )  # fmt: skip
    named = [await _named(db, here, withdrawal) for withdrawal in parts["withdrawals"]]
    withdrawn = [
        {"activation_id": w["activation_id"], "key": w["key"], "answer": await effects.withdraw(db, execution, action)}
        for w, action in zip(parts["withdrawals"], named, strict=True)
    ]
    created = {e["key"]: await effects.propose(db, policy, execution, this, e) for e in parts["effects"]}

    step = outcome["next"]["step"]
    if step == "continue":
        state = "READY"
        await db.execute("update execution set state = 'READY', wait = null where id = $1", here)
    elif step == "await":
        wait = outcome["next"]["wait"]
        actions = []
        for name in wait.get("effects", []):
            if "activation_id" in name:
                actions.append((await _named(db, here, name))["id"])
            elif name["key"] in created:
                actions.append(created[name["key"]])
            else:
                raise Refused("invalid", f"no Effect {name['key']} in this Outcome")
        state = await waits.register(db, here, this, wait.get("inputs", []), actions)
    elif step == "complete":
        state = "COMPLETED"
        await lifecycle.complete(db, here, outcome["next"]["result"])
    else:
        state = "FAILED"
        await lifecycle.fail(db, here, outcome["next"]["error"])
    answer = {
        "progress_revision": revision,
        "state": state,
        "effects": {key: str(action) for key, action in created.items()},
        "withdrawals": withdrawn,
    }
    await db.execute(
        "update activation set state = 'answered', fingerprint = $2, answer = $3 where id = $1",
        this, fingerprint(outcome), canonical(answer),
    )  # fmt: skip
    await record(db, here, "outcome accepted", activation=str(this), revision=revision, next=step, state=state)
    return answer


async def _judge(db: Db, policy: Policy, execution: Row, activation: Row | None, outcome: Any, token: str) -> dict:
    """The checks before the content, in their order: the exchange, then the token."""
    given = outcome if isinstance(outcome, dict) else {}
    lost = activation is not None and activation["state"] == "cancelled"
    current = activation if lost else await db.fetchrow(
        "select * from activation where execution = $1 and state = 'open'", execution["id"]
    )  # fmt: skip
    base = given.get("base_progress_revision")
    if (
        current is None
        or as_id(given.get("execution_id")) not in (None, execution["id"])
        or as_id(given.get("activation_id")) not in (None, current["id"])
        or (type(base) is int and base != current["base_revision"])
    ):
        raise Refused("stale", "this exchange is over")
    if lost:
        raise Refused("cancelled", "cancellation accepted before Outcome acceptance")
    hashes = await db.fetch(
        "select token_hash from runtime_attempt where activation = $1 order by number desc", current["id"]
    )
    mark = _hash(token) if isinstance(token, str) else ""
    if mark != hashes[0]["token_hash"]:
        if any(mark == row["token_hash"] for row in hashes):
            raise Refused("stale", "this Runtime attempt was replaced")
        raise Refused("token", "no valid token for this exchange")
    if as_id(given.get("activation_id")) is None or as_id(given.get("execution_id")) is None or type(base) is not int:
        raise Refused("invalid", "an Outcome names its Execution, its Activation and its base revision")
    return await _apply(db, policy, execution, current, given)


async def accept_outcome(db: Db, policy: Policy, outcome: Any, token: str) -> dict:
    """Accept the one answer to an Activation, or refuse all of it. An exact repeat gets the same reply.

    For the Driver inside the worker's own process. A Driver elsewhere has to be authenticated first.
    """
    given = outcome if isinstance(outcome, dict) else {}
    try:
        mark = fingerprint(outcome)
    except Refused:
        mark = None  # cannot repeat anything, and is refused for its content if it gets that far
    async with db.transaction():
        named = await db.fetchrow("select * from activation where id = $1", as_id(given.get("activation_id")))
        execution = await lock(db, named["execution"] if named else as_id(given.get("execution_id")))
        if execution is None:
            raise Refused("stale", "this exchange is over")
        if named:
            named = await db.fetchrow("select * from activation where id = $1", named["id"])
            assert named is not None
            if named["state"] == "answered":
                if named["fingerprint"] == mark:
                    return json.loads(named["answer"])
                raise Refused("conflict", "this Activation already has a different answer")
        try:
            async with db.transaction():
                return await _judge(db, policy, execution, named, outcome, token)
        except Refused as error:
            refusal = error
        if refusal.code in ("cancelled", "invalid") and named:
            await _keep_refusal(db, execution, named, outcome, token, mark, refusal)
    raise refusal


async def _keep_refusal(
    db: Db, execution: Row, activation: Row, outcome: Any, token: str, mark: str | None, refusal: Refused
) -> None:
    new = True
    number = await db.fetchval(
        "select number from runtime_attempt where activation = $1 and token_hash = $2",
        activation["id"], _hash(token) if isinstance(token, str) else "",
    )  # fmt: skip
    if number is None:  # not from any attempt at this Activation
        return
    if mark is not None:  # otherwise it holds something that is not a JSON value, and cannot be kept
        new = await db.fetchval(
            "insert into refused_outcome (activation, fingerprint, code, reason, runtime_attempt, content) "
            "values ($1, $2, $3, $4, $5, $6) on conflict do nothing returning true",
            activation["id"], mark, refusal.code, refusal.message, number, canonical(outcome),
        )  # fmt: skip
    if new:
        await record(
            db, execution["id"], "outcome refused", activation=str(activation["id"]), code=refusal.code,
            reason=refusal.message,
        )  # fmt: skip
