"""Email limits, and a two-process HTTP recovery sweep shared by the factory stories."""

import multiprocessing
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import pytest
from fakes.model.fake_model import MODEL, blocks, provider

from .harness import database
from .oracle import check_record
from .test_http_recovery import Story, decide
from .test_http_server import lab

OWNER = "owner@example.test"


@contextmanager
def factory(dsn, target=None, *, fields=False, **options):
    # Import the HTTP and model libraries once in the launcher's forkserver.
    multiprocessing.set_forkserver_preload(
        ["arrokothi.lab", "asyncpg", "uvicorn", "fastapi", "pydantic_ai", "anthropic"]
    )
    with TemporaryDirectory() as folder, provider("invented") as model, lab(dsn, **options) as (server, fake):
        key = Path(folder) / "model.key"
        key.write_text("invented")
        server.env.update(
            ARROKOTHI_MODEL=MODEL,
            ARROKOTHI_MODEL_KEY_FILE=str(key),
            ARROKOTHI_MODEL_URL=model.url,
            ARROKOTHI_FIELDS=str(int(fields)),
        )
        story = Story(server, fake)
        story.target = target
        with ExitStack() as story.stack:
            story.request(story.start, target)
            yield story, model


def sweep(template, exercise, **options):
    """Each pair of points has independent databases, model histories and email ledgers."""

    def case(n):
        with database(template) as dsn:
            with factory(dsn, n, **options) as (story, model):
                try:
                    exercise(story, model)
                except Exception as error:
                    error.add_note(f"{exercise.__name__} N={n}, last steps {story.server.cut}")
                    return story.server.cut, error
            return story.server.cut, None

    start = time.monotonic()
    killed, failures = [], []
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = 3
        while True:
            points = (first, first + 3)
            results = list(pool.map(case, points))
            for n, (cut, error) in zip(points, results, strict=True):
                if cut:
                    killed.append(n)
                if error:
                    failures.append(error)
            if not any(cut for cut, _ in results):
                break
            if first % 150 == 3:
                elapsed = time.monotonic() - start
                print(
                    f"{exercise.__name__} through {first + 3}, {elapsed:.1f}s, {len(failures)} failures",
                    flush=True,
                )
            first += 6
    gaps = sorted(set(range(3, max(killed, default=0), 3)) - set(killed))
    print(f"{exercise.__name__}: {len(killed)} kills, last {killed[-1:]}, gaps {gaps}, {time.monotonic() - start:.1f}s")
    if failures:
        raise ExceptionGroup("Factory recovery failures", failures)
    assert killed


def draft(story, limit=1):
    created = story.call("blueprint.create", {"request_key": "shop", "name": "Shop"})
    which = {"blueprint": created["blueprint"]}
    story.call("blueprint.set_instructions", which | {"text": "Collect requests for the shop."})
    story.call("blueprint.set_spending_cap", which | {"usd": "2.00"})
    story.call(
        "blueprint.add_tool",
        which | {"tool": "send_email", "fixed": {"to": OWNER}, "at_most": limit, "approver": "business-owner"},
    )
    card = story.call("blueprint.card", which)
    return which | {"hash": card["hash"]}


def create(version, text):
    return {"request_key": "start", "blueprint": version["definition"], "payload": {"text": text}}


def settled(story, execution):
    """An approval can leave the worker about to send even when the chat is WAITING."""
    deadline = time.monotonic() + 8
    while True:
        time.sleep(0.13)
        record = story.call("execution.inspect", execution)
        assert not record["held"] and record["state"] != "FAILED", record
        if (
            record["state"] in ("WAITING", "COMPLETED")
            and all(event["disposition"] for event in record["events"])
            and all(
                a["disposition"] != "open" or a["certainty"] in ("success", "failure", "unknown")
                for a in record["actions"]
            )
        ):
            return record
        assert time.monotonic() < deadline, record


def pending(story):
    return story.call("approval.list", {})["approvals"]


def answer(story, item, approve=True):
    request = decide(item, approve)
    request["request_key"] = request["action_id"]
    reply = story.call("approval.decide", request)
    assert reply["approved"] == approve and reply["action_id"] == request["action_id"]
    return reply


def batches(call):
    # Derive the next answer from the transcript so a replay proposes the same work.
    if call.mode != "normal":
        return
    message = next(m for m in reversed(call.request["messages"]) if m["role"] != "system")
    content = call.answer["content"]
    if message["role"] == "user":
        for part in blocks(message):
            if part["type"] == "text" and part["text"].startswith("Batch "):
                _, name, count = part["text"].split()
                content[-1:] = [
                    {
                        "type": "tool_use",
                        "name": "send_email",
                        "id": "toolu_" + uuid4().hex,
                        "input": {"subject": f"{name}-{i}", "body": "Please call me."},
                    }
                    for i in range(int(count))
                ]
                call.answer["stop_reason"] = "tool_use"


def requested(model, name, count):
    assert any(
        [part["input"]["subject"] for part in call.answer.get("content", []) if part["type"] == "tool_use"]
        == [f"{name}-{i}" for i in range(count)]
        for call in model.ledger
    )


def ask(story, execution, name, count):
    text = f"Batch {name} {count}"
    story.call("execution.send_input", execution | {"request_key": name, "payload": {"text": text}})
    return text


def check_batch(story, execution, name, count, room):
    record = settled(story, execution)
    proposed = {f"{name}-{i}" for i in range(count)}
    waiting = pending(story)
    assert len(waiting) == room
    assert {a["id"] for a in record["actions"] if a["state"] == "waits"} == {
        item["request"]["action_id"] for item in waiting
    }
    chosen = {item["request"]["arguments"]["subject"] for item in waiting}
    assert len(chosen) == room and chosen <= proposed
    for action in record["actions"]:
        if action["arguments"]["subject"] in proposed - chosen:
            assert not action["consent"] and not action["attempts"]
    return waiting


def over_limit(story, model, limit=2):
    model.observe = batches
    version = story.call("blueprint.publish", draft(story, limit))
    first = f"Batch first {limit + 1}"
    execution = story.call("execution.create", create(version, first))
    denied, *approved = check_batch(story, execution, "first", limit + 1, limit)
    assert not story.fake.requests
    answer(story, denied, False)
    for item in approved:
        answer(story, item)
    settled(story, execution)
    second = ask(story, execution, "second", 2)
    (replacement,) = check_batch(story, execution, "second", 2, 1)
    answer(story, replacement)
    record = settled(story, execution)
    assert not pending(story)
    requested(model, "first", limit + 1)
    requested(model, "second", 2)
    assert len(story.fake.requests) <= limit
    ledger = check_record(record, story.fake, *approved, replacement, inputs=(first, second))
    assert len(ledger) <= limit
    assert {a["id"] for a in record["actions"] if a["disposition"] == "denied"} == {denied["request"]["action_id"]}
    sent = [a for a in record["actions"] if a["attempts"]]
    assert len(sent) == limit
    assert all(len(a["attempts"]) == 1 and a["certainty"] in ("success", "unknown") for a in sent)
    if not story.server.cut:
        assert len(ledger) == limit


def test_limit_recovery(template):
    sweep(template, over_limit)


@pytest.mark.parametrize("limit", [1, 2, 3])
def test_limit_after_no(dsn, limit):
    with factory(dsn) as (story, model):
        over_limit(story, model, limit)


@pytest.mark.parametrize("limit", [1, 2, 3])
@pytest.mark.parametrize(
    "mode,promise", [("normal", "none"), ("commit_then_drop", "none"), ("reject", "none"), ("commit_then_drop", "once")]
)
def test_limit_across_answers(dsn, limit, mode, promise):
    with factory(dsn, mode=mode, promise=promise) as (story, model):
        model.observe = batches
        version = story.call("blueprint.publish", draft(story, limit))
        inputs = ["Batch first 1"]
        execution = story.call("execution.create", create(version, inputs[0]))
        (first,) = check_batch(story, execution, "first", 1, 1)
        inputs.append(ask(story, execution, "waiting", limit))
        settled(story, execution)
        waiting = pending(story)
        assert len(waiting) == limit and first in waiting
        assert not story.fake.requests
        answer(story, first)
        record = settled(story, execution)
        action = next(a for a in record["actions"] if a["id"] == first["request"]["action_id"])
        expected = "success" if promise == "once" or mode == "normal" else "failure" if mode == "reject" else "unknown"
        assert action["certainty"] == expected
        assert len(action["attempts"]) == (2 if promise == "once" else 1)
        inputs.append(ask(story, execution, "later", 2))
        settled(story, execution)
        requested(model, "waiting", limit)
        requested(model, "later", 2)
        remaining = pending(story)
        assert len(remaining) == limit - 1 + int(mode == "reject")
        assert all(item in remaining for item in waiting if item != first)
        for item in remaining:
            answer(story, item)
        record = settled(story, execution)
        ledger = check_record(record, story.fake, first, *remaining, inputs=inputs)
        assert len(ledger) == limit
        assert len(story.fake.requests) == limit + int(mode == "reject" or promise == "once")
        assert not pending(story)
