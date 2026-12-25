"""Recover at each successive SQL or mail boundary in a visitor's conversation."""

import contextlib
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException

import pytest

from .harness import CORRECTION, LEAD, database
from .oracle import history
from .test_http_recovery import report
from .test_visitors_server import CREATE, DECIDE, LOOK, SAY, add, chat, create, decision, look, say, until


def exact(item, record, action):
    assert item["fixed_arguments"] == ["to"]
    request = item["request"]
    assert request == {
        "execution_id": record["id"],
        "principal": record["principal"],
        "action_id": action["id"],
        "operation": "send_email",
        "account": "leads-mailbox",
        "version": action["version"],
        "arguments": action["arguments"],
    }
    assert request["arguments"]["to"] == "owner@example.test"
    encoded = json.dumps(request, sort_keys=True, separators=(",", ":")).encode()
    assert hashlib.sha256(encoded).hexdigest() == item["request_hash"] == action["request_hash"]


def check(record, mail, first, last, position, resolved):
    assert record["state"] == "COMPLETED"
    assert len(history(record, "created")) == 1
    inputs = [event for event in record["events"] if event["source"] == "input"]
    assert [event["payload"] for event in inputs] == [{"text": LEAD}, {"text": CORRECTION}]
    assert inputs[1]["position"] == position
    assert all(event["disposition"] == "acknowledged" for event in inputs)
    old, new = record["actions"]
    exact(first, record, old)
    exact(last, record, new)
    assert old["disposition"] == "withdrawn" and not old["consent"] and not old["attempts"]
    (yes,) = history(record, "decided")
    assert yes["action"] == new["id"] and yes["approved"] and yes["approver"] == "visitor"
    assert new["consent"]["approved"] and new["consent"]["request_hash"] == last["request_hash"]
    assert new["consent"]["approver"] == "visitor"
    assert len(new["attempts"]) == 1
    assert [e["what"] for e in record["history"] if e["what"] in ("decided", "attempt admitted")] == [
        "decided",
        "attempt admitted",
    ]
    ledger = mail.ledger()
    assert len(mail.requests) == len(ledger) <= 1
    if ledger:
        args = last["request"]["arguments"]
        assert mail.requests == [(new["id"], args)]
        assert ledger[0]["idempotency_key"] == new["id"]
        assert {k: ledger[0][k] for k in ("to", "subject", "body")} == args
    if resolved:
        assert new["evidence"][-1]["reporter"] == "person:business-owner"
        assert new["certainty"] == ("success" if ledger else "unknown")
        if not ledger:
            assert new["responsible"] == "abandoned"
    else:
        assert new["certainty"] == "success" and ledger
        assert any(
            e["certainty"] == "success" and e["result"]["message_id"] == ledger[0]["message_id"]
            for e in new["evidence"]
        )


def story(server, site, mail, target):
    with contextlib.ExitStack() as stack:

        def start(n=None):
            stack.enter_context(server.running(n))

        def request(operation, *args):
            # A startup cut is reported during __enter__, a later one on close.
            previous_cut = server.cut
            try:
                return operation(*args)
            except (OSError, EOFError, HTTPException):
                stack.close()
                if previous_cut or not server.cut:
                    raise
                start()
                if operation != start:
                    return operation(*args)

        request(start, target)
        body = create()
        visitor = request(server.visit, site, CREATE, body)
        execution = look(visitor)

        def visit(name, data):
            return request(server.visit, site, name, data, visitor)

        def follow(ready):
            def poll():
                time.sleep(0.25)
                return visit(LOOK, execution)

            return until(poll, ready)

        def proposal(count, number):
            view = follow(lambda v: len(v["actions"]) == count and v["actions"][-1]["asked"])
            item = view["actions"][-1]["asked"]
            assert number in item["request"]["arguments"]["subject"]
            assert not mail.requests
            return item

        first = proposal(1, "555-0100")
        correction = say(visitor)
        accepted = visit(SAY, correction)
        last = proposal(2, "555-0200")
        yes = decision(visitor, last)
        assert visit(DECIDE, yes) == {"approved": True}
        view = follow(
            lambda v: v["state"] == "COMPLETED" or (v["state"] == "WAITING" and v["actions"][-1]["state"] == "unknown")
        )
        resolved = view["state"] != "COMPLETED"
        if resolved:
            assert server.cut
            before = request(server.call, LOOK, execution)
            assert before["actions"][-1]["certainty"] == "unknown"
            request(server.call, "effect.resolve_unknown", report(yes["action_id"], bool(mail.ledger())))
            follow(lambda v: v["state"] == "COMPLETED")
        assert request(server.visit, site, CREATE, body) == visitor
        assert visit(SAY, correction) == accepted
        assert visit(DECIDE, yes) == {"approved": True}
        (summary,) = request(server.call, "execution.list", {})["executions"]
        assert summary["id"] == execution["execution_id"]
        record = request(server.call, LOOK, execution)
        check(record, mail, first, last, accepted["position"], resolved)


def case(template, site, n):
    with database(template) as dsn, chat(dsn) as (server, mail):
        try:
            story(server, site, mail, n)
        except Exception as error:
            error.add_note(f"N={n} last steps {server.cut}")
            return server.cut, error
        return server.cut, None


def test_visitors_kill(dsn):
    started = time.monotonic()
    with chat(dsn) as (server, _):
        site = add(server.env)
    template = dsn.rsplit("/", 1)[1]
    failures = []
    killed = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        first = 1
        while True:
            finished = False
            for n, (cut, error) in enumerate(
                pool.map(lambda n: case(template, site, n), range(first, first + 4)), first
            ):
                if error:
                    failures.append(error)
                if cut:
                    killed.append(n)
                elif not error:
                    finished = True
            if finished or not killed or killed[-1] < first:
                break
            first += 4
    print(f"Visitors killed {len(killed)} points, last {killed[-1:]}, {time.monotonic() - started:.1f}s")
    if failures:
        raise ExceptionGroup("Visitor recovery failures", failures)
    assert killed and finished


@pytest.mark.parametrize("moment", ["before send", "after send"])
def test_visitors_lost_send(dsn, moment):
    with chat(dsn) as (server, mail):
        site = add(server.env)
        story(server, site, mail, moment)
        assert server.cut == [moment]
        assert len(mail.ledger()) == int(moment == "after send")
