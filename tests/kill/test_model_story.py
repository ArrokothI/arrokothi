"""Record a complete path first, then kill a fresh worker at each observed boundary."""

from concurrent.futures import ThreadPoolExecutor

import pytest

from .harness import CORRECTION
from .launcher import WORK
from .oracle import check_record
from .test_model_support import INBOX, LEAD, case, prepare, waiting

pytestmark = pytest.mark.usefixtures("played")  # once with Claude, once with Gemini


def sweep(template, stage, mode="normal", first_only=False):
    with case(template) as base:
        seed = prepare(base, stage)
        command = seed.decide() if stage == "yes" else WORK

        missed = []

        def attempt(target):
            trace = target == "trace"
            with case(seed.template, "normal" if trace else mode, previous=base) as run:
                with run.start(command, target=target, late=mode == "late") as child:
                    original = child.receive()
                if child.killed:
                    assert child.steps[-1] == target, (target, child.steps[-5:])
                elif not trace:
                    # The worker looks for work five times a second. On a busy computer the first run can be slower
                    # than this one, and then it has database steps that this one does not reach.
                    assert target[0].startswith("db "), (target, child.steps[-5:])
                    missed.append(target)
                if run.model.ledger and run.model.ledger[-1].mode == "late":
                    assert run.model.late_answer.wait(3)
                if first_only and not trace:
                    reached = ("model 1 after HTTP", 1) in child.steps
                    assert [c.mode for c in run.model.ledger] == ([mode] if reached else [])
                run.model.modes.clear()
                if stage == "yes":
                    yes, again = run.run(command, command)
                    assert yes == again and yes["approved"]
                    if original:
                        assert original == [yes]
                observed = len(run.model.ledger)
                before, _, record, inbox = run.run(seed.show, WORK, seed.show, INBOX)
                if before["state"] == "WAITING" and stage in ("lead", "correction"):
                    assert len(run.model.ledger) == observed, "accepted turn ran twice"
                assert record["id"] == seed.execution
                if stage in ("lead", "correction"):
                    waiting(run, seed, record, stage == "correction")
                    assert [item["request"]["action_id"] for item in inbox] == [record["actions"][-1]["id"]]
                    if stage == "correction":
                        assert run.run(seed.decide())[0]["refused"] == "ended"
                else:
                    run.audit(record)
                    ledger = check_record(record, run.mail, seed.approval, inputs=(LEAD, CORRECTION))
                    first, sent = record["actions"]
                    assert not inbox and first["disposition"] == "withdrawn"
                    assert sent["arguments"]["body"] == "Zoe at 555-0200 needs a quote."
                    assert len(sent["attempts"]) == 1
                    prior = before["actions"][-1]
                    uncertain = prior["attempts"] and prior["certainty"] != "success"
                    if uncertain:
                        assert sent["certainty"] == "unknown" and len(ledger) <= 1
                        assert sent["id"] in record["waits_for"]["actions"]
                    else:
                        assert sent["certainty"] == "success" and len(ledger) == 1
                    assert record["emissions"][-1]["payload"]["text"] == "Thank you for getting in touch."
                assert len(record["emissions"]) == {"lead": 1, "correction": 2, "yes": 3, "send": 3}[stage]
                return child.steps

        steps = attempt("trace")
        if first_only:
            steps = [step for step in steps if step[0].startswith("model 1 ")]
        assert steps
        expected = 1 if first_only else {"lead": 2, "correction": 2, "yes": 0, "send": 1}[stage]
        for number in range(1, expected + 1):
            for side in ("before", "after"):
                assert (f"model {number} {side} HTTP", 1) in steps
        if stage == "send":
            assert ("before email", 1) in steps and ("after email", 1) in steps

        def cut(step):
            try:
                attempt(step)
            except Exception as error:
                error.add_note(f"{stage} {mode} at {step}")
                return error

        with ThreadPoolExecutor(max_workers=6) as pool:
            errors = [e for e in pool.map(cut, steps) if e]
        print(f"{stage} {mode}: {len(steps)} points, {len(errors)} failures, {len(missed)} not reached")
        assert len(missed) < len(steps) / 4, missed
        if errors:
            raise ExceptionGroup(f"{stage} {mode}", errors)


@pytest.mark.parametrize("stage", ["lead", "correction"])
def test_story(template, stage):
    sweep(template, stage)
