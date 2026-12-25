"""One story and one live observer, interrupted at successive SQL and email boundaries."""

import contextlib
import signal
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException

import pytest

from .harness import CORRECTION, LEAD, database
from .oracle import check_record, history
from .test_http_server import Reader, lab


def create():
    return {"request_key": "visitor-1", "blueprint": "lead-agent@2", "payload": {"text": LEAD}}


def correction(execution):
    return execution | {"request_key": "visitor-2", "payload": {"text": CORRECTION}}


def decide(item, approve=True):
    return {
        "request_key": "yes" if approve else "no",
        "action_id": item["request"]["action_id"],
        "request_hash": item["request_hash"],
        "approve": approve,
    }


def report(action, sent):
    return {
        "request_key": "checked",
        "action_id": action,
        "looked_at": "test email ledger",
        "answer": "it happened" if sent else "nobody can tell",
    }


def only_execution(server, execution):
    (summary,) = server.call("execution.list", {})["executions"]
    assert summary["id"] == execution["execution_id"]
    record = server.call("execution.inspect", execution)
    assert record["id"] == summary["id"]
    return record


class Story:
    def __init__(self, server, fake):
        self.server = server
        self.fake = fake
        self.reader = Reader()
        self.execution = None
        self.stream = None
        self.report = None

    def start(self, target=None):
        self.stream = None
        self.stack.enter_context(self.server.running(target))

    def restart(self):
        # running() collects the child's cut report on exit, including startup cuts.
        self.stack.close()
        self.start()

    def request(self, operation, *args):
        try:
            return operation(*args)
        except (OSError, EOFError, HTTPException):
            self.stack.close()
            if not self.target or not self.server.cut:
                raise
            self.target = None
            self.start()
            if operation != self.start:
                return operation(*args)

    def call(self, name, body):
        return self.request(self.server.call, name, body)

    def follow(self, ready):
        if self.stream is None:
            self.stream = self.reader.frames(self.server, self.execution)
            self.stack.callback(self.stream.close)
        deadline = time.monotonic() + 20
        while not self.reader.progress or not ready(self.reader.progress):
            assert time.monotonic() < deadline, self.reader.progress
            next(self.stream)
        return self.reader.progress

    def run(self, target=None, stop=None):
        self.target = target

        def interrupt(moment):
            if stop and moment == stop[0]:
                self.server.stop(stop[1])
                self.restart()

        with contextlib.ExitStack() as self.stack:
            self.request(self.start, target)
            self.execution = self.call("execution.create", create())
            interrupt("execution.create")
            self.request(self.follow, lambda p: len(p["actions"]) == 1)
            (self.first,) = self.call("approval.list", {})["approvals"]
            assert "555-0100" in self.first["request"]["arguments"]["subject"]
            self.accepted = self.call("execution.send_input", correction(self.execution))
            interrupt("execution.send_input")
            self.request(self.follow, lambda p: len(p["actions"]) == 2)
            (self.item,) = self.call("approval.list", {})["approvals"]
            assert "555-0200" in self.item["request"]["arguments"]["subject"]
            self.yes = self.call("approval.decide", decide(self.item))
            assert self.yes["approved"] and self.yes["action_id"] == self.item["request"]["action_id"]
            interrupt("approval.decide")
            progress = self.request(
                self.follow,
                lambda p: (
                    p["state"] == "COMPLETED"
                    or (p["state"] == "WAITING" and p["actions"][-1]["certainty"] == "unknown")
                ),
            )
            if progress["state"] != "COMPLETED":
                before = self.call("execution.inspect", self.execution)
                assert before["actions"][-1]["certainty"] == "unknown"
                check_record(before, self.fake, self.item, inputs=(LEAD, CORRECTION))
                self.report = report(self.yes["action_id"], bool(self.fake.ledger()))
                self.resolved = self.call("effect.resolve_unknown", self.report)
                self.request(self.follow, lambda p: p["state"] == "COMPLETED")
            self.record = self.call("execution.inspect", self.execution)
            interrupt("execution.inspect")
            self.check()

    def check(self):
        record = only_execution(self, self.execution)
        assert record == self.record
        assert record["state"] == "COMPLETED"
        assert record["emissions"] and list(self.reader.outputs.values()) == record["emissions"]
        assert self.reader.progress["state"] == "COMPLETED"
        assert self.call("execution.create", create()) == self.execution
        again = self.call("execution.send_input", correction(self.execution))
        assert again["event_id"] == self.accepted["event_id"] == record["events"][1]["position"]
        assert again["disposition"] == "acknowledged"
        assert self.call("approval.decide", decide(self.item)) == self.yes
        assert self.call("approval.list", {})["approvals"] == []
        first, last = record["actions"]
        assert first["id"] == self.first["request"]["action_id"] and first["disposition"] == "withdrawn"
        assert len(history(record, "decided")) == len(last["attempts"]) == 1
        ledger = check_record(record, self.fake, self.item, inputs=(LEAD, CORRECTION))
        assert len(self.fake.requests) == len(ledger) <= 1
        if self.report:
            assert self.call("effect.resolve_unknown", self.report) == self.resolved
            evidence = last["evidence"][-1]
            assert evidence["reporter"] == "person:business-owner"
            assert evidence["note"] == self.report["looked_at"]
            assert record["events"][-1]["provenance"] == evidence["reporter"]
            assert last["certainty"] == self.resolved["certainty"] == ("success" if ledger else "unknown")
            if not ledger:
                assert last["responsible"] == "abandoned"
        else:
            assert last["certainty"] == "success" and len(ledger) == 1
        assert only_execution(self, self.execution) == record


def case(template, n):
    with database(template) as dsn, lab(dsn) as (server, fake):
        story = Story(server, fake)
        try:
            story.run(n)
        except Exception as error:
            error.add_note(f"N={n} last steps {server.cut}, cursor {story.reader.after}")
            return server.cut, error
        return server.cut, None


def test_http_kill(template):
    started = time.monotonic()
    failures = []
    killed = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        first = 1
        while True:
            finished = False
            for n, (cut, error) in enumerate(pool.map(lambda n: case(template, n), range(first, first + 4)), first):
                if error:
                    failures.append(error)
                if cut:
                    killed.append(n)
                elif not error:
                    finished = True
            if finished or not killed or killed[-1] < first:
                break
            first += 4
    print(f"HTTP killed {len(killed)} points, last {killed[-1:]}, {time.monotonic() - started:.1f}s")
    if failures:
        raise ExceptionGroup("HTTP recovery failures", failures)
    assert killed and finished


@pytest.mark.parametrize("moment", ["before send", "after send"])
def test_http_lost_send(dsn, moment):
    with lab(dsn) as (server, fake):
        story = Story(server, fake)
        story.run(moment)
        assert server.cut == [moment]
        assert len(fake.ledger()) == int(moment == "after send")
        assert story.report == report(story.yes["action_id"], moment == "after send")


@pytest.mark.parametrize("sig", [signal.SIGINT, signal.SIGTERM])
@pytest.mark.parametrize("moment", ["execution.create", "execution.send_input", "approval.decide", "execution.inspect"])
def test_http_shutdown(dsn, moment, sig):
    with lab(dsn) as (server, fake):
        Story(server, fake).run(stop=(moment, sig))
