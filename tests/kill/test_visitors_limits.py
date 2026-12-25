"""Entry allowances reset on restart. Model charges survive it."""

import asyncio
import secrets
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from decimal import Decimal
from pathlib import Path

import pytest
from fakes.model.fake_model import MODEL, provider

from .harness import query
from .test_http_requests import snapshot
from .test_visitors_server import CREATE, LOOK, SAY, SITE, add, chat, create, look, say, until


def twenty(send):
    gate = threading.Barrier(20)

    def arrive(index):
        gate.wait(timeout=10)
        return send(index)

    with ThreadPoolExecutor(max_workers=20) as pool:
        return list(pool.map(arrive, range(20)))


def limited(reply, code="too_many"):
    status, problem, retry = reply
    assert status == 429 and problem["code"] == code, reply
    if code == "too_many":
        assert retry and int(retry) > 0


def owner_idle(server, person):
    return until(lambda: server.call(LOOK, look(person)), lambda r: r["state"] in ("WAITING", "FAILED", "COMPLETED"))


@pytest.mark.parametrize("burst", [False, True])
def test_visitors_rate(dsn, burst):
    with chat(dsn) as (server, mail):
        site = add(server.env, SITE, "--an-hour", "3", "--a-minute", "3")
        with server.running():

            def calls(send):
                replies = twenty(send) if burst else [send(i) for i in range(4)]
                accepted = []
                for i, reply in enumerate(replies):
                    if reply[0] == 200:
                        accepted.append((i, reply[1]))
                    else:
                        limited(reply)
                assert len(accepted) == 3
                return accepted

            visitors = calls(lambda i: server.post(site, CREATE, create(f"hello {i}")))
            (_, one), (_, two), _ = visitors
            messages = calls(lambda i: server.post(site, SAY, say(one, f"more {i}"), one))
            server.visit(site, SAY, say(two, "another"), two)
            for _, visitor in visitors:
                owner_idle(server, visitor)
            record = server.call(LOOK, look(one))
            actual = [(e["position"], e["payload"]["text"]) for e in record["events"] if e["source"] == "input"]
            assert sorted(actual[1:]) == sorted((reply["position"], f"more {i}") for i, reply in messages)
            assert len(server.call("execution.list", {})["executions"]) == 3
            before = asyncio.run(snapshot(dsn))
            start = create("new")
            message = say(one, "again")
            limited(server.post(site, CREATE, start))
            limited(server.post(site, SAY, message, one))
            assert asyncio.run(snapshot(dsn)) == before
        with server.running():
            server.visit(site, CREATE, start)
            server.visit(site, SAY, message, one)
            assert len(server.call("execution.list", {})["executions"]) == 4
            assert not mail.requests


@contextmanager
def metered(dsn, *options):
    with chat(dsn) as (server, mail):
        secret = secrets.token_urlsafe()
        path = Path(server.env["HOME"]) / "model.key"
        path.write_text(secret)
        path.chmod(0o600)
        with provider(secret) as model:
            server.env.update(ARROKOTHI_MODEL=MODEL, ARROKOTHI_MODEL_URL=model.url, ARROKOTHI_MODEL_KEY_FILE=str(path))
            site = add(server.env, SITE, "--model", MODEL, *options)
            yield server, site, model
            assert not mail.requests


def spending(dsn):
    return asyncio.run(query(dsn, "select execution, charged from spending"))


def audit(dsn, model, lifetime, hard):
    bills = sum(call.billed for call in model.ledger)
    rows = spending(dsn)
    charged = sum(row["charged"] for row in rows)
    assert bills > 0 and bills <= charged <= hard
    assert all(0 <= row["charged"] <= lifetime for row in rows)
    assert all(call.mode == "normal" for call in model.ledger)
    return charged


def failed(server, site, visitor):
    record = owner_idle(server, visitor)
    assert record["state"] == "FAILED" and record["end_reason"]
    view = server.visit(site, LOOK, look(visitor), visitor)
    assert view["state"] == "FAILED" and not view["actions"]
    assert record["end_reason"] not in str(view)


def test_visitors_day(dsn):
    # A single billed answer crosses the threshold for *creating* conversations.
    with metered(dsn, "--a-conversation", "1", "--a-day", "0.0001", "--hard-stop", "2") as (server, site, model):
        start = create("hello")
        with server.running():
            person = server.visit(site, CREATE, start)
            assert owner_idle(server, person)["state"] == "WAITING"
            assert audit(dsn, model, 10**9, 2 * 10**9) >= 100000
            before = asyncio.run(snapshot(dsn))
            limited(server.post(site, CREATE, create()), "full")
            for reply in twenty(lambda i: server.post(site, CREATE, create())):
                limited(reply, "full")
            assert server.visit(site, CREATE, start) == person
            assert asyncio.run(snapshot(dsn)) == before
        with server.running():
            limited(server.post(site, CREATE, create()), "full")
            assert server.visit(site, CREATE, start) == person
            count = len(model.ledger)
            server.visit(site, SAY, say(person, "hello"), person)
            assert owner_idle(server, person)["state"] == "WAITING"
            assert len(model.ledger) > count
            assert audit(dsn, model, 10**9, 2 * 10**9) == sum(c.billed for c in model.ledger)


@pytest.mark.parametrize("scenario", ["sequential", "burst", "restart"])
def test_visitors_lifetime(dsn, scenario):
    # One short prompt fits with its output allowance. After settlement
    # there is room for another small *bill*, but not another reservation.
    with metered(dsn, "--a-conversation", "0.10") as (server, site, model):
        with server.running():
            visitor = server.visit(site, CREATE, create("hello"))
            assert owner_idle(server, visitor)["state"] == "WAITING"
            paid = audit(dsn, model, 100_000_000, 2_000_000_000)
            assert len(model.ledger) == 1 and paid == model.ledger[0].billed
            if scenario == "burst":
                replies = twenty(lambda i: server.post(site, SAY, say(visitor, "hello"), visitor))
                assert any(status == 200 for status, _, _ in replies)
                for status, answer, _ in replies:
                    assert status == 200 or (status == 409 and answer["code"] == "ended")
            elif scenario == "sequential":
                server.visit(site, SAY, say(visitor, "hello"), visitor)
            if scenario != "restart":
                failed(server, site, visitor)
        with server.running():
            if scenario == "restart":
                server.visit(site, SAY, say(visitor, "hello"), visitor)
            failed(server, site, visitor)
            assert len(model.ledger) == 1
            assert audit(dsn, model, 100_000_000, 2_000_000_000) == paid
            other = server.visit(site, CREATE, create("hello"))
            assert owner_idle(server, other)["state"] == "WAITING"
            assert len(model.ledger) == 2
            assert audit(dsn, model, 100_000_000, 2_000_000_000) == sum(c.billed for c in model.ledger)


@pytest.mark.parametrize("limit", ["lifetime", "hard"])
def test_visitors_lost_bill(dsn, limit):
    lifetime, hard = ("0.10", "1") if limit == "lifetime" else ("1", "0.10")
    limits = int(Decimal(lifetime) * 10**9), int(Decimal(hard) * 10**9)
    with metered(dsn, "--a-conversation", lifetime, "--a-day", "0.01", "--hard-stop", hard) as (server, site, model):
        model.release.clear()
        start = create("hello")
        with server.running():
            person = server.visit(site, CREATE, start)
            assert model.received.wait(8)
            assert len(model.ledger) == 1
            reserved = audit(dsn, model, *limits)
            assert reserved >= model.ledger[0].request["max_tokens"] * model.prices[1]
            assert reserved > model.ledger[0].billed
            limited(server.post(site, CREATE, create()), "full")
        model.release.set()
        with server.running():
            failed(server, site, person)
            assert server.visit(site, CREATE, start) == person
            limited(server.post(site, CREATE, create()), "full")
            assert len(model.ledger) == 1
            assert audit(dsn, model, *limits) == reserved


@pytest.mark.parametrize("burst", [False, True])
def test_visitors_hard_stop(dsn, burst):
    # Leave room for one more reservation across twenty open conversations.
    with metered(dsn, "--a-conversation", "1", "--a-day", "0.17", "--hard-stop", "0.17") as (server, site, model):
        with server.running():
            visitors = []
            for _ in range(20):
                person = server.visit(site, CREATE, create("hello"))
                assert owner_idle(server, person)["state"] == "WAITING"
                visitors.append(person)
            initial = audit(dsn, model, 10**9, 170_000_000)
            assert len(model.ledger) == 20 and initial == sum(c.billed for c in model.ledger)
            model.release.clear()
            model.received.clear()

            def send(i):
                return server.visit(site, SAY, say(visitors[i], "hello"), visitors[i])

            if burst:
                twenty(send)
            else:
                send(0)
            assert model.received.wait(8)
            if not burst:
                send(1)
            active = visitors if burst else visitors[:2]

            def states():
                return [server.call(LOOK, look(v))["state"] for v in active]

            until(states, lambda s: s.count("FAILED") == len(active) - 1)
            assert len(model.ledger) == 21
            held = audit(dsn, model, 10**9, 170_000_000)
            assert held - initial >= model.ledger[-1].request["max_tokens"] * model.prices[1]
            model.release.set()
            outcomes = [owner_idle(server, person)["state"] for person in active]
            assert outcomes.count("WAITING") == 1 and outcomes.count("FAILED") == len(active) - 1
            paid = audit(dsn, model, 10**9, 170_000_000)
            assert paid == sum(c.billed for c in model.ledger) < held
        with server.running():
            # Earlier spending still counts, even for a different Execution.
            person = visitors[outcomes.index("WAITING")] if burst else visitors[-1]
            server.visit(site, SAY, say(person, "hello"), person)
            failed(server, site, person)
            assert len(model.ledger) == 21
            assert audit(dsn, model, 10**9, 170_000_000) == paid
