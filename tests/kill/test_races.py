"""Run real contenders. Also hold a reply so the admission-first order is unavoidable."""

import asyncio
import os
import signal
import subprocess
import time
from contextlib import ExitStack

import pytest

from .harness import CORRECTION, LEAD, SERVER, HoldReply, database, decision, prepared, query, service
from .launcher import CTX, WORK, run, start
from .oracle import check_record


def together(env, *commands):
    barrier = CTX.Barrier(len(commands))
    with ExitStack() as stack:
        children = [stack.enter_context(start(env, cmd, barrier=barrier)) for cmd in commands]
        return [child.receive()[0] for child in children]


def test_three_workers(template):
    with prepared(template) as seed, database(seed.template) as dsn, service(dsn) as (env, fake):
        assert together(env, WORK, WORK, WORK) == [{"idle": True}] * 3
        (record,) = run(env, seed.show)
        assert len(check_record(record, fake, seed.approval)) == 1
        (action,) = record["actions"]
        assert len(action["attempts"]) == 1 and action["certainty"] == "success"
        assert record["state"] == "COMPLETED"


def test_frozen_worker(template):
    with prepared(template) as seed, database(seed.template) as dsn, service(dsn) as (env, fake):
        with start(env, WORK, target="freeze") as worker:
            assert worker.receive() is None and worker.steps[-1] == "before _send"
            pid = worker.process.pid
            limit = time.monotonic() + 5
            while "T" not in subprocess.check_output(["ps", "-o", "stat=", "-p", str(pid)], text=True):
                assert time.monotonic() < limit, "worker A did not stop"
                time.sleep(0.01)
            (frozen,) = run(env, seed.show)
            (attempt,) = frozen["actions"][0]["attempts"]
            assert not fake.calls and not fake.ledger()
            ended = asyncio.run(
                query(
                    f"{SERVER}/postgres",
                    "select pg_terminate_backend(pid, 5000) from pg_stat_activity "
                    "where datname = $1 and application_name = 'arrokothi'",
                    dsn.rsplit("/", 1)[1],
                )
            )
            assert ended and all(r[0] for r in ended)
            _, takeover = run(env, WORK, seed.show)
            assert not check_record(takeover, fake, seed.approval)
            assert not fake.calls and takeover["actions"][0]["certainty"] == "unknown"
            os.kill(pid, signal.SIGCONT)
            assert worker.receive() == [{"idle": True}]
        _, record = run(env, WORK, seed.show)
        assert len(check_record(record, fake, seed.approval)) <= 1
        assert [a["id"] for a in record["actions"][0]["attempts"]] == [attempt["id"]]
        assert record["actions"][0]["certainty"] in ("unknown", "success")


def test_cancel_in_flight(template):
    with prepared(template) as seed, database(seed.template) as dsn, service(dsn, provider=HoldReply()) as (env, fake):
        with start(env, WORK) as worker:
            try:
                assert fake.committed.wait(5)
                reply, fenced = run(env, seed.cancel, seed.show)
                assert reply["state"] == "CANCELLED"
            finally:
                fake.release.set()
            worker.receive()
        (record,) = run(env, seed.show)
        assert len(check_record(record, fake, seed.approval)) == 1
        assert record["state"] == "CANCELLED" and record["actions"][0]["certainty"] == "success"
        assert record["progress_revision"] == fenced["progress_revision"]


@pytest.mark.parametrize("order", ["withdrawn", "simultaneous", "admitted"])
def test_correction(template, order):
    with (
        prepared(template, "waiting") as seed,
        database(seed.template) as dsn,
        service(dsn, provider=HoldReply()) as (env, fake),
    ):
        if order == "admitted":
            (yes,) = run(env, seed.decide())
            with start(env, WORK) as worker:
                try:
                    assert fake.committed.wait(5)
                    (say,) = run(env, seed.say)
                finally:
                    fake.release.set()
                worker.receive()
        else:
            fake.release.set()
            if order == "withdrawn":
                say, _ = run(env, seed.say, WORK)
                with start(env, seed.decide()) as late:
                    (yes,) = late.receive()
                assert yes["refused"] == "ended"
            else:
                say, yes, _ = together(env, seed.say, seed.decide(), WORK)

        _, record, inbox = run(env, WORK, seed.show, ("inbox",))
        inputs = (LEAD, CORRECTION) if "event_id" in say else (LEAD,)
        approved = [seed.approval] if yes.get("approved") else []
        ledger = check_record(record, fake, *approved, inputs=inputs)
        first = record["actions"][0]
        if first["attempts"]:
            assert len(ledger) == 1 and first["certainty"] == "success"
        else:
            assert not ledger and first["disposition"] == "withdrawn"
        if "refused" in say:
            assert say["refused"] == "ended" and record["state"] == "COMPLETED"
            return
        assert say["event_id"] in [e["position"] for e in record["events"] if e["source"] == "input"]
        (replacement,) = inbox
        assert replacement["request"]["action_id"] != first["id"]
        assert CORRECTION in replacement["request"]["arguments"]["body"]
        assert len(record["actions"]) == 2 and record["actions"][1]["consent"] is None
        # Neither the old approval nor its hash can authorize the replacement.
        wrong = (*decision(replacement)[:3], seed.approval["request_hash"], "yes")
        with start(env, wrong) as stale:
            assert stale.receive()[0]["refused"] == "conflict"
        _, _, final = run(env, decision(replacement), WORK, seed.show)
        sent = check_record(final, fake, *approved, replacement, inputs=inputs)
        assert len(sent) == len(ledger) + 1 and final["state"] == "COMPLETED"
