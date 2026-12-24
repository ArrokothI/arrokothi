"""What was decided first (docs/architecture/rules/effects.md)."""

from __future__ import annotations

import asyncio
import dataclasses
import uuid

from bench import CONTRACT, Bench, case, refused

from arrokothi.errors import Refused
from arrokothi.kernel import consent, effects, exchange
from arrokothi.kernel.effects import Evidence, Send, canonical
from arrokothi.kernel.store import connect, lock


@case
async def test_admit_does_not_retry_action_disputed_before_lock(b: Bench):
    """Reports that disagree stop a retry, even when they arrive while admission waits for the lock."""
    await b.db.execute("update operation set contract = $1", canonical({**b.operation, "same_key_once_for": 60}))
    made, _, [action] = await b.propose()
    await b.yes(action)

    # Attempt 1 -> unknown; Attempt 2 -> failure (action stays open & unknown, not disputed).
    first = await b.admit()
    assert isinstance(first, Send)
    await b.settle(first.attempt, "unknown")
    second = await b.admit()
    assert isinstance(second, Send)
    await b.settle(second.attempt, "failure")
    # Release admission lock held by b.db by reconnecting a dedicated admitting connection.
    await b.db.close()
    b.db = await connect(b.dsn)

    c_settle = await connect(b.dsn)
    c_admit = await connect(b.dsn)
    try:
        await effects.take_admission_lock(c_admit)
        admit_pid = await c_admit.fetchval("select pg_backend_pid()")

        async with c_settle.transaction():
            # Hold the execution row lock so c_admit executes _DUE first, then blocks on lock(execution).
            await lock(c_settle, uuid.UUID(made))
            admit_task = asyncio.create_task(
                effects.admit(c_admit, b.policy, b.worker().id, ["email:leads-mailbox"], 0, margin=0)
            )
            async with asyncio.timeout(5):
                while True:
                    waiting = await b.db.fetchval(
                        "select wait_event_type = 'Lock' from pg_stat_activity where pid = $1", admit_pid
                    )
                    if waiting:
                        break
                    await asyncio.sleep(0.01)

            # Now commit contradictory evidence on Attempt 2 ('success' vs prior 'failure') -> action.disputed = True.
            known = await effects.settle(
                c_settle,
                second.attempt,
                key="contradiction",
                adapter="email",
                account="leads-mailbox",
                evidence=Evidence("success", {"message_id": "m-2"}),
            )
            assert known == "unknown"

        # c_settle committed with action.disputed = True; c_admit now acquires the lock.
        result = await admit_task
        record = await b.record(made)
        assert record["actions"][0]["disputed"] is True
        assert not isinstance(result, Send), "admit returned Send for an action already marked disputed"
        assert len(record["actions"][0]["attempts"]) == 2
    finally:
        await c_settle.close()
        await c_admit.close()


@case
async def test_settled_action_is_no_longer_waiting_for_decision(b: Bench):
    """An email that is known to be sent does not wait for a yes any more."""
    version = b.operation["version"]
    await b.db.execute("update operation set contract = $1", canonical({**b.operation, "same_key_once_for": 60}))
    await effects.declare_definition(
        b.db,
        "trusting@1",
        {"runtime_contract": CONTRACT, "operations": [{"name": "send_email", "version": version}]},
    )
    b.definition = "trusting@1"

    made, _, [action] = await b.propose()
    send = await b.admit()
    assert isinstance(send, Send)
    await effects.lose(b.db, send.attempt)

    # Policy now requires approval before retry; admit moves action back to 'waiting for approval'.
    b.policy = dataclasses.replace(b.policy, approvers={f"send_email@{version}": "business-owner"})
    assert await b.admit() == "held"
    [shown] = await b.inbox(b.db)

    # Late evidence settles Attempt 1 as 'success' before the approver decides.
    assert await b.settle(send.attempt, "success") == "success"

    # The already-sent email must no longer wait for approval, and a late 'no' must be refused.
    assert await b.inbox(b.db) == [], "already-succeeded action still appears in approval inbox"
    async with refused("ended"):
        await consent.decide(
            b.db, b.policy, "business-owner", action, key="late-no", request_hash=shown["request_hash"], approve=False
        )
    record = await b.record(made)
    assert record["actions"][0]["disposition"] != "denied"
    assert not any(e["kind"] == "action.closed" for e in record["events"])


@case
async def test_resolve_while_retry_in_flight_does_not_drop_report(b: Bench):
    """A person's report is recorded or refused, never dropped."""
    await b.db.execute("update operation set contract = $1", canonical({**b.operation, "same_key_once_for": 60}))
    made, _, [action] = await b.propose()
    await b.yes(action)

    first = await b.admit()
    assert isinstance(first, Send)
    await b.settle(first.attempt, "unknown")
    second = await b.admit()
    assert isinstance(second, Send)
    # Late failure on attempt 1 leaves attempt 1 = 'failure', attempt 2 = 'may have run', action = 'unknown'.
    assert await b.settle(first.attempt, "failure", key="late-fail") == "unknown"

    try:
        reply = await effects.resolve(
            b.db,
            b.policy,
            "business-owner",
            action,
            key="r1",
            answer="it happened",
            looked_at="provider sent box",
            result={"message_id": "m-2"},
        )
    except Refused as error:
        assert error.code == "ended"
        return

    # If accepted, it must record the person's evidence and update certainty to 'success'.
    assert reply["certainty"] == "success", f"resolve('it happened') silently returned {reply}"
    record = await b.record(made)
    assert any(e["reporter"] == "person:business-owner" for e in record["actions"][0]["evidence"])


@case
async def test_cancelled_activation_checks_coordinates_before_recording_refusal(b: Bench):
    """Only the Outcome that lost to a cancellation is kept as that."""
    e1 = (await b.new(b.db, "k1", "first"))["execution_id"]
    a1, _ = await b.activation()
    e2 = (await b.new(b.db, "k2", "second"))["execution_id"]
    await b.cancel(b.db, e1, "c1")

    mismatched = {
        "execution_id": e2,
        "activation_id": a1.activation_id,
        "base_progress_revision": 99,
        "progress": {"seen": 1},
        "next": {"step": "continue"},
    }
    async with refused("stale"):
        await exchange.accept_outcome(b.db, b.policy, mismatched, "not-a-valid-token")

    refused_rows = await b.db.fetchval(
        "select count(*) from refused_outcome where activation = $1", uuid.UUID(a1.activation_id)
    )
    assert refused_rows == 0, "mismatched outcome polluted E1's refused_outcome table"
    record = await b.record(e1)
    assert not any(h["what"] == "outcome refused" for h in record["history"])
