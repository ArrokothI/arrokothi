"""The visitors' entry, from outside: the real server on a port of its own, called as a chat window would.

Rules: docs/architecture/rules/requests.md, "Accepting a request through a website widget", "Rules for spending caps".
"""

import asyncio
import html
import json
import secrets
import uuid
from contextlib import asynccontextmanager
from typing import Any

import httpx2
import pytest
from bench import Bench, case, refused
from test_service import KEY, LEAD, noted, serving
from test_worker import Email, until, worker

from arrokothi import embed, lab, serve, websites
from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.errors import CallRefused
from arrokothi.gateway import spending
from arrokothi.kernel import consent, effects, inspection, lifecycle, recovery, requests
from arrokothi.kernel.store import pool
from arrokothi.service import files, visitors

HERE, ELSEWHERE = "https://www.example.com", "https://elsewhere.example"
CENT = spending.DOLLAR // 100
YES = {"approver": consent.VISITOR, "label": "Your message"}


async def website(b: Bench, *, use: dict | None = None, agent: dict | None = None, **more: Any) -> websites.Website:
    """A key for HERE. `use` says what is different about the blueprint's one operation, and `agent` what else."""
    [operation] = b.blueprint["operations"]
    name = f"site-agent@{uuid.uuid4().hex[:8]}"
    uses = [operation | (YES if use is None else use)]
    await effects.declare_definition(b.db, name, b.blueprint | {"operations": uses} | (agent or {}))
    limits = {"day_cap": 100 * CENT, "hard_stop": 200 * CENT, "an_hour": 30, "a_minute": 10, "message": "Call us."}
    return await websites.add(b.db, scope="leads", definition=name, **{"sites": [HERE], **limits, **more})


class Window:
    """The chat window of one website, in one visitor's browser."""

    def __init__(self, client: httpx2.AsyncClient, website: websites.Website, site: str = HERE) -> None:
        self.client, self.website = client, website
        self.headers = {"website-key": website.key, "website": site, "sec-fetch-site": "same-origin"}
        self.execution = self.token = ""

    async def post(self, name: str, *, headers: dict[str, str | None] | None = None, **body: Any) -> httpx2.Response:
        with_token = {"authorization": f"Bearer {self.token}"} if self.token else {}
        sent = {k: v for k, v in {**self.headers, **with_token, **(headers or {})}.items() if v is not None}
        return await self.client.post(f"/v1/{name}", json=body, headers=sent)

    async def ask(self, name: str, status: int = 200, **body: Any) -> dict:
        about = {} if name == "execution.create" else {"execution_id": self.execution}
        reply = await self.post(name, **about | body)
        assert reply.status_code == status, reply.text
        return reply.json()

    async def start(self, text: str = LEAD, key: str | None = None) -> "Window":
        made = await self.ask("execution.create", request_key=key or uuid.uuid4().hex, text=text)
        self.execution, self.token = made["execution_id"], made["visitor_token"]
        return self

    async def say(self, text: str, status: int = 200, key: str | None = None) -> dict:
        return await self.ask("execution.send_input", status, request_key=key or uuid.uuid4().hex, text=text)

    async def look(self, **more: Any) -> dict:
        return await self.ask("execution.inspect", **more)

    async def decide(self, asked: dict, approve: bool = True, status: int = 200, **more: Any) -> dict:
        body = {"request_key": "d", "action_id": asked["request"]["action_id"], "request_hash": asked["request_hash"]}
        return await self.ask("approval.decide", status, **body | {"approve": approve} | more)


@asynccontextmanager
async def entry(b: Bench):
    """The same service that `arrokothi serve` puts on the visitors' port."""
    b.policy = serve.for_page(b)
    listener = serve.listen(0)
    async with pool(b.dsn) as connections:
        server = serve.web_for_visitors(b, connections)
        running = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            address = f"http://127.0.0.1:{listener.getsockname()[1]}"
            async with httpx2.AsyncClient(base_url=address, timeout=10) as client:
                yield client
        finally:
            server.should_exit = True
            await running


async def nothing(b: Bench) -> bool:
    return not await b.db.fetchval("select (select count(*) from execution) + (select count(*) from request)")


# ------------------------------------------------------------------- the visitor's story


@case
async def test_a_visitor_confirms_the_exact_email(b: Bench) -> None:
    email = Email()
    async with entry(b) as client:
        here = await Window(client, await website(b)).start("Hello, I need a new website")
        task = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run())
        await until(b, here.execution, lambda record: record["emissions"])
        seen = await here.look()
        assert [m["who"] for m in seen["messages"]] == ["visitor", "agent"] and seen["waits_for_message"]
        await here.say(LEAD)
        await until(b, here.execution, lambda record: record["actions"])
        seen = await here.look(after=seen["messages"][-1]["position"])
        assert seen["messages"][0] | {"position": 0, "accepted_at": ""} == {
            "position": 0, "accepted_at": "", "who": "visitor", "payload": {"text": LEAD}
        }  # fmt: skip
        [action] = seen["actions"]
        assert (action["label"], action["state"]) == ("Your message", "waits")
        asked = action["asked"]
        assert asked["request"]["arguments"]["to"] == "owner@example.test" and "555-0100" in json.dumps(
            asked["request"]
        )
        assert await b.inbox(b.db) == [] and email.sent == []  # the business owner is not asked
        assert "not match" in (await here.decide(asked, status=409, request_hash="another"))["why"]
        assert (
            await here.decide(asked) == {"approved": True} == await here.decide(asked, approve=False, request_key="e")
        )
        await until(b, here.execution, lambda record: record["state"] == "COMPLETED")
        seen = await here.look()
        assert seen["state"] == "COMPLETED" and len(email.sent) == 1
        assert [(a["state"], a["asked"]) for a in seen["actions"]] == [("done", None)]
        assert "over" in (await here.say("One more thing", 409))["why"]
        task.cancel()
    record = await b.record(here.execution)
    assert record["actions"][0]["consent"]["approver"] == "visitor"
    assert record["principal"] == f"site:{here.website.key}"


@case
async def test_the_owner_says_yes_if_the_builder_wants_that(b: Bench) -> None:
    async with entry(b) as client:
        here = await Window(client, await website(b, use={"label": "Your message"})).start()
        _, answer = await b.answer({"step": "await", "wait": {"inputs": ["message"]}}, effects=[b.email()])
        action = answer["effects"]["email-1"]
        assert [(a["state"], a["asked"]) for a in (await here.look())["actions"]] == [("waits", None)]
        [waiting] = await b.inbox(b.db)
        assert waiting["request"]["action_id"] == action
        await here.decide(waiting, status=403)
        await b.yes(action, False)
        seen = await here.look()
        assert [a["state"] for a in seen["actions"]] == ["not done"] and "said no" not in json.dumps(seen)


# --------------------------------------------------------------------- the key and the site


@case
async def test_a_request_from_elsewhere_starts_nothing(b: Bench) -> None:
    here, other = await website(b), await website(b, sites=[ELSEWHERE])
    await websites.end(b.db, other.key)
    async with entry(b) as client:
        for wrong in (
            {"website-key": "x"}, {"website-key": None}, {"website-key": other.key, "website": ELSEWHERE},
            {"website": ELSEWHERE}, {"website": None}, {"website": "https://www.example.com.elsewhere.example"},
            {"sec-fetch-site": "cross-site"}, {"sec-fetch-site": "same-site"}, {"sec-fetch-site": "none"},
            {"sec-fetch-site": None}, {"sec-fetch-site": None, "origin": HERE},
            {"sec-fetch-site": None, "origin": "null"},
        ):  # fmt: skip
            sent = {"request_key": "k" * 32, "text": LEAD}
            reply = await Window(client, here).post("execution.create", headers=wrong, **sent)
            assert reply.status_code == 403, wrong
            assert "access-control-allow-origin" not in reply.headers
        # What another website's script would have to ask its visitor's browser first. No answer allows it.
        asks = {
            "origin": ELSEWHERE,
            "access-control-request-method": "POST",
            "access-control-request-headers": "website",
        }
        before = await client.options("/v1/execution.create", headers=asks)
        assert before.status_code >= 400 and not any(name.startswith("access-control") for name in before.headers)
        assert await nothing(b)
        old = {"sec-fetch-site": None, "origin": str(client.base_url).rstrip("/")}  # a browser from before 2023
        reply = await Window(client, here).post("execution.create", headers=old, request_key="k" * 32, text=LEAD)
        assert reply.status_code == 200


@case
async def test_a_replaced_key_is_refused_also_for_open_conversations(b: Bench) -> None:
    async with entry(b) as client:
        here = await Window(client, await website(b)).start()
        await websites.end(b.db, here.website.key)
        for name in ("execution.inspect", "execution.create"):
            assert (await here.ask(name, 403))["code"] == "not_allowed"
        async with refused("not_found"):
            await websites.end(b.db, here.website.key)
    assert (await b.record(here.execution))["state"] == "READY"


@case
async def test_a_newer_version_is_for_new_conversations(b: Bench) -> None:
    here, newer = await website(b), await website(b)
    async with entry(b) as client:
        first = await Window(client, here).start(key="a" * 32)
        await websites.deploy(b.db, here.key, newer.definition)
        again = await Window(client, here).start(key="a" * 32)
        assert (again.execution, again.token) == (first.execution, first.token)
        await first.look()
        second = await Window(client, here).start()
        used = [(await b.record(window.execution))["definition"] for window in (first, second)]
        assert used == [here.definition, newer.definition]
        for body in ({"text": "something else"}, {"text": LEAD, "blueprint": b.definition}, {"text": LEAD, "limit": 9}):
            reply = await first.post("execution.create", request_key="a" * 32, **body)
            assert reply.status_code == (409 if len(body) == 1 else 422)
        await first.ask("execution.create", 422, request_key="short", text=LEAD)  # nobody may be able to guess it


# ------------------------------------------------------------------ one conversation each


@case
async def test_a_token_reaches_its_own_conversation_only(b: Bench) -> None:
    async with entry(b) as client:
        site = await website(b)
        mine, theirs = await Window(client, site).start(), await Window(client, site).start()
        other = await Window(client, await website(b, sites=[HERE])).start()
        test_chat = (await b.new(b.db, "new", LEAD))["execution_id"]
        answers = set()
        for execution in (theirs.execution, other.execution, test_chat, str(uuid.uuid4()), "x", mine.execution.upper()):
            for name, body in {
                "execution.inspect": {},
                "execution.send_input": {"request_key": "k", "text": "hello"},
                "approval.decide": {"request_key": "k", "action_id": "x", "request_hash": "x", "approve": True},
            }.items():
                reply = await mine.post(name, execution_id=execution, **body)
                answers.add((reply.status_code, reply.text))
        for key, authorization in (
            (other.website.key, f"Bearer {mine.token}"), (site.key, f"Bearer {other.token}"), (site.key, None),
            (site.key, mine.token), (site.key, f"Basic {mine.token}"), (site.key, "Bearer x"),
        ):  # fmt: skip
            headers = {"website-key": key, "authorization": authorization}
            reply = await mine.post("execution.inspect", headers=headers, execution_id=mine.execution)
            answers.add((reply.status_code, reply.text))
        assert len(answers) == 1 and next(iter(answers))[0] == 404
        assert (await mine.look())["state"] == "READY"


@case
async def test_a_visitor_decides_nothing_in_another_conversation(b: Bench) -> None:
    """The Kernel checks it too: the entry's own check is not the only one."""
    async with entry(b) as client:
        site = await website(b)
        theirs = await Window(client, site).start()
        _, answer = await b.answer({"step": "await", "wait": {"inputs": ["message"]}}, effects=[b.email()])
        [action] = (await theirs.look())["actions"]
        mine = await Window(client, site).start()
        assert (await mine.decide(action["asked"], status=404))["code"] == "not_found"
        me = consent.visitor_of(mine.execution)
        for doing in (
            inspection.for_visitor(b.db, b.policy, me, theirs.execution),
            inspection.inspect(b.db, b.policy, me, theirs.execution),
            requests.send_input(b.db, b.policy, me, theirs.execution, key="k", payload={"text": "x"}),
        ):
            async with refused("not_found"):
                await doing
        for doing in (
            lifecycle.cancel(b.db, b.policy, me, mine.execution, key="k"),
            requests.create(b.db, b.policy, me, key="k", scope="leads", definition=site.definition, payload={}),
        ):
            async with refused("not_allowed"):
                await doing
        for caller in (me, "visitor", site.caller):
            assert (
                await inspection.executions(b.db, b.policy, caller)
                == []
                == await consent.waiting(b.db, b.policy, caller)
            )
        async with refused("not_allowed"):
            await inspection.inspect(b.db, b.policy, site.caller, mine.execution)
        assert (await b.record(theirs.execution))["actions"][0]["id"] == answer["effects"]["email-1"]


@case
async def test_a_visitor_sees_nothing_internal(b: Bench) -> None:
    async with entry(b) as client:
        silent = await Window(client, await website(b, use={})).start()  # its tool has no label for visitors
        await b.answer({"step": "await", "wait": {"inputs": ["message"]}}, effects=[b.email()])
        assert (await silent.look())["actions"] == []
        here = await Window(client, await website(b)).start()
        await requests.send_input(b.db, b.policy, "business-owner", here.execution, key="k", payload={"text": "secret"})
        await b.activation()
        await recovery.hold_unknown(b.db, [])  # held, because no worker has its program
        seen = await here.look()
        assert set(seen) == {"state", "waits_for_message", "messages", "actions"} and seen["state"] == "RUNNING"
        assert [m["payload"] for m in seen["messages"]] == [{"text": LEAD}]
        await lifecycle.cancel(b.db, b.policy, "business-owner", here.execution, key="c", reason="a secret reason")
        seen = json.dumps(await here.look()) + json.dumps(await here.say("Hello?", 409))
        assert "CANCELLED" in seen and not any(
            word in seen for word in ("secret", "scripted", "leads", "business-owner")
        )


@case
async def test_a_visitor_does_not_see_what_the_agent_collected(b: Bench) -> None:
    async with entry(b) as client:
        here = await Window(client, await website(b)).start()
        await b.answer(
            emissions=[*noted("a secret guess"), {"key": "r", "kind": "message", "payload": {"text": "Hi."}}]
        )
        seen = await here.look()
        assert [m["payload"]["text"] for m in seen["messages"]] == [LEAD, "Hi."] and "secret" not in json.dumps(seen)
        for name in ("execution.set_aside", "execution.list"):
            assert (await here.post(name, request_key="s", execution_id=here.execution, fields=1)).status_code == 404


@case
async def test_what_a_visitor_decides_needs_a_label(b: Bench) -> None:
    for use in ({"approver": "visitor"}, {"approver": "visitor", "label": ""}, {"label": 3}):
        async with refused("invalid", "label"):
            await website(b, use=use)


# ------------------------------------------------------------------------------- limits


@case
async def test_new_conversations_and_open_ones_have_limits_of_their_own(b: Bench) -> None:
    async with entry(b) as client:
        site, other = await website(b, an_hour=2, a_minute=2), await website(b, an_hour=1)
        first = await Window(client, site).start(key="a" * 32)
        second = await Window(client, site).start()
        for key in ("a" * 32, "b" * 32):  # a repeat counts as well, and it stays safe
            reply = await Window(client, site).post("execution.create", request_key=key, text=LEAD)
            assert reply.status_code == 429 and reply.json()["code"] == "too_many"
            assert 3500 < int(reply.headers["retry-after"]) <= 3600
        assert await b.db.fetchval("select count(*) from request") == 2
        await Window(client, other).start()
        thief = Window(client, site)
        thief.execution = first.execution
        for _ in range(5):
            await thief.say("without the token", 404)  # it does not use up the visitor's own
        await first.say("one", key="1")
        await first.say("two", key="2")
        await first.say("three", 429, key="3")
        await first.look()
        await second.say("one")
    assert [e["payload"]["text"] for e in (await b.record(first.execution))["events"]] == [LEAD, "one", "two"]


def test_a_limit_forgets(monkeypatch: pytest.MonkeyPatch) -> None:
    now = [1000.0]
    monkeypatch.setattr(visitors.time, "monotonic", lambda: now[0])
    limit = visitors.Limit(60)
    limit.take("a", 2)
    now[0] += 30
    limit.take("a", 2)
    limit.take("b", 2)
    for wait in (30, 10):
        with pytest.raises(visitors.TooMany) as caught:
            limit.take("a", 2)
        assert caught.value.wait == wait
        now[0] += 20
    limit.take("a", 2)  # the first one was 70 seconds ago
    now[0] += 50
    limit.take("c", 2)
    assert list(limit.taken) == ["a", "c"]  # whoever has not come for a minute takes up no memory


async def spend(b: Bench, execution: str, cents: int) -> uuid.UUID:
    call = uuid.uuid4()
    await spending.charge(b.db, uuid.UUID(execution), call, "a-model", lambda _: cents * CENT)
    return call


async def today(b: Bench, site: websites.Website) -> list[int]:
    rows = await b.db.fetch("select charged from website_day where website = $1 order by day", site.key)
    return [row["charged"] // CENT for row in rows]


@case
async def test_a_websites_money_for_the_day(b: Bench) -> None:
    b.blueprint["spending_cap_usd"] = "10"
    async with entry(b) as client:
        site, other = await website(b, day_cap=50 * CENT, hard_stop=80 * CENT), await website(b)
        first = await Window(client, site).start(key="a" * 32)
        second = await Window(client, site).start()
        call = await spend(b, first.execution, 49)
        await Window(client, site).start()
        await spend(b, second.execution, 1)  # the cap is reached
        why = await Window(client, site).ask("execution.create", 429, request_key="b" * 32, text=LEAD)
        assert why["code"] == "full" and "cap" not in why["why"]
        await Window(client, site).start(key="a" * 32)  # a repeat gets its answer all the same
        await Window(client, other).start()
        await spend(b, second.execution, 30)  # an open conversation goes on, up to the hard stop
        with pytest.raises(CallRefused, match=r"hard stop of \$0\.8000 a day"):
            await spend(b, first.execution, 1)
        assert await today(b, site) == [80] and await today(b, other) == []
        await spending.settle(b.db, call, cost=9 * CENT)  # it cost less in the end
        assert await today(b, site) == [40]
        await Window(client, site).start()
        late = await spend(b, first.execution, 10)
        await b.db.execute("update website_day set day = day - 1")  # a new day
        await b.db.execute("update model_call set day = day - 1")
        await spend(b, first.execution, 70)
        await spending.settle(b.db, late, cost=3 * CENT)  # it counts for the day on which it was charged
        assert await today(b, site) == [43, 70]
        spent = (await b.record(first.execution))["model"]
        assert spent["charged"] == "$0.8200"


@case
async def test_two_calls_at_once_do_not_both_get_the_last_money(b: Bench) -> None:
    b.blueprint["spending_cap_usd"] = "10"
    async with entry(b) as client, pool(b.dsn) as connections:
        site = await website(b, day_cap=50 * CENT, hard_stop=50 * CENT)
        started = [(await Window(client, site).start()).execution for _ in range(8)]

        async def call(execution: str) -> bool:
            async with connections.acquire() as db:
                try:
                    await spending.charge(db, uuid.UUID(execution), uuid.uuid4(), "a-model", lambda _: 10 * CENT)
                    return True
                except CallRefused:
                    return False

        assert sorted(await asyncio.gather(*map(call, started))) == [False] * 3 + [True] * 5
        assert await today(b, site) == [50]


# -------------------------------------------------------------------- nothing of the owner's


@case
async def test_the_entry_has_four_functions_and_nothing_of_the_owners(b: Bench) -> None:
    names = {"execution.create", "execution.send_input", "execution.inspect", "approval.decide"}
    assert set(visitors.create_app(visitors.Entry(None, b.policy)).openapi()["paths"]) == {f"/v1/{n}" for n in names}  # type: ignore[arg-type]
    async with entry(b) as client, serving(b) as owner:
        here = await Window(client, await website(b)).start()
        for name in (
            "execution.list",
            "execution.cancel",
            "execution.stream",
            "approval.list",
            "effect.resolve_unknown",
        ):
            assert (await here.post(name, headers={"authorization": f"Bearer {KEY}"})).status_code == 404
        for path in ("/", "/page.js", "/lab/about", "/lab/emails", "/openapi.json", "/docs"):
            reply = await client.get(path, headers={"authorization": f"Bearer {KEY}"})
            assert reply.status_code == 404 and reply.headers["cache-control"] == "no-store", path
        reply = await here.post(
            "execution.inspect", headers={"authorization": f"Bearer {KEY}"}, execution_id=here.execution
        )
        assert reply.status_code == 404
        for key in (here.token, here.website.key):  # and nothing of theirs opens the owner's door
            headers = {**here.headers, "authorization": f"Bearer {key}"}
            body = {"execution_id": here.execution}
            assert (await owner.client.post("/v1/execution.inspect", json=body, headers=headers)).status_code == 401
        for size, status in ((20_000, 200), (20_001, 422), (70_000, 413)):
            reply = await here.post(
                "execution.send_input", execution_id=here.execution, request_key=str(size), text="x" * size
            )
            assert reply.status_code == status


# --------------------------------------------------------------------------- the commands


@case
async def test_the_window_shows_on_its_own_website_only(b: Bench) -> None:
    prepared = {"question": "Where?", "answer": "In the old town, but only this window's agent says so."}
    opening = {"greeting": 'Hello "you" {message}', "questions": ["What's <b>new</b>?", prepared]}
    site = await website(b, message='Call "us" <b>now</b>', patience=45, agent={"opening": opening})
    async with entry(b) as client:

        async def window(key: str = site.key, at: str = HERE, frame: str = "iframe") -> httpx2.Response:
            return await client.get(f"/chat/{key}", params={"site": at}, headers={"sec-fetch-dest": frame})

        page = await window()
        policy = page.headers["content-security-policy"]
        assert policy.startswith("default-src 'none'; ") and policy.endswith(f"; frame-ancestors {HERE}")
        assert 'data-message="Call &quot;us&quot; &lt;b&gt;now&lt;/b&gt;"' in page.text  # text, and never HTML
        assert 'data-greeting="Hello &quot;you&quot; {message}" data-questions="[' in page.text
        assert "<b>" not in page.text and 'data-patience="45"' in page.text
        asked = html.unescape(page.text.partition('data-questions="')[2].partition('"')[0])
        assert json.loads(asked) == ["What's <b>new</b>?", "Where?"] and "old town" not in page.text
        refusals = [
            await window(at=ELSEWHERE), await window(at=""), await window(at=f"{HERE} {ELSEWHERE}"),
            await window(at="*"), await window(frame="document"), await window(key="x" * 22), await window(key="%00"),
            await window(key="%ff%ed%a0%80"),
        ]  # fmt: skip
        await websites.end(b.db, site.key)
        for no in [*refusals, await window()]:
            assert (no.status_code, no.text) == (403, "This chat is not set up for this website.")


@case
async def test_a_key_from_an_older_version_keeps_working(b: Bench) -> None:
    """Until 2026-12-29, all websites showed the builder's message after the same time."""
    site = await website(b)
    await b.db.execute("alter table website drop column patience")
    for _ in range(2):  # at every start
        await websites.create_tables(b.db)
    assert await websites.find(b.db, site.key, HERE) == site and site.patience == 30


@case
async def test_the_entry_serves_the_chats_files_and_no_others(b: Bench) -> None:
    async with entry(b) as client:
        for name in files.FOR_VISITORS:
            file = await client.get(f"/{name}")
            assert file.status_code == 200 and file.headers["x-content-type-options"] == "nosniff"
            from_all = file.headers["cross-origin-resource-policy"] == "cross-origin"
            assert from_all == (name == "widget.js")  # a website loads this one, and no other
        for name in ("", "index.html", "page.js", "page.css", "chat.html", "lab/about", "lab/emails", "docs"):
            assert (await client.get(f"/{name}")).status_code == 404


ODD = [None, True, -1, 2**63, 0.5, "", "x" * 201, "\ud800" * 32, "\0" * 32, "\u202e" * 40, "9" * 400, [], {"a": 1}]


@case
async def test_odd_requests_never_break_anything(b: Bench) -> None:
    """Strangers can send what they like. The answer is never an internal error."""
    site = await website(b, an_hour=1000, a_minute=1000)
    async with entry(b) as client:
        here = await Window(client, site).start()
        about = {"execution_id": here.execution}
        decision = {"action_id": str(uuid.uuid4()), "request_hash": "0" * 64, "approve": True}
        usual: dict[str, dict[str, Any]] = {
            "execution.create": {"request_key": "k" * 32, "text": LEAD},
            "execution.send_input": about | {"request_key": "k", "text": LEAD},
            "execution.inspect": about | {"after": 0},
            "approval.decide": about | decision | {"request_key": "k"},
        }
        headers = {**here.headers, "authorization": f"Bearer {here.token}", "content-type": "application/json"}
        broken = [b"", b"null", b"[]", b"\xff", b"[" * 60_000, b'{"after": ' + b"9" * 60_000 + b"}"]
        for name, body in usual.items():
            changed = [json.dumps(body | {field: odd}).encode() for field in body for odd in ODD]
            for sent in broken + changed:
                reply = await client.post(f"/v1/{name}", content=sent, headers=headers)
                assert reply.status_code < 500, (name, sent[:200], reply.text)


def test_the_example_website_keeps_its_key(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("ARROKOTHI_DATABASE", dsn)
    monkeypatch.setenv("ARROKOTHI_MODEL", "")  # none. After the test, it is again as it was before
    shown: list[str] = []
    monkeypatch.setattr(embed, "_show_example", shown.append)
    for yes in ("visitor", "owner"):
        assert lab.main(["website", "example", "--yes", yes]) == 0
    first, second = shown
    assert first == second and first.startswith('<script src="http://127.0.0.1:8001/widget.js" data-key="')
    assert "calls no model" in capsys.readouterr().out
    assert lab.main(["website", "example", "--model", "claude-opus-5-6"]) == 0
    assert shown[2] == first and "WARNING: $0.10 is too little" in capsys.readouterr().out


def test_a_new_agent_changes_neither_the_yes_nor_the_money(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("ARROKOTHI_DATABASE", dsn)
    monkeypatch.setenv("ARROKOTHI_MODEL", "gemini-3.5-flash-lite")

    def said(*command: str) -> str:
        assert lab.main(["website", *command]) == 0
        return capsys.readouterr().out

    async def stored() -> str:
        async with pool(dsn) as connections, connections.acquire() as db:
            return await db.fetchval("select content from definition join website on id = definition")

    def now() -> tuple[str, str, str]:
        content = json.loads(asyncio.run(stored()))
        return content["model"]["name"], content["operations"][0]["approver"], content["spending_cap_usd"]

    line = said("add", HERE, "--message", "Call us.", "--yes", "owner", "--a-conversation", "0.20")
    key = line.partition('data-key="')[2].partition('"')[0]
    assert "You say yes to each email" in said("deploy", key, "--model", "claude-haiku-5-5")
    assert now() == ("claude-haiku-5-5", lab.OWNER, "0.2")
    assert "The visitor says yes" in said("deploy", key, "--yes", "visitor", "--a-conversation", "0.30")
    assert now() == ("claude-haiku-5-5", consent.VISITOR, "0.3")
    assert lab.main(["website", "deploy", "unknown"]) == 2 and "no website uses the key" in capsys.readouterr().out


def test_the_command_line_takes_every_key(monkeypatch: pytest.MonkeyPatch) -> None:
    drawn = iter(["-first", "-", "sec-ond"])
    monkeypatch.setattr(secrets, "token_urlsafe", lambda length: next(drawn))
    assert websites.new_key() == "sec-ond"


def test_the_address_of_a_website() -> None:
    for address, site in {
        "https://www.example.com": HERE, " HTTPS://WWW.Example.com:443/ ": HERE, "https://example.com:8443": None,
        "https://bücher.example": "https://xn--bcher-kva.example", "http://localhost:8002": None,
    }.items():  # fmt: skip
        assert websites.as_site(address) == (site or address)
    for wrong in (
        "www.example.com", "http://www.example.com", "https://www.example.com/shop", "https://a@example.com",
        "https://example.com:x", "https://", "", "https://*.example.com", "https://example.com; script-src *",
        "https://example.com?x", "ftp://example.com", "https://[::1]", "null",
    ):  # fmt: skip
        with pytest.raises(websites.Refused):
            websites.as_site(wrong)


def test_limits_that_do_not_fit_the_model(monkeypatch: pytest.MonkeyPatch) -> None:
    def told(model: str, conversation: str = "0.10", day: int = 100) -> str:
        monkeypatch.setenv("ARROKOTHI_MODEL", model)
        _, content = embed.blueprint(embed.Lab(), "visitor", embed.money(conversation))
        assert content["spending_cap_usd"] == str(float(conversation))
        return " ".join(embed.estimate(content, day * CENT))

    assert "WARNING" not in told("gemini-3.5-flash-lite") + told("claude-haiku-5-5")
    assert "$0.10 is too little for a conversation with claude-opus-5-6" in told("claude-opus-5-6")
    assert "WARNING" not in told("claude-opus-5-6", "0.40", 200)
    assert "a day is too little for claude-opus-5-6" in told("claude-opus-5-6", "0.40", 40)
