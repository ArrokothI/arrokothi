"""Inject the fault once. Only a safe retry can get an ordinary response afterward."""

from .harness import prepared, sweep
from .launcher import WORK, run
from .oracle import check_record


def send_sweep(template, promise, mode):
    with prepared(template, promise=promise) as seed:

        def recover(env, fake, original):
            interrupted, _, record = run(env, seed.show, WORK, seed.show)
            before = interrupted["actions"][0]
            ledger = check_record(record, fake, seed.approval)
            if promise == "lookup" and ledger and record["actions"][0]["certainty"] == "unknown":
                # The first read can miss. The ledger check waited for the delayed commit.
                _, record = run(env, WORK, seed.show)
                check_record(record, fake, seed.approval)
            first = record["actions"][0]
            assert first["id"] == before["id"] == seed.approval["request"]["action_id"]
            attempts = first["attempts"]
            assert len(attempts) >= len(fake.calls)
            assert [t["id"] for t in attempts][: len(before["attempts"])] == [t["id"] for t in before["attempts"]]
            assert first["evidence"][: len(before["evidence"])] == before["evidence"]
            if promise != "once":
                assert len(attempts) == 1
            if promise != "lookup":
                assert not fake.lookups
            if not before["attempts"] or original is not None:
                assert fake.calls and fake.calls[0] == mode
            assert len(ledger) == int(any(c not in ("fail_500", "reject") for c in fake.calls))

            # A normal reply or 422 can be lost between receipt and settlement. A
            # later worker cannot infer it from the ledger visible only to the test.
            known = before["certainty"] in ("success", "failure")
            uninterrupted = not before["attempts"] or original is not None
            retried = len(attempts) > len(before["attempts"]) and bool(before["attempts"])
            if promise == "lookup" and ledger:
                expected = "success"
            elif (uninterrupted or retried or known) and fake.calls and fake.calls[-1] == "normal":
                expected = "success"
            elif (uninterrupted or known) and mode == "reject" and len(attempts) == 1:
                expected = "failure"
            else:
                expected = "unknown"

            assert first["certainty"] == expected, (before, first, fake.calls, ledger)
            if expected == "success":
                assert len(ledger) == 1 and record["state"] == "COMPLETED"
                assert record["result"]["sent"] == [ledger[0]["message_id"]]
            elif expected == "failure":
                assert not ledger
                assert any("422" in (e["note"] or "") for e in first["evidence"])
                # A new proposal may follow a proven refusal. It needs a fresh yes.
                assert all(a["disposition"] == "waiting for approval" for a in record["actions"][1:])
            else:
                assert record["state"] == "WAITING"
                assert first["id"] in record["waits_for"]["actions"]
                assert first["responsible"] == "execution"
                assert first["evidence"] and all(e["certainty"] == "unknown" for e in first["evidence"])
            if expected != "failure":
                assert len(record["actions"]) == 1

        sweep(seed, WORK, recover, mode)
