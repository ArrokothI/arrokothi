"""Who may say yes, and to what (docs/architecture/rules/authority.md)."""

from __future__ import annotations

import dataclasses

from bench import CONTRACT, Bench, case, refused

from arrokothi.kernel import consent, effects, inspection
from arrokothi.kernel.effects import Send, canonical

DONE = {"step": "complete", "result": "done"}


def name(activation, key="email-1"):
    return {"activation_id": activation.activation_id, "key": key}


def on(*names):
    return {"step": "await", "wait": {"effects": list(names)}}


@case
async def test_revoked_approver_power_blocks_admission(b: Bench):
    """A yes stops counting when its approver loses the power to decide, before admission."""
    made, _, [action] = await b.propose()
    await b.yes(action)
    # Revoke business-owner's "decide" power before admission.
    b.policy = dataclasses.replace(
        b.policy,
        powers={"leads": {"website": ("create", "input"), "business-owner": ("inspect",)}},
    )
    admitted = await b.admit()
    assert not isinstance(admitted, Send), "email was admitted despite approver losing 'decide' power"
    record = await b.record(made)
    assert record["actions"][0]["attempts"] == []


@case
async def test_denying_retry_does_not_allow_completion_while_unknown(b: Bench):
    """A no to another attempt closes that attempt only. The first one may have run and is still owed."""
    version = b.operation["version"]
    await b.db.execute("update operation set contract = $1", canonical({**b.operation, "same_key_once_for": 60}))
    await effects.declare_definition(
        b.db,
        "trusting@1",
        {"runtime_contract": CONTRACT, "operations": [{"name": "send_email", "version": version}]},
    )
    b.definition = "trusting@1"

    made, first, [action] = await b.propose()
    send = await b.admit()
    assert isinstance(send, Send)
    await effects.lose(b.db, send.attempt)
    # Runtime acknowledges the unknown observation and keeps waiting on the action.
    await b.answer(on(name(first)))

    # Policy tightens to require approval for the retry.
    b.policy = dataclasses.replace(b.policy, approvers={f"send_email@{version}": "business-owner"})
    assert await b.admit() == "held"

    # Approver says no to the retry. Attempt 1's certainty is still 'unknown' and still owned by the Execution.
    await b.yes(action, False)
    record = await b.record(made)
    assert record["actions"][0]["certainty"] == "unknown"
    assert record["actions"][0]["responsible"] == "execution"

    # It hears that nothing new is known, never that the email was not sent.
    assert record["actions"][0]["disposition"] == "stopped"
    assert record["events"][-1]["kind"] == "action.result" and record["events"][-1]["payload"]["certainty"] == "unknown"

    # If the Execution was woken, it must still be refused completion until settled or abandoned.
    if record["state"] == "WAITING":
        await b.say(b.db, made, "wake", "done?")
    async with refused("invalid"):
        await b.answer(DONE)
    assert (await b.record(made))["state"] != "COMPLETED"


@case
async def test_policy_approver_change_updates_who_can_decide(b: Bench):
    """While an action waits, current policy says who is asked."""
    version = b.operation["version"]
    await effects.declare_definition(
        b.db,
        "trusting@1",
        {"runtime_contract": CONTRACT, "operations": [{"name": "send_email", "version": version}]},
    )
    b.definition = "trusting@1"
    powers = {
        "leads": {
            "website": ("create", "input"),
            "alice": ("decide", "inspect"),
            "bob": ("decide", "inspect"),
        }
    }
    p1 = dataclasses.replace(b.policy, name="p1", powers=powers, approvers={f"send_email@{version}": "alice"})
    p2 = dataclasses.replace(b.policy, name="p2", powers=powers, approvers={f"send_email@{version}": "bob"})

    b.policy = p1
    made, _, [action] = await b.propose()
    assert len(await consent.waiting(b.db, p1, "alice")) == 1

    # Policy switches approver from alice to bob while the action is waiting for approval.
    b.policy = p2
    assert await consent.waiting(b.db, p2, "alice") == [], "old approver still sees action after policy change"
    bob_inbox = await consent.waiting(b.db, p2, "bob")
    assert len(bob_inbox) == 1, "new approver cannot see pending action after policy change"
    assert (await inspection.inspect(b.db, p2, "bob", made))["actions"][0]["approver"] == "bob"

    await consent.decide(
        b.db, p2, "bob", action, key="bob-yes", request_hash=bob_inbox[0]["request_hash"], approve=True
    )
    assert isinstance(await b.admit(), Send)
