import pytest

from .harness import prepared, sweep
from .launcher import WORK, repeat, run, start
from .oracle import check_record


@pytest.mark.parametrize(
    ("answer", "mode", "certainty"),
    [
        ("it happened", "commit_then_drop", "success"),
        ("the service rejected it", "reject", "failure"),
        ("nobody can tell", "fail_500", "unknown"),
    ],
)
def test_resolve(template, answer, mode, certainty):
    with prepared(template) as seed:
        note = "Checked the service's 422 response" if mode == "reject" else "Checked the service ledger"
        command = ("resolve", seed.approval["request"]["action_id"], "settle", answer, note)

        def unknown(env, fake):
            if mode == "reject":
                # The service refused it. Lose that response before the worker can record it.
                with start(env, WORK, target="lose rejection") as child:
                    assert child.receive() is None and child.killed
                    assert child.steps[-1] == "after _send (failure)"
            _, record = run(env, WORK, seed.show)
            assert fake.calls == [mode]
            assert record["actions"][0]["certainty"] == "unknown"
            assert bool(check_record(record, fake, seed.approval)) == (mode == "commit_then_drop")

        def recover(env, fake, original):
            reply = repeat(env, command, original)
            _, record, after = run(env, WORK, seed.show, command)
            assert reply == after and reply["certainty"] == certainty
            ledger = check_record(record, fake, seed.approval)
            assert fake.calls == [mode] and bool(ledger) == (certainty == "success")
            first = record["actions"][0]
            assert first["certainty"] == certainty
            prior, report = first["evidence"]
            assert prior["certainty"] == "unknown"
            assert report["reporter"] == "person:business-owner" and report["note"] == note
            news = [e for e in record["events"] if e["action"] == first["id"]]
            assert len(news) == 2 and news[0]["payload"]["certainty"] == "unknown"
            assert news[1]["payload"]["certainty"] == certainty
            if certainty == "unknown":
                assert first["responsible"] == "abandoned" and news[1]["kind"] == "action.abandoned"

        sweep(seed, command, recover, mode, before=unknown)
