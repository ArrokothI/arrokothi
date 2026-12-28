"""A preview sends nothing, whatever its agent asks for (docs/architecture/rules/catalog.md, `test.chat`)."""

import dataclasses
import itertools
import json
from typing import Any

from bench import CONTRACT, Bench, Breaks, case, refused
from test_worker import Email, worker

from arrokothi import serve
from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.kernel import consent, effects, inspection, requests
from arrokothi.kernel.store import upgrade_tables
from arrokothi.lab import OWNER, SCOPE
from arrokothi.values import canonical, example, misfit
from arrokothi.worker import Worker

LEAD = "I am Zoe, call me on 555-0100"


async def preview(b: Bench, text: str = LEAD, key: str = "p", *, run: bool = True) -> str:
    """The owner begins a preview, and the agent answers as far as it can."""
    b.policy = serve.for_page(b)
    made = await requests.create(
        b.db, b.policy, OWNER, key=key, scope=SCOPE, definition=b.definition, payload={"text": text}, preview=True
    )
    if run:
        await work(b)
    return made["execution_id"]


async def work(b: Bench, email: Any = None) -> None:
    await worker(b, ScriptedLeadAgent(), email or Email()).run(until_idle=True)


async def yes(b: Bench, execution: str, approve: bool = True) -> dict:
    """The person who plays decides, with what the record shows about the action that waits."""
    [action] = [a for a in (await b.record(execution))["actions"] if a["state"] == "waits"]
    return await consent.decide(
        b.db, b.policy, OWNER, action["id"], key="d", request_hash=action["request_hash"], approve=approve
    )


@case
async def test_a_preview_sends_nothing(b: Bench):
    made, email = await preview(b), Email()
    [action] = (await b.record(made))["actions"]
    assert action["state"] == "waits" and action["approver"] == OWNER
    await yes(b, made)
    await work(b, email)

    record = await b.record(made)
    [action] = record["actions"]
    assert email.sent == [] and email.asked == 0
    assert record["preview"] is True and action["state"] == "done"
    [evidence] = action["evidence"]
    assert (evidence["reporter"], evidence["result"]) == ("simulation", {"message_id": "simulated"})
    assert "nothing was sent" in evidence["note"] and evidence["result_valid"] is True
    assert await b.db.fetchval("select adapter from action_attempt") == effects.SIMULATED
    # The agent goes on as after a real email.
    assert record["events"][-1]["kind"] == "action.result" and record["events"][-1]["payload"]["certainty"] == "success"
    assert record["state"] == "COMPLETED"


@case
async def test_a_no_in_a_preview(b: Bench):
    made = await preview(b)
    await yes(b, made, False)
    await work(b)
    [action] = (await b.record(made))["actions"]
    assert (action["state"], action["disposition"], action["attempts"]) == ("not done", "denied", [])


@case
async def test_admission_never_hands_out_an_action_of_a_preview(b: Bench):
    """The worker that sends gets nothing to send, so no mistake in it can."""
    made = await preview(b)
    await yes(b, made)
    await effects.take_admission_lock(b.db)
    here = b.worker()
    # Even a worker that has no adapter answers it. An action of a real conversation waits for its adapter.
    assert await effects.admit(b.db, b.policy, here.id, [], margin=60) == effects.SIMULATED
    assert await effects.admit(b.db, b.policy, here.id, ["email:leads-mailbox"], margin=60) is None
    assert await effects.uncertain(b.db) == []


@case
async def test_a_simulated_answer_is_accepted_whole_or_not_at_all(b: Bench):
    """So a crash leaves no action of a preview whose result nobody knows."""
    made = await preview(b)
    await yes(b, made)
    await effects.take_admission_lock(b.db)
    for after in itertools.count():
        try:
            await effects.admit(Breaks(b.db, after), b.policy, b.worker().id, [], margin=60)
            break
        except ConnectionError:
            [action] = (await b.record(made))["actions"]
            assert (action["certainty"], action["attempts"]) == ("no attempt", [])
    [action] = (await b.record(made))["actions"]
    assert after > 5 and action["certainty"] == "success"


@case
async def test_a_preview_stays_one_for_good(b: Bench):
    """It is a fact about the Execution, and no setting of a worker. A real conversation beside it is not touched."""
    made, email = await preview(b), Email()
    await yes(b, made)
    real = (await b.new(b.db, "real", LEAD + "!"))["execution_id"]
    await work(b, email)
    await b.yes((await b.inbox(b.db))[0]["request"]["action_id"], key="other")
    await work(b, email)
    [(key, payload)] = email.sent
    [action] = (await b.record(real))["actions"]
    assert key == action["id"] and "555-0100" in payload
    assert (await b.record(real))["preview"] is False and action["simulated"] is False
    assert [report["reporter"] for report in action["evidence"]] == ["adapter:email:leads-mailbox"]


@case
async def test_the_owner_plays_everybody_who_decides(b: Bench):
    """A blueprint can leave the yes to the visitor. In a preview there is none, so whoever runs it decides."""
    version = b.operation["version"]
    b.definition = "visitor@1"
    use = {"name": "send_email", "version": version, "fixed": {"to": "owner@example.test"}, "label": "Your message"}
    await effects.declare_definition(
        b.db, "visitor@1", {"runtime_contract": CONTRACT, "operations": [use | {"approver": consent.VISITOR}]}
    )
    made = await preview(b)
    [action] = (await b.record(made))["actions"]
    assert action["approver"] == OWNER
    await yes(b, made)
    await work(b)
    assert (await b.record(made))["actions"][0]["state"] == "done"
    # Outside a preview, the owner cannot take the visitor's place.
    real = (await b.new(b.db, "real", LEAD + "!"))["execution_id"]
    await work(b)
    [action] = (await b.record(real))["actions"]
    async with refused("not_allowed", "not yours to decide"):
        await consent.decide(
            b.db, b.policy, OWNER, action["id"], key="d", request_hash=action["request_hash"], approve=True
        )


class Calculator:
    """A tool that sends nothing out."""

    name, account, timeout = "calculator", "here", 1.0

    def __init__(self) -> None:
        self.asked: list[str] = []

    async def send(self, payload: str, key: str, in_time: Any) -> effects.Evidence:
        self.asked.append(payload)
        return effects.Evidence("success", {"sum": sum(json.loads(payload)["numbers"])})

    async def look_up(self, payload: str, key: str) -> None:
        return None


@case
async def test_a_preview_really_carries_out_what_stays_inside(b: Bench):
    """A search is simulated like an email, because its words leave. Only the calculation is real."""
    numbers = {"type": "object", "properties": {"numbers": {"type": "array", "items": {"type": "number"}}}}
    add = {
        **b.operation, "name": "add", "input": numbers, "touches": consent.STAYS, "adapter": "calculator",
        "output": {"type": "object", "properties": {"sum": {"type": "number"}}, "required": ["sum"]}, "account": "here",
    }  # fmt: skip
    await effects.declare_operation(b.db, add)
    await effects.declare_operation(b.db, add | {"name": "search", "touches": consent.READS, "adapter": "search"})
    version = b.operation["version"]
    uses = [{"name": name, "version": version} for name in ("send_email", "search", "add")]
    b.definition = "all@1"
    b.policy = dataclasses.replace(serve.for_page(b), operations={SCOPE: {f"{use['name']}@{version}" for use in uses}})
    await effects.declare_definition(b.db, "all@1", {"runtime_contract": CONTRACT, "operations": uses})
    made = (
        await requests.create(b.db, b.policy, OWNER, key="p", scope=SCOPE, definition="all@1", payload={}, preview=True)
    )["execution_id"]
    wanted = [{**use, "operation": use["name"], "key": use["name"], "arguments": {"numbers": [2, 3]}} for use in uses]
    for each in wanted:
        del each["name"]
    wanted[0]["arguments"] = {"to": "a@b.test", "subject": "s", "body": "b"}
    handed, token = await b.activation()
    assert handed.touches == {f"{use['name']}@{version}": each for use, each in zip(uses, consent.KINDS, strict=True)}
    await b.accept(b.outcome(handed, effects=wanted), token)

    email, calculator = Email(), Calculator()
    await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [email], poll=0.02).run(until_idle=True)
    actions = {action["operation"]: action for action in (await b.record(made))["actions"]}
    assert actions["add"]["state"] == "waits"  # for a worker that can really do it
    await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [email, calculator], poll=0.02).run(until_idle=True)
    actions = {action["operation"]: action for action in (await b.record(made))["actions"]}
    assert {name: action["simulated"] for name, action in actions.items()} == {
        "send_email": True, "search": True, "add": False,
    }  # fmt: skip
    assert {action["state"] for action in actions.values()} == {"done"}
    assert email.sent == [] and len(calculator.asked) == 1
    [report] = actions["add"]["evidence"]
    assert report["result"] == {"sum": 5} and report["reporter"] == "adapter:calculator:here"
    assert actions["search"]["evidence"][0]["reporter"] == "simulation"
    # The exact request says which of them are simulated.
    execution = dict(await b.db.fetchrow("select * from execution"))
    row = await b.db.fetchrow("select * from action where operation = 'add'")
    asked = consent.exact_request(execution, row["id"], add, {"numbers": [2, 3]})
    assert "simulated" not in asked and effects.fingerprint(asked) == row["request_hash"]


@case
async def test_whoever_runs_a_preview_decides_there_and_nowhere_else(b: Bench):
    """Also without the power to decide. Somebody who has that power is not asked in another person's preview."""
    b.policy = serve.for_page(b)
    b.policy.powers[SCOPE]["assistant"] = {"create", "input", "inspect"}

    async def begin(key: str, preview: bool) -> str:
        made = await requests.create(
            b.db, b.policy, "assistant", key=key, scope=SCOPE, definition=b.definition,
            payload={"text": f"{LEAD} {key}"}, preview=preview,
        )  # fmt: skip
        await work(b)
        return made["execution_id"]

    async def says_yes(who: str, execution: str) -> None:
        [action] = (await b.record(execution))["actions"]
        await consent.decide(
            b.db, b.policy, who, action["id"], key="d", request_hash=action["request_hash"], approve=True
        )

    tried, real = await begin("p", True), await begin("r", False)
    async with refused("not_allowed", "not yours to decide"):
        await says_yes(OWNER, tried)
    async with refused("not_allowed"):
        await says_yes("assistant", real)
    await says_yes("assistant", tried)
    await work(b)
    assert (await b.record(tried))["actions"][0]["state"] == "done"

    again = await begin("again", True)
    await says_yes("assistant", again)
    b.policy.powers[SCOPE]["assistant"] = {"input", "inspect"}  # and may not run previews any more
    await work(b)
    [action] = (await b.record(again))["actions"]
    assert action["disposition"] == "refused" and "no longer satisfies" in action["reason"]


@case
async def test_a_yes_in_a_preview_covers_nothing_real(b: Bench):
    """The exact request says that it is simulated, so its hash is never the one of a real request."""
    made = await preview(b)
    row = await b.db.fetchrow("select * from action")
    execution = dict(await b.db.fetchrow("select * from execution"))
    assert str(execution["id"]) == made
    asked = consent.exact_request(execution, row["id"], b.operation, json.loads(row["arguments"]))
    assert asked["simulated"] is True and effects.fingerprint(asked) == row["request_hash"]
    real = consent.exact_request(execution | {"preview": False}, row["id"], b.operation, asked["arguments"])
    assert "simulated" not in real and effects.fingerprint(real) != row["request_hash"]


@case
async def test_a_preview_is_refused_what_the_real_one_is_refused(b: Bench):
    made = await preview(b)
    allowed = b.policy
    b.policy = dataclasses.replace(allowed, operations={SCOPE: set()})
    await b.db.execute("update action set disposition = 'open', approver = null")
    await work(b)
    [action] = (await b.record(made))["actions"]
    assert action["disposition"] == "refused" and "current policy does not allow" in action["reason"]

    # Two people would have to say yes. In a preview it is one, but the answer is the same.
    asks = {"scope": SCOPE, "preview": True, "principal": OWNER}
    name = f"send_email@{b.operation['version']}"
    two = dataclasses.replace(allowed, approvers={name: "somebody-else"})
    async with refused("not_allowed", "two people"):
        consent.whose_yes(two, asks, name, consent.VISITOR)
    assert consent.whose_yes(two, asks, name, None) == OWNER
    assert consent.whose_yes(allowed, asks, name, None) is None


@case
async def test_the_inbox_leaves_previews_out(b: Bench):
    made = await preview(b)
    assert await b.inbox(b.db) == [] and await b.list(b.db) == []
    assert (await b.record(made))["actions"][0]["state"] == "waits"
    for only in ({"undelivered": True}, {"unknown": True}, {"held": True}, {"definition": b.definition}):
        assert await inspection.executions(b.db, b.policy, OWNER, **only) == []
    _, now = await inspection.follow(b.db, b.policy, OWNER, made)
    assert now["preview"] is True  # whoever has it on the screen can see what it is


@case
async def test_a_repeat_returns_the_same_preview(b: Bench):
    made = await preview(b, run=False)
    assert await preview(b, run=False) == made
    async with refused("conflict"):  # the same key for a real conversation is another request
        await requests.create(
            b.db, b.policy, OWNER, key="p", scope=SCOPE, definition=b.definition, payload={"text": LEAD}
        )


@case
async def test_a_database_from_before_there_were_previews(b: Bench):
    made = (await b.new(b.db, "k", LEAD))["execution_id"]
    await b.db.execute("alter table execution drop column preview")
    await b.db.execute("alter table definition drop column published")
    await upgrade_tables(b.db)
    await upgrade_tables(b.db)  # as at every start
    await b.db.reload_schema_state()  # a real start has new connections
    assert (await b.record(made))["preview"] is False
    await b.new(b.db, "k2", "What was there counts as published")
    await preview(b, "I am Tom, 555-0101")


def test_a_simple_value_for_a_schema() -> None:
    text = {"type": "string"}
    for schema, value in [
        ({}, None),
        (text, "simulated"),
        ({"type": "string", "maxLength": 4}, "simu"),
        ({"type": "string", "minLength": 12}, "simulated..."),
        ({"enum": ["booked", "taken"]}, "booked"),
        ({"const": 7}, 7),
        ({"const": None}, None),
        ({"type": "boolean"}, True),
        ({"type": "null"}, None),
        ({"type": ["integer", "null"], "minimum": 3}, 3),
        ({"type": "number", "maximum": -1.5}, -1.5),
        ({"type": "number", "minimum": -5, "maximum": -2}, -2),
        ({"type": "number", "minimum": -5, "maximum": 5}, 0),
        ({"type": "array", "items": text}, []),
        ({"type": "array", "items": text, "minItems": 2}, ["simulated", "simulated"]),
        ({"type": "object", "properties": {"a": text, "b": text}, "required": ["b"]}, {"b": "simulated"}),
        ({"type": "object", "properties": {"a": True}, "required": ["a"]}, {"a": None}),
        ({"properties": {"a": {"type": "object", "required": ["x"]}}, "required": ["a"]}, {"a": {"x": None}}),
    ]:
        assert example(schema) == value and misfit(schema, value) is None, schema
        assert canonical(example(schema)) == canonical(value)


@case
async def test_nobody_makes_a_preview_who_may_not_create(b: Bench):
    b.policy = dataclasses.replace(b.policy, powers={SCOPE: {OWNER: {"inspect", "decide"}}})
    async with refused("not_allowed"):
        await requests.create(
            b.db, b.policy, OWNER, key="p", scope=SCOPE, definition=b.definition, payload={}, preview=True
        )


@case
async def test_a_worker_with_other_adapters_answers_a_preview(b: Bench):
    """No service is needed to try an agent, also not one that is down or not there yet."""
    made = await preview(b)
    await yes(b, made)
    await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [], poll=0.02).run(until_idle=True)
    assert (await b.record(made))["state"] == "COMPLETED"
