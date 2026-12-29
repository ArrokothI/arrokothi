"""A published agent on a website, and which models have a key
(docs/architecture/rules/catalog.md#factory-testing-delivering-observing)."""

import asyncio
import json
import tempfile
import threading
from pathlib import Path
from typing import Any

import httpx2
import pytest
from bench import Bench, case, refused
from test_factory import ABOUT, TO, factory, lead_agent
from test_service import serving
from test_visitors import ELSEWHERE, HERE, Window, entry

from arrokothi import embed, lab, websites
from arrokothi.factory import deploy
from arrokothi.kernel.consent import VISITOR
from arrokothi.kernel.store import connect, pool
from arrokothi.lab import OWNER

CALL = "Please call us: 555-0100"


async def published(f: Any, name: str = "Leads") -> tuple[str, int]:
    """An agent like the lab's, whose visitor says yes to the email."""
    made = (await lead_agent(f, name))["blueprint"]
    draft = await f.add_tool(made, "send_email", fixed={"to": TO}, approver=VISITOR, label="Your message", at_most=2)
    return made, (await f.publish(made, draft["hash"]))["number"]


@case
async def test_a_published_agent_answers_on_a_website(b: Bench):
    """New conversations get a newer version once somebody deploys it. Open ones keep theirs."""
    f = factory(b)
    made, one = await published(f)
    async with serving(b) as owner, entry(b) as client:
        site = await owner.ask(
            "deploy.embed", request_key="r", blueprint=made, version=one, sites=[f"{HERE}/"], message=CALL
        )
        assert (site["sites"], site["name"], site["version"], site["blueprint"]) == ([HERE], "Leads", 1, made)
        line = f'<script src="http://127.0.0.1:8001/widget.js" data-key="{site["key"]}" async></script>'
        assert site["snippet"] == line
        limits = {name: site[name] for name in ("an_hour", "a_day_usd", "hard_stop_usd", "patience_seconds")}
        assert limits == {"an_hour": 30, "a_day_usd": "1.00", "hard_stop_usd": "2.00", "patience_seconds": 30}
        window = await websites.find(b.db, site["key"], HERE)
        first = await Window(client, window).start("hello")

        draft = await owner.ask("blueprint.set_instructions", blueprint=made, text=f"{ABOUT} We close at five.")
        two = (await owner.ask("blueprint.publish", blueprint=made, hash=draft["hash"]))["number"]
        between = await Window(client, window).start("hello again")  # publishing changes no website
        shown = await owner.ask("deploy.embed", request_key="s", blueprint=made, version=two, key=site["key"])
        assert (shown["key"], shown["version"], shown["message"], shown["sites"]) == (site["key"], 2, CALL, [HERE])
        second = await Window(client, window).start("and again")
        versions = {row["id"]: row["blueprint"] for row in (await owner.ask("execution.list"))["executions"]}
        assert versions[first.execution] == versions[between.execution] == site["definition"]
        assert versions[second.execution] == shown["definition"] != site["definition"]

        # Who changes only the message does not have to name a version, and so cannot bring an older one back.
        about = {"blueprint": made, "key": site["key"]}
        shown = await owner.ask("deploy.embed", request_key="m", **about, message="Come by.")
        assert (shown["version"], shown["message"], shown["sites"]) == (2, "Come by.", [HERE])
        no = await owner.ask("deploy.embed", 422, request_key="n", blueprint=made, sites=[HERE], message=CALL)
        assert "version" in no["why"]  # a new website has none yet

        [listed] = (await owner.ask("deploy.list"))["websites"]
        assert listed == shown | {"conversations": 3} and listed["ended_at"] is None
        await owner.ask("blueprint.rename", blueprint=made, name="Callers")
        ended = await owner.ask("deploy.end", key=site["key"])
        assert ended["name"] == "Callers" and ended["ended_at"] is not None
        assert await owner.ask("deploy.end", key=site["key"]) == ended  # a repeat changes nothing
        await first.say("Hello?", 403)
        async with refused("not_found"):
            await deploy.embed(f, "t", made, 1, key=site["key"])


@case
async def test_a_repeated_request_makes_no_second_key(b: Bench):
    f = factory(b)
    made, one = await published(f)
    first = await deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)
    await deploy.embed(f, "s", made, one, key=first["key"], message="Come by.")
    again = await deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)
    assert again["key"] == first["key"] and again["message"] == "Come by."  # it did not undo what came later
    async with refused("conflict"):
        await deploy.embed(f, "r", made, one, sites=[ELSEWHERE], message=CALL)
    async with pool(b.dsn) as connections:

        async def at_once() -> str:
            async with connections.acquire() as db:
                return (await deploy.embed(factory(b, db), "t", made, one, sites=[HERE], message=CALL))["key"]

        assert len(set(await asyncio.gather(*(at_once() for _ in range(4))))) == 1
    assert len(await deploy.listed(f)) == 2


@case
async def test_what_a_website_may_do_is_checked_and_what_is_left_out_stays(b: Bench):
    f = factory(b)
    made, one = await published(f)
    other, _ = await published(f, "Other")
    good: dict[str, Any] = {"sites": [HERE], "message": CALL}
    for wrong, why in [
        ({"sites": None}, "at least one website"), ({"sites": []}, "at least one website"),
        ({"message": None}, "what a visitor reads"), ({"message": " "}, "what a visitor reads"),
        ({"message": "x" * 501}, "500 characters"), ({"sites": ["example.com"]}, "is not the address"),
        ({"sites": ["http://example.com"]}, "https"), ({"a_day": "0.005"}, "whole cents"), ({"a_day": ""}, "dollars"),
        ({"a_day": "0"}, "dollars"), ({"hard_stop": "0.50"}, "hard stop"), ({"an_hour": 0}, "more than nothing"),
        ({"patience": -1}, "more than nothing"), ({"an_hour": 10**12}, "a million"),
    ]:  # fmt: skip
        async with refused("invalid", why):
            await deploy.embed(f, "r", made, one, **(good | wrong))
    async with refused("not_found", "version 7"):
        await deploy.embed(f, "r", made, 7, **good)
    assert await deploy.listed(f) == []  # and the request key is still free

    more = {"an_hour": 5, "a_day": "0.40", "hard_stop": "0.60", "patience": 20}
    site = await deploy.embed(f, "r", made, one, **good, **more)
    changed = await deploy.embed(f, "s", made, one, key=site["key"], sites=[HERE, ELSEWHERE], an_hour=6)
    assert changed == site | {"sites": [HERE, ELSEWHERE], "an_hour": 6}
    assert await deploy.embed(f, "u", made, key=site["key"]) == changed  # nothing was named, so all of it stays
    changed = await deploy.embed(f, "v", made, key=site["key"], patience=25)
    assert changed == site | {"sites": [HERE, ELSEWHERE], "an_hour": 6, "patience_seconds": 25}
    async with refused("conflict"):  # a request without a version is another one than the same with it
        await deploy.embed(f, "v", made, one, key=site["key"], patience=25)
    assert await deploy.embed(f, "v", made, key=site["key"], patience=25) == changed
    async with refused("invalid", "hard stop"):
        await deploy.embed(f, "t", made, one, key=site["key"], a_day="0.70")
    for key, blueprint in ((site["key"], other), ("x" * 22, made)):  # a key belongs to one agent
        for version in (1, None):
            async with refused("not_found", "no website with this key"):
                await deploy.embed(f, "t", blueprint, version, key=key)
    async with refused("not_found"):
        await deploy.end(f, "x" * 22)
    assert await deploy.listed(f) == [changed]


@case
async def test_an_agent_that_was_only_a_try_leaves_the_list(b: Bench):
    """Nothing is deleted. A conversation that runs goes on, and the agent comes back as it was."""
    f = factory(b)
    made, one = await published(f)
    kept, _ = await published(f, "The real one")
    before = await f.open(made)
    gone = await deploy.archive(f, made)
    assert gone["archived_at"] is not None and gone | {"archived_at": None} == before
    assert await deploy.archive(f, made) == gone  # a repeat changes nothing
    assert [each["blueprint"] for each in await f.blueprints()] == [kept]
    assert [each["blueprint"] for each in await f.blueprints(archived=True)] == [kept, made]
    assert await f.open(made) == gone and len((await f.versions(made))["versions"]) == one == 1
    async with refused("conflict", "Bring it back first"):
        await deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)
    for _ in range(2):
        assert await deploy.archive(f, made, False) == before
    async with refused("not_found"):
        await deploy.archive(f, "x")

    site = await deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)  # the refused request used up no key
    async with refused("conflict", "a website shows this agent"):
        await deploy.archive(f, made)
    assert (await deploy.archive(f, made, False))["archived_at"] is None  # it is in the list already
    await deploy.end(f, site["key"])
    assert (await deploy.archive(f, made))["archived_at"] is not None
    again = await deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)  # a late repeat gets its old answer
    assert again["key"] == site["key"] and again["ended_at"] is not None


@case
async def test_no_website_shows_an_archived_agent_whoever_comes_first(b: Bench):
    f = factory(b)
    async with pool(b.dsn) as connections, connections.acquire() as db:
        other = factory(b, db)

        async def meet(first: Any, second: Any, why: str) -> None:
            async with b.db.transaction():
                await first  # and this is not confirmed yet
                late = asyncio.create_task(second)
                await asyncio.sleep(0.2)
                assert not late.done()
            async with refused("conflict", why):
                await late

        made, one = await published(f)
        put = deploy.embed(f, "r", made, one, sites=[HERE], message=CALL)
        await meet(put, deploy.archive(other, made), "a website shows this agent")
        made, one = await published(f, "Another")
        put = deploy.embed(other, "s", made, one, sites=[HERE], message=CALL)
        await meet(deploy.archive(f, made), put, "Bring it back first")
    assert [site["name"] for site in await deploy.listed(f)] == ["Leads"]


@case
async def test_the_builder_hears_when_the_money_is_too_little(b: Bench):
    f = factory(b)
    made, _ = await published(f)
    draft = await f.set_spending_cap(made, "0.25")  # the model of this agent is an expensive one
    two = (await f.publish(made, draft["hash"]))["number"]
    site = await deploy.embed(f, "r", made, two, sites=[HERE], message=CALL, a_day="0.20")
    conversation, day = site["warnings"]
    assert "$0.25 is too little for a conversation with claude-opus-5-6" in conversation
    assert "$0.20 a day is too little for claude-opus-5-6" in day
    draft = await f.set_model(made, "gemini-3.5-flash-lite")
    three = (await f.publish(made, draft["hash"]))["number"]
    site = await deploy.embed(f, "s", made, three, key=site["key"], a_day="1.00", hard_stop="2.00")
    assert site["warnings"] == [] and "short conversations a day" in site["covers"]


@case
async def test_the_builder_sees_which_models_have_a_key(b: Bench):
    """Whether there is one, and never the key itself. The files are in a folder of this test."""
    with tempfile.TemporaryDirectory() as folder:
        b.key_file = lambda provider: Path(folder) / f"{provider}.key"
        made_up = b.key_file("gemini")
        made_up.write_text("made-up\n")
        b.key_file("claude").write_text("")
        f = factory(b)
        made = (await lead_agent(f))["blueprint"]
        async with serving(b) as owner:
            there = await owner.ask("workspace.inspect")
            stored = {model["provider"]: model["key_stored"] for model in there["models"]}
            assert stored == {"gemini": True, "claude": False} and "made-up" not in json.dumps(there)
            assert (await owner.ask("blueprint.validate", blueprint=made))["warnings"] == [
                "No key for claude is stored here. Until there is one, claude-opus-5-6 gives no answer."
            ]
            await owner.ask("blueprint.set_model", blueprint=made, model="gemini-helium")
            checked = await owner.ask("blueprint.validate", blueprint=made)
            assert checked["problems"] == [] and "No key" not in " ".join(checked["warnings"])
            made_up.unlink()  # it looks again each time
            assert "No key for gemini" in str(await owner.ask("blueprint.validate", blueprint=made))


async def on_the_example(dsn: str) -> str:
    """Put an agent from the page on the address of the made-up website, and return the key."""
    bench = Bench()
    bench.db = await connect(dsn)
    try:
        f = factory(bench)
        made, one = await published(f)
        return (await deploy.embed(f, "r", made, one, sites=[embed.EXAMPLE], message=CALL))["key"]
    finally:
        await bench.db.close()


def test_the_example_website_shows_an_agent_as_soon_as_somebody_puts_it_there(
    dsn: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("ARROKOTHI_DATABASE", dsn)
    monkeypatch.setattr(embed, "LOOK", 0.5)
    server = embed._website("the line from the start", 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def page() -> str:
        return httpx2.get(f"http://127.0.0.1:{server.server_address[1]}/services").text

    try:
        assert "the line from the start" in page()
        key = asyncio.run(on_the_example(dsn))
        monkeypatch.setattr(embed, "LOOK", 10)
        assert f'data-key="{key}"' in (now := page()) and "from the start" not in now
        monkeypatch.setenv("ARROKOTHI_DATABASE", "postgresql://postgres@127.0.0.1:1/none")  # nobody answers there
        monkeypatch.setattr(embed, "LOOK", 0.5)
        assert "the line from the start" in page()
    finally:
        server.shutdown()
        server.server_close()


def test_the_command_line_leaves_an_agent_from_the_page_alone(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("ARROKOTHI_DATABASE", dsn)
    monkeypatch.setenv("ARROKOTHI_MODEL", "")
    shown: list[str] = []
    monkeypatch.setattr(embed, "_show_example", shown.append)
    assert lab.main(["website", "example"]) == 0
    key = asyncio.run(on_the_example(dsn))
    assert lab.main(["website", "example", "--yes", "owner"]) == 0  # and now it shows the one from the page
    assert key not in shown[0] and key in shown[1]
    capsys.readouterr()
    assert lab.main(["website", "deploy", key]) == 2 and "built on the page" in capsys.readouterr().out
    assert lab.main(["website", "list"]) == 0
    listed = capsys.readouterr().out
    assert f"{key}  {embed.EXAMPLE}\n  Leads, version 1, 0 conversations, $0.0000 of $1.00 spent today" in listed
    assert "website-chat@" in listed and OWNER not in listed
