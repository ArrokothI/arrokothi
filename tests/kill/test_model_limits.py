"""A cap refuses only the next call. A correction cannot revoke a send already admitted."""

import signal
import time

import pytest

from .harness import CORRECTION, decision
from .launcher import WORK
from .oracle import check_record, history
from .test_model_support import INBOX, LEAD, case, prepare, waiting

pytestmark = pytest.mark.usefixtures("played")  # once with Claude, once with Gemini


def refused(run, record, inputs):
    run.audit(record)
    assert record["state"] == "FAILED"
    assert "spending cap" in record["result"]["reason"]
    messages = [e for e in record["events"] if e["source"] == "input"]
    assert [e["payload"]["text"] for e in messages] == inputs
    assert all(e["disposition"] == "acknowledged" for e in messages)


def kill_on_refusal(run):
    # The refused charge rolled back. No failure Outcome could have committed yet.
    with run.start(WORK, target=("model 1 execute ROLLBACK;", 1)) as worker:
        worker.receive()
        assert worker.killed


def cap_for(calls, template, first, then):
    """A cap under which so many calls fit, and the next one does not. It depends on how much an agent is told."""
    with case(template) as run:
        new, _ = run.run(("new", "lead", first), WORK)
        run.run(("say", new["execution_id"], "then", then), WORK)
        needed = [total for _, (_, _, total) in sorted(run.reservations.items())]
    return f"{(needed[calls - 1] + needed[calls]) / 2e9:.6f}"


def test_before_first_call(template):
    with case(template, cap="0.001") as run:
        seed = prepare(run, "lead")
        _, record, inbox = run.run(WORK, seed.show, INBOX)
        refused(run, record, [LEAD])
        assert not run.model.ledger and not inbox and not record["actions"] and not run.mail.ledger()


def test_after_question(template):
    first, second = "I am Zoe. I need a quote.", "Call 555-0100."
    with case(template, cap=cap_for(1, template, first, second)) as run:
        new, _ = run.run(("new", "lead", first), WORK)
        show = ("show", new["execution_id"])
        (asked,) = run.run(show)
        run.audit(asked)
        assert asked["state"] == "WAITING" and not asked["actions"]
        assert "phone number" in asked["emissions"][0]["payload"]["text"]
        run.run(("say", new["execution_id"], "phone", second))
        kill_on_refusal(run)
        _, record, inbox = run.run(WORK, show, INBOX)
        refused(run, record, [first, second])
        assert asked["model"] == record["model"] and len(run.model.ledger) == 1
        assert not inbox and not record["actions"] and not run.mail.ledger()


@pytest.mark.parametrize("input_before_yes", [False, True], ids=["closing-call", "still-pending"])
def test_waiting_for_yes(template, input_before_yes):
    # Two calls fit including the reservation for the tool receipt. The
    # longer prompt and previous bills put the next reservation over the cap.
    with case(template, cap=cap_for(2, template, LEAD, "Are you there?")) as run:
        seed = prepare(run, "lead")
        _, pending, (item,) = run.run(WORK, seed.show, INBOX)
        waiting(run, seed, pending)
        inputs = [LEAD]
        if input_before_yes:
            inputs.append("Are you there?")
            run.run(("say", seed.execution, "follow-up", inputs[-1]))
            kill_on_refusal(run)
            _, failed, (still_pending,) = run.run(WORK, seed.show, INBOX)
            refused(run, failed, inputs)
            assert still_pending == item and not run.mail.ledger()
        yes, _, record, inbox = run.run(decision(item), WORK, seed.show, INBOX)
        refused(run, record, inputs)
        if input_before_yes:
            assert record["result"] == failed["result"]
        assert yes["approved"] and not inbox
        assert record["model"] == pending["model"] and len(run.model.ledger) == 2
        (action,) = record["actions"]
        (mail,) = run.mail.ledger()
        assert action["id"] == item["request"]["action_id"] == mail["idempotency_key"]
        assert action["certainty"] == "success" and len(action["attempts"]) == 1
        assert action["consent"]["approved"] and action["consent"]["request_hash"] == item["request_hash"]
        assert action["arguments"] == item["request"]["arguments"] == {k: mail[k] for k in ("to", "subject", "body")}
        assert len(history(record, "attempt admitted")) == 1


@pytest.mark.parametrize("order", ["race", "admission-first", "kill-after-send"])
def test_approve_while_model_corrects(template, order):
    with case(template) as run:
        seed = prepare(run, "correction")
        run.model.received.clear()
        run.model.release.clear()
        with run.start(WORK) as child:
            try:
                assert run.model.received.wait(5)
                during, yes = run.run(seed.show, seed.decide())
                assert during["state"] == "RUNNING" and yes["approved"]
                run.audit(during)
                if order != "race":
                    deadline = time.monotonic() + 5
                    while run.run(seed.show)[0]["actions"][0]["certainty"] != "success":
                        assert time.monotonic() < deadline, "approval blocked on the model"
                        time.sleep(0.02)
                if order == "kill-after-send":
                    child.process.kill()
                    child.process.join(5)
                    assert child.process.exitcode == -signal.SIGKILL
            finally:
                run.model.release.set()
            if order != "kill-after-send":
                child.receive()
        _, record, (fresh,) = run.run(WORK, seed.show, INBOX)
        run.audit(record)
        ledger = check_record(record, run.mail, seed.approval, inputs=(LEAD, CORRECTION))
        original, replacement = record["actions"]
        assert record["state"] == "WAITING"
        assert replacement["id"] == fresh["request"]["action_id"]
        assert replacement["arguments"]["body"] == "Zoe at 555-0200 needs a quote."
        assert replacement["consent"] is None and not replacement["attempts"]
        if original["attempts"]:
            assert original["certainty"] == "success" and len(ledger) == 1
        else:
            assert order == "race" and original["disposition"] == "withdrawn" and not ledger
