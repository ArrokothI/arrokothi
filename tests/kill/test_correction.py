"""Race a yes against a correction by stopping the worker at each step of withdrawal."""

from .harness import CORRECTION, LEAD, prepared, sweep
from .launcher import WORK, run, start
from .oracle import check_record


def test_approve_during_correction(template):
    with prepared(template, "waiting") as seed:

        def recover(env, fake, original):
            assert not fake.calls
            with start(env, seed.show, seed.decide()) as owner:
                before, answer = owner.receive()

            _, record, inbox = run(env, WORK, seed.show, ("inbox",))
            if before["actions"][0]["disposition"] == "withdrawn":
                assert answer["refused"] == "ended"
                approved = []
            else:
                assert answer["approved"]
                approved = [seed.approval]
            ledger = check_record(record, fake, *approved, inputs=(LEAD, CORRECTION))
            first, replacement = record["actions"]
            if first["attempts"]:
                assert first["certainty"] == "success" and len(ledger) == 1
            else:
                assert first["disposition"] == "withdrawn" and not ledger
            assert record["state"] == "WAITING" and replacement["consent"] is None
            assert [item["request"]["action_id"] for item in inbox] == [replacement["id"]]
            assert CORRECTION in replacement["arguments"]["body"]

        sweep(seed, WORK, recover, before=lambda env, _: run(env, seed.say))
