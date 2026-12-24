"""The model gateway: nothing leaves uncharged (docs/architecture/rules/requests.md#rules-for-spending-caps)."""

import asyncio
import gzip
import json
import random
import uuid
from pathlib import Path
from typing import Any

import httpx2
import pytest
from bench import Bench, case
from provider import KEY, MODEL, URL, Provider, answer, blueprint, error, gateway, key_file, say
from pydantic_ai.exceptions import ModelAPIError
from pydantic_ai.messages import ModelRequest, UserPromptPart
from pydantic_ai.models import ModelRequestParameters

from arrokothi import lab
from arrokothi.errors import CallRefused
from arrokothi.gateway import spending
from arrokothi.gateway.anthropic import PRICES
from arrokothi.kernel.store import connect

HELLO = [ModelRequest(parts=[UserPromptPart("hello")])]


async def chat(b: Bench, **more: Any) -> str:
    await blueprint(b, **more)
    return (await b.new(b.db, str(uuid.uuid4()), "hello"))["execution_id"]


async def ask(b: Bench, provider: Provider, here: str, limit: int | None = 1000, **more: Any) -> Any:
    settings: Any = {} if limit is None else {"max_tokens": limit}
    return await gateway(b, provider, **more).model(here, MODEL).request(HELLO, settings, ModelRequestParameters())  # type: ignore[arg-type]


async def charged(b: Bench) -> int:
    return await b.db.fetchval("select coalesce(sum(charged), 0)::bigint from spending")


async def calls(b: Bench) -> list[tuple]:
    rows = await b.db.fetch("select state, charged, detail from model_call order by position")
    assert sum(row["charged"] for row in rows) == await charged(b)
    return [tuple(row) for row in rows]


def refusal(error: BaseException | None) -> str:
    while error is not None and not isinstance(error, CallRefused):
        error = error.__cause__
    assert error is not None
    return str(error)


@case
async def test_a_call_is_charged_the_most_it_can_cost_and_then_what_it_cost(b: Bench):
    here = await chat(b)
    during = []

    async def look(body: dict) -> httpx2.Response:
        during.append(await charged(b))
        return answer(
            say("Hi."), input_tokens=100, cache_creation_input_tokens=30, cache_read_input_tokens=7, output_tokens=20
        )

    provider = Provider(look)
    await ask(b, provider, here)
    size = len(json.dumps(provider.seen[0], separators=(",", ":")).encode())
    assert during == [(size + 1000) * 5000 + 1000 * 20000]
    assert await calls(b) == [("answered", 100 * 4000 + 30 * 5000 + 7 * 200 + 20 * 20000, None)]


@case
async def test_what_the_model_wrote_before_counts_as_input(b: Bench):
    """A provider bills thinking that was kept at its full length, also when the request does not contain it."""
    here = await chat(b, cap="100")
    most = []

    async def look(body: dict) -> httpx2.Response:
        before = await b.db.fetchval("select sum(charged) from model_call where state <> 'sent'") or 0
        most.append(await charged(b) - before)
        return answer(say("Hi."), output_tokens=500)

    provider = Provider(look, look)
    await ask(b, provider, here)
    await ask(b, provider, here)
    assert most[1] - most[0] == 500 * 5000


@case
async def test_a_call_that_does_not_fit_is_not_sent_and_costs_nothing(b: Bench):
    here = await chat(b, cap="0.02")
    provider = Provider(answer(say("Hi.")))
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, provider, here)
    assert "the spending cap of $0.0200 does not cover another model call" in refusal(caught.value)
    assert provider.seen == [] and await calls(b) == []
    await ask(b, provider, here, limit=100)  # a smaller one still fits
    assert len(provider.seen) == 1


@case
async def test_two_calls_at_once_cannot_use_the_same_money(b: Bench):
    here = await chat(b, cap="0.03")  # each can cost about $0.026
    await ask(b, Provider(answer(say("Hi."))), here)  # the first call of all is a case of its own for the database
    gate = asyncio.Event()

    async def slow(body: dict) -> httpx2.Response:
        await gate.wait()
        return answer(say("Hi."))

    provider = Provider(*[slow] * 8)
    asked = [asyncio.create_task(ask(b, provider, here)) for _ in range(8)]
    done, waiting = await asyncio.wait(asked, timeout=2)
    assert len(done) == 7 and all("cap" in refusal(task.exception()) for task in done)
    gate.set()
    await asyncio.gather(*waiting)
    assert len(provider.seen) == 1


@case
async def test_caps_of_two_conversations_are_separate(b: Bench):
    await blueprint(b, cap="0.03")
    one, two = [(await b.new(b.db, key, "hello"))["execution_id"] for key in ("a", "b")]

    async def lost(body: dict) -> httpx2.Response:
        raise httpx2.ReadTimeout("no answer")

    provider = Provider(lost, answer(say("Hi.")))
    with pytest.raises(ModelAPIError):
        await ask(b, provider, one)
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, provider, one)
    assert "cap" in refusal(caught.value)
    await ask(b, provider, two)


@case
async def test_a_blueprint_without_a_cap_makes_no_calls(b: Bench):
    provider = Provider(answer(say("Hi.")))
    for cap in (None, "0", "-1", "a lot", "NaN", "Infinity"):
        here = await chat(b, cap=cap)
        with pytest.raises(ModelAPIError) as caught:
            await ask(b, provider, here)
        assert "sets no spending cap" in refusal(caught.value)
    assert provider.seen == []


@case
async def test_the_providers_own_error_answers_are_free(b: Bench):
    here = await chat(b)
    echo = f"wrong key {KEY}"
    errors = [
        error(400, "invalid_request_error", "no"),
        error(401, "authentication_error", echo),
        error(402, "billing_error", "no money"),
        error(429, "rate_limit_error", "slower"),
        error(500, "api_error", "oops"),
        error(529, "overloaded_error", "busy"),
    ]
    provider = Provider(*errors)
    for _ in errors:
        with pytest.raises(ModelAPIError) as caught:
            await ask(b, provider, here)
        assert KEY not in repr(caught.value) + str(caught.value.__dict__)
    record = await calls(b)
    assert [row[:2] for row in record] == [("failed", 0)] * 6
    assert record[0][2] == "400 invalid_request_error: no"
    assert record[1][2] == "401 authentication_error: wrong key (the key)"


@case
async def test_other_answers_without_a_cost_keep_the_full_charge(b: Bench):
    """A proxy on the way may give up on a call that the provider still answers, and bills."""
    here = await chat(b, cap="100")
    strange = [
        httpx2.Response(502, text="<html>Bad gateway</html>"),
        httpx2.Response(504, json={"error": "timeout"}),
        httpx2.Response(504, json={"type": "error", "error": "timeout"}),
        httpx2.Response(200, text="<html>Welcome to the hotel's network</html>"),
        httpx2.Response(200, json={"type": "message", "content": [], "usage": None}),
        httpx2.Response(200, json=[]),
    ]
    provider = Provider(*strange)
    for _ in strange:
        before = await charged(b)
        with pytest.raises(Exception):  # noqa: B017  the library has its own words for each of these
            await ask(b, provider, here)
        state, cost, detail = (await calls(b))[-1]
        assert state == "failed" and cost > 1000 * 20000 and await charged(b) == before + cost
        assert "reports no cost" in detail


@case
async def test_a_call_without_an_answer_keeps_the_full_charge_unless_it_never_left(b: Bench):
    here = await chat(b, cap="100")
    left = [httpx2.ReadTimeout("slow"), httpx2.RemoteProtocolError("cut off"), httpx2.ReadError("reset")]
    never_left = [httpx2.ConnectError("no route"), httpx2.ConnectTimeout("slow"), httpx2.PoolTimeout("busy")]
    provider = Provider(*left, *never_left)
    for _ in left + never_left:
        with pytest.raises(ModelAPIError):
            await ask(b, provider, here)
    record = await calls(b)
    assert all(state == "failed" and cost > 1000 * 20000 for state, cost, _ in record[:3])
    assert all(state == "failed" and cost == 0 for state, cost, _ in record[3:])
    assert record[0][2] == "no answer: ReadTimeout slow"
    assert record[3][2] == "no connection to the provider: no route"


@case
async def test_a_call_that_is_stopped_keeps_the_full_charge(b: Bench):
    here = await chat(b)

    async def never(body: dict) -> httpx2.Response:
        return await asyncio.Event().wait()  # type: ignore[return-value]

    provider = Provider(never)
    task = asyncio.create_task(ask(b, provider, here))
    async with asyncio.timeout(10):
        while not provider.seen:
            await asyncio.sleep(0.01)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    [(state, cost, _)] = await calls(b)
    assert state == "sent" and cost > 1000 * 20000


@case
async def test_charging_and_settling_again_changes_nothing(b: Bench):
    """The database's answer can get lost, and then the same decision is submitted again."""
    here, call = uuid.UUID(await chat(b)), uuid.uuid4()
    for _ in range(3):
        await spending.charge(b.db, here, call, MODEL, lambda written: 1000 + written)
        assert await charged(b) == 1000
    for _ in range(3):
        await spending.settle(b.db, call, cost=300, written=7)
        assert await charged(b) == 300
    await spending.settle(b.db, call, cost=None, failure="late")
    assert await calls(b) == [("answered", 300, None)]
    assert await b.db.fetchval("select written from spending") == 7


@case
async def test_the_database_is_asked_again_until_it_answers(b: Bench):
    here = await chat(b)
    provider = Provider(answer(say("Hi.")))
    tries = 0

    async def lost(dsn: str) -> Any:
        nonlocal tries
        tries += 1
        if tries % 2:
            raise ConnectionRefusedError("no database")
        return await connect(dsn)

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("arrokothi.kernel.store.connect", lost)
        await ask(b, provider, here)
    assert tries == 4 and len(provider.seen) == 1
    assert [row[0] for row in await calls(b)] == ["answered"]


def request(**changes: Any) -> dict:
    body = {"model": MODEL, "max_tokens": 10, "messages": [{"role": "user", "content": "hi"}]} | changes
    return {name: value for name, value in body.items() if value is not None}


UNKNOWN = {
    "needs an output limit": request(max_tokens=None),
    "at most 21333 tokens": request(max_tokens=21334),
    "price list": request(model="claude-new-1"),
    "own tools": request(tools=[{"type": "web_search_20260318", "name": "web_search"}]),
    "streams": request(stream=True),
    "longer caching": request(cache_control={"type": "ephemeral", "ttl": "1h"}),
    "['service_tier']": request(service_tier="priority"),
    "['speed']": request(speed="fast"),
    "output_config": request(output_config={"effort": "low", "format": {}}),
    "['image']": request(messages=[{"role": "user", "content": [{"type": "image"}]}]),
    "['document']": request(
        messages=[{"role": "user", "content": [{"type": "tool_result", "content": [{"type": "document"}]}]}]
    ),
}


@case
async def test_a_request_that_the_gateway_has_no_price_for_does_not_leave(b: Bench):
    here = uuid.UUID(await chat(b))
    provider = Provider()
    client: Any = gateway(b, provider).model(str(here), MODEL).client  # type: ignore[attr-defined]
    send = client._client.post
    for why, body in UNKNOWN.items():
        with pytest.raises(CallRefused) as caught:
            await send(f"{URL}/v1/messages", json=body)
        assert why in str(caught.value)
    for url, headers, why in [
        (f"{URL}/v1/messages/batches", {}, "does not know the call POST /v1/messages/batches"),
        ("https://elsewhere.test/v1/messages", {}, "does not call elsewhere.test"),
        ("http://provider.test/v1/messages", {}, "does not call provider.test"),
        (f"{URL}:8443/v1/messages", {}, "does not call provider.test"),
        (f"{URL}/v1/messages", {"anthropic-beta": "fast-mode-2026-02-01"}, "beta"),
    ]:
        with pytest.raises(CallRefused) as caught:
            await send(url, json=request(), headers=headers)
        assert why in str(caught.value)
    with pytest.raises(CallRefused):
        await client._client.get(f"{URL}/v1/models")
    assert provider.seen == [] and await calls(b) == []


@case
async def test_the_key_is_read_for_every_call_and_nothing_else_holds_it(b: Bench):
    here, keys = await chat(b), key_file(None)
    provider = Provider(answer(say("Hi.")))
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, provider, here, keys=keys)
    assert f"there is no key in {keys}" in str(caught.value) and provider.seen == []
    keys.write_text(KEY + "\n")
    model: Any = gateway(b, provider, keys).model(here, MODEL)
    await model.request(HELLO, {"max_tokens": 100}, ModelRequestParameters())
    assert provider.headers[0]["authorization"] == f"Bearer {KEY}"
    assert KEY not in model.client.api_key and KEY not in str(vars(model.client))
    assert [row[1] for row in await calls(b)] == [0, 100 * 4000 + 20 * 20000]


@case
async def test_an_error_does_not_carry_the_key(b: Bench):
    here = await chat(b)
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, Provider(error(400, "invalid_request_error", "no")), here)
    cause: Any = caught.value.__cause__
    assert KEY not in str(cause.request.headers.raw)


@case
async def test_a_compressed_answer_arrives_readable(b: Bench):
    here = await chat(b)
    plain = answer(say("Zoë, hi."))
    packed = httpx2.Response(
        200, content=gzip.compress(plain.content),
        headers={"content-encoding": "gzip", "content-type": "application/json"},
    )  # fmt: skip
    response = await ask(b, Provider(packed), here)
    assert response.parts[0].content == "Zoë, hi."
    assert [row[0] for row in await calls(b)] == ["answered"]


def test_no_answer_costs_more_than_the_most_it_can():
    dice = random.Random(1)
    for _ in range(20_000):
        price = PRICES[dice.choice(list(PRICES))]
        parts = [dice.choice([0, dice.randrange(3), dice.randrange(70_000)]) for _ in range(3)]
        limit = dice.randrange(1, 20_000)
        usage = dict(
            zip(("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"), parts, strict=True)
        )
        real = price.real(usage | {"output_tokens": dice.randrange(limit + 1)})
        assert 0 <= real <= price.most(sum(parts) + dice.choice([0, 1, 1000]), limit)


def test_a_long_request_to_haiku_pays_the_higher_price():
    haiku = PRICES["claude-haiku-5-5"]
    usage = {"input_tokens": 60_000, "cache_read_input_tokens": 40_000, "output_tokens": 10}
    assert haiku.real(usage) == 60_000 * 100 + 40_000 * 10 + 10 * 500
    usage["input_tokens"] += 1
    assert haiku.real(usage) == 60_001 * 500 + 40_000 * 50 + 10 * 2500


@case
async def test_the_report_says_why_a_model_does_not_answer_now(b: Bench):
    here = await chat(b)
    await b.db.execute("update execution set state = 'RUNNING'")
    busy = [error(529, "overloaded_error", "busy"), error(401, "authentication_error", "wrong key")]
    provider = Provider(answer(say("Hi.")), *busy, answer(say("Hi again.")))
    assert (await b.show(b.db, here))["model"] is None
    await ask(b, provider, here)
    assert (await b.show(b.db, here))["model"] == {"calls": 1, "charged": "$0.0008", "no_answer": None}
    for _ in busy:
        with pytest.raises(ModelAPIError):
            await ask(b, provider, here)
    [record] = await b.list(b.db)
    assert record["model"]["no_answer"]["reason"] == "401 authentication_error: wrong key"
    assert record["model"]["no_answer"]["failed_calls"] == 2
    await ask(b, provider, here)
    assert (await b.show(b.db, here))["model"] == {"calls": 4, "charged": "$0.0016", "no_answer": None}


@case
async def test_a_longer_answer_gets_more_time(b: Bench):
    here = await chat(b, cap="5")
    provider = Provider(answer(say("Hi.")), answer(say("Hi.")))
    for limit in (1280, 20_480):
        await ask(b, provider, here, limit=limit)
    assert [times["read"] for times in provider.times] == [60 + 36, 60 + 576]
    assert provider.times[0]["connect"] == 10


def test_storing_the_key(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]):
    place = tmp_path / "new" / "key"
    monkeypatch.setenv("ARROKOTHI_MODEL_KEY_FILE", str(place))
    monkeypatch.setattr("getpass.getpass", lambda prompt: f" {KEY}\n")
    assert lab.main(["key"]) == 0
    assert place.read_text() == KEY + "\n" and place.stat().st_mode & 0o777 == 0o600
    place.chmod(0o644)
    assert lab.main(["key"]) == 0 and place.stat().st_mode & 0o777 == 0o600
    monkeypatch.setattr("getpass.getpass", lambda prompt: "")
    assert lab.main(["key"]) == 2 and place.read_text() == KEY + "\n"  # nothing given, nothing lost
    assert KEY not in capsys.readouterr().out
