"""Two HTTP clients use the same draft. Keep confirmed answers outside the process."""

import json
import threading
from concurrent.futures import ThreadPoolExecutor

from .test_factory_limits import factory, settled, sweep


def post(server, name, body):
    with server.request("/v1/" + name, body) as reply:
        return reply.status, json.loads(reply.read())


def race(story, left, right):
    # Restart only after both connections return. A confirmed request is never
    # issued again just because its neighbour lost a reply.
    answers = {}

    def run():
        remaining = [(i, c) for i, c in enumerate((left, right)) if i not in answers]
        start = threading.Barrier(len(remaining))

        def send(index, call):
            start.wait(timeout=5)
            answers[index] = post(story.server, *call)

        with ThreadPoolExecutor(max_workers=len(remaining)) as clients:
            futures = [clients.submit(send, *entry) for entry in remaining]
            for future in futures:
                future.result()
        return answers[0], answers[1]

    return story.request(run)


def both(story, left, right):
    replies = race(story, left, right)
    assert all(status == 200 for status, _ in replies), replies
    return [answer for _, answer in replies]


def snapshot(story, which):
    opened = story.call("blueprint.open", which)
    card = story.call("blueprint.card", which)
    assert card["hash"] == opened["hash"]
    assert not story.call("blueprint.validate", which)["problems"]
    return opened["draft"], card


def check_version(story, which, card, version, number):
    assert version["number"] == number and version["hash"] == card["hash"]
    stored = story.call("blueprint.card", which | {"version": number})
    assert stored["version"] == number
    for field in ("name", "can", "cannot", "spends", "hash"):
        assert stored[field] == card[field]
    return stored


def builders(story, model):
    new = ("blueprint.create", {"request_key": "shop", "name": "Shop"})
    left, right = both(story, new, new)
    assert left == right
    which = {"blueprint": left["blueprint"]}
    base = story.call("blueprint.set_spending_cap", which | {"usd": "2.00"})
    first_text = "Ask for the size of the blue parcel."
    first_opening = {"greeting": "Welcome to Blue.", "questions": ["How much is shipping?"]}
    written, greeted = both(
        story,
        ("blueprint.set_instructions", which | {"text": first_text}),
        ("blueprint.set_opening", which | first_opening),
    )
    assert written["draft"]["instructions"] == first_text
    assert greeted["draft"]["opening"] == first_opening
    first, card = snapshot(story, which)
    assert first == base["draft"] | {"instructions": first_text, "opening": first_opening}
    seen = which | {"hash": card["hash"]}
    chat = ("test.chat", seen | {"request_key": "try", "text": "How much is shipping?"})
    publish = ("blueprint.publish", seen)
    trial, version = both(story, chat, publish)
    assert both(story, chat, chat) == [trial, trial]
    first_card = check_version(story, which, card, version, 1)

    story.call("blueprint.set_instructions", which | {"text": "Weigh the parcel."})
    interim = which | {"hash": story.call("blueprint.card", which)["hash"]}
    text = "Ask about the weight of the green parcel."
    second_opening = {"greeting": "Welcome to Green.", "questions": ["How heavy?"]}
    both(
        story, ("blueprint.set_instructions", which | {"text": text}), ("blueprint.set_opening", which | second_opening)
    )
    second, next_card = snapshot(story, which)
    assert second == first | {"instructions": text, "opening": second_opening}
    assert next_card["hash"] != card["hash"]
    stale = ("test.chat", interim | {"request_key": "stale", "text": "Hello"})
    for status, reason in race(story, stale, ("blueprint.publish", interim)):
        assert (status, reason.get("code")) in ((409, "conflict"), (422, "invalid")), reason
    again = ("blueprint.publish", which | {"hash": next_card["hash"]})
    a, b = both(story, again, again)
    assert a == b
    check_version(story, which, next_card, a, 2)
    assert story.call("blueprint.card", which | {"version": 1}) == first_card
    history = story.call("blueprint.versions", which | {"before": 1, "after": 2})
    assert history["versions"] == [a, version]
    diff = {change["part"]: (change["before"], change["after"]) for change in history["difference"]}
    assert diff["instructions"] == (first_text, text)
    assert diff["opening"] == (first_opening, second_opening)
    (listed,) = story.call("blueprint.list", {})["blueprints"]
    assert listed["blueprint"] == which["blueprint"] and listed["published"] == a
    assert story.call("blueprint.open", which)["draft"] == second
    record = settled(story, trial)
    assert record["preview"] and record["blueprint"] == version["definition"]
    assert model.ledger
    for call in model.ledger:
        prompt = json.dumps(call.request["system"])
        assert first_text in prompt and first_opening["greeting"] in prompt
        assert text not in prompt and second_opening["greeting"] not in prompt


def test_builders_recovery(template):
    sweep(template, builders)


def test_stale_publish_refused(dsn):
    """The README says both preview and publish refuse the hash after an edit."""
    with factory(dsn) as (story, _):
        new = story.call("blueprint.create", {"name": "Shop", "request_key": "shop"})
        which = {"blueprint": new["blueprint"]}
        story.call("blueprint.set_spending_cap", which | {"usd": "2.00"})
        story.call("blueprint.set_instructions", which | {"text": "Collect parcels."})
        _, card = snapshot(story, which)
        publish = ("blueprint.publish", which | {"hash": card["hash"]})
        first = story.call(*publish)
        changed = story.call("blueprint.set_instructions", which | {"text": "Collect invoices."})
        assert changed["hash"] != card["hash"]
        stale = ("test.chat", publish[1] | {"request_key": "stale", "text": "Hello"})
        replies = race(story, stale, publish)
        assert story.call("blueprint.versions", which)["versions"] == [first]
        assert story.call("blueprint.open", which) == changed
        for status, reason in replies:
            assert (status, reason.get("code")) in ((409, "conflict"), (422, "invalid")), reason


def test_edit_during_preview_and_publish(dsn):
    with factory(dsn) as (story, model):
        new = story.call("blueprint.create", {"name": "Shop", "request_key": "shop"})
        which = {"blueprint": new["blueprint"]}
        story.call("blueprint.set_spending_cap", which | {"usd": "2.00"})
        versions = []
        for index, operation in enumerate(("test.chat", "blueprint.publish")):
            original = f"Collect the blue parcel {index}."
            story.call("blueprint.set_instructions", which | {"text": original})
            _, card = snapshot(story, which)
            body = which | {"hash": card["hash"]}
            if operation == "test.chat":
                body.update(request_key="chat", text="Hello")
            edit = ("blueprint.set_instructions", which | {"text": "Collect the green parcel."})
            (status, result), (saved, changed) = race(story, (operation, body), edit)
            assert saved == 200 and changed["hash"] != card["hash"]
            assert story.call("blueprint.open", which) == changed
            if status != 200:
                assert (status, result.get("code")) in ((409, "conflict"), (422, "invalid")), result
            else:
                if operation == "test.chat":
                    assert settled(story, result)["preview"]
                    assert original in json.dumps(model.ledger[0].request["system"])
                else:
                    check_version(story, which, card, result, 1)
                    versions.append(result)
            assert story.call("blueprint.versions", which)["versions"] == versions
