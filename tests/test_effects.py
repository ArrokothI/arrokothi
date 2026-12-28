"""docs/architecture/rules/effects.md, authority.md and lifecycle.md"""

import asyncio
import dataclasses
from typing import Any

from bench import CONTRACT, Bench, case, refused

from arrokothi.kernel import consent, effects, inspection
from arrokothi.kernel.effects import Send
from arrokothi.kernel.store import connect

DONE = {"step": "complete", "result": "done"}


def name(activation, key="email-1"):
    return {"activation_id": activation.activation_id, "key": key}


def on(*names):
    return {"step": "await", "wait": {"effects": list(names)}}


@case
async def test_the_whole_way(b: Bench):
    made, _, [action] = await b.propose()
    [shown] = await b.inbox(b.db)
    assert shown["request"]["arguments"]["body"] == "Zoë, 555-0100" and shown["fixed_arguments"] == ["to"]
    assert await b.admit() is None  # nothing leaves without a yes
    await b.yes(action)
    assert (await b.record(made))["state"] == "WAITING"  # a yes ends no wait
    send = await b.admit()
    assert isinstance(send, Send) and str(send.action) == action
    assert await b.admit() is None
    assert await b.settle(send.attempt, "success") == "success"
    activation, _ = await b.answer(DONE)
    assert activation.events[0]["payload"]["result"] == {"message_id": "m-1"}
    record = await b.record(made)
    assert record["state"] == "COMPLETED" and record["actions"][0]["consent"]["approver"] == "business-owner"


@case
async def test_an_effect_that_cannot_be_admitted_is_refused_alone(b: Bench):
    bad = [
        b.email("changed", to="someone@else.test"),
        b.email("wrong", body=7),
        {**b.email("missing"), "arguments": {"to": "owner@example.test"}},
        {**b.email("unknown"), "operation": "send_money"},
        {**b.email("version"), "version": "9"},
    ]
    made, activation, ids = await b.propose(b.email("good"), *bad)
    record = await b.record(made)
    assert [a["disposition"] for a in record["actions"]] == ["waiting for approval"] + ["refused"] * 5
    assert record["state"] == "READY"  # its wait named them, so it is told at once
    assert "fixes to" in record["actions"][1]["reason"]
    assert len(await b.inbox(b.db)) == 1
    async with refused("ended"):
        await b.yes(ids[1])


@case
async def test_a_yes_covers_one_exact_request(b: Bench):
    made, _, [action] = await b.propose()
    async with refused("conflict"):
        await b.decide(b.db, action, "k", "another hash", True)
    async with refused("not_found"):
        await consent.decide(b.db, b.policy, "stranger", action, key="k", request_hash="x", approve=True)
    async with refused("not_allowed"):
        await consent.decide(b.db, b.policy, "website", action, key="k", request_hash="x", approve=True)
    await b.db.execute("update action set arguments = replace(arguments, '555', '666')")  # someone edits the record
    await b.yes(action)
    assert await b.admit() == "closed"
    assert (await b.record(made))["actions"][0]["disposition"] == "refused"


@case
async def test_the_first_decision_is_final(b: Bench):
    made, _, [action] = await b.propose()
    no = await b.yes(action, False)
    assert no["approved"] is False and await b.inbox(b.db) == []
    later = await b.decide(b.db, action, "second thoughts", "whatever", True)
    assert later["approved"] is False
    async with refused("conflict"):
        await b.decide(b.db, action, "decision-1", "whatever", True)
    assert await b.admit() is None
    activation, _ = await b.answer(DONE)
    assert activation.events[0]["payload"]["disposition"] == "denied"
    assert (await b.record(made))["state"] == "COMPLETED"


@case
async def test_taking_an_email_back_and_writing_another(b: Bench):
    made, first, [action] = await b.propose()
    await b.say(b.db, made, "m", "wait, my number is wrong")
    second, answer = await b.answer(
        on(name(first), {"key": "email-2"}), withdrawals=[name(first)], effects=[b.email("email-2", body="new")]
    )
    assert answer["withdrawals"][0]["answer"] == "withdrawn" and answer["state"] == "READY"
    async with refused("ended", "took it back"):
        await b.decide(b.db, action, "late", "hash", True)
    async with refused("invalid", "no known end"):
        activation, token = await b.activation()
        assert activation.events[0]["payload"]["disposition"] == "withdrawn"
        await b.accept(b.outcome(activation, DONE), token)
    await b.accept(b.outcome(activation, on(name(second, "email-2"))), token)
    [waiting] = await b.inbox(b.db)
    await b.yes(waiting["request"]["action_id"], key="d2")
    send = await b.admit()
    assert isinstance(send, Send) and '"new"' in send.payload


@case
async def test_a_withdrawal_after_admission_changes_nothing(b: Bench):
    made, first, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    await b.say(b.db, made, "m", "wait")
    _, answer = await b.answer(on(name(first)), withdrawals=[name(first)], effects=[b.email("email-2")])
    assert answer["withdrawals"][0]["answer"] == "too late" and answer["state"] == "WAITING"
    await b.settle(send.attempt, "success")
    record = await b.record(made)
    assert record["state"] == "READY"
    assert [a["disposition"] for a in record["actions"]] == ["open", "waiting for approval"]


@case
async def test_completion_accounts_for_every_action(b: Bench):
    made, first, [action] = await b.propose()
    await b.say(b.db, made, "m", "bye")
    activation, token = await b.activation()
    async with refused("invalid", "no known end"):
        await b.accept(b.outcome(activation, DONE), token)
    async with refused("invalid", "not been handled"):  # the news about the withdrawal is not handled yet
        await b.accept(b.outcome(activation, DONE, withdrawals=[name(first)]), token)
    assert (await b.record(made))["actions"][0]["disposition"] == "waiting for approval"
    await b.accept(b.outcome(activation, on(name(first))), token)
    await b.yes(action)
    send = await b.admit()
    await b.settle(send.attempt, "unknown")
    activation, token = await b.activation()
    async with refused("invalid", "unknown"):  # handling the news does not settle the action
        await b.accept(b.outcome(activation, DONE), token)
    await b.accept(b.outcome(activation, on(name(first))), token)
    assert (await b.record(made))["state"] == "WAITING"
    await b.settle(send.attempt, "success", key="late")
    await b.answer(DONE)
    assert (await b.record(made))["state"] == "COMPLETED"


@case
async def test_a_yes_after_failure_still_sends_and_after_cancellation_never(b: Bench):
    made, _, [action] = await b.propose()
    await b.say(b.db, made, "m", "x")
    await b.answer({"step": "fail", "error": "gave up"})
    await b.yes(action)
    send = await b.admit()
    assert isinstance(send, Send)
    await b.settle(send.attempt, "success")
    record = await b.record(made)
    assert record["state"] == "FAILED" and record["actions"][0]["certainty"] == "success"
    assert all(e["source"] == "input" for e in record["events"])  # nobody is left to tell

    made, _, [action] = await b.propose(text="second")
    await b.yes(action, key="d2")
    await b.cancel(b.db, made, "c")
    assert await b.admit() is None
    made, _, [action] = await b.propose(text="third")
    await b.cancel(b.db, made, "c")
    assert await b.inbox(b.db) == []
    async with refused("ended", "cancelled"):
        await b.decide(b.db, action, "late", "hash", True)


@case
async def test_late_evidence_after_cancellation(b: Bench):
    made, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    await b.cancel(b.db, made, "c")
    await b.settle(send.attempt, "success")
    record = await b.record(made)
    assert record["state"] == "CANCELLED"
    assert (record["actions"][0]["disposition"], record["actions"][0]["certainty"]) == ("stopped", "success")


@case
async def test_policy_is_read_again_at_admission(b: Bench):
    made, _, [action] = await b.propose()
    await b.yes(action)
    b.policy = dataclasses.replace(b.policy, operations={"leads": set()})
    assert await b.admit() == "closed"
    record = await b.record(made)
    assert record["actions"][0]["disposition"] == "refused" and record["state"] == "READY"


@case
async def test_policy_can_ask_for_a_yes_the_blueprint_does_not(b: Bench):
    await effects.declare_definition(
        b.db,
        "trusting@1",
        {"runtime_contract": CONTRACT, "operations": [{"name": "send_email", "version": b.operation["version"]}]},
    )
    b.definition = "trusting@1"
    _, _, [action] = await b.propose()
    b.policy = dataclasses.replace(b.policy, approvers={f"send_email@{b.operation['version']}": "business-owner"})
    assert await b.admit() == "held"
    assert await b.admit() is None
    await b.yes(action)
    assert isinstance(await b.admit(), Send)


@case
async def test_only_the_worker_with_the_lock_admits(b: Bench):
    _, _, [action] = await b.propose()
    await b.yes(action)
    async with refused("not_allowed"):
        await effects.admit(b.db, b.policy, b.worker().id, ["email:leads-mailbox"], margin=0)
    other = await connect(b.dsn)
    await effects.take_admission_lock(other)
    async with refused("not_allowed"):
        await effects.admit(b.db, b.policy, b.worker().id, ["email:leads-mailbox"], margin=0)
    waiting = asyncio.create_task(effects.take_admission_lock(b.db))
    await asyncio.sleep(0.1)
    assert not waiting.done()
    await other.close()
    await waiting
    assert isinstance(await b.admit(), Send)


@case
async def test_evidence_is_checked_and_kept(b: Bench):
    made, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    async with refused("not_allowed"):
        await b.settle(send.attempt, "success", account="another mailbox")
    assert await b.settle(send.attempt, "success") == "success"
    assert await b.settle(send.attempt, "success") == "success"
    async with refused("conflict"):
        await b.settle(send.attempt, "failure")
    assert await b.settle(send.attempt, "unknown", key="2") == "success"
    assert await b.settle(send.attempt, "failure", key="3") == "unknown"  # two trusted reports disagree
    record = (await b.record(made))["actions"][0]
    assert record["disputed"] and [e["certainty"] for e in record["evidence"]] == ["success", "unknown", "failure"]
    assert await b.settle(send.attempt, "success", key="4") == "unknown"  # the last report does not win


@case
async def test_a_useless_result_is_still_a_success(b: Bench):
    made, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    assert await b.settle(send.attempt, "success", result={"id": 1}) == "success"
    activation, _ = await b.activation()
    assert activation.events[0]["payload"]["result_valid"] is False
    assert await b.admit() is None


@case
async def test_a_lost_answer_is_never_sent_again_without_the_services_promise(b: Bench):
    _, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    await effects.lose(b.db, send.attempt)
    assert await b.admit() is None
    contract = {**b.operation, "same_key_once_for": 60}
    await b.db.execute("update operation set contract = $1", effects.canonical(contract))
    again = await b.admit()
    assert isinstance(again, Send) and again.attempt != send.attempt
    assert (again.action, again.payload) == (send.action, send.payload)
    assert await b.admit() is None  # one at a time
    await effects.lose(b.db, again.attempt)
    await b.db.execute("update action_attempt set admitted_at = now() - interval '2 minutes'")
    assert await b.admit() is None  # the promise has run out


@case
async def test_a_send_that_never_started_goes_again_under_the_same_yes(b: Bench):
    contract = {**b.operation, "proves_failure": False}  # that limits what the service can prove, not the adapter
    await b.db.execute("update operation set contract = $1", effects.canonical(contract))
    made, _, [action] = await b.propose()
    await b.yes(action)
    first = await b.admit()
    await effects.lose(b.db, first.attempt)  # another worker gave up on it before its own worker woke up
    assert await b.settle(first.attempt, "not started") == "no attempt"
    second = await b.admit()
    assert isinstance(second, Send) and second.attempt != first.attempt
    assert await b.settle(second.attempt, "success") == "success"
    record = await b.record(made)
    assert [a["certainty"] for a in record["actions"][0]["attempts"]] == ["not started", "success"]
    assert [e["payload"].get("certainty") for e in record["events"] if e["action"]] == ["unknown", "success"]


@case
async def test_a_send_that_never_started_proves_nothing_about_another(b: Bench):
    await b.db.execute(
        "update operation set contract = $1", effects.canonical({**b.operation, "same_key_once_for": 60})
    )
    for second, known in (("unknown", "unknown"), ("success", "success")):
        made, _, [action] = await b.propose(text=second)
        await b.yes(action, key=second)
        first = await b.admit()
        await effects.lose(b.db, first.attempt)
        again = await b.admit()
        assert isinstance(again, Send)
        await b.settle(again.attempt, second)
        assert await b.settle(first.attempt, "not started") == known
        action = (await b.record(made))["actions"][0]
        assert action["certainty"] == known and not action["disputed"]
        await b.cancel(b.db, made, "c")


@case
async def test_a_send_that_never_started_after_a_cancellation(b: Bench):
    made, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    await b.cancel(b.db, made, "c")
    assert await b.settle(send.attempt, "not started") == "failure"  # it did not happen, and will not
    assert await b.admit() is None


@case
async def test_no_retry_near_the_end_of_the_services_promise(b: Bench):
    await b.db.execute(
        "update operation set contract = $1", effects.canonical({**b.operation, "same_key_once_for": 60})
    )
    _, _, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    await effects.lose(b.db, send.attempt)
    await b.db.execute("update action_attempt set admitted_at = now() - interval '30 seconds'")
    assert await b.admit(margin=31) is None  # it could arrive after the service forgot the key
    assert isinstance(await b.admit(margin=20), Send)


@case
async def test_what_a_person_can_report(b: Bench):
    for i, (answer, certainty, responsible) in enumerate(
        [
            ("it happened", "success", "execution"),
            ("the service rejected it", "failure", "execution"),
            ("nobody can tell", "unknown", "abandoned"),
        ]
    ):
        made, _, [action] = await b.propose(text=str(i))
        await b.yes(action, key=f"d{i}")
        send = await b.admit()
        async with refused("ended"):  # its answer may still come
            await b.resolve(b.db, action, "early", answer, "the sent list")
        await effects.lose(b.db, send.attempt)
        activation, token = await b.activation()
        await b.accept(b.outcome(activation, on(activation.events[0]["effect"])), token)
        async with refused("invalid"):
            await b.resolve(b.db, action, "r", answer, " ")
        reply = await b.resolve(b.db, action, "r", answer, "the sent list")
        assert reply == await b.resolve(b.db, action, "r", answer, "the sent list")
        assert (reply["certainty"], reply["responsible"]) == (certainty, responsible)
        async with refused("ended"):
            await b.resolve(b.db, action, "again", "it happened", "the sent list")
        assert await b.admit() is None  # a report sends nothing
        await b.answer(DONE)
        record = await b.record(made)
        assert record["state"] == "COMPLETED"
        assert record["actions"][0]["evidence"][-1]["note"] == "the sent list"


@case
async def test_a_person_cannot_prove_what_the_service_cannot(b: Bench):
    contract = {**b.operation, "proves_failure": False}
    await b.db.execute("update operation set contract = $1", effects.canonical(contract))
    made, first, [action] = await b.propose()
    await b.yes(action)
    send = await b.admit()
    assert await b.settle(send.attempt, "failure") == "unknown"
    await b.answer(on(name(first)))
    reply = await b.resolve(b.db, action, "r", "the service rejected it", "the sent list")
    assert (reply["certainty"], reply["responsible"]) == ("unknown", "execution")
    assert (await b.record(made))["state"] == "READY"  # the agent hears of it
    await b.answer(on(name(first)))
    reply = await b.resolve(b.db, action, "r2", "nobody can tell", "the sent list")
    assert reply["responsible"] == "abandoned"
    await b.answer(DONE)


@case
async def test_contracts_never_change(b: Bench):
    await effects.declare_operation(b.db, b.operation)
    async with refused("conflict"):
        await effects.declare_operation(b.db, {**b.operation, "account": "other"})
    for schema in ({"type": "string", "format": "email"}, {"$ref": "x"}, {"type": "nonsense"}, {"properties": 3}):
        async with refused("invalid"):
            await effects.declare_operation(b.db, {**b.operation, "version": "2", "input": schema})
    more = {**b.operation, "version": "3"}
    unknown = {"reason": {"type": "string", "format": "x"}}
    for wrong in ({"touches": "nothing"}, {"touches": None}, {"reason": "text"}, unknown, {"cost": 1}):
        async with refused("invalid"):
            await effects.declare_operation(b.db, more | wrong)
    await effects.declare_operation(b.db, more | {"touches": consent.STAYS, "reason": {"type": "string"}})
    async with refused("conflict"):  # what an operation touches cannot change either
        await effects.declare_operation(b.db, more | {"touches": consent.READS, "reason": {"type": "string"}})
    async with refused("conflict"):
        await effects.declare_definition(b.db, b.definition, {**b.blueprint, "operations": []})


@case
async def test_a_service_can_say_why_it_refused(b: Bench):
    """The program gets the reason in the form that the contract declares, and never the adapter's own note."""
    busy = {"type": "object", "properties": {"until": {"type": "integer"}}, "required": ["until"]}
    for i, (shape, answer, valid) in enumerate(
        [
            (busy, {"until": 11}, True),
            (busy, "full until eleven", False),
            (busy, None, None),
            (None, {"until": 11}, None),
        ]
    ):
        contract = b.operation | ({} if shape is None else {"reason": shape})
        await b.db.execute("update operation set contract = $1", effects.canonical(contract))
        made, first, [action] = await b.propose(text=str(i))
        await b.yes(action, key=f"d{i}")
        send = await b.admit()
        assert await b.settle(send.attempt, "failure", result=answer, note="HTTP 409 from 10.0.0.1") == "failure"
        activation, _ = await b.answer(DONE)
        told = {"reason": answer} if valid else {}
        assert activation.events[-1]["payload"] == {"certainty": "failure", "disputed": False} | told
        assert "10.0.0.1" not in str(activation)
        [report] = (await b.record(made))["actions"][0]["evidence"]
        assert (report["result"], report["result_valid"]) == (answer, valid) and "10.0.0.1" in report["note"]


async def limited(b: Bench, at_most: Any) -> None:
    """From here on, the bench's new conversations may send only so many emails."""
    [use] = b.blueprint["operations"]
    b.definition = f"at-most-{at_most}@1"
    await effects.declare_definition(b.db, b.definition, {**b.blueprint, "operations": [{**use, "at_most": at_most}]})


@case
async def test_a_limit_on_how_often(b: Bench):
    for wrong in (0, -1, True, 1.5, "2", None):
        async with refused("invalid", "whole number"):
            await limited(b, wrong)
    await limited(b, 2)
    made, _, _ = await b.propose(b.email("a"), b.email("b"), b.email("c"))
    actions = (await b.record(made))["actions"]
    assert sorted(a["disposition"] for a in actions) == ["refused", "waiting for approval", "waiting for approval"]
    assert [a["reason"] for a in actions if a["reason"]] == ["send_email has a limit of 2 in one Execution"]
    assert len(await b.inbox(b.db)) == 2  # nobody is asked about the third
    activation, _ = await b.answer()
    assert [event["payload"]["disposition"] for event in activation.events] == ["refused"]
    await b.propose(text="another conversation")
    assert len(await b.inbox(b.db)) == 3


@case
async def test_what_counts_against_a_limit_on_how_often(b: Bench):
    await limited(b, 1)
    for first, counts in {
        "it waits": True, "it is on its way": True, "success": True, "unknown": True,
        "a no": False, "taken back": False, "failure": False,
    }.items():  # fmt: skip
        made, activation, [action] = await b.propose(text=first)
        if first not in ("it waits", "taken back"):
            await b.yes(action, first != "a no", key=first)
        send = await b.admit()
        if first in ("success", "unknown", "failure"):
            await b.settle(send.attempt, first)
        await b.say(b.db, made, "m", "and another one")
        back = [name(activation)] if first == "taken back" else []
        await b.answer(withdrawals=back, effects=[b.email("email-2")])
        [_, second] = (await b.record(made))["actions"]
        assert second["disposition"] == ("refused" if counts else "waiting for approval"), first
        await b.cancel(b.db, made, "c")


@case
async def test_a_retry_does_not_count_against_a_limit_on_how_often(b: Bench):
    contract = {**b.operation, "same_key_once_for": 60}
    await b.db.execute("update operation set contract = $1", effects.canonical(contract))
    await limited(b, 1)
    _, _, [action] = await b.propose()
    await b.yes(action)
    for certainty in ("not started", "unknown", "success"):
        send = await b.admit()
        assert isinstance(send, Send)
        await b.settle(send.attempt, certainty)


@case
async def test_a_late_report_can_use_up_a_limit_on_how_often(b: Bench):
    """What was within the limit when it was accepted still goes. What came after it does not."""
    await limited(b, 2)
    made, _, [first, _] = await b.propose(b.email("email-1"), b.email("email-2"))
    await b.yes(first)
    send = await b.admit()
    await b.settle(send.attempt, "failure")
    await b.answer(effects=[b.email("email-3")])
    assert await b.settle(send.attempt, "success", key="late") == "unknown"
    for waiting in await b.inbox(b.db):
        await b.yes(waiting["request"]["action_id"], key=waiting["request_hash"])
    assert isinstance(await b.admit(), Send)
    assert await b.admit() == "closed"
    assert [a["disposition"] for a in (await b.record(made))["actions"]] == ["open", "open", "refused"]


def test_what_a_page_may_say_about_an_action() -> None:
    """The four words of requests.md, "Accepting a request through a website widget"."""
    for disposition, certainty, word in [
        ("waiting for approval", "no attempt", "waits"),
        ("open", "no attempt", "waits"),
        ("open", "may have run", "waits"),
        ("stopped", "may have run", "waits"),
        ("open", "success", "done"),
        ("stopped", "success", "done"),
        ("open", "failure", "not done"),
        ("refused", "no attempt", "not done"),
        ("denied", "no attempt", "not done"),
        ("withdrawn", "no attempt", "not done"),
        ("cancelled", "no attempt", "not done"),
        ("open", "unknown", "unknown"),
        ("waiting for approval", "unknown", "unknown"),
        ("stopped", "unknown", "unknown"),
    ]:
        action: Any = {"disposition": disposition, "certainty": certainty}
        assert inspection.state_of(action) == word, (disposition, certainty)
