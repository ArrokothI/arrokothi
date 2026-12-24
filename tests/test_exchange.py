"""docs/architecture/rules/requests.md, exchange.md and waits.md"""

import asyncio
import uuid

from bench import CONTRACT, Bench, case, refused

from arrokothi.kernel import exchange, recovery, requests
from arrokothi.kernel.store import connect
from arrokothi.kernel.waits import BATCH_BOUND, MAILBOX_CAPACITY


@case
async def test_create_is_retry_safe(b: Bench):
    first = await b.new(b.db, "k", "hello")
    assert await b.new(b.db, "k", "hello") == first
    async with refused("conflict"):
        await b.new(b.db, "k", "hello!")
    async with refused("conflict"):
        await b.new(b.db, "k", "hello", deadline=60)
    assert await b.new(b.db, "k2", "hello") != first
    assert len(await b.list(b.db)) == 2


@case
async def test_a_deadline_counted_from_now_can_be_repeated(b: Bench):
    first = await b.new(b.db, "k", "hello", deadline=3600)
    until = (await b.record(first["execution_id"]))["deadline_at"]
    assert await b.new(b.db, "k", "hello", deadline=3600) == first
    assert (await b.record(first["execution_id"]))["deadline_at"] == until
    async with refused("conflict"):
        await b.new(b.db, "k", "hello", deadline=7200)


@case
async def test_equal_creates_at_the_same_moment(b: Bench):
    async def create():
        db = await connect(b.dsn)
        try:
            return (await b.new(db, "k", "hello"))["execution_id"]
        finally:
            await db.close()

    assert len(set(await asyncio.gather(*(create() for _ in range(12))))) == 1
    assert len(await b.list(b.db)) == 1


@case
async def test_who_is_asking(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    async with refused("not_allowed"):
        await requests.create(b.db, b.policy, "stranger", key="k", scope="leads", definition=b.definition, payload=1)
    async with refused("not_found") as hidden:
        await requests.send_input(b.db, b.policy, "stranger", made, key="k", payload="x")
    async with refused("not_found") as missing:
        await requests.send_input(b.db, b.policy, "stranger", str(uuid.uuid4()), key="k", payload="x")
    assert hidden.value.message == missing.value.message
    async with refused("not_allowed"):  # visible to the owner, who may not send input
        await requests.send_input(b.db, b.policy, "business-owner", made, key="k", payload="x")


@case
async def test_input_repeats_and_ends(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    sent = await b.say(b.db, made, "k", "hello")  # the create request's key names another request here
    assert await b.say(b.db, made, "k", "hello") == sent
    async with refused("conflict"):
        await b.say(b.db, made, "k", "other")
    await b.answer({"step": "complete", "result": None})
    assert (await b.say(b.db, made, "k", "hello")) == {**sent, "disposition": "acknowledged"}
    async with refused("ended"):
        await b.say(b.db, made, "k2", "more")


@case
async def test_a_full_mailbox(b: Bench):
    made = (await b.new(b.db, "k", "0"))["execution_id"]
    for i in range(1, MAILBOX_CAPACITY):
        await b.say(b.db, made, f"k{i}", str(i))
    async with refused("full"):
        await b.say(b.db, made, "one too many", "x")
    assert (await b.say(b.db, made, "k1", "1"))["disposition"] is None  # a repeat is not new input
    activation, _ = await b.answer({"step": "continue"})
    assert [e["payload"]["text"] for e in activation.events] == [str(i) for i in range(BATCH_BOUND)]


@case
async def test_one_answer_to_one_activation(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, token = await b.activation()
    assert await exchange.dispatch(b.db, [CONTRACT]) is None
    outcome = b.outcome(activation, emissions=[{"key": "e", "kind": "message", "payload": "hi"}])
    answer = await b.accept(outcome, token)
    assert await b.accept(outcome, "no token needed") == answer
    async with refused("conflict"):
        await b.accept({**outcome, "progress": "other"}, token)
    record = await b.record(made)
    assert (record["state"], record["progress_revision"], len(record["emissions"])) == ("WAITING", 1, 1)


@case
async def test_which_refusal_comes_first(b: Bench):
    await b.new(b.db, "k", "hello")
    activation, token = await b.activation()
    good = b.outcome(activation)
    broken = {**good, "next": "nonsense"}
    async with refused("stale"):
        await b.accept({**broken, "base_progress_revision": 7}, "wrong")
    async with refused("stale"):
        await b.accept({**broken, "activation_id": str(uuid.uuid4())}, "wrong")
    async with refused("token"):
        await b.accept(broken, "wrong")
    async with refused("token"):
        await b.accept({**good, "activation_id": "malformed"}, "wrong")
    async with refused("invalid"):
        await b.accept({**good, "activation_id": "malformed"}, token)
    async with refused("invalid"):
        await b.accept(broken, token)
    assert (await b.accept(good, token))["state"] == "WAITING"


@case
async def test_a_refused_outcome_changes_nothing(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, token = await b.activation()
    before = await b.record(made)
    named = {"activation_id": activation.activation_id, "key": "email-1"}
    for broken in (
        {"next": {"step": "await", "wait": {}}},
        {"next": {"step": "await", "wait": {"inputs": [], "effects": []}}},
        {"next": {"step": "await", "wait": {"inputs": ["message"], "deadline": "tomorrow"}}},
        {"next": {"step": "await", "wait": {"effects": [{"key": "nobody"}]}}},
        {"next": {"step": "sleep"}},
        {"next": {"step": "complete", "result": 1}, "effects": [b.email()]},
        {"effects": [b.email(), b.email()]},
        {"emissions": [{"key": "e", "kind": "m", "payload": float("nan")}]},
        {"withdrawals": [named], "effects": [b.email()]},  # an Outcome cannot take back its own Effect
        {"progress": (1, 2)},
        {"surprise": 1},
    ):
        async with refused("invalid"):
            await b.accept({**b.outcome(activation, effects=[b.email()]), **broken}, token)
    after = await b.record(made)
    assert {**before, "history": None} == {**after, "history": None}
    assert [h["what"] for h in after["history"]].count("outcome refused") == 11
    assert (await b.accept(b.outcome(activation), token))["progress_revision"] == 1


@case
async def test_a_replaced_attempt_is_refused_in_full(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, old = await b.activation()
    again = await recovery.run_again(b.db, uuid.UUID(activation.activation_id), repeatable=True, reason="test")
    assert again is not None
    same, new = again
    assert same == activation and new != old
    async with refused("stale"):
        await b.accept(b.outcome(activation, effects=[b.email()]), old)
    assert (await b.record(made))["actions"] == []
    outcome = b.outcome(activation)
    answer = await b.accept(outcome, new)
    assert await b.accept(outcome, old) == answer  # an exact repeat accepts nothing, so it needs no right to


@case
async def test_reruns_have_a_limit(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, _ = await b.activation()
    here = uuid.UUID(activation.activation_id)
    for _ in range(3):
        assert await recovery.run_again(b.db, here, repeatable=True, reason="It crashed") is not None
    assert await recovery.run_again(b.db, here, repeatable=True, reason="It crashed") is None
    record = await b.record(made)
    assert record["state"] == "RUNNING" and "4 times" in record["held"] and record["permitted_next"] == ["cancel"]
    assert await recovery.unanswered(b.db, [CONTRACT], []) == []
    assert (await b.cancel(b.db, made, "c"))["state"] == "CANCELLED"


@case
async def test_an_unrepeatable_program_is_held_at_once(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, token = await b.activation()
    here = uuid.UUID(activation.activation_id)
    assert await recovery.run_again(b.db, here, repeatable=False, reason="It crashed") is None
    assert "not run again" in (await b.record(made))["held"]
    await b.accept(b.outcome(activation), token)  # nobody replaced the first attempt, so it may still answer
    assert (await b.record(made))["held"] is None


@case
async def test_a_message_that_is_already_there_ends_the_wait_at_once(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, token = await b.activation()
    await b.say(b.db, made, "k1", "wait!")
    assert [e["payload"]["text"] for e in activation.events] == ["hello"]
    assert (await b.accept(b.outcome(activation), token))["state"] == "READY"
    activation, _ = await b.answer()
    assert [e["payload"]["text"] for e in activation.events] == ["wait!"]


@case
async def test_only_what_the_wait_names_ends_it_and_travels(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    await b.answer()

    async def send(key: str, kind: str):
        await requests.send_input(b.db, b.policy, "website", made, key=key, kind=kind, payload={"text": key})

    await send("older", "typing")
    assert (await b.record(made))["state"] == "WAITING"
    await send("first", "message")
    await send("second", "message")
    activation, _ = await b.answer({"step": "continue"})
    assert [e["payload"]["text"] for e in activation.events] == ["first", "second"]
    activation, _ = await b.answer({"step": "continue"})
    assert [e["payload"]["text"] for e in activation.events] == ["older"]
    activation, _ = await b.answer()
    assert activation.events == ()  # `continue` with nothing queued


@case
async def test_input_cannot_pose_as_news_about_an_action(b: Bench):
    made, activation, _ = await b.propose()
    await b.say(b.db, made, "wake", "x")
    name = {"activation_id": activation.activation_id, "key": "email-1"}
    await b.answer({"step": "await", "wait": {"effects": [name]}})
    fake = {"certainty": "success"}
    await requests.send_input(b.db, b.policy, "website", made, key="f", kind="action.result", payload=fake)
    assert (await b.record(made))["state"] == "WAITING"


@case
async def test_cancellation_and_outcome_have_one_order(b: Bench):
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    activation, token = await b.activation()
    await b.say(b.db, made, "k1", "more")
    assert (await b.cancel(b.db, made, "c"))["state"] == "CANCELLED"
    outcome = b.outcome(activation, {"step": "complete", "result": 1})
    for _ in range(2):
        async with refused("cancelled", "cancellation accepted before Outcome acceptance"):
            await b.accept(outcome, token)
    record = await b.record(made)
    assert record["progress_revision"] == 0 and record["result"] is None
    assert [e["disposition"] for e in record["events"]] == ["terminal", "terminal"]
    assert [h["what"] for h in record["history"]].count("outcome refused") == 1

    other = (await b.new(b.db, "k2", "hello"))["execution_id"]
    await b.answer({"step": "complete", "result": 1})
    assert (await b.cancel(b.db, other, "c"))["state"] == "COMPLETED"
    assert (await b.record(other))["result"] == 1


@case
async def test_the_races_have_one_winner(b: Bench):
    """The same two decisions at the same moment, many times: all of one, none of the other."""
    others = [await connect(b.dsn) for _ in range(2)]
    seen = set()
    for i in range(25):
        made = (await b.new(b.db, f"k{i}", "hello"))["execution_id"]
        activation, token = await b.activation()
        outcome = b.outcome(activation, {"step": "complete", "result": 1})
        await asyncio.gather(
            exchange.accept_outcome(others[0], b.policy, outcome, token),
            b.cancel(others[1], made, "c"),
            return_exceptions=True,
        )
        record = await b.record(made)
        assert (record["state"], record["result"]) in {("COMPLETED", 1), ("CANCELLED", None)}
        seen.add(record["state"])
    for db in others:
        await db.close()
    assert seen
