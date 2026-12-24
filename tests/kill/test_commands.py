"""Every caller repeats the same argv, even if its first reply was lost after COMMIT."""

import pytest

from .harness import CORRECTION, LEAD, NEW, prepared, sweep
from .launcher import WORK, repeat, run, start
from .oracle import check_record, history


@pytest.mark.parametrize("deadline", [(), ("--deadline", "3600")], ids=["plain", "deadline"])
def test_new(template, deadline):
    with prepared(template, "empty") as seed:
        command = NEW + deadline

        def recover(env, fake, original):
            # Replay exactly once after a kill. Even on refusal inspect whatever committed.
            if original is None:
                with start(env, command) as retry:
                    (reply,) = retry.receive()
            else:
                (reply,) = original
            ((execution,),) = run(env, ("list",))
            show = ("show", execution["id"])
            initial, _, record = run(env, show, WORK, show)
            assert initial["state"] == "READY" and bool(initial["deadline_at"]) == bool(deadline)
            assert len(history(record, "created")) == 1
            waiting(record, fake)
            assert reply == {"execution_id": record["id"]}, (reply, initial["deadline_at"])

        sweep(seed, command, recover)


def waiting(record, fake):
    assert not check_record(record, fake)
    assert record["state"] == "WAITING"
    (action,) = record["actions"]
    assert action["id"] in record["waits_for"]["actions"]
    assert action["disposition"] == "waiting for approval"
    assert LEAD in action["arguments"]["body"]
    assert len(record["emissions"]) == 1 and record["progress_revision"] == 1


def test_first_turn(template):
    with prepared(template, "ready") as seed:

        def recover(env, fake, original):
            _, record = run(env, WORK, seed.show)
            waiting(record, fake)

        sweep(seed, WORK, recover)


def test_say(template):
    with prepared(template, "waiting") as seed:

        def recover(env, fake, original):
            reply = repeat(env, seed.say, original)
            _, record, after = run(env, WORK, seed.show, seed.say)
            assert not check_record(record, fake, inputs=(LEAD, CORRECTION))
            assert after == {"event_id": reply["event_id"], "disposition": "acknowledged"}
            assert record["events"][1]["position"] == reply["event_id"]
            first, second = record["actions"]
            assert first["disposition"] == "withdrawn"
            assert second["disposition"] == "waiting for approval"
            assert CORRECTION in second["arguments"]["body"]

        sweep(seed, seed.say, recover)


@pytest.mark.parametrize("answer", ["yes", "no"])
def test_decide(template, answer):
    with prepared(template, "waiting") as seed:
        command = seed.decide(answer)

        def recover(env, fake, original):
            reply = repeat(env, command, original)
            _, record, after = run(env, WORK, seed.show, command)
            assert reply == after and reply["approved"] == (answer == "yes")
            (action,) = record["actions"]
            assert action["id"] == reply["action_id"]
            assert len(history(record, "decided")) == 1
            if answer == "yes":
                assert len(check_record(record, fake, seed.approval)) == 1
                assert action["certainty"] == "success"
            else:
                assert not check_record(record, fake)
                assert action["disposition"] == "denied" and not action["consent"]["approved"]
                assert [e["kind"] for e in record["events"] if e["action"]] == ["action.closed"]

        sweep(seed, command, recover)


def test_cancel(template):
    with prepared(template, "waiting") as seed:

        def recover(env, fake, original):
            reply = repeat(env, seed.cancel, original)
            _, record, inbox = run(env, WORK, seed.show, ("inbox",))
            assert reply["state"] == record["state"] == "CANCELLED"
            assert len(history(record, "cancelled")) == 1
            assert not check_record(record, fake, inputs=(LEAD, CORRECTION)) and not inbox
            assert record["events"][-1]["disposition"] == "terminal"
            assert record["actions"][0]["disposition"] == "cancelled"
            with start(env, seed.decide()) as late:
                assert late.receive()[0]["refused"] == "ended"

        sweep(seed, seed.cancel, recover, before=lambda env, _: run(env, seed.say))
