"""Stop the worker at each boundary, cancel while it is gone, then restart it."""

import pytest

from .harness import prepared, sweep
from .launcher import WORK, run
from .oracle import check_record, history


@pytest.mark.parametrize(("promise", "mode"), [("none", "normal"), ("once", "commit_then_drop")])
def test_cancel_at_each_send_step(template, promise, mode):
    with prepared(template, promise=promise) as seed:

        def recover(env, fake, original):
            prior, reply, fenced, _, record, again = run(
                env, seed.show, seed.cancel, seed.show, WORK, seed.show, seed.cancel
            )
            ledger = check_record(record, fake, seed.approval)
            assert reply == again and reply["state"] == record["state"]
            assert bool(fake.calls) == bool(ledger)
            assert record["progress_revision"] == fenced["progress_revision"]
            (action,) = record["actions"]
            (before,) = prior["actions"]
            assert [a["id"] for a in action["attempts"]] == [a["id"] for a in before["attempts"]]
            if prior["state"] == "COMPLETED":
                assert prior == fenced == record and len(ledger) == 1
                return
            assert len(history(record, "cancelled")) == 1
            assert record["state"] == "CANCELLED" and record["result"] is None
            if not before["attempts"]:
                assert action["disposition"] == "cancelled" and not ledger
            else:
                expected = "success" if before["certainty"] == "success" else "unknown"
                assert action["certainty"] == expected and action["responsible"] == "execution"
                if promise == "none":
                    assert len(action["attempts"]) == 1
                assert action["evidence"][: len(before["evidence"])] == before["evidence"]

        sweep(seed, WORK, recover, mode)
