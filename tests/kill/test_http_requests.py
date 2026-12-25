"""Competing HTTP requests and refusals at the service boundary."""

import asyncio
import json
import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import asyncpg
import pytest

from .harness import CORRECTION, LEAD
from .oracle import check_record, history
from .test_http_recovery import correction, create, decide, only_execution, report
from .test_http_server import lab


def together(server, *calls):
    gate = threading.Barrier(len(calls))

    def submit(call):
        gate.wait(timeout=5)
        return server.call(*call)

    with ThreadPoolExecutor(max_workers=len(calls)) as pool:
        return list(pool.map(submit, calls))


def idle(server, execution, *, completed=False):
    deadline = time.monotonic() + 10
    while True:
        record = server.call("execution.inspect", execution)
        if record["state"] == "COMPLETED" or (
            not completed
            and record["state"] == "WAITING"
            and all(a["disposition"] != "open" or a["certainty"] == "success" for a in record["actions"])
        ):
            return record
        assert time.monotonic() < deadline, record
        time.sleep(0.04)


def proposal(server):
    execution = server.call("execution.create", create())
    idle(server, execution)
    (item,) = server.call("approval.list", {})["approvals"]
    return execution, item


def test_http_two_creates(dsn):
    with lab(dsn) as (server, fake), server.running():
        request = ("execution.create", create())
        first, second = together(server, request, request)
        assert first == second
        idle(server, first)
        record = only_execution(server, first)
        assert len(history(record, "created")) == len(record["actions"]) == 1
        assert not check_record(record, fake)


def test_http_yes_and_no(dsn):
    with lab(dsn) as (server, fake), server.running():
        execution, item = proposal(server)
        yes, no = together(server, ("approval.decide", decide(item)), ("approval.decide", decide(item, False)))
        assert yes == no
        assert yes["action_id"] == item["request"]["action_id"]
        record = idle(server, execution, completed=True)
        (decision,) = history(record, "decided")
        (action,) = record["actions"]
        assert decision["approved"] == action["consent"]["approved"] == yes["approved"]
        if yes["approved"]:
            assert len(check_record(record, fake, item)) == 1
            assert action["certainty"] == "success"
        else:
            assert action["disposition"] == "denied"
            assert any(e["action"] == action["id"] and e["kind"] == "action.closed" for e in record["events"])
            assert not check_record(record, fake)


def test_http_yes_during_correction(dsn):
    with lab(dsn) as (server, fake), server.running():
        execution, item = proposal(server)
        accepted = server.call("execution.send_input", correction(execution))
        # The worker can now withdraw the action. Race its turn, not acceptance of the input.
        with server.request("/v1/approval.decide", decide(item)) as reply:
            answer = json.loads(reply.read())
            assert reply.status in (200, 409), answer
            approved = reply.status == 200
            if approved:
                assert answer["approved"] and answer["action_id"] == item["request"]["action_id"]
            else:
                assert answer["code"] == "ended"
        record = idle(server, execution)
        assert record["events"][1]["position"] == accepted["event_id"]
        original = record["actions"][0]
        assert original["id"] == item["request"]["action_id"]
        assert len(history(record, "decided")) == int(approved)
        allowed = [item] if approved else []
        ledger = check_record(record, fake, *allowed, inputs=(LEAD, CORRECTION))
        if original["disposition"] == "withdrawn":
            assert not original["attempts"] and not ledger
        else:
            assert approved and original["certainty"] == "success" and len(ledger) == 1
        for replacement in record["actions"][1:]:
            assert not replacement["consent"] and not replacement["attempts"]


async def snapshot(dsn):
    """Compare all application rows, including stored replies invisible to inspect."""
    db = await asyncpg.connect(dsn)
    try:
        async with db.transaction(isolation="repeatable_read", readonly=True):
            tables = await db.fetch("select quote_ident(tablename) from pg_tables where schemaname = 'public'")
            assert tables
            return {
                name: await db.fetchval(f"select jsonb_agg(to_jsonb(t) order by to_jsonb(t)) from public.{name} t")
                for (name,) in tables
            }
    finally:
        await db.close()


@pytest.mark.parametrize("problem", ["missing", "wrong", "host"])
def test_http_refused(dsn, problem):
    with lab(dsn) as (server, fake), server.running():
        execution, item = proposal(server)
        action = item["request"]["action_id"]
        routes = [
            ("/v1/execution.create", create()),
            ("/v1/execution.create", create() | {"request_key": "new"}),
            ("/v1/execution.send_input", correction(execution)),
            ("/v1/execution.inspect", execution),
            ("/v1/execution.cancel", execution | {"request_key": "cancel"}),
            ("/v1/execution.list", {}),
            ("/v1/execution.stream", execution | {"after": 1}),
            ("/v1/approval.list", {}),
            ("/v1/approval.decide", decide(item)),
            ("/v1/effect.resolve_unknown", report(action, False)),
            ("/lab/about", None),
            ("/lab/emails", None),
            ("/lab/lose", {}),
            ("/openapi.json", None),
            ("/missing", None),
            ("/v1/missing", {}),
        ]
        options = {
            "missing": {"auth": False},
            "wrong": {"auth": secrets.token_urlsafe(32)},
            "host": {"host": "other.invalid"},
        }[problem]
        before = asyncio.run(snapshot(dsn))
        for path, body in routes:
            with server.request(path, body, **options) as reply:
                assert reply.status == (400 if problem == "host" else 401), (path, reply.status)
                assert execution["execution_id"].encode() not in reply.read()
        assert asyncio.run(snapshot(dsn)) == before
        assert not fake.requests
