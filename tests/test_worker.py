"""The worker, with real connections and a stand-in for the email service (docs/architecture/rules/recovery.md)."""

import asyncio
import json
from typing import Any

import asyncpg
from bench import CONTRACT, Bench, case

from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.kernel import effects, store
from arrokothi.kernel.effects import Evidence, Send, canonical
from arrokothi.worker import Worker

SENT = Evidence("success", {"message_id": "m-1"})


class Email:
    """Answers from a list, and remembers what reached it."""

    name, account, timeout = "email", "leads-mailbox", 1.0

    def __init__(self, *answers: Any, found: Evidence | None = None) -> None:
        self.answers, self.found = list(answers), found
        self.sent: list[tuple[str, str]] = []
        self.asked = 0
        self.gate = asyncio.Event()
        self.gate.set()

    async def send(self, payload: str, key: str, in_time: Any) -> Evidence:
        self.sent.append((key, payload))
        await self.gate.wait()
        answer = self.answers.pop(0) if self.answers else SENT
        if isinstance(answer, Exception):
            raise answer
        return answer

    async def look_up(self, payload: str, key: str) -> Evidence | None:
        self.asked += 1
        return self.found


class Scripted:
    """A program that does what the test says, and counts its runs."""

    contract, repeatable = CONTRACT, True

    def __init__(self, act: Any) -> None:
        self.act, self.runs = act, 0

    async def run(self, activation: Any) -> dict:
        self.runs += 1
        return await self.act(activation)


def worker(b: Bench, program: Any, email: Email) -> Worker:
    return Worker(b.dsn, b.policy, [program], [email], poll=0.02, retry_pause=0.01)


async def until(b: Bench, made: str, test: Any, seconds: float = 10) -> dict:
    async with asyncio.timeout(seconds):
        while not test(record := await b.record(made)):
            await asyncio.sleep(0.02)
        return record


async def promise(b: Bench, **changes: Any) -> None:
    await b.db.execute("update operation set contract = $1", canonical({**b.operation, **changes}))


async def approved(b: Bench, email: Email) -> str:
    """A lead whose email has its yes and has not left."""
    made = (await b.new(b.db, "k", "I am Zoë, 555-0100"))["execution_id"]
    await worker(b, ScriptedLeadAgent(), email).run(until_idle=True)
    [item] = await b.inbox(b.db)
    await b.yes(item["request"]["action_id"])
    return made


@case
async def test_story_one(b: Bench):
    email = Email()
    made = await approved(b, email)
    assert email.sent == []
    await worker(b, ScriptedLeadAgent(), email).run(until_idle=True)
    record = await b.record(made)
    assert record["state"] == "COMPLETED" and record["result"] == {"last_email": "sent", "sent": ["m-1"]}
    [(key, payload)] = email.sent
    assert key == record["actions"][0]["id"] and json.loads(payload)["to"] == "owner@example.test"


@case
async def test_a_crashing_program_is_held_with_its_reason(b: Bench):
    async def crash(_: Any) -> dict:
        raise ValueError("no such luck")

    program = Scripted(crash)
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    await worker(b, program, Email()).run(until_idle=True)
    assert program.runs == 4
    assert "no such luck" in (await b.record(made))["held"]


@case
async def test_a_refused_answer_is_held_with_its_reason(b: Bench):
    async def nonsense(_: Any) -> dict:
        return {"progress": None, "next": {"step": "sleep"}}

    program = Scripted(nonsense)
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    await worker(b, program, Email()).run(until_idle=True)
    assert program.runs == 4
    assert "next is continue" in (await b.record(made))["held"]


@case
async def test_cancelling_and_deadlines_stop_a_running_program(b: Bench):
    stopped = []

    async def forever(activation: Any) -> dict:
        try:
            await asyncio.sleep(60)
        except asyncio.CancelledError:
            stopped.append(activation.execution_id)
            raise
        return {}

    one = (await b.new(b.db, "k", "hello"))["execution_id"]
    two = (await b.new(b.db, "k2", "hello", deadline=0.5))["execution_id"]
    work = asyncio.create_task(worker(b, Scripted(forever), Email()).run(until_idle=True))
    await until(b, one, lambda r: r["activation"])
    await b.cancel(b.db, one, "c")
    await asyncio.wait_for(work, 10)
    assert sorted(stopped) == sorted([one, two])
    assert "deadline" in (await b.record(two))["end_reason"]


@case
async def test_a_lost_answer_is_not_sent_again(b: Bench):
    email = Email(TimeoutError())
    made = await approved(b, email)
    for _ in range(3):
        await worker(b, ScriptedLeadAgent(), email).run(until_idle=True)
    record = await b.record(made)
    assert len(email.sent) == 1 and record["actions"][0]["certainty"] == "unknown" and record["state"] == "WAITING"


@case
async def test_the_services_promise_makes_a_repeat_safe(b: Bench):
    await promise(b, same_key_once_for=3600)
    email = Email(Evidence("unknown"), Evidence("unknown"))
    made = await approved(b, email)
    work = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run())
    record = await until(b, made, lambda r: r["state"] == "COMPLETED")
    work.cancel()
    assert len(email.sent) == 3 and len(set(email.sent)) == 1  # the same key and the same bytes
    assert [a["certainty"] for a in record["actions"][0]["attempts"]] == ["unknown", "unknown", "success"]


@case
async def test_asking_the_service_settles_it(b: Bench):
    await promise(b, can_look_up=True)
    email = Email(Evidence("unknown"))
    made = await approved(b, email)
    work = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run())
    await until(b, made, lambda r: email.asked > 2)
    assert (await b.record(made))["actions"][0]["certainty"] == "unknown"
    email.found = SENT
    await until(b, made, lambda r: r["state"] == "COMPLETED")
    work.cancel()
    assert len(email.sent) == 1


async def cut(b: Bench) -> None:
    """End the connection that holds the admission lock."""
    await b.db.fetch(
        "select pg_terminate_backend(pid) from pg_locks where locktype = 'advisory' and granted "
        "and database = (select oid from pg_database where datname = current_database())"
    )


@case
async def test_a_worker_that_lost_its_place_sends_nothing_twice(b: Bench):
    slow, quick = Email(), Email()
    made = await approved(b, slow)
    slow.gate.clear()
    first = asyncio.create_task(worker(b, ScriptedLeadAgent(), slow).run())
    async with asyncio.timeout(10):
        while not slow.sent:
            await asyncio.sleep(0.01)
    second = asyncio.create_task(worker(b, ScriptedLeadAgent(), quick).run())
    await asyncio.sleep(0.1)
    await cut(b)  # the second worker is first in the queue for the lock
    await until(b, made, lambda r: r["actions"][0]["certainty"] == "unknown")
    slow.gate.set()  # only now does the first worker's email arrive, and its report is still accepted
    record = await until(b, made, lambda r: r["state"] == "COMPLETED")
    assert record["result"]["sent"] == ["m-1"]
    assert (len(slow.sent), len(quick.sent)) == (1, 0)
    first.cancel()
    second.cancel()


@case
async def test_the_last_commit_of_a_dead_worker_counts(b: Bench):
    """It had reached Postgres, which still carries it out while the next worker already looks at the attempt."""
    await promise(b, same_key_once_for=3600)  # so the next worker might send again
    email = Email()
    made = await approved(b, email)
    send = await b.admit()
    assert isinstance(send, Send)
    dead = b.db
    b.db = await store.connect(b.dsn)
    async with dead.transaction():
        await effects.settle(dead, send.attempt, key="reply", adapter="email", account="leads-mailbox", evidence=SENT)
        await dead.execute("select pg_advisory_unlock_all()")
        work = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run(until_idle=True))
        async with asyncio.timeout(10):
            while not await b.db.fetchval(
                "select exists (select from pg_stat_activity where datname = current_database() "
                "and wait_event_type = 'Lock')"
            ):
                await asyncio.sleep(0.01)
    await work
    await dead.close()
    record = await b.record(made)
    assert record["state"] == "COMPLETED" and record["result"]["sent"] == ["m-1"]
    assert len(record["actions"][0]["attempts"]) == 1 and not email.sent


@case
async def test_a_lost_connection_does_not_repeat_the_model_work(b: Bench):
    gate = asyncio.Event()

    async def slow(activation: Any) -> dict:
        await gate.wait()
        return {"progress": 1, "next": {"step": "complete", "result": "ok"}}

    program = Scripted(slow)
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    work = asyncio.create_task(worker(b, program, Email()).run(until_idle=True))
    await until(b, made, lambda r: r["activation"])
    await cut(b)
    await asyncio.sleep(0.5)
    gate.set()
    await asyncio.wait_for(work, 10)
    assert program.runs == 1 and (await b.record(made))["result"] == "ok"


@case
async def test_connections_that_keep_breaking(b: Bench):
    """Postgres ends every connection of the worker again and again, idle or not. Work still arrives once."""
    email = Email()
    made = await approved(b, email)
    others = [(await b.new(b.db, f"more-{i}", f"555-01{i:02}"))["execution_id"] for i in range(10)]
    work = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run())
    for i in range(30):
        await b.db.fetch(
            "select pg_terminate_backend(pid) from pg_stat_activity "
            "where datname = current_database() and pid <> pg_backend_pid()"
        )
        await asyncio.sleep(0.01 + (i % 7) / 100)
    for other in others:
        await until(b, other, lambda r: r["state"] == "WAITING" and r["actions"])
    record = await until(b, made, lambda r: r["actions"][0]["certainty"] in ("success", "unknown"))
    assert not work.done()
    work.cancel()
    assert len(email.sent) == 1 and len(record["actions"]) == 1


@case
async def test_a_slow_send_and_a_slow_agent_hold_up_nobody(b: Bench):
    """One worker admits, and many sends and agents run at once (effects.md, "Which worker admits and sends")."""
    gate = asyncio.Event()

    class SlowFirst(Email):
        async def send(self, payload: str, key: str, in_time: Any) -> Evidence:
            self.sent.append((key, payload))
            if len(self.sent) == 1:
                await gate.wait()
            return SENT

    async def act(activation: Any) -> dict:
        if any(event["payload"].get("text") == "slow agent" for event in activation.events):
            await gate.wait()
        return await ScriptedLeadAgent().run(activation)

    async def lead(key: str, phone: str) -> str:
        made = (await b.new(b.db, key, phone))["execution_id"]
        record = await until(b, made, lambda r: r["actions"])
        await b.yes(record["actions"][0]["id"], key=key)
        return made

    email = SlowFirst()
    work = asyncio.create_task(worker(b, Scripted(act), email).run())
    thinking = (await b.new(b.db, "slow", "slow agent"))["execution_id"]
    first = await lead("first", "555-0100")
    await until(b, first, lambda r: r["actions"][0]["certainty"] == "may have run")
    second = await lead("second", "555-0101")
    await until(b, second, lambda r: r["state"] == "COMPLETED")

    # The first send is still under way, so it is not an unknown result, and nobody asked or sent again.
    record = await b.record(first)
    assert (record["state"], record["actions"][0]["certainty"]) == ("WAITING", "may have run")
    assert record["actions"][0]["evidence"] == [] and len(email.sent) == 2
    assert (await b.record(thinking))["activation"]["runs"] == 1

    gate.set()
    await until(b, first, lambda r: r["state"] == "COMPLETED")
    await until(b, thinking, lambda r: r["state"] == "WAITING")
    work.cancel()
    assert len(email.sent) == 2


@case
async def test_a_full_database_does_not_lose_a_result(b: Bench):
    """Postgres refuses new connections for a while, just after the email went out."""
    real, refusals = store.connect, 0
    email = Email()
    made = await approved(b, email)

    async def connect(dsn: str) -> Any:
        nonlocal refusals
        if email.sent and refusals < 3:
            refusals += 1
            raise asyncpg.TooManyConnectionsError("sorry, too many clients already")
        return await real(dsn)

    store.connect = connect
    try:
        await worker(b, ScriptedLeadAgent(), email).run(until_idle=True)
    finally:
        store.connect = real
    record = await b.record(made)
    assert refusals == 3 and len(email.sent) == 1
    assert record["state"] == "COMPLETED" and record["actions"][0]["certainty"] == "success"
