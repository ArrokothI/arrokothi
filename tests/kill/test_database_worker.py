"""Interrupt a real worker at the SQL boundaries of S1, with a separate mail ledger."""

import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager

import pytest

from .harness import CORRECTION, LEAD, NEW, HoldReply, decision, service
from .launcher import WORK
from .oracle import check_record, history
from .test_database_home import Home, mac

pytestmark = mac


@contextmanager
def story(phase, provider=None):
    with service("", provider=provider) as (env, fake), Home(env) as home:
        env["ARROKOTHI_EMAIL_TIMEOUT"] = "30"
        _, created = home.run(("setup",), NEW)
        show = ("show", created["execution_id"])
        approval = None
        if phase != "input":
            _, (approval,) = home.run(WORK, ("inbox",))
            if phase == "correction":
                home.run(("say", show[1], "visitor-2", CORRECTION))
            else:
                assert home.run(decision(approval))[0]["approved"]
        home.stopped()
        yield home, fake, show, approval


def committed(steps, write):
    for i, sql in enumerate(steps):
        if sql.startswith(write):
            return "COMMIT;" in steps[i + 1 :]
    return False


def check(phase, record, fake, item, steps):
    if phase != "send":
        inputs = (LEAD, CORRECTION) if item else (LEAD,)
        assert not check_record(record, fake, inputs=inputs)
        assert record["state"] == "WAITING" and not fake.calls
        *old, pending = record["actions"]
        assert len(old) == int(item is not None)
        if item:
            assert old[0]["id"] == item["request"]["action_id"] and old[0]["disposition"] == "withdrawn"
        assert ("555-0200" if item else "555-0100") in pending["arguments"]["subject"]
        assert pending["certainty"] == "no attempt"
        return

    ledger = check_record(record, fake, item)
    (action,) = record["actions"]
    assert len(action["attempts"]) == len(history(record, "decided")) == 1
    assert len(fake.requests) == len(ledger) <= 1
    if action["certainty"] == "unknown":
        # Without an admission there was nothing to lose. Once the result
        # committed, its wake and evidence must survive the restart as well.
        assert record["state"] == "WAITING"
        assert committed(steps, "insert into action_attempt")
        assert not committed(steps, "insert into evidence")
    else:
        assert record["state"] == "COMPLETED" and action["certainty"] == "success" and len(ledger) == 1


@pytest.mark.parametrize("phase", ["input", "correction", "send"])
@pytest.mark.parametrize("victim", ["postmaster", "server", "both"])
def test_worker_database_crash(phase, victim):
    started = time.monotonic()
    with story(phase) as (seed, _, show, item):

        def case(target):
            with service("") as (env, fake), Home(env) as home:
                # The documented backup is a copy with every command stopped.
                home.root.parent.mkdir(parents=True)
                subprocess.run(["cp", "-cR", seed.root, home.root], check=True)
                with home.command(WORK, pause=target) as worker:
                    if target != "trace":
                        worker.paused()
                        cut = worker.steps
                        if victim == "both":
                            worker.kill()
                        home.crash(whole=victim != "postmaster")
                        if victim != "both":
                            worker.resume()
                    if target == "trace" or victim != "both":
                        assert worker.finish() == {"idle": True}
                    else:
                        assert home.run(WORK) == [{"idle": True}]
                home.stopped()
                (record,) = home.run(show)
                home.stopped()
                assert record["id"] == show[1]
                check(phase, record, fake, item, [] if target == "trace" else cut)
                if phase != "send":
                    (pending,) = home.run(("inbox",))[0]
                    assert pending["request"]["action_id"] == record["actions"][-1]["id"]
                    home.stopped()
                return worker.steps

        trace = case("trace")
        targets = sorted({*range(2, len(trace) + 1, 3), 1, len(trace)})
        errors = []
        with ThreadPoolExecutor(max_workers=4) as pool:
            futures = [(n, pool.submit(case, n)) for n in targets]
            for n, future in futures:
                try:
                    future.result()
                except Exception as error:
                    error.add_note(f"{phase} {victim} SQL {n} near {trace[n - 1]}")
                    errors.append(error)
        print(f"{phase} {victim}: {len(targets)} of {len(trace)} SQL points in {time.monotonic() - started:.1f}s")
        if errors:
            raise ExceptionGroup("worker recovery", errors)


def test_postgres_restart():
    with story("send", HoldReply()) as (home, fake, show, approval):
        with home.command(WORK) as worker:
            try:
                assert fake.committed.wait(10)
                (before,) = home.run(show)
                (attempt,) = before["actions"][0]["attempts"]
                assert len(fake.ledger()) == 1 and not before["actions"][0]["evidence"]
                home.crash()
            finally:
                fake.release.set()
            assert worker.finish() == {"idle": True}
        home.stopped()
        (record,) = home.run(show)
        assert home.run(WORK, show) == [{"idle": True}, record]
        assert len(check_record(record, fake, approval)) == 1
        assert fake.calls == ["normal"]
        (action,) = record["actions"]
        assert [t["id"] for t in action["attempts"]] == [attempt["id"]]
        assert action["certainty"] == "success" and record["state"] == "COMPLETED"
        home.stopped()
