"""The web service, from outside: the real server on a port of its own, called over HTTP.

Rules: docs/architecture/rules/catalog.md (the functions), output.md ("Answering a read of output"), values.md.
"""

import asyncio
import contextlib
import dataclasses
import json
import os
import re
import signal
import socket
import sys
import tempfile
import time
import uuid
from collections.abc import Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx2
import pytest
from bench import Bench, case, refused
from test_worker import Email, until, worker

from arrokothi import serve
from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.kernel import inspection, recovery, requests
from arrokothi.kernel.store import pool
from arrokothi.lab import OWNER, Lab
from arrokothi.service.door import key_in
from arrokothi.values import canonical

KEY = "k" * 43
LEAD = "I am Zoe, call me on 555-0100"
CATALOG = Path(__file__).parents[1] / "docs/architecture/rules/catalog.md"


class Web:
    """A caller with the key of the link."""

    def __init__(self, b: Bench, server: Any, client: httpx2.AsyncClient) -> None:
        self.b, self.server, self.client = b, server, client
        self.on = server.on

    async def ask(self, name: str, /, status: int = 200, **body: Any) -> dict:
        reply = await self.client.post(f"/v1/{name}", json=body)
        assert reply.status_code == status, reply.text
        return reply.json()

    async def new(self, text: str = LEAD, key: str = "new-1") -> str:
        made = await self.ask("execution.create", request_key=key, blueprint=self.b.definition, payload={"text": text})
        return made["execution_id"]

    @asynccontextmanager
    async def stream(self, execution: str, after: int = 0):
        """The events of one open stream, as (event, id, data)."""
        body = {"execution_id": execution, "after": after}
        async with self.client.stream("POST", "/v1/execution.stream", json=body) as reply:
            assert reply.status_code == 200 and reply.headers["content-type"].startswith("text/event-stream")

            async def events():
                event: dict[str, str] = {}
                async for line in reply.aiter_lines():
                    if line:
                        name, _, value = line.partition(": ")
                        event[name] = value
                    elif event:
                        yield event["event"], int(event.get("id", 0)), json.loads(event["data"])
                        event = {}

            yield events()


@asynccontextmanager
async def serving(b: Bench, *, dsn: str | None = None):
    """The same service that `arrokothi serve` starts, without its worker."""
    b.policy = serve.for_page(b)
    listener = serve.listen(0)
    async with pool(dsn or b.dsn) as connections:
        server = serve.web(b, connections, KEY)
        running = asyncio.create_task(server.serve(sockets=[listener]))
        base = f"http://127.0.0.1:{listener.getsockname()[1]}"
        try:
            async with httpx2.AsyncClient(
                base_url=base, headers={"authorization": f"Bearer {KEY}"}, timeout=10
            ) as client:
                yield Web(b, server, client)
        finally:
            server.should_exit = True
            await running


@asynccontextmanager
async def working(b: Bench, email: Email):
    task = asyncio.create_task(worker(b, ScriptedLeadAgent(), email).run())
    try:
        yield
    finally:
        task.cancel()


# ------------------------------------------------------------------------ what there is


@case
async def test_the_catalogs_functions_and_no_other(b: Bench) -> None:
    row, catalog = re.compile(r"^\| `([a-z_.]+)`", re.MULTILINE), CATALOG.read_text("utf-8")
    layer = set(row.findall(catalog.split("## Execution layer")[1].split("\n## ")[0]))
    async with serving(b) as web:
        paths = (await web.client.get("/openapi.json")).json()["paths"]
        here = {path.removeprefix("/v1/") for path in paths}
        assert len(layer) == 10 and layer <= here  # the whole execution layer, and a part of the factory
        assert here <= set(row.findall(catalog))
        assert all(paths[path]["post"]["operationId"] == path.removeprefix("/v1/") for path in paths)


@case
async def test_the_story_over_http(b: Bench) -> None:
    email = Email()
    async with serving(b) as web, working(b, email):
        made = await web.new()
        assert await web.new() == made  # the same request again
        await until(b, made, lambda record: record["state"] == "WAITING")
        [waiting] = (await web.ask("approval.list"))["approvals"]
        action, shown = waiting["request"]["action_id"], waiting["request_hash"]
        assert waiting["request"]["arguments"]["to"] == "owner@example.test" and waiting["fixed_arguments"] == ["to"]

        no = await web.ask(
            "approval.decide", 409, request_key="d", action_id=action, request_hash="0" * 64, approve=True
        )
        assert no["code"] == "conflict" and not email.sent
        yes: dict[str, Any] = {"request_key": "d", "action_id": action, "request_hash": shown, "approve": True}
        assert await web.ask("approval.decide", **yes) == await web.ask("approval.decide", **yes)
        await until(b, made, lambda record: record["state"] == "COMPLETED")

        record = await web.ask("execution.inspect", execution_id=made)
        assert [a["state"] for a in record["actions"]] == ["done"] and len(email.sent) == 1
        assert record["blueprint"] == b.definition and record["principal"] == "business-owner"
        ended = await web.ask("execution.send_input", 409, request_key="late", execution_id=made, payload="more")
        assert ended["code"] == "ended"
        assert await web.ask("execution.cancel", request_key="c", execution_id=made) == {
            "execution_id": made, "state": "COMPLETED",
        }  # fmt: skip


@case
async def test_what_a_person_found_out(b: Bench) -> None:
    async with serving(b) as web, working(b, Email(TimeoutError("no answer"))):
        made = await web.new()
        await web.new("I am Max, call me on 555-0101", key="new-2")
        record = await until(b, made, lambda record: record["state"] == "WAITING")
        await b.yes(record["actions"][0]["id"])
        await until(b, made, lambda record: record["actions"][0]["certainty"] == "unknown")

        [found] = (await web.ask("execution.list", unknown=True))["executions"]
        assert found["id"] == made and [a["state"] for a in found["actions"]] == ["unknown"]
        answer = {"request_key": "r", "action_id": found["actions"][0]["id"], "answer": "it happened"}
        assert "looked_at" in (await web.ask("effect.resolve_unknown", 422, **answer))["why"]
        assert (await web.ask("effect.resolve_unknown", **answer, looked_at="its list"))["certainty"] == "success"
        assert (await web.ask("execution.list", unknown=True))["executions"] == []


@case
async def test_the_list(b: Bench) -> None:
    async with serving(b) as web:
        made = [await web.new(f"number {n}", key=f"new-{n}") for n in range(3)]
        await web.ask("execution.cancel", request_key="c", execution_id=made[0])

        async def listed(**filters: Any) -> list[str]:
            return [record["id"] for record in (await web.ask("execution.list", **filters))["executions"]]

        assert await listed() == made[::-1] and await listed(limit=1) == made[2:]
        assert await listed(state="CANCELLED") == made[:1] and await listed(state="READY") == [made[2], made[1]]
        assert await listed(blueprint=b.definition) == made[::-1] and await listed(blueprint="another@1") == []
        newest = (await web.ask("execution.list", limit=1))["executions"][0]
        assert newest["first_input"] == {"text": "number 2"}
        assert await listed(before=newest["created_at"]) == [made[1], made[0]]


@case
async def test_what_is_on_hold_is_found_and_can_be_ended(b: Bench) -> None:
    async with serving(b) as web:
        old = await web.new("the first", key="new-1")
        await web.new("the second", key="new-2")
        assert (await web.ask("execution.list", held=True))["executions"] == []
        await b.activation()
        await recovery.hold_unknown(b.db, [])  # by a worker without the program that the first one runs
        [found] = (await web.ask("execution.list", held=True))["executions"]
        assert found["id"] == old and b.blueprint["runtime_contract"] in found["held"]
        assert (await web.ask("execution.inspect", execution_id=old))["permitted_next"] == ["cancel"]
        await web.ask("execution.cancel", request_key="c", execution_id=old)
        assert (await web.ask("execution.list", held=True))["executions"] == []


def noted(name: str | None) -> list[dict]:
    """What an agent saves as the fields that it collected."""
    return [{"key": "fields", "kind": "fields", "payload": [{"name": "Name", "value": name}]}]


@case
async def test_a_lead_that_nothing_has_passed_on_is_found_until_a_person_has_seen_to_it(b: Bench) -> None:
    async with serving(b) as web:

        async def left() -> dict[str, Any]:
            found = (await web.ask("execution.list", undelivered=True))["executions"]
            return {each["id"]: (each["fields"]["payload"][0]["value"], each["fields"]["set_aside"]) for each in found}

        made = await web.new()
        await b.answer(effects=[b.email()])
        assert await left() == {}  # an agent that collects nothing has no leads
        body: dict[str, Any] = {"request_key": "s", "execution_id": made, "fields": 1}
        assert "collected nothing" in (await web.ask("execution.set_aside", 422, **body))["why"]
        await web.ask("execution.send_input", request_key="2", execution_id=made, payload="I am Zoë")
        await b.answer(emissions=noted("Zoë"))
        assert await left() == {made: ("Zoë", False)}

        # The email waits, is approved, may have run, and nobody knows. The lead is open until it is known to be sent.
        [action] = (await web.ask("execution.inspect", execution_id=made))["actions"]
        await b.yes(action["id"])
        send = await b.admit()
        assert await left() == {made: ("Zoë", False)}
        await b.settle(send.attempt, "unknown")
        assert await left() == {made: ("Zoë", False)}

        [seen] = (await web.ask("execution.list"))["executions"]
        body = {"request_key": "s", "execution_id": made, "fields": seen["fields"]["position"]}
        await web.ask("execution.send_input", request_key="3", execution_id=made, payload="Zoë Blue, to be exact")
        await b.answer(emissions=noted("Zoë Blue"))
        assert (await web.ask("execution.set_aside", 409, **body))["code"] == "conflict"  # the person saw older ones
        [seen] = (await web.ask("execution.list"))["executions"]
        body["fields"] = seen["fields"]["position"]
        assert await web.ask("execution.set_aside", **body) == await web.ask("execution.set_aside", **body)
        assert await left() == {}
        [seen] = (await web.ask("execution.list"))["executions"]
        assert seen["fields"]["set_aside"] and seen["state"] == "WAITING"  # and the conversation goes on
        [entry] = [h for h in (await b.record(made))["history"] if h["what"] == "set aside"]
        assert entry["detail"] == {"caller": "business-owner", "fields": body["fields"]} and entry["at"]

        # What it saves later is something new. An email that did go out has passed it on.
        await web.ask("execution.send_input", request_key="4", execution_id=made, payload="No, I am Tom")
        await b.answer(emissions=noted("Tom"))
        assert await left() == {made: ("Tom", False)}
        await web.ask(
            "effect.resolve_unknown", request_key="r", action_id=action["id"], answer="it happened", looked_at="a list"
        )
        assert await left() == {made: ("Tom", False)}  # it was asked for before anybody knew this name

        # An email that is asked for together with new fields, or after them, passes them on.
        await web.ask("execution.send_input", request_key="5", execution_id=made, payload="Tom Blue")
        await b.answer(emissions=noted("Tom Blue"), effects=[b.email("email-2")])
        action = (await web.ask("execution.inspect", execution_id=made))["actions"][-1]
        await b.yes(action["id"], key="another")
        send = await b.admit()
        assert await left() == {made: ("Tom Blue", False)}
        await b.settle(send.attempt, "success")
        assert await left() == {}

        # Nobody hears of a lead through something that only looks something up, or sends nothing out.
        for touches in ("reads outside", "stays inside"):
            await b.db.execute("update operation set contract = $1", canonical({**b.operation, "touches": touches}))
            assert await left() == {made: ("Tom Blue", False)}
            [seen] = (await web.ask("execution.list"))["executions"]
            assert {action["touches"] for action in seen["actions"]} == {touches}


@case
async def test_who_may_set_a_lead_aside(b: Bench) -> None:
    await b.new(b.db, "one", "I am Zoë")
    made, _ = await b.answer(emissions=noted("Zoë"))
    here = made.execution_id
    [listed] = await b.list(b.db)
    seen = listed["fields"]["position"]
    for caller, code in [("website", "not_allowed"), (f"visitor:{here}", "not_allowed"), ("nobody", "not_found")]:
        async with refused(code):
            await requests.set_aside(b.db, b.policy, caller, here, key="s", fields=seen)
    await b.cancel(b.db, here, "enough")  # an ended conversation can still have a lead that needs somebody
    [listed] = await inspection.executions(b.db, b.policy, "business-owner", undelivered=True)
    assert listed["state"] == "CANCELLED"
    await requests.set_aside(b.db, b.policy, "business-owner", here, key="s", fields=seen)
    async with refused("conflict", "already used"):
        await requests.set_aside(b.db, b.policy, "business-owner", here, key="s", fields=seen + 1)
    assert await inspection.executions(b.db, b.policy, "business-owner", undelivered=True) == []


# --------------------------------------------------------------------------- live updates


@case
async def test_a_stream_shows_what_happens_and_goes_on_where_it_was(b: Bench) -> None:
    async with serving(b) as web, working(b, Email()):
        made = await web.new("Hello")
        seen = []
        async with web.stream(made) as events:
            async for event in events:
                seen.append(event)
                if event[0] == "progress" and event[2]["state"] == "WAITING":
                    break
        await web.ask("execution.send_input", request_key="s", execution_id=made, payload={"text": LEAD})
        async with web.stream(made, after=seen[-1][1]) as events:
            async for event in events:
                seen.append(event)
                if event[0] == "progress" and event[2]["actions"]:
                    break
    record = await b.record(made)
    output = [data for name, _, data in seen if name == "output"]
    assert output == record["emissions"] and len(output) == 2  # each one once, in order
    assert [position for _, position, _ in seen] == sorted({position for _, position, _ in seen})
    states = [data["state"] for name, _, data in seen if name == "progress"]
    assert states[0] in ("READY", "RUNNING") and "WAITING" in states
    [action] = seen[-1][2]["actions"]
    assert (action["state"], action["disposition"]) == ("waits", "waiting for approval")


@case
async def test_a_long_output_arrives_whole(b: Bench) -> None:
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    for turn in range(3):
        many = [{"key": f"m-{n}", "kind": "message", "payload": {"text": f"{turn}.{n}\n\ndata: x"}} for n in range(32)]
        await b.answer({"step": "continue"}, emissions=many)
    async with serving(b) as web, web.stream(made) as events:
        texts = []
        async for name, _, data in events:
            if name == "progress":
                break
            texts.append(data["payload"]["text"])
    assert texts == [f"{turn}.{n}\n\ndata: x" for turn in range(3) for n in range(32)]


@case
async def test_a_reader_who_loses_the_right_reads_no_further(b: Bench) -> None:
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    async with serving(b) as web:
        async with web.stream(made) as events:
            assert (await anext(events))[0] == "progress"
            web.on.policy = dataclasses.replace(b.policy, powers={"leads": {"business-owner": ("cancel",)}})
            await b.answer(emissions=[{"key": "m", "kind": "message", "payload": {"text": "secret"}}])
            assert [event async for event in events] == [
                ("refused", 0, {"code": "not_allowed", "why": "business-owner may not inspect here"})
            ]
        assert (await web.ask("execution.stream", 403, execution_id=made))["code"] == "not_allowed"
        web.on.policy = dataclasses.replace(b.policy, powers={})
        hidden = await web.ask("execution.stream", 404, execution_id=made, after=1)
        nobody = "00000000-0000-4000-8000-000000000000"
        assert hidden == await web.ask("execution.stream", 404, execution_id=nobody)  # it looks like none


@case
async def test_a_closed_page_leaves_nothing_running(b: Bench) -> None:
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    async with serving(b) as web:
        async with web.stream(made) as events:
            await anext(events)
            assert len(web.server.server_state.tasks) == 1
        async with asyncio.timeout(3):
            while web.server.server_state.tasks:
                await asyncio.sleep(0.02)
        assert web.on.pool.get_idle_size() == web.on.pool.get_size()  # no connection is still taken


@case
async def test_an_open_page_does_not_keep_the_program_from_stopping(b: Bench) -> None:
    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    async with asyncio.timeout(3), serving(b) as web, web.stream(made) as events:
        await anext(events)
        web.server.should_exit = True
        assert [event async for event in events] == []


# ------------------------------------------------------------------------- who may come in


@case
async def test_nothing_without_the_key(b: Bench) -> None:
    async with serving(b) as web:
        paths = [*(await web.client.get("/openapi.json")).json()["paths"], "/openapi.json", "/lab/about", "/lab/lose"]
        body = {"request_key": "x", "blueprint": b.definition, "payload": {"text": LEAD}}
        for wrong in (
            None,
            "Bearer",
            f"Bearer {KEY}x",
            f"Bearer {KEY[:-1]}",
            f"Basic {KEY}",
            KEY,
            "Bearer é",
        ):
            headers = {} if wrong is None else {"authorization": wrong.encode("latin-1")}
            async with httpx2.AsyncClient(base_url=web.client.base_url, headers=headers) as stranger:
                for path in [*paths, "/v1/unknown", "/x"] if wrong is None else ["/v1/execution.create"]:
                    for method in ("GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"):
                        reply = await stranger.request(method, path, json=body)
                        assert reply.status_code == 401, (method, path)
                reply = await stranger.post(
                    f"/v1/execution.create?key={KEY}", json=body, headers={"cookie": f"key={KEY}"}
                )
                assert reply.status_code == 401
        assert await b.db.fetchval("select (select count(*) from execution) + (select count(*) from request)") == 0


@case
async def test_another_name_for_this_computer_is_turned_away(b: Bench) -> None:
    async with serving(b) as web:
        port = web.client.base_url.port
        for host in ("evil.example", f"evil.example:{port}", "127.0.0.1.evil.example", "", f"[::1]:{port}"):
            reply = await web.client.post("/v1/execution.list", headers={"host": host})
            assert reply.status_code == 400 and "executions" not in reply.text, host
        for host in (f"127.0.0.1:{port}", f"localhost:{port}"):
            assert (await web.client.post("/v1/execution.list", headers={"host": host})).status_code == 200


@case
async def test_every_answer_tells_the_browser_its_limits(b: Bench) -> None:
    async with serving(b) as web:
        page = await web.client.get("/", headers={"authorization": ""})
        assert page.status_code == 200 and KEY not in page.text
        others = [
            await web.client.post("/v1/execution.list"), await web.client.post("/v1/execution.list", json={"x": 1}),
            await web.client.get("/nothing"), await web.client.get("/v1/execution.list", headers={"authorization": ""}),
        ]  # fmt: skip
        assert [reply.status_code for reply in others] == [200, 422, 404, 401]
        for reply in (page, *others):
            rules = reply.headers["content-security-policy"]
            assert "default-src 'none'" in rules and "frame-ancestors 'none'" in rules and "unsafe" not in rules
            assert reply.headers["x-content-type-options"] == "nosniff" and reply.headers["cache-control"] == "no-store"
            assert "access-control-allow-origin" not in reply.headers and "set-cookie" not in reply.headers


def test_the_key_of_the_link(tmp_path: Path) -> None:
    file = tmp_path / "new" / "sign-in.key"
    key = key_in(file)
    assert key_in(file) == key and len(key) == 43 and file.stat().st_mode & 0o777 == 0o600
    assert key_in(tmp_path / "other.key") != key
    for damaged in ("", "short", key + "\n" + key, key + "/"):
        file.write_text(damaged)
        with pytest.raises(Exception, match="does not contain a sign-in key"):
            key_in(file)


# ------------------------------------------------------------------- what is not accepted


@case
async def test_a_request_is_refused_and_never_repaired(b: Bench) -> None:
    def create(payload: str, more: str = "") -> bytes:
        return f'{{"request_key": "k", "blueprint": "{b.definition}", "payload": {payload}{more}}}'.encode()

    async with serving(b) as web:
        for body, why in {
            create('{"text": "one", "text": "two"}'): "same key twice",
            create('"x"', ', "payload": "y"'): "same key twice",
            create("NaN"): "not a JSON value",
            create("1e999"): "too large",
            create('"\\ud800"'): "not valid Unicode",
            create("[" * 70 + "]" * 70): "nested deeper",
            create('"' + "x" * 300_000 + '"'): "larger than",
            create('"x"', ', "principal": "website"'): "principal",
            create('"x"', ', "scope": "other"'): "scope",
            create('"x"').replace(b'"k"', b"1"): "request_key",
            create('"x"').replace(b'"k"', b'""'): "request_key",
            create('"x"')[:-1]: "not valid JSON",
            b"\xff": "not valid JSON",
            b"[]": "",
            b"": "",
        }.items():
            reply = await web.client.post(
                "/v1/execution.create", content=body, headers={"content-type": "application/json"}
            )
            assert reply.status_code == 422 and why in reply.json()["why"], (body[:80], reply.text)
        plain = await web.client.post(
            "/v1/execution.create", content=create('"x"'), headers={"content-type": "text/plain"}
        )
        large = await web.client.post(
            "/v1/execution.create",
            content=create('"' + "x" * 1_100_000 + '"'),
            headers={"content-type": "application/json"},
        )
        assert (plain.status_code, large.status_code) == (422, 413)
        for approve in ("true", 1, None):
            await web.ask("approval.decide", 422, request_key="k", action_id="a", request_hash="h", approve=approve)
        assert await b.db.fetchval("select (select count(*) from execution) + (select count(*) from request)") == 0


# 2**31 does not fit into a column of 4 bytes, and 2**63 not into one of 8. Postgres has no U+0000.
ODD: list[Any] = [
    None, True, 0, -1, 2**31, -(2**31) - 1, 2**49, 2**63, 0.5, "", "x" * 201, "\ud800", "a\0b", [], ["a\0b"],
    {"a\0b": 1},
]  # fmt: skip


def oddly(usual: Any) -> Iterator[Any]:
    """The same content again and again, each time with something odd in another place."""
    for place, value in usual.items() if isinstance(usual, dict) else enumerate(usual):
        for new in [*ODD, *(oddly(value) if isinstance(value, dict | list) else ())]:
            changed = usual.copy()
            changed[place] = new
            yield changed


@case
async def test_odd_requests_never_break_the_service(b: Bench) -> None:
    """An internal error says that nobody knows whether something happened. So whatever is wrong with a request, the
    answer to it is a plain no."""
    async with serving(b) as web:
        key, seen = {"request_key": "k"}, {"execution_id": await web.new()}
        await b.answer(effects=[b.email()], emissions=noted("Zoë"))
        [lead] = (await web.ask("execution.list"))["executions"]
        [email] = (await web.ask("approval.list"))["approvals"]
        about = {"blueprint": (await web.ask("blueprint.create", **key, name="Leads"))["blueprint"]}
        hash = {"hash": (await web.ask("blueprint.set_instructions", **about, text="You help."))["hash"]}
        await web.ask("blueprint.publish", **about, **hash)
        limits = {"patience_seconds": 9, "an_hour": 9, "a_day_usd": "1.00", "hard_stop_usd": "2.00"}
        site = {"sites": ["https://www.example.com"], "message": "Call us."} | limits
        site["key"] = (await web.ask("deploy.embed", **key, **about, version=1, **site))["key"]
        use = {"tool": "send_email", "version": b.operation["version"], "fixed": {"to": "a@example.test"}, "at_most": 2}
        detail = {"name": "Name", "type": "text", "required": True, "hint": "?"}
        usual: dict[str, dict[str, Any]] = {
            "execution.create": key | {"blueprint": b.definition, "payload": {"text": LEAD}, "kind": "message"},
            "execution.send_input": key | seen | {"payload": {"text": LEAD}, "kind": "message"},
            "execution.inspect": seen,
            "execution.stream": seen | {"after": 0},
            "execution.list": {
                "blueprint": b.definition, "state": "WAITING", "before": "2026-12-29T12:00:00Z", "unknown": False,
                "held": False, "undelivered": False, "limit": 9,
            },
            "execution.set_aside": key | seen | {"fields": lead["fields"]["position"]},
            "approval.list": {},
            "approval.decide": key
            | {"action_id": email["request"]["action_id"], "request_hash": email["request_hash"], "approve": True},
            "effect.resolve_unknown": key
            | {"action_id": str(uuid.uuid4()), "answer": "it happened", "looked_at": "The mailbox"},
            "workspace.inspect": {},
            "blueprint.create": key | {"name": "Leads"},
            "blueprint.list": {"archived": True},
            "blueprint.open": about,
            "blueprint.rename": about | {"name": "Leads", "replaces": "Leads"},
            "blueprint.set_instructions": about | {"text": "You help.", "replaces": "You help."},
            "blueprint.set_opening": about | {"greeting": "Hello", "questions": ["Why?"], "replaces": None},
            "blueprint.set_model": about | {"model": "claude-opus-5-6", "max_tokens": 2000, "effort": "low"},
            "blueprint.set_spending_cap": about | {"usd": "1.00", "replaces": None},
            "blueprint.set_fields": about | {"fields": [detail], "replaces": None},
            "blueprint.add_tool": about | use | {"approver": OWNER, "label": "Your request", "replaces": None},
            "blueprint.remove_tool": about | {"tool": "send_email", "replaces": None},
            "blueprint.validate": about,
            "blueprint.card": about | {"version": 1, "compared_with": 1},
            "blueprint.publish": about | hash,
            "blueprint.versions": about | {"before": 1, "after": 1},
            "wizard.from_description": key | about | {
                "text": "We repair bicycles.",
                "answers": [{"question": "Since when?", "about": "", "answer": "1990", "earlier": True}],
            },
            "test.chat": key | about | hash | {"text": "Hello"},
            "deploy.embed": key | about | {"version": 1} | site,
            "deploy.list": {},
            "blueprint.archive": about | {"archived": False},
            "execution.cancel": key | seen | {"reason": "Enough."},
            "deploy.end": {"key": site["key"]},
        }  # fmt: skip
        paths = (await web.client.get("/openapi.json")).json()["paths"]
        assert {f"/v1/{name}" for name in usual} == set(paths)
        few = asyncio.Semaphore(8)

        async def answered(name: str, body: dict[str, Any]) -> int:
            fresh = {"request_key": uuid.uuid4().hex} if body.get("request_key") == "k" else {}
            sent = {"content": json.dumps(body | fresh), "headers": {"content-type": "application/json"}}
            async with few, web.client.stream("POST", f"/v1/{name}", **sent) as reply:  # one of them does not end
                assert reply.status_code < 500, (name, body)
                return reply.status_code

        for name, body in usual.items():
            assert await answered(name, body) != 422, name  # so what is refused below is what is odd in it
            await asyncio.gather(*(answered(name, each) for each in oddly(body)))


@case
async def test_a_silent_database_is_not_a_no(b: Bench) -> None:
    async with serving(b, dsn="postgresql://postgres:dev@127.0.0.1:1/none") as web:
        body = {"request_key": "k", "blueprint": b.definition, "payload": {"text": LEAD}}
        no = await web.ask("execution.create", 503, **body)
        assert no["code"] == "no_answer" and "exactly the same request again" in no["why"]
    async with serving(b) as web:
        made = await web.new()
        await b.db.execute(  # its connection is gone, and the next request finds out
            "select pg_terminate_backend(pid) from pg_stat_activity "
            "where datname = current_database() and pid <> pg_backend_pid()"
        )
        first = await web.client.post("/v1/execution.inspect", json={"execution_id": made})
        assert first.status_code in (200, 503)
        assert (await web.ask("execution.inspect", execution_id=made))["id"] == made


# --------------------------------------------------------------------- the whole program


class Program:
    """`arrokothi serve` as a process of its own."""

    def __init__(self, b: Bench, folder: Path, **more: str) -> None:
        self.ports = serve.listen(0), serve.listen(0)
        self.base, self.for_visitors = (f"http://127.0.0.1:{port.getsockname()[1]}" for port in self.ports)
        self.env = os.environ | more | {
            "ARROKOTHI_DATABASE": b.dsn, "ARROKOTHI_SIGN_IN_KEY_FILE": str(folder / "sign-in.key"), "HOME": str(folder),
        }  # fmt: skip

    async def start(self, *, usual: bool = False) -> asyncio.subprocess.Process:
        """`usual` leaves the visitors' port to the program."""
        for port in self.ports:
            port.close()
        for_visitors = [] if usual else ["--visitors-port", self.for_visitors.rpartition(":")[2]]
        process = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "arrokothi", "serve", "--port", self.base.rpartition(":")[2], *for_visitors,
            env=self.env, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        )  # fmt: skip
        async with asyncio.timeout(20), httpx2.AsyncClient() as client:
            while process.returncode is None:
                try:
                    await client.get(self.base)
                    break
                except httpx2.TransportError:
                    await asyncio.sleep(0.05)
        return process


def test_killed_and_started_again(dsn: str, tmp_path: Path) -> None:
    async def body(b: Bench) -> None:
        program = Program(b, tmp_path)
        process = await program.start()
        key = key_in(tmp_path / "sign-in.key")
        headers = {"authorization": f"Bearer {key}"}
        async with httpx2.AsyncClient(base_url=program.base, headers=headers, timeout=10) as client:

            async def ask(name: str, **body: Any) -> dict:
                return (await client.post(f"/v1/{name}", json=body)).json()

            new: dict[str, Any] = {"request_key": "new", "blueprint": b.definition, "payload": {"text": LEAD}}
            made = (await ask("execution.create", **new))["execution_id"]
            await until(b, made, lambda record: record["state"] == "WAITING")
            process.send_signal(signal.SIGKILL)
            await process.wait()
            assert f"{program.base}/#{key}" in (await process.stdout.read()).decode()  # type: ignore[union-attr]

            process = await program.start()  # the same link, and nothing is lost
            assert (await ask("execution.create", **new))["execution_id"] == made
            [waiting] = (await ask("approval.list"))["approvals"]
            yes = {"action_id": waiting["request"]["action_id"], "request_hash": waiting["request_hash"]}
            await ask("approval.decide", request_key="yes", approve=True, **yes)
            await until(b, made, lambda record: record["state"] == "COMPLETED")
            sent = (await client.get("/lab/emails")).json()["emails"]
            assert [email["idempotency_key"] for email in sent] == [yes["action_id"]]
            for path, status in {"execution.create": 403, "execution.cancel": 404}.items():  # nothing of the owner's
                body = {"request_key": "x" * 32, "text": LEAD}
                assert (await client.post(f"{program.for_visitors}/v1/{path}", json=body)).status_code == status
            process.send_signal(signal.SIGINT)
            async with asyncio.timeout(10):
                await process.wait()
            output = (await process.stdout.read()).decode()  # type: ignore[union-attr]
            assert "Traceback" not in output and "ERROR" not in output, output

    case(body)(dsn)


def test_it_tells_systemd_when_it_answers(dsn: str, tmp_path: Path) -> None:
    systemd = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    systemd.settimeout(10)

    async def body(b: Bench) -> None:
        with systemd, tempfile.TemporaryDirectory(dir="/tmp") as folder:  # a socket's path has to be short
            systemd.bind(f"{folder}/notify")
            process = await Program(b, tmp_path, NOTIFY_SOCKET=f"{folder}/notify").start()
            assert systemd.recv(100) == b"READY=1"
            process.send_signal(signal.SIGTERM)  # how systemd stops it
            async with asyncio.timeout(10):
                assert await process.wait() == 0

    case(body)(dsn)


def test_a_second_program_starts_without_the_visitors_entry(dsn: str, tmp_path: Path) -> None:
    async def body(b: Bench) -> None:
        with contextlib.suppress(serve.Refused):  # taken already, if you have the program open
            taken = serve.listen(serve.VISITORS_PORT)  # noqa: F841
        process = await Program(b, tmp_path).start(usual=True)
        assert process.returncode is None
        process.send_signal(signal.SIGINT)
        async with asyncio.timeout(10):
            output = (await process.communicate())[0].decode()
        assert f"no website can show its chat now, because port {serve.VISITORS_PORT} is not free" in output
        assert "The visitors of your websites" not in output and "Traceback" not in output

    case(body)(dsn)


def test_every_conversation_goes_on_with_its_own_model(
    dsn: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """`--model` says what a new conversation gets, and nothing about the others."""

    async def body(b: Bench) -> None:
        with monkeypatch.context() as earlier:
            earlier.setenv("ARROKOTHI_MODEL", "gemini-3.5-flash-lite")
            lab = Lab()
        lab.dsn = dsn
        await lab.setup()
        made = (await lab.new(b.db, "new", "Hello"))["execution_id"]
        process = await Program(b, tmp_path).start()  # without a model, and without its key
        record = await until(b, made, lambda record: record["model"] and record["model"]["no_answer"])
        assert "there is no key in" in record["model"]["no_answer"]["reason"] and record["state"] == "RUNNING"
        process.send_signal(signal.SIGINT)
        async with asyncio.timeout(10):
            await process.wait()

    case(body)(dsn)


@pytest.mark.parametrize("stop", [signal.SIGINT, signal.SIGTERM])
def test_a_planned_stop_waits_for_the_email_on_its_way(dsn: str, tmp_path: Path, stop: signal.Signals) -> None:
    async def body(b: Bench) -> None:
        emails = serve.EmailStandIn(tmp_path / "emails.db")
        program = Program(b, tmp_path, ARROKOTHI_EMAIL_URL=emails.url, ARROKOTHI_EMAIL_TIMEOUT="5")
        process = await program.start()
        made = (await b.new(b.db, "new", LEAD))["execution_id"]
        record = await until(b, made, lambda record: record["state"] == "WAITING")
        commit = emails.state.commit_send

        def slowly(**email: Any) -> Any:
            time.sleep(1)
            return commit(**email)

        emails.state.commit_send = slowly
        await b.yes(record["actions"][0]["id"])
        await until(b, made, lambda record: record["actions"][0]["certainty"] == "may have run")
        process.send_signal(stop)
        async with asyncio.timeout(10):
            assert await process.wait() == 0
        assert (await b.record(made))["actions"][0]["certainty"] == "success"

    case(body)(dsn)


@case
async def test_a_worker_that_fails_ends_the_program(b: Bench) -> None:
    class Broken:
        sending: dict[str, Any] = {}

        async def run(self) -> None:
            raise RuntimeError("a mistake in the worker")

    b.worker = lambda **_: Broken()  # type: ignore[method-assign, assignment]
    with pytest.raises(RuntimeError, match="a mistake in the worker"):
        async with asyncio.timeout(10):
            await serve._run(b, None, KEY, serve.listen(0), serve.listen(0))


def test_nobody_else_writes_to_the_test_emails(tmp_path: Path) -> None:
    """Another program, or a website that sends a form to this computer (found by Gemini)."""
    emails = serve.EmailStandIn(tmp_path / "emails.db")
    email = {"to": "owner@example.test", "subject": "forged", "body": "nobody said yes"}
    server, _, secret = emails.url.rpartition("/")
    with httpx2.Client(timeout=5) as client:
        for address in (server, f"{server}/{'x' * len(secret)}", f"{server}/{secret[:-1]}"):
            assert client.get(f"{address}/ledger").status_code == 404
            for path, body in (("send", email), ("control", {"mode": "commit_then_drop", "count": 1}), ("reset", {})):
                assert client.post(f"{address}/{path}", json=body).status_code == 404
        assert client.get(f"{emails.url}/ledger").json() == {"sends": []}
        assert client.post(f"{emails.url}/send", json=email).status_code == 200  # nothing makes it lose this answer
    assert [each["subject"] for each in emails.state.get_ledger()] == ["forged"]
    emails.server.shutdown()
    emails.server.server_close()


def test_a_port_that_is_taken() -> None:
    first = serve.listen(0)
    first.listen()

    async def body() -> None:
        async with refused("invalid", "is not free"):
            serve.listen(first.getsockname()[1])

    asyncio.run(body())
    first.close()
