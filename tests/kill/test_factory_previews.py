"""Only a published conversation can send, and only under its own approval."""

from .test_factory_limits import OWNER, answer, ask, batches, create, draft, factory, pending, settled, sweep
from .test_http_recovery import decide


def refused(story, name, body, status, code):
    def call():
        return story.server.call(name, body, expected=status)

    assert story.request(call)["code"] == code


def visible(story, **filters):
    return [item["id"] for item in story.call("execution.list", filters)["executions"]]


def preview_item(record):
    assert record["preview"]
    (action,) = record["actions"]
    assert action["state"] == "waits" and not action["attempts"] and not action["consent"]
    return {"request": {"action_id": action["id"]}, "request_hash": action["request_hash"]}


def simulated(story, execution, item):
    record = settled(story, execution)
    assert record["preview"]
    (action,) = record["actions"]
    assert action["id"] == item["request"]["action_id"]
    assert action["consent"]["approved"] and action["consent"]["request_hash"] == item["request_hash"]
    assert action["state"] == "done" and action["certainty"] == "success"
    (attempt,) = action["attempts"]
    (evidence,) = action["evidence"]
    assert evidence["attempt"] == attempt["id"] and evidence["reporter"] == "simulation"
    assert evidence["certainty"] == "success" and evidence["result_valid"]
    assert any(
        entry["what"] == "evidence" and entry["detail"]["reporter"] == "simulation" for entry in record["history"]
    )
    assert not story.fake.requests and not story.fake.ledger()
    return action


def preview(story, model):
    model.observe = batches
    seen = draft(story)
    chat = seen | {"request_key": "try", "text": "Batch identical 1"}
    trial = story.call("test.chat", chat)
    before = settled(story, trial)
    item = preview_item(before)
    assert not pending(story) and not visible(story)
    assert not visible(story, blueprint=before["blueprint"])
    assert not visible(story, state="WAITING")
    assert not visible(story, undelivered=True)
    refused(story, "execution.create", create({"definition": before["blueprint"]}, chat["text"]), 422, "invalid")
    assert not visible(story)
    version = story.call("blueprint.publish", seen)
    assert version["hash"] == seen["hash"]
    assert version["definition"] == before["blueprint"]
    yes = answer(story, item)
    action = simulated(story, trial, item)
    assert story.call("test.chat", chat) == trial
    assert not pending(story) and not visible(story)
    real = story.call("execution.create", create(version, chat["text"]))
    record = settled(story, real)
    assert not record["preview"] and record["blueprint"] == version["definition"]
    (waiting,) = pending(story)
    assert waiting["request"]["execution_id"] == real["execution_id"]
    assert waiting["request"]["arguments"] == action["arguments"]
    assert waiting["request_hash"] != item["request_hash"]
    assert answer(story, item) == yes
    refused(story, "approval.decide", decide(waiting) | {"request_hash": item["request_hash"]}, 409, "conflict")
    assert pending(story) == [waiting]
    assert visible(story) == [real["execution_id"]]
    assert not story.fake.requests and not story.fake.ledger()


def test_preview_recovery(template):
    sweep(template, preview)


def test_visitor_preview_keeps_copy(dsn):
    with factory(dsn) as (story, model):
        model.observe = batches
        which = {"blueprint": draft(story)["blueprint"]}
        story.call(
            "blueprint.add_tool",
            which | {"tool": "send_email", "fixed": {"to": OWNER}, "approver": "visitor", "label": "Email the shop"},
        )
        seen = which | {"hash": story.call("blueprint.card", which)["hash"]}
        trial = story.call("test.chat", seen | {"request_key": "try", "text": "Hello"})
        assert settled(story, trial)["preview"]
        changed = story.call(
            "blueprint.add_tool", which | {"tool": "send_email", "fixed": {"to": "other@example.test"}}
        )
        assert changed["hash"] != seen["hash"]
        ask(story, trial, "copy", 1)
        item = preview_item(settled(story, trial))
        assert not pending(story) and not visible(story)
        answer(story, item)
        action = simulated(story, trial, item)
        assert action["arguments"]["to"] == OWNER
        assert not pending(story) and not visible(story)
