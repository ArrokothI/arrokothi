"""S1 through the public HTTP service, with saved fields enabled only for these children."""

import json

import pytest

from .harness import CORRECTION
from .oracle import check_record
from .test_factory_limits import answer, factory, pending, settled, sweep
from .test_http_recovery import correction

LEAD = "I am Zoe. I need a quote. Call 555-0100."
FIRST = {"Name": "Zoe", "Phone number": "555-0100", "What they need": "a quote"}
CORRECTED = FIRST | {"Phone number": "555-0200"}


def begin(story):
    def about():
        with story.server.request("/lab/about") as reply:
            return json.loads(reply.read())["blueprint"]

    return story.call(
        "execution.create", {"request_key": "visitor-1", "blueprint": story.request(about), "payload": {"text": LEAD}}
    )


def saved(story, record, *expected, delivered=False):
    outputs = [e for e in record["emissions"] if e["kind"] == "fields"]
    assert len(outputs) == len(expected)
    for output, values in zip(outputs, expected, strict=True):
        fields = output["payload"]
        assert len(fields) == len(values)
        assert {entry["name"]: entry["value"] for entry in fields} == values

    undelivered = story.call("execution.list", {"undelivered": True})["executions"]
    if delivered:
        assert not undelivered
        (summary,) = story.call("execution.list", {})["executions"]
    else:
        (summary,) = undelivered
    assert summary["id"] == record["id"]
    latest = outputs[-1]
    assert summary["fields"] == {
        "position": latest["position"],
        "accepted_at": latest["accepted_at"],
        "payload": latest["payload"],
        "set_aside": False,
    }


def mail(story, record, *approved, inputs=(LEAD,)):
    # The existing S1 oracle reads each emission as speech when a result is
    # unknown. The structured outputs have their own checks above.
    messages = [e for e in record["emissions"] if e["kind"] == "message"]
    ledger = check_record(record | {"emissions": messages}, story.fake, *approved, inputs=inputs)
    assert len(ledger) <= len(story.fake.requests) <= 1
    return ledger


def corrected_lead(story, model):
    execution = begin(story)
    saved(story, settled(story, execution), FIRST)
    (original,) = pending(story)
    assert "555-0100" in original["request"]["arguments"]["body"]
    accepted = story.call("execution.send_input", correction(execution))
    record = settled(story, execution)
    saved(story, record, FIRST, CORRECTED)
    assert record["events"][1]["position"] == accepted["event_id"]
    (replacement,) = pending(story)
    assert replacement["request"]["arguments"]["body"] == "Zoe at 555-0200 needs a quote."
    assert not story.fake.requests
    decision = answer(story, replacement)
    record = settled(story, execution)
    first, last = record["actions"]
    assert first["id"] == original["request"]["action_id"] and first["disposition"] == "withdrawn"
    assert last["id"] == decision["action_id"] and len(last["attempts"]) == 1
    assert last["certainty"] in ("success", "unknown")
    saved(story, record, FIRST, CORRECTED, delivered=last["certainty"] == "success")
    ledger = mail(story, record, replacement, inputs=(LEAD, CORRECTION))
    assert len(story.fake.requests) == len(ledger)
    if not story.server.cut:
        assert last["certainty"] == "success" and len(ledger) == 1
    assert not pending(story)
    assert all(call.mode == "normal" for call in model.ledger)


def test_details_recovery(template):
    sweep(template, corrected_lead, fields=True)


@pytest.mark.parametrize("moment", ["before send", "after send"])
def test_details_lost_send(dsn, moment):
    with factory(dsn, moment, fields=True) as (story, model):
        corrected_lead(story, model)
        assert story.server.cut == [moment]
        assert len(story.fake.ledger()) == int(moment == "after send")


def forget_email(call):
    if call.mode == "normal" and call.answer["stop_reason"] == "tool_use":
        call.answer["content"][-1:] = [{"type": "text", "text": "Thank you."}]
        call.answer["stop_reason"] = "end_turn"


@pytest.mark.parametrize("outcome", ["forgotten", "denied", "reject", "fail_500", "commit_then_drop"])
def test_undelivered(dsn, outcome):
    mode = "normal" if outcome in ("forgotten", "denied") else outcome
    with factory(dsn, fields=True, mode=mode) as (story, model):
        if outcome == "forgotten":
            model.observe = forget_email
        execution = begin(story)
        record = settled(story, execution)
        approved = []
        if outcome == "forgotten":
            assert not record["actions"]
        else:
            (item,) = pending(story)
            answer(story, item, outcome != "denied")
            record = settled(story, execution)
            (action,) = record["actions"]
            if outcome == "denied":
                assert action["disposition"] == "denied"
            else:
                approved.append(item)
                assert action["certainty"] == ("failure" if outcome == "reject" else "unknown")
        assert not pending(story)
        saved(story, record, FIRST)
        ledger = mail(story, record, *approved)
        assert len(ledger) == int(outcome == "commit_then_drop")
        assert len(story.fake.requests) == len(approved)
