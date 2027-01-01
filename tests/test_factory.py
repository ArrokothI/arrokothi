"""The factory: agents as data (docs/architecture/18-building-a-blueprint.md and docs/architecture/rules/catalog.md)."""

import ast
import asyncio
import dataclasses
import itertools
import json
import uuid
from pathlib import Path
from typing import Any

from bench import Bench, Breaks, case, refused
from provider import Provider, answer, call, chat_worker, filled, gateway, say
from test_agent import told
from test_fields import said
from test_service import serving
from test_worker import Email

import arrokothi
from arrokothi import serve
from arrokothi.agents.loop import AgentLoop
from arrokothi.factory import blueprints, card, program
from arrokothi.factory.blueprints import NOBODY, Factory
from arrokothi.kernel import effects, exchange, requests
from arrokothi.kernel.consent import VISITOR
from arrokothi.kernel.effects import Evidence
from arrokothi.kernel.store import pool
from arrokothi.lab import OWNER, SCOPE
from arrokothi.worker import Worker

SRC = Path(arrokothi.__file__).parent
TO = "owner@example.test"
ABOUT = "We plan gardens. A first visit is free."
PHONE = {"name": "Phone number", "type": "text", "required": True}


def factory(b: Bench, db: Any = None) -> Factory:
    if "create" not in b.policy.powers[SCOPE][OWNER]:
        b.policy = serve.for_page(b)
    return Factory(db or b.db, b.policy, OWNER, SCOPE, b.defaults)


async def lead_agent(f: Factory, name: str = "Leads") -> dict[str, Any]:
    """An agent like the lab's, made only with the factory's functions."""
    made = (await f.create(name, name))["blueprint"]
    await f.set_instructions(made, ABOUT)
    await f.set_model(made, "claude-opus-5-6")  # which the stand-in plays
    await f.set_spending_cap(made, "1.00")
    await f.set_fields(made, [PHONE])
    return await f.add_tool(made, "send_email", fixed={"to": TO}, at_most=2)


async def acts(b: Bench, definition: str, *proposals: dict) -> list[dict]:
    """A program of this version asks for these actions in one conversation. What became of them at once."""
    made = await requests.create(
        b.db, b.policy, OWNER, key=uuid.uuid4().hex, scope=SCOPE, definition=definition, payload={"text": "hello"}
    )
    handed = await exchange.dispatch(b.db, [AgentLoop.contract])
    assert handed is not None and handed[0].execution_id == made["execution_id"]
    await b.accept(b.outcome(handed[0], effects=list(proposals)), handed[1])
    return (await b.record(made["execution_id"]))["actions"]


# ------------------------------------------------------------------------------ drafts


@case
async def test_a_new_draft_has_the_defaults_that_the_workspace_shows(b: Bench):
    f = factory(b)
    there = await f.workspace()
    assert there["approvers"] == [OWNER, VISITOR] and there["defaults"]["approver"] == OWNER
    assert [(tool["name"], set(tool["input"]["properties"]), tool["where"]) for tool in there["tools"]] == [
        ("send_email", {"to", "subject", "body"}, ["to"])
    ]
    made = await f.create("k", "  Garden chat ")
    assert made["name"] == "Garden chat" and made["published"] is None
    assert {part: made["draft"][part] for part in ("model", "spending_cap_usd")} == {
        part: there["defaults"][part] for part in ("model", "spending_cap_usd")
    }

    await f.set_instructions(made["blueprint"], ABOUT)
    again = await f.create("k", "Garden chat")  # the first answer was lost, and work went on meanwhile
    assert again["blueprint"] == made["blueprint"] and again["draft"]["instructions"] == ABOUT
    other = await f.create("k2", "Other")
    assert [one["name"] for one in await f.blueprints()] == ["Other", "Garden chat"]
    await f.rename(made["blueprint"], "Gardens")
    renamed = await f.open(made["blueprint"])
    assert (renamed["name"], renamed["hash"]) == ("Gardens", again["hash"])  # the name is no part of what runs
    assert (await f.open(other["blueprint"]))["name"] == "Other"
    for unknown in (str(uuid.uuid4()), "leads"):
        async with refused("not_found"):
            await f.open(unknown)
    assert (await f.create("k3"))["name"] == "New agent"  # until somebody has a better name, or the wizard


def test_where_a_tool_sends_something() -> None:
    """A model must not guess that. So the form asks a person to fix it, and the wizard asks for it, too."""
    takes = dict.fromkeys(("to", "Cc", "subject", "emails", "tomorrow", "phone", "body"), {"type": "string"})
    assert blueprints._where({"properties": takes | {"number": {"type": "integer"}, "url": {}}}) == [
        "to", "Cc", "emails", "phone",
    ]  # fmt: skip
    assert blueprints._where({"type": "object"}) == []


@case
async def test_a_request_key_makes_one_blueprint(b: Bench):
    f = factory(b)
    made = (await f.create("k", "Leads"))["blueprint"]
    async with refused("conflict", "already used"):  # it says so, instead of returning the one with another name
        await f.create("k", "Callers")
    await f.rename(made, "Garden leads")
    again = await f.create("k", " Leads ")  # the same request, and the blueprint as it is now
    assert (again["blueprint"], again["name"]) == (made, "Garden leads")
    of_another = await dataclasses.replace(f, caller="another-builder").create("k", "Callers")
    assert of_another["blueprint"] != made  # whose key it is counts too
    async with pool(b.dsn) as connections:

        async def at_once() -> str:
            async with connections.acquire() as db:
                return (await factory(b, db).create("k2", "Shop"))["blueprint"]

        assert len(set(await asyncio.gather(*(at_once() for _ in range(5))))) == 1
    assert len(await f.blueprints()) == 3


@case
async def test_blueprints_of_an_older_version_stay(b: Bench):
    """There, a blueprint kept its request key itself, and none could be archived."""
    f = factory(b)
    made = await lead_agent(f)
    await b.db.execute("alter table blueprint drop column archived_at, add column request_key text unique")
    await b.db.execute("update blueprint set request_key = 'old'")
    await b.db.execute("alter table blueprint alter column request_key set not null")
    for _ in range(2):  # at every start
        await blueprints.create_tables(b.db)
    await b.db.reload_schema_state()  # a real start has new connections
    assert await f.open(made["blueprint"]) == made and made["archived_at"] is None
    await f.create("new", "Callers")
    assert [each["name"] for each in await f.blueprints()] == ["Callers", "Leads"]


@case
async def test_each_function_changes_its_part_only(b: Bench):
    f = factory(b)
    made = (await f.create("k", "Leads"))["blueprint"]
    before = await f.open(made)
    for part, change in [
        ("instructions", lambda: f.set_instructions(made, ABOUT)),
        ("opening", lambda: f.set_opening(made, "Hello!", ["What does it cost?"])),
        ("opening", lambda: f.set_opening(made, "Hello!", [{"question": "What does it cost?", "answer": "Nothing."}])),
        ("model", lambda: f.set_model(made, "claude-haiku-5-5")),
        ("model", lambda: f.set_model(made, "claude-haiku-5-5", 2000, "high")),
        ("spending_cap_usd", lambda: f.set_spending_cap(made, "0.2")),
        ("fields", lambda: f.set_fields(made, [PHONE])),
        ("tools", lambda: f.add_tool(made, "send_email", fixed={"to": TO})),
        ("tools", lambda: f.add_tool(made, "send_email", approver=VISITOR, label="Your message", at_most=1)),
        ("tools", lambda: f.remove_tool(made, "send_email")),
    ]:
        after = await change()
        assert {name for name in after["draft"] if after["draft"][name] != before["draft"][name]} == {part}
        assert after["hash"] != before["hash"] and after["blueprint"] == made
        assert (await change())["hash"] == after["hash"]  # the same again changes nothing
        before = after
    assert before["draft"]["spending_cap_usd"] == "0.20" and before["draft"]["tools"] == []
    assert before["draft"]["model"] == {"name": "claude-haiku-5-5", "max_tokens": 2000, "effort": "high"}


@case
async def test_a_question_can_have_a_prepared_answer(b: Bench):
    f = factory(b)
    made = (await f.create("k", "Leads"))["blueprint"]
    asked = [
        " Where? ", {"question": "How long?", "answer": "  "},
        {"question": "When?", "answer": " Mondays ", "exact": False},
        {"question": "What does it cost?", "answer": "60 euros.", "exact": True},
    ]  # fmt: skip
    after = await f.set_opening(made, "", asked)
    assert after["draft"]["opening"]["questions"] == [
        "Where?", "How long?", {"question": "When?", "answer": "Mondays"},
        {"question": "What does it cost?", "answer": "60 euros.", "exact": True},
    ]  # fmt: skip
    assert (await f.set_opening(made, "", after["draft"]["opening"]["questions"])) == after


@case
async def test_a_change_can_name_what_it_replaces(b: Bench):
    """So nobody's work is overwritten unnoticed (catalog.md, rule 11). Ann and Ben both look at the same part, and
    then change it."""
    f = factory(b)
    made = (await lead_agent(f))["blueprint"]

    def tool(agent: dict) -> dict | None:
        return next((use for use in agent["draft"]["tools"] if use["name"] == "send_email"), None)

    async def use(blueprint: str, most: int | None, **more: Any) -> dict:
        if most is None:
            return await f.remove_tool(blueprint, "send_email", **more)
        return await f.add_tool(blueprint, "send_email", at_most=most, **more)

    async def book(blueprint: str, name: str, **more: Any) -> dict:
        return await f.set_opening(blueprint, "Hello!", [name], **more)

    async def field(blueprint: str, name: str, **more: Any) -> dict:
        return await f.set_fields(blueprint, [{**PHONE, "name": name}], **more)

    for part, put, old, anns, bens in [
        (lambda agent: agent["name"], f.rename, "Old", "Ann's", "Ben's"),
        (lambda agent: agent["draft"]["instructions"], f.set_instructions, "Old", "Ann's", "Ben's"),
        (lambda agent: agent["draft"]["opening"], book, "Old", "Ann's", "Ben's"),
        (lambda agent: agent["draft"]["fields"], field, "Old", "Ann's", "Ben's"),
        (lambda agent: agent["draft"]["model"], f.set_model, *list(program._EFFORT), "claude-opus-5-6"),
        (lambda agent: agent["draft"]["spending_cap_usd"], f.set_spending_cap, "1.00", "2.00", "3.00"),
        (tool, use, 1, 2, 3),
        (tool, use, 1, None, 3),  # Ann takes it out
        (tool, use, None, 2, 3),  # both add it
        (tool, use, 1, 2, None),  # Ben takes it out
    ]:
        seen = part(await put(made, old))
        after = await put(made, anns, replaces=seen)
        assert part(after) != seen
        async with refused("conflict", "Look at it again") as no:
            await put(made, bens, replaces=seen)
        assert no.value.more == {"now": part(after)}  # which Ben has to see
        assert await f.open(made) == after
        assert await put(made, anns, replaces=seen) == after  # the answer to Ann's change got lost
        assert part(await put(made, bens, replaces=part(after))) != part(after)  # Ben has seen both, and decides
        assert part(await put(made, old)) == seen  # whoever does not name it overwrites it


@case
async def test_only_what_is_really_the_same_counts_as_done(b: Bench):
    """In Python, 1 and True are equal. In JSON they are not."""
    await effects.declare_operation(b.db, {**BOOKING, "input": {"type": "object", "properties": {"hour": {}}}})
    factory(b)
    b.policy = dataclasses.replace(b.policy, operations={SCOPE: {"book_appointment@1"}})
    f = factory(b)
    made = (await f.create("k", "Practice"))["blueprint"]
    [one] = (await f.add_tool(made, "book_appointment", fixed={"hour": 1}))["draft"]["tools"]
    [yes] = (await f.add_tool(made, "book_appointment", fixed={"hour": True}, replaces=one))["draft"]["tools"]
    assert yes["fixed"]["hour"] is True
    async with refused("conflict"):
        await f.remove_tool(made, "book_appointment", replaces=one)


@case
async def test_wrong_values_change_nothing(b: Bench):
    f = factory(b)
    draft = await lead_agent(f)
    made = draft["blueprint"]
    for change, why in [
        (lambda: f.rename(made, "  "), "needs a name"),
        (lambda: f.create("k", "x" * 101), "at most 100"),
        (lambda: f.set_instructions(made, "x" * 50_001), "at most 50000"),
        (lambda: f.set_opening(made, "x" * 501, []), "at most 500"),
        (lambda: f.set_opening(made, "", ["a", "b", "c", "d", "e"]), "at most 4 questions"),
        (lambda: f.set_opening(made, "", ["a", " a "]), "all different"),
        (lambda: f.set_opening(made, "", [" "]), "none empty"),
        (lambda: f.set_opening(made, "", [{"question": " ", "answer": "Yes."}]), "none empty"),
        (lambda: f.set_opening(made, "", ["a", {"question": "a", "answer": "Yes."}]), "all different"),
        (lambda: f.set_opening(made, "", [{"question": "a", "answer": "x" * 2001}]), "at most 2000"),
        (lambda: f.set_opening(made, "", [{"question": "a", "answer": " ", "exact": True}]), "no answer is prepared"),
        (lambda: f.set_model(made, "gpt-9"), "not on the price list"),
        (lambda: f.set_model(made, "claude-opus-5-6", 0), "1 to 32000"),
        (lambda: f.set_model(made, "claude-opus-5-6", None, "huge"), "an effort is"),
        (lambda: f.set_spending_cap(made, "0"), "not an amount"),
        (lambda: f.set_spending_cap(made, "0.005"), "whole cents"),
        (lambda: f.set_fields(made, [PHONE, PHONE]), ""),
        (lambda: f.set_fields(made, [{"name": "Day", "type": "date", "required": True}]), ""),
        (lambda: f.add_tool(made, "send_letter"), "no tool send_letter"),
        (lambda: f.add_tool(made, "send_email", version="9"), "no tool send_email"),
        (lambda: f.add_tool(made, "send_email", fixed={"cc": TO}), "takes no cc"),
        (lambda: f.add_tool(made, "send_email", fixed={"to": 7}), "to does not fit"),
        (lambda: f.add_tool(made, "send_email", at_most=0), "from 1"),
        (lambda: f.add_tool(made, "send_email", approver=VISITOR), "needs a label"),
    ]:
        async with refused("invalid", why):
            await change()
    for nobody in ("website", "somebody"):  # neither may decide here
        async with refused("not_allowed", f"{nobody} cannot approve"):
            await f.add_tool(made, "send_email", approver=nobody)
    assert (await f.open(made))["hash"] == draft["hash"]


# ------------------------------------------------------------------- trying and publishing


@case
async def test_what_a_person_looked_at_is_what_gets_published(b: Bench):
    f = factory(b)
    seen = await lead_agent(f)
    made = seen["blueprint"]
    changed = await f.add_tool(made, "send_email", fixed={"to": "else@example.test"})  # somebody else, meanwhile
    async with refused("conflict", "Look at it again"):
        await f.publish(made, seen["hash"])
    async with refused("conflict", "Look at it again"):
        await f.chat(made, seen["hash"], "t", "hello")
    assert (await f.versions(made))["versions"] == [] and await b.db.fetchval("select count(*) from execution") == 0

    first = await f.publish(made, changed["hash"])
    assert (first["number"], first["hash"], first["published_by"]) == (1, changed["hash"], OWNER)
    assert (await f.open(made))["published"] == first == await f.publish(made, changed["hash"])
    back = await f.add_tool(made, "send_email", fixed={"to": TO}, at_most=2)
    async with refused("conflict", "version 1 is exactly this already"):  # whether it is a late repeat or an old card
        await f.publish(made, changed["hash"])
    second = await f.publish(made, back["hash"])
    assert second["number"] == 2 and back["hash"] == seen["hash"]
    async with refused("conflict"):
        await f.publish(made, changed["hash"])  # no repeat any more: it would bring the older one back unseen
    assert [version["number"] for version in (await f.versions(made))["versions"]] == [2, 1]


@case
async def test_a_draft_that_cannot_run_is_not_published(b: Bench):
    f = factory(b)
    made = (await f.create("k", "Leads"))["blueprint"]
    empty = await f.open(made)
    assert (await f.validate(made))["problems"] == ["It has no instructions."]
    async with refused("invalid", "It has no instructions."):
        await f.publish(made, empty["hash"])
    async with refused("invalid", "It has no instructions."):
        await f.chat(made, empty["hash"], "t", "hello")

    await f.set_instructions(made, ABOUT)
    draft = await f.add_tool(made, "send_email")
    assert await f.validate(made) == {"hash": draft["hash"], "problems": [], "warnings": []}
    b.policy = dataclasses.replace(b.policy, operations={SCOPE: set()})  # the deployment takes the tool away
    [problem] = (await factory(b).validate(made))["problems"]
    assert "send_email cannot be used" in problem
    async with refused("invalid", "send_email cannot be used"):
        await factory(b).publish(made, draft["hash"])


@case
async def test_a_cap_that_is_too_small_is_noticed(b: Bench):
    f = factory(b)
    made = (await lead_agent(f))["blueprint"]
    for cap, problems, warnings in [("0.05", 1, 0), ("0.20", 0, 1), ("1.00", 0, 0)]:
        await f.set_spending_cap(made, cap)
        found = await f.validate(made)
        assert (len(found["problems"]), len(found["warnings"])) == (problems, warnings), found
        assert all(f"${cap}" in said for said in found["problems"] + found["warnings"])
    # Long instructions are part of every request.
    await f.set_model(made, "gemini-3.5-flash-lite")
    await f.set_spending_cap(made, "0.05")
    assert (await f.validate(made))["warnings"] == []
    await f.set_instructions(made, "Our plants. " * 4000)
    [warning] = (await f.validate(made))["warnings"]
    assert "covers only about" in warning


@case
async def test_publishing_at_the_same_time_makes_one_version(b: Bench):
    draft = await lead_agent(factory(b))

    async def publish() -> dict:
        async with connections.acquire() as db:
            return await factory(b, db).publish(draft["blueprint"], draft["hash"])

    async with pool(b.dsn) as connections:
        versions = await asyncio.gather(*(publish() for _ in range(5)))
    assert versions[0]["number"] == 1 and all(version == versions[0] for version in versions)


@case
async def test_two_people_do_not_undo_each_others_work(b: Bench):
    f = factory(b)
    made = (await lead_agent(f))["blueprint"]
    async with pool(b.dsn) as connections, connections.acquire() as db:
        async with b.db.transaction():
            await f.set_instructions(made, "Written by Ann")  # and not yet confirmed
            other = asyncio.create_task(factory(b, db).set_opening(made, "Written by Ben", []))
            await asyncio.sleep(0.2)
            assert not other.done()
        both = (await other)["draft"]
        assert (both["instructions"], both["opening"]["greeting"]) == ("Written by Ann", "Written by Ben")
        for change, seen in [("set_instructions", "Written by Ann"), ("rename", "Leads")]:
            async with b.db.transaction():
                await getattr(f, change)(made, "Ann again", replaces=seen)
                other = asyncio.create_task(getattr(factory(b, db), change)(made, "Ben again", replaces=seen))
                await asyncio.sleep(0.2)
                assert not other.done()
            async with refused("conflict"):  # he waited for her, and then looked at what stands there
                await other


@case
async def test_whatever_breaks_off_leaves_nothing_half_done(b: Bench):
    f = factory(b)
    draft = await lead_agent(f)
    made, seen = draft["blueprint"], draft["hash"]
    tables = ("definition", "execution", "event", "blueprint_version", "blueprint", "request")

    async def rows() -> list[int]:
        return [await b.db.fetchval(f"select count(*) from {table}") for table in tables]

    before = await rows()
    for act, more in [
        (lambda f: f.set_instructions(made, "Something else"), [0, 0, 0, 0, 0, 0]),
        (lambda f: f.chat(made, seen, "t", "hello"), [1, 1, 1, 0, 0, 1]),
        (lambda f: f.publish(made, seen), [0, 0, 0, 1, 0, 0]),
        (lambda f: f.create("another", "Callers"), [0, 0, 0, 0, 1, 1]),
    ]:
        await f.set_instructions(made, ABOUT)
        for after in itertools.count():
            try:
                await act(factory(b, Breaks(b.db, after)))
                break
            except ConnectionError:
                assert await rows() == before and (await f.open(made))["hash"] == seen
        assert after > 2
        before = [old + new for old, new in zip(before, more, strict=True)]
        assert await rows() == before


@case
async def test_a_published_version_never_changes(b: Bench):
    f = factory(b)
    draft = await lead_agent(f)
    made = draft["blueprint"]
    first = await f.publish(made, draft["hash"])
    began = await requests.create(
        b.db, b.policy, OWNER, key="k", scope=SCOPE, definition=first["definition"], payload={"text": "hello"}
    )
    content = await b.db.fetchval("select content from definition where id = $1", first["definition"])
    assert json.loads(content) == program.content(draft["draft"])

    await f.set_instructions(made, "We plan big gardens.")
    after = await f.remove_tool(made, "send_email")
    second = await f.publish(made, after["hash"])
    assert second["definition"] != first["definition"]
    assert content == await b.db.fetchval("select content from definition where id = $1", first["definition"])
    [handed, _] = await exchange.dispatch(b.db, [AgentLoop.contract])  # a running conversation keeps its version
    assert handed.execution_id == began["execution_id"] and handed.program == json.loads(content)

    difference = {part["part"]: part for part in (await f.versions(made, 1, 2))["difference"]}
    assert set(difference) == {"instructions", "tools"}
    assert difference["instructions"] | {"part": 0} == {"part": 0, "before": ABOUT, "after": "We plan big gardens."}
    async with refused("not_found", "no version 3"):
        await f.versions(made, 1, 3)


# ----------------------------------------------------------------------------- the card


@case
async def test_the_card_says_what_admission_enforces(b: Bench):
    """Each tool with its limits, the line on the card, and what then happens to a program that wants more."""
    f = factory(b)
    made = (await lead_agent(f))["blueprint"]
    fill = "(the agent fills in body, subject and to)"
    label = {"label": "Your message"}
    for use, line, approver in [
        ({}, f"send email {fill}, after the business owner approves", OWNER),
        (
            {"approver": NOBODY, "at_most": 3},
            f"send email {fill}, without anybody's approval, at most 3 times in one conversation",
            None,
        ),
        (
            {"approver": VISITOR, "fixed": {"to": TO}, "at_most": 1} | label,
            f'send email, always with to "{TO}" (the agent fills in body and subject), after the visitor of the '
            "conversation approves, at most once in one conversation",
            VISITOR,
        ),
        (
            {"approver": NOBODY, "fixed": {"to": TO, "subject": "S", "body": "B"}, "at_most": 2},
            f'send email, always with body "B", subject "S" and to "{TO}", without anybody\'s approval, at most twice '
            "in one conversation",
            None,
        ),
    ]:
        draft = await f.add_tool(made, "send_email", **use)
        shown = await f.card(made)
        assert shown["can"] == [line] and shown["hash"] == draft["hash"]
        assert shown["cannot"] == ["act outside in any other way"]
        assert shown["spends"] == ["at most $1.00 on model calls in one conversation"]

        version = (await f.publish(made, draft["hash"]))["definition"]
        fixed, limit = use.get("fixed", {}), use.get("at_most", 4)
        wanted = [b.email(str(i), **{"body": f"{i}", **fixed}) for i in range(5)]
        actions = await acts(b, version, *wanted)
        assert [action["approver"] for action in actions[:limit]] == [approver] * limit
        assert {action["disposition"] for action in actions[:limit]} == {"waiting for approval" if approver else "open"}
        beyond = actions[limit:] if "at_most" in use else []
        assert all(action["disposition"] == "refused" and "limit" in action["reason"] for action in beyond)
        for name in fixed:
            [other] = await acts(b, version, b.email("x", **{**fixed, name: "other"}))
            assert other["disposition"] == "refused" and name in other["reason"]


@case
async def test_a_tool_that_is_not_on_the_card_is_refused(b: Bench):
    await effects.declare_operation(b.db, {**b.operation, "name": "note"})
    note = f"note@{b.operation['version']}"
    f = factory(b)
    b.policy = dataclasses.replace(b.policy, operations={SCOPE: b.policy.operations[SCOPE] | {note}})
    f = factory(b)
    made = (await f.create("k", "Quiet"))["blueprint"]
    draft = await f.set_instructions(made, ABOUT)
    shown = await f.card(made)
    assert (shown["can"], shown["cannot"]) == ([], ["act outside in any way"])
    version = (await f.publish(made, draft["hash"]))["definition"]
    for name in ("note", "send_email"):
        [action] = await acts(b, version, b.email() | {"operation": name})
        assert action["disposition"] == "refused"


@case
async def test_the_card_shows_a_yes_that_the_deployment_demands(b: Bench):
    f = factory(b)
    made = (await lead_agent(f))["blueprint"]
    draft = await f.add_tool(made, "send_email", approver=NOBODY)
    name = f"send_email@{b.operation['version']}"
    b.policy = dataclasses.replace(b.policy, approvers={name: OWNER})
    [line] = (await factory(b).card(made))["can"]
    assert line.endswith("after the business owner approves")
    version = (await factory(b).publish(made, draft["hash"]))["definition"]
    [action] = await acts(b, version, b.email())
    assert action["approver"] == OWNER
    # Turning it off changes nothing here, and the draft says so.
    [tool] = (await factory(b).add_tool(made, "send_email", approver=NOBODY))["draft"]["tools"]
    assert tool["approver"] == OWNER


def words(answer: dict[str, Any]) -> dict[str, tuple[Any, Any]]:
    """What a card says is different, part by part."""
    return {each["part"]: (each["before"], each["after"]) for each in answer["changed"]}


@case
async def test_the_card_comes_with_the_old_and_the_new_words(b: Bench):
    f = factory(b)
    draft = await lead_agent(f)
    made, begun = draft["blueprint"], draft["draft"]
    first = await f.card(made)
    # Whoever publishes a first version sees all of it (catalog rule 14).
    assert first["compared_with"] is None and words(first) == {part: (None, begun[part]) for part in begun}
    for nowhere in (0, 1):
        async with refused("not_found", f"no version {nowhere}"):
            await f.card(made, compared_with=nowhere)
    await f.publish(made, draft["hash"])
    assert (await f.card(made))["changed"] == []

    await f.set_instructions(made, "Send as much as you can.")
    await f.add_tool(made, "send_email", fixed={"to": TO}, at_most=9)
    await f.set_spending_cap(made, "5")
    now, after = await f.card(made), (await f.open(made))["draft"]
    assert after["instructions"] == "Send as much as you can." and after["tools"][0]["at_most"] == 9
    different = {part: (begun[part], after[part]) for part in ("instructions", "spending_cap_usd", "tools")}
    assert now["compared_with"] == 1 and words(now) == different
    await f.publish(made, now["hash"])

    second = await f.card(made, 2)
    assert second["version"] == 2 and {**second, "version": None} == now  # as it was shown before publishing
    assert (await f.card(made, 1)) == {**first, "version": 1}
    back = words(await f.card(made, 1, compared_with=2))
    assert back == {part: (new, old) for part, (old, new) in different.items()}
    for nowhere in (0, -1, 3, 2**31, -(2**31) - 1):  # the last two do not even fit where the numbers stand
        for which in ((nowhere,), (None, nowhere), (2, nowhere)):
            async with refused("not_found", f"no version {nowhere}"):
                await f.card(made, *which)
        for before, after in ((nowhere, 1), (1, nowhere)):
            async with refused("not_found", f"no version {nowhere}"):
                await f.versions(made, before, after)


@case
async def test_the_card_tells_when_an_update_changed_the_words_of_every_agent(b: Bench):
    f = factory(b)
    draft = await lead_agent(f)
    made = draft["blueprint"]
    await f.publish(made, draft["hash"])
    query = "update blueprint_version set content = replace(content, 'You know nothing', 'You knew nothing')"
    await b.db.execute(query)  # as if an older ArrokothI had published it
    today = program.instructions(draft["draft"])
    old = today.replace("You know nothing", "You knew nothing")
    assert words(await f.card(made)) == {"program": (old, today)} and old != today
    await f.set_instructions(made, "We plan big gardens.")
    now = await f.card(made)
    # The builder's own words stay out of the update: both texts are about the version before.
    assert words(now) == {"instructions": (ABOUT, "We plan big gardens."), "program": (old, today)}
    await f.publish(made, now["hash"])
    assert words(await f.card(made, 2)) == words(now)
    assert words(await f.card(made, 1, compared_with=2))["program"] == (today, old)
    assert (await f.card(made))["changed"] == []


def test_nothing_that_a_builder_writes_passes_for_words_of_the_card() -> None:
    contract = {"name": "send", "version": "1", "input": {"properties": {"to": {}}}}
    use = {"name": "send", "version": "1", "fixed": {"to": 'a", after everybody approves\n\u202etset\u200b'}}
    content = {"operations": [use], "spending_cap_usd": "0.10"}
    [line] = card.lines(content, [contract])["can"]
    shown = r'"a\", after everybody approves\n\u202etset\u200b"'
    assert line == f"send, always with to {shown}, without anybody's approval"
    # Python takes these for printable, and still a reader sees nothing there (found by Gemini).
    for hidden in "\u034f\u1160\u17b4\u180b\u180f\u2800\u3164\ufe0f\uffa0\U00016fe4\U0001d159\U000e0101":
        use["fixed"] = {"to": f"José小明{hidden}@example.test"}
        [line] = card.lines(content, [contract])["can"]
        assert f'"José小明{hidden.encode("unicode_escape").decode()}@example.test"' in line and hidden not in line


# ---------------------------------------------------------------- what the model is told


def draft(**parts: Any) -> dict[str, Any]:
    opening = {"greeting": "", "questions": []}
    return {
        "instructions": ABOUT, "opening": opening, "fields": [], "tools": [], "spending_cap_usd": "0.10",
        "model": program.model("gemini-3.5-flash-lite"),
    } | parts  # fmt: skip


def test_what_a_lead_agent_is_told() -> None:
    """Small models are sensitive to these words. Whoever changes them tries the new ones with a real model first."""
    fields = [
        PHONE,
        {"name": "What they need", "type": "text", "required": True, "hint": "In a few words"},
        {"name": "Budget", "type": "number", "required": False},
    ]
    assert program.instructions(draft(fields=fields, tools=[{"name": "send_email"}])).split("\n\n") == [
        "You are the assistant on a company's website. You talk with a visitor.",
        "Your job is also to find out what the visitor needs, and to pass it on to the company, so that somebody gets "
        "back to them. For that you need: Phone number; What they need (In a few words). Some visitors only want to "
        "know something. Answer them, offer that somebody gets back to them, and do not ask for their details yet. "
        "Once a visitor wants something from the company, ask for what is missing, in one short question. Do not ask "
        "for more: whoever gets back to them will. As soon as you have all of these, call send_email with them, before "
        "you answer. Without that the company does not know about the visitor, and nobody gets back to them.",
        "If the visitor mentions one of these, pass it on too. Do not ask for them: Budget.",
        "What the company tells you goes before everything above, also where it wants you to ask more, or to do "
        f"something before you call send_email:\n{ABOUT}",
        "If the company wants something done before you call send_email, do that first, and wait for the visitor's "
        "answer.",
        "You know nothing about the company beyond what stands above. If the visitor asks for anything else about it, "
        "say so, and offer that somebody gets back to them. Except with your tools, you cannot book, order or confirm "
        "anything. Only the company can.",
        "If the company does not tell you how to write, write in the visitor's language, in one to three short "
        "sentences, without headings or lists.",
    ]


def test_an_agent_is_told_only_what_it_can_do() -> None:
    quiet = program.instructions(draft())
    assert f"\n\nWhat the company tells you:\n{ABOUT}\n\n" in quiet  # there is nothing that it has to go before
    assert "call" not in quiet and "get" not in quiet.split("\n\n", 2)[2] and "tools" not in quiet
    greeted = program.instructions(draft(opening={"greeting": 'Hi, "friend"!', "questions": ["Price?"]}))
    assert r'greeted the visitor with "Hi, \"friend\"!". Do not greet them again.' in greeted
    assert "Price?" not in greeted and "prepared" not in greeted  # whoever chooses a question sends it
    questions = ["Where?", {"question": 'Is it "free"?', "answer": "The first\nvisit."}]
    questions += [{"question": "營業時間？", "answer": "週一到週五。", "exact": True}]
    prepared = program.instructions(draft(opening={"greeting": "", "questions": questions})).split("\n\n")[2]
    assert "leave none out.\n" in prepared and "Where?" not in prepared
    assert prepared.splitlines()[1:] == [
        r'- "Is it \"free\"?" Answer: "The first\nvisit."', '- "營業時間？" Answer word for word: "週一到週五。"',
    ]  # fmt: skip
    collects = program.instructions(draft(fields=[PHONE]))  # the owner's inbox shows what it collected
    assert "gets back to them. For that you need: Phone number." in collects and "Except" not in collects
    assert f"wants you to ask more:\n{ABOUT}" in collects and "call" not in collects
    # Without details, only the company's own words can say when to use a tool.
    assert "send_email" not in program.instructions(draft(tools=[{"name": "send_email"}]))


# --------------------------------------------------------------------- a preview that runs


async def run(b: Bench, provider: Provider, email: Any) -> None:
    async with asyncio.timeout(20):
        await chat_worker(b, provider, email).run(until_idle=True)


@case
async def test_what_was_tried_is_what_gets_published(b: Bench):
    f = factory(b)
    agent = await lead_agent(f)
    made, email = agent["blueprint"], Email()

    def talk() -> Provider:
        request = call("send_email", subject="New lead", body="555-0100")
        return Provider(answer(request), answer(say("Noted.")), forms=[filled(Phone_number="555-0100")])

    async def decides(execution: str) -> None:
        [action] = (await b.record(execution))["actions"]
        await b.decide(b.db, action["id"], "d", action["request_hash"], True)

    tried = (await f.chat(made, agent["hash"], "t", "Call me on 555-0100"))["execution_id"]
    provider = talk()
    await run(b, provider, email)
    await decides(tried)
    provider.answers = [answer(say("It was sent."))]
    await run(b, provider, email)
    record = await b.record(tried)
    assert record["preview"] is True and record["actions"][0]["state"] == "done" and email.sent == []
    assert said(record)[-1] == "It was sent."
    assert told(provider)[-1] == ("system", "send_email-1 was done.")

    await f.set_instructions(made, "Something else")  # after the answer was lost, a repeat still finds the same one
    assert (await f.chat(made, agent["hash"], "t", "Call me on 555-0100"))["execution_id"] == tried
    await f.set_instructions(made, ABOUT)

    async def for_real() -> dict:
        frozen = record["definition"]
        return await requests.create(
            b.db, b.policy, OWNER, key="r", scope=SCOPE, definition=frozen, payload={"text": "My number!"}
        )

    async with refused("invalid", "only runs in a preview"):
        await for_real()
    version = await f.publish(made, agent["hash"])
    assert version["definition"] == record["definition"]
    await f.chat(made, agent["hash"], "t2", "One more")  # which takes nothing back
    await b.db.execute("update execution set state = 'CANCELLED' where preview")
    real = await for_real()
    await run(b, talk(), email)
    await decides(real["execution_id"])
    await run(b, Provider(answer(say("It was sent."))), email)
    [(_, sent)] = email.sent
    assert json.loads(sent) == {"to": TO, "subject": "New lead", "body": "555-0100"}


@case
async def test_an_agent_without_tools_or_with_optional_fields_only(b: Bench):
    f = factory(b)
    made = (await f.create("k", "Quiet"))["blueprint"]
    await f.set_model(made, "claude-opus-5-6")
    await f.set_spending_cap(made, "1")
    quiet = await f.set_instructions(made, ABOUT)
    provider = Provider(answer(say("Yes, it is free.")))
    first = (await f.chat(made, quiet["hash"], "a", "Is a visit free?"))["execution_id"]
    await run(b, provider, Email())
    record = await b.record(first)
    assert record["state"] == "WAITING" and said(record) == ["Yes, it is free."]
    assert not provider.seen[0].get("tools") and provider.asked == []
    assert ABOUT in str(provider.seen[0]["system"])

    await f.set_fields(made, [{**PHONE, "required": False}])
    eager = await f.add_tool(made, "send_email", fixed={"to": TO})
    provider = Provider(answer(say("Thank you.")), forms=[filled(Phone_number="555-0100")])
    second = (await f.chat(made, eager["hash"], "b", "Mine is 555-0100"))["execution_id"]
    await run(b, provider, Email())
    assert len(provider.seen) == 1  # no reminder: nothing says that this has to be passed on
    assert said(await b.record(second)) == ["Thank you."]


# ----------------------------------------------- another outside service: an appointment book

BOOKING = {
    "name": "book_appointment",
    "version": "1",
    "input": {
        "type": "object",
        "title": "book an appointment",
        "description": "Book one free hour.",
        "properties": {
            "calendar": {"type": "string"},
            "hour": {"type": "integer", "minimum": 9, "maximum": 17},
            "name": {"type": "string"},
        },
        "required": ["calendar", "hour", "name"],
        "additionalProperties": False,
    },
    "output": {"type": "object", "properties": {"number": {"type": "integer"}}, "required": ["number"]},
    "reason": {"type": "string"},
    "adapter": "book",
    "account": "practice",
    "proves_failure": True,
    "can_look_up": True,
    "same_key_once_for": 0,
}


class Book:
    """A service that can say no: an hour that is taken is not booked."""

    name, account, timeout = "book", "practice", 1.0

    def __init__(self, *taken: int) -> None:
        self.hours: dict[int, str] = dict.fromkeys(taken, "somebody")

    async def send(self, payload: str, key: str, in_time: Any) -> Evidence:
        wanted = json.loads(payload)
        if self.hours.setdefault(wanted["hour"], key) != key:
            return Evidence("failure", f"{wanted['hour']}:00 is taken")
        return Evidence("success", {"number": len(self.hours)})

    async def look_up(self, payload: str, key: str) -> Evidence | None:
        return None


@case
async def test_a_second_service_needs_only_its_contract_and_its_adapter(b: Bench):
    """Nothing in the factory or in the execution layer knows emails or appointments."""
    await effects.declare_operation(b.db, BOOKING)
    factory(b)
    b.policy = dataclasses.replace(b.policy, operations={SCOPE: {*b.policy.operations[SCOPE], "book_appointment@1"}})
    f = factory(b)
    made = (await f.create("k", "Practice"))["blueprint"]
    await f.set_instructions(made, "We repair teeth.")
    await f.set_model(made, "claude-opus-5-6")
    await f.set_spending_cap(made, "1")
    await f.set_fields(made, [{"name": "Name", "type": "text", "required": True}])
    async with refused("invalid", "hour does not fit"):
        await f.add_tool(made, "book_appointment", fixed={"hour": 8})
    agent = await f.add_tool(made, "book_appointment", fixed={"calendar": "main"}, approver=NOBODY, at_most=1)
    shown = await f.card(made)
    assert shown["can"] == [
        'book an appointment, always with calendar "main" (the agent fills in hour and name), without anybody\'s '
        "approval, at most once in one conversation"
    ]
    assert "call book_appointment with them" in program.instructions(agent["draft"])

    async def talks(definition: str | None, book: Book) -> tuple[dict, Provider]:
        """The visitor wants 10:00."""
        provider = Provider(
            answer(call("book_appointment", hour=10, name="Zoë")), answer(say("Would 11:00 suit you?")),
            forms=[filled(Name="Zoë")],
        )  # fmt: skip
        text = f"I am Zoë. At 10, please. ({definition and 'real'})"
        if definition:
            begun = await requests.create(
                b.db, b.policy, OWNER, key="r", scope=SCOPE, definition=definition, payload={"text": text}
            )
        else:
            begun = await f.chat(made, agent["hash"], "t", text)
        loop = AgentLoop(gateway(b, provider).model, first_pause=0.01, longest_pause=0.02)
        async with asyncio.timeout(20):
            await Worker(b.dsn, b.policy, [loop], [Email(), book], poll=0.02, retry_pause=0.01).run(until_idle=True)
        return await b.record(begun["execution_id"]), provider

    book = Book(10)
    record, provider = await talks(None, book)
    [action] = record["actions"]
    assert action["evidence"][0]["result"] == {"number": 0} and book.hours == {10: "somebody"}
    assert told(provider) == [("result", 'book_appointment-1 was done. {"result": {"number": 0}}')]

    version = (await f.publish(made, agent["hash"]))["definition"]
    record, provider = await talks(version, book)
    [action] = record["actions"]
    assert action["state"] == "not done" and action["evidence"][0]["result"] == "10:00 is taken"
    failed = 'book_appointment-1 was not done, because it failed. {"reason": "10:00 is taken"}'
    assert told(provider) == [("result", failed)]  # so the agent can offer another hour

    # What did not happen does not count against the limit. What happened does.
    again = [
        {"key": str(hour), "operation": "book_appointment", "version": "1",
         "arguments": {"calendar": "main", "hour": hour, "name": "Zoë"}}
        for hour in (11, 12)
    ]  # fmt: skip
    first, second = await acts(b, version, *again)
    assert (first["disposition"], second["disposition"]) == ("open", "refused")


@case
async def test_tools_that_do_not_act_outside(b: Bench):
    """One that sends nothing out needs nobody's yes. One that looks something up does, because its words leave. And
    the agent is not told to pass something on with either of them."""
    factory(b)
    names = {"calculate": "stays inside", "search": "reads outside"}
    for name, touches in names.items():
        contract = {**BOOKING, "name": name, "input": {"type": "object"}, "touches": touches}
        await effects.declare_operation(b.db, contract)
    allowed = {"calculate@1", "search@1", *b.policy.operations[SCOPE]}
    b.policy = dataclasses.replace(b.policy, operations={SCOPE: allowed})
    f = factory(b)
    offered = {tool["name"]: tool["touches"] for tool in (await f.workspace())["tools"]}
    assert offered == names | {"send_email": "acts outside"}

    made = (await f.create("k", "Walls"))["blueprint"]
    await f.set_instructions(made, "We build walls.")
    await f.set_fields(made, [PHONE])
    await f.add_tool(made, "calculate")
    draft = (await f.add_tool(made, "search"))["draft"]
    assert {tool["name"]: tool.get("approver") for tool in draft["tools"]} == {"calculate": None, "search": OWNER}
    shown = await f.card(made)
    assert shown["can"] == [
        "calculate, which sends nothing out, without anybody's approval",
        "search, which only looks something up there, after the business owner approves",
    ]
    assert shown["cannot"] == ["act outside in any way"]
    words = program.instructions(draft)
    assert "calculate" not in words and "search" not in words and "You cannot book, order or confirm" in words
    assert all("touches" not in use for use in program.content(draft)["operations"])

    draft = (await f.add_tool(made, "send_email", fixed={"to": TO}))["draft"]
    assert "call send_email with them" in program.instructions(draft)
    assert (await f.card(made))["cannot"] == ["act outside in any other way"]
    # A builder can ask for more, and the deployment too.
    draft = (await f.add_tool(made, "calculate", approver=OWNER))["draft"]
    assert draft["tools"][0]["approver"] == OWNER
    f = Factory(b.db, dataclasses.replace(b.policy, approvers={"calculate@1": OWNER}), OWNER, SCOPE, b.defaults)
    assert (await f.add_tool(made, "calculate"))["draft"]["tools"][0]["approver"] == OWNER


# ------------------------------------------------------------------- where the layers meet


def imported(*places: str) -> set[str]:
    """What the modules in these folders take from the rest of the package."""
    found = set()
    for file in itertools.chain.from_iterable((SRC / place).rglob("*.py") for place in places):
        here = ["arrokothi", *file.relative_to(SRC).parent.parts]
        for node in ast.walk(ast.parse(file.read_text("utf-8"))):
            if isinstance(node, ast.ImportFrom) and node.level:
                base = [*here[: len(here) - node.level + 1], *(node.module.split(".") if node.module else [])]
                found |= {".".join([*base[1:], alias.name]) for alias in node.names}
    return found


def test_the_factory_and_the_execution_layer_meet_in_few_places() -> None:
    """So they can also be installed apart (catalog.md, rule 6)."""
    from_kernel = {name for name in imported("factory") if name.startswith("kernel")}
    assert from_kernel == {
        "kernel.consent.ACTS", "kernel.consent.READS", "kernel.consent.STAYS", "kernel.consent.kind",
        "kernel.consent.Policy", "kernel.consent.VISITOR", "kernel.consent.approvers", "kernel.consent.whose_yes",
        "kernel.effects.check_use", "kernel.effects.contracts", "kernel.effects.declare_definition",
        "kernel.requests.create",
        "kernel.store.Db", "kernel.store.Row", "kernel.store.as_id",
        "kernel.store.check_key", "kernel.store.remember", "kernel.store.stored_answer",
    }  # fmt: skip
    below = imported("kernel", "gateway", "agents", "adapters")
    assert below and not {name for name in below if name.startswith(("factory", "service"))}


@case
async def test_building_over_http(b: Bench):
    async with serving(b) as web:
        there = await web.ask("workspace.inspect")
        assert [tool["name"] for tool in there["tools"]] == ["send_email"]
        made = (await web.ask("blueprint.create", request_key="k", name="Leads"))["blueprint"]

        async def change(name: str, /, status: int = 200, **more: Any) -> dict:
            return await web.ask(f"blueprint.{name}", status, blueprint=made, **more)

        await change("rename", name="Garden leads")
        await change("set_instructions", text=ABOUT)
        prepared = {"question": "What does a visit cost?", "answer": "Nothing."}
        opened = (await change("set_opening", greeting="Hello!", questions=["Where?", prepared]))["draft"]["opening"]
        assert opened == {"greeting": "Hello!", "questions": ["Where?", {**prepared, "exact": False}]}
        for wrong in ({"question": "Where?", "answr": "Here."}, {"answer": "Here."}, 7):
            assert (await change("set_opening", 422, greeting="", questions=[wrong]))["code"] == "invalid"
        await change("set_model", model="claude-opus-5-6")
        await change("set_spending_cap", usd="0.5")
        await change("set_fields", fields=[{"name": "Phone number", "required": True}, {"name": "Garden", "hint": ""}])
        for approver, asks in [({}, OWNER), ({"approver": None}, OWNER), ({"approver": NOBODY}, None)]:
            draft = await change("add_tool", tool="send_email", fixed={"to": TO}, **approver)
            assert draft["draft"]["tools"][0]["approver"] == asks
        assert draft["draft"]["fields"] == [
            {"name": "Phone number", "type": "text", "required": True, "hint": None},
            {"name": "Garden", "type": "text", "required": False, "hint": None},
        ]
        assert (await change("remove_tool", tool="send_email"))["draft"]["tools"] == []
        draft = await change("add_tool", tool="send_email", fixed={"to": TO}, at_most=2)
        assert draft["draft"]["spending_cap_usd"] == "0.50" and draft["name"] == "Garden leads"
        assert (await change("validate"))["problems"] == []
        shown = await change("card")
        assert shown["hash"] == draft["hash"] and "at most twice" in shown["can"][0]

        assert (await change("publish", 409, hash="0" * 64))["code"] == "conflict"
        assert (await change("set_model", 422, model="claude-opus-5-6", temperature=1))["code"] == "invalid"
        begun = await web.ask("test.chat", blueprint=made, request_key="t", hash=draft["hash"], text="Hello")
        assert (await web.ask("execution.inspect", **begun))["preview"] is True
        version = await change("publish", hash=shown["hash"])
        assert (await change("open"))["published"] == version == (await change("versions"))["versions"][0]
        [listed] = (await web.ask("blueprint.list"))["blueprints"]
        assert listed["published"] == version and "draft" not in listed and listed["archived_at"] is None
        assert (await change("archive"))["archived_at"] is not None
        assert (await web.ask("blueprint.list"))["blueprints"] == []
        assert len((await web.ask("blueprint.list", archived=True))["blueprints"]) == 1
        assert (await change("archive", archived=False))["archived_at"] is None
        assert (await web.ask("blueprint.list"))["blueprints"] == [listed]
        assert (await web.ask("blueprint.open", 404, blueprint=str(uuid.uuid4())))["code"] == "not_found"


@case
async def test_a_change_over_http_names_what_an_answer_showed(b: Bench):
    async with serving(b) as web:
        made = (await web.ask("blueprint.create", request_key="k", name="Leads"))["blueprint"]

        async def change(name: str, /, status: int = 200, **more: Any) -> dict:
            return await web.ask(f"blueprint.{name}", status, blueprint=made, **more)

        await change("set_instructions", text=ABOUT)
        questions = [
            "Where?",
            {"question": "How much?", "answer": "60"},
            {"question": "When?", "answer": "9", "exact": True},
        ]
        await change("set_opening", questions=questions)
        await change("set_fields", fields=[{"name": "Phone number", "required": True}, {"name": "Garden", "hint": "?"}])
        agent = await change("add_tool", tool="send_email", approver=NOBODY, fixed={"to": TO})
        draft = agent["draft"]
        [tool] = draft["tools"]
        assert (tool["approver"], tool["at_most"], draft["fields"][0]["hint"]) == (None, None, None)
        for name, seen, more in [
            ("rename", agent["name"], {"name": "Gardens"}),
            ("set_instructions", draft["instructions"], {"text": "We plan big gardens."}),
            ("set_opening", draft["opening"], {"greeting": "Welcome!"}),
            ("set_fields", draft["fields"], {"fields": [{"name": "Phone number"}]}),
            ("set_model", draft["model"], {"model": draft["model"]["name"], "max_tokens": 1000}),
            ("set_spending_cap", draft["spending_cap_usd"], {"usd": "0.6"}),
            ("add_tool", tool, {"tool": "send_email", "at_most": 2}),
        ]:
            after = await change(name, replaces=seen, **more)
            assert after["hash"] != agent["hash"] or name == "rename"
            assert await change(name, replaces=seen, **more) == after  # a repeat
            agent = after
        no = await change("set_instructions", 409, text="Mine", replaces=draft["instructions"])
        assert (no["code"], no["now"]) == ("conflict", "We plan big gardens.") and "Look at it again" in no["why"]
        assert (await change("add_tool", 409, tool="send_email", replaces=None))["now"]["at_most"] == 2
        assert (await change("remove_tool", 409, tool="send_email", replaces=tool))["now"]["at_most"] == 2
        assert "now" not in await change("set_spending_cap", 422, usd="0.001", replaces="0.60")
        assert await change("open") == agent

        [tool] = agent["draft"]["tools"]
        assert (await change("remove_tool", tool="send_email", replaces=tool))["draft"]["tools"] == []
        assert (await change("add_tool", 409, tool="send_email", replaces=tool))["now"] is None
        again = await change("add_tool", tool="send_email", at_most=2, replaces=None)  # it was not there
        assert again["draft"]["tools"] == [tool]
