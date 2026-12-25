"""The first call fails once. A live worker retries, or a new worker recovers it."""

import time

import pytest
from provider import pick

from .launcher import WORK
from .oracle import check_record, history
from .test_model_story import sweep
from .test_model_support import INBOX, LEAD, case, prepare, waiting

TRANSIENT = ("drop", "late", "half", "429", "500", "529", "502")

pytestmark = pytest.mark.usefixtures("played")  # once with Claude, once with Gemini


@pytest.mark.parametrize("mode", [*TRANSIENT, "401", "400"])
def test_interrupted_call(template, mode):
    sweep(template, "lead", mode, first_only=True)


@pytest.mark.parametrize("mode", TRANSIENT)
def test_temporary_error(template, mode):
    with case(template, mode) as run:
        seed = prepare(run, "lead")
        _, record = run.run(WORK, seed.show, late=mode == "late")
        waiting(run, seed, record)
        failed, retry, followup = run.model.ledger
        assert (failed.mode, retry.mode, followup.mode) == (mode, "normal", "normal")
        assert failed.request == retry.request
        assert retry.at - failed.at >= 0.95
        assert len(history(record, "dispatched")) == 1
        assert len(history(record, "outcome accepted")) == 1
        if mode == "late":
            assert run.model.late_answer.wait(3)


def test_permanent_error(template):
    with case(template, "400") as run:
        seed = prepare(run, "lead")
        _, record, inbox = run.run(WORK, seed.show, INBOX)
        run.audit(record)
        assert record["state"] == "FAILED" and "injected 400" in record["result"]["reason"]
        assert not record["actions"] and not run.mail.ledger() and not inbox
        assert [c.mode for c in run.model.ledger] == ["400"]
        (event,) = record["events"]
        assert event["payload"] == {"text": LEAD} and event["disposition"] == "acknowledged"


def outage(run, seed):
    assert run.model.received.wait(5)
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        (record,) = run.run(seed.show)
        assert record["state"] == "RUNNING"
        if record["model"]["no_answer"]:
            return record
    raise AssertionError("the operator never saw the outage")


def test_authentication_repair(template):
    with case(template, "401") as run:
        seed = prepare(run, "lead")
        run.model.echo_rejected_key = True
        with run.start(WORK):
            record = outage(run, seed)
            why = pick(claude="401 authentication_error", gemini="400 INVALID_ARGUMENT")
            assert why in record["model"]["no_answer"]["reason"]
            run.audit(record)
        _, record = run.run(WORK, seed.show)
        waiting(run, seed, record)
        assert record["model"]["no_answer"] is None
        assert [call.mode for call in run.model.ledger] == ["401", "normal", "normal"]


def test_kill_after_billing(template):
    with case(template, "late") as run:
        seed = prepare(run, "lead")
        with run.start(WORK):
            assert run.model.received.wait(5)
            (before,) = run.run(seed.show)
            assert before["state"] == "RUNNING" and not run.model.late_answer.is_set()
            run.audit(before)
        assert run.model.late_answer.wait(3)
        _, record = run.run(WORK, seed.show)
        waiting(run, seed, record)
        assert [call.mode for call in run.model.ledger] == ["late", "normal", "normal"]


@pytest.mark.parametrize("kill", [False, True], ids=["live", "kill-before-cancel"])
def test_cancel_during_outage(template, kill):
    with case(template, "drop", "529", "529") as run:
        seed = prepare(run, "lead")
        with run.start(WORK) as worker:
            outage(run, seed)
            _, queued = run.run(seed.say, seed.show)
            assert queued["state"] == "RUNNING"
            assert queued["events"][-1]["disposition"] is None
            if not kill:
                assert run.run(seed.cancel)[0]["state"] == "CANCELLED"
                worker.receive()
        if kill:
            assert run.run(seed.cancel)[0]["state"] == "CANCELLED"
        calls = len(run.model.ledger)
        _, record, inbox = run.run(WORK, seed.show, INBOX)
        assert record["state"] == "CANCELLED"
        assert not check_record(record, run.mail, inputs=(LEAD, seed.say[-1]))
        assert not record["actions"] and not inbox
        assert len(run.model.ledger) == calls
        run.audit(record)
