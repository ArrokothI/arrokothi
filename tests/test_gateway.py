"""The model gateway, for each provider: nothing leaves uncharged
(docs/architecture/rules/requests.md#rules-for-spending-caps)."""

import asyncio
import gzip
import json
import random
import uuid
from typing import Any

import httpx2
import pytest
from bench import Bench, case
from provider import KEY, Provider, answer, blueprint, error, gateway, key_file, model, pick, price, say
from pydantic_ai.exceptions import ModelAPIError
from pydantic_ai.messages import ModelRequest, UserPromptPart
from pydantic_ai.models import ModelRequestParameters

from arrokothi.errors import CallRefused
from arrokothi.gateway import spending
from arrokothi.gateway.prices import PROVIDERS
from arrokothi.kernel.store import connect

pytestmark = pytest.mark.usefixtures("played")
HELLO = [ModelRequest(parts=[UserPromptPart("hello")])]


async def chat(b: Bench, **more: Any) -> str:
    await blueprint(b, **more)
    return (await b.new(b.db, str(uuid.uuid4()), "hello"))["execution_id"]


async def ask(b: Bench, provider: Provider, here: str, limit: int | None = 1000, **more: Any) -> Any:
    settings: Any = {} if limit is None else {"max_tokens": limit}
    return await gateway(b, provider, **more).model(here, model()).request(HELLO, settings, ModelRequestParameters())  # type: ignore[arg-type]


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
    dearest, output = pick(claude=(5000, 20000), gemini=(300, 2500))
    assert during == [(provider.sizes[0] + 1000) * dearest + 1000 * output]
    cost = pick(claude=100 * 4000 + 30 * 5000 + 7 * 200 + 20 * 20000, gemini=130 * 300 + 7 * 30 + 20 * 2500)
    assert await calls(b) == [("answered", cost, None)]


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
    assert most[1] - most[0] == 500 * pick(claude=5000, gemini=300)


@case
async def test_a_call_that_does_not_fit_is_not_sent_and_costs_nothing(b: Bench):
    here = await chat(b, cap=pick(claude="0.02", gemini="0.002"))
    provider = Provider(answer(say("Hi.")))
    with pytest.raises((ModelAPIError, CallRefused)) as caught:
        await ask(b, provider, here)
    cap = pick(claude="$0.0200", gemini="$0.0020")
    assert f"the spending cap of {cap} does not cover another model call" in refusal(caught.value)
    assert provider.seen == [] and await calls(b) == []
    await ask(b, provider, here, limit=100)  # a smaller one still fits
    assert len(provider.seen) == 1


@case
async def test_two_calls_at_once_cannot_use_the_same_money(b: Bench):
    here = await chat(b, cap=pick(claude="0.03", gemini="0.0035"))  # each can cost almost that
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
    await blueprint(b, cap=pick(claude="0.03", gemini="0.0035"))
    one, two = [(await b.new(b.db, key, "hello"))["execution_id"] for key in ("a", "b")]

    async def lost(body: dict) -> httpx2.Response:
        raise httpx2.ReadTimeout("no answer")

    provider = Provider(lost, answer(say("Hi.")))
    with pytest.raises(ModelAPIError):
        await ask(b, provider, one)
    with pytest.raises((ModelAPIError, CallRefused)) as caught:
        await ask(b, provider, one)
    assert "cap" in refusal(caught.value)
    await ask(b, provider, two)


@case
async def test_a_blueprint_without_a_cap_makes_no_calls(b: Bench):
    provider = Provider(answer(say("Hi.")))
    for cap in (None, "0", "-1", "a lot", "NaN", "Infinity"):
        here = await chat(b, cap=cap)
        with pytest.raises((ModelAPIError, CallRefused)) as caught:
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
    assert record[0][2] == pick(claude="400 invalid_request_error: no", gemini="400 INVALID_ARGUMENT: no")
    wrong = pick(claude="401 authentication_error", gemini="400 INVALID_ARGUMENT")
    assert record[1][2] == f"{wrong}: wrong key (the key)"


@case
async def test_other_answers_without_a_cost_keep_the_full_charge(b: Bench):
    """A proxy on the way may give up on a call that the provider still answers, and bills."""
    here = await chat(b, cap="100")
    strange = [
        httpx2.Response(502, text="<html>Bad gateway</html>"),
        httpx2.Response(504, json={"error": "timeout"}),
        httpx2.Response(504, json={"type": "error", "error": "timeout"}),
        httpx2.Response(504, json={"error": {"type": "timeout", "code": 0, "status": "", "message": "a proxy's"}}),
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
        assert state == "failed" and cost > 1000 * price().output and await charged(b) == before + cost
        assert "reports no cost" in detail or "a proxy's" in detail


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
    assert all(state == "failed" and cost > 1000 * price().output for state, cost, _ in record[:3])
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
    assert state == "sent" and cost > 1000 * price().output


@case
async def test_charging_and_settling_again_changes_nothing(b: Bench):
    """The database's answer can get lost, and then the same decision is submitted again."""
    here, call = uuid.UUID(await chat(b)), uuid.uuid4()
    for _ in range(3):
        await spending.charge(b.db, here, call, model(), lambda written: 1000 + written)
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


@case
async def test_the_key_is_read_for_every_call_and_nothing_else_holds_it(b: Bench):
    here, keys = await chat(b), key_file(None)
    provider = Provider(answer(say("Hi.")))
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, provider, here, keys=keys)
    assert f"there is no key in {keys}" in str(caught.value) and provider.seen == []
    keys.write_text(KEY + "\n")
    asked: Any = gateway(b, provider, keys).model(here, model())
    await asked.request(HELLO, {"max_tokens": 100}, ModelRequestParameters())
    name, value = pick(claude=("authorization", f"Bearer {KEY}"), gemini=("x-goog-api-key", KEY))
    assert provider.headers[0][name] == value and str(provider.headers[0].multi_items()).count(KEY) == 1
    client = pick(claude=lambda: asked.client, gemini=lambda: asked.client._api_client)()
    assert client.api_key == "the gateway holds it" and KEY not in str(vars(client))
    assert [row[1] for row in await calls(b)] == [0, pick(claude=100 * 4000 + 20 * 20000, gemini=100 * 300 + 20 * 2500)]


@case
async def test_an_error_does_not_carry_the_key(b: Bench):
    here = await chat(b)
    with pytest.raises(ModelAPIError) as caught:
        await ask(b, Provider(error(400, "invalid_request_error", "no")), here)
    cause: Any = caught.value.__cause__
    assert KEY not in str(cause.response.request.headers.raw)


@case
async def test_more_than_a_key_in_the_file_is_not_sent(b: Bench):
    """No header can hold a second line. The network library refuses it, and its error repeats the whole value."""
    here, provider, keys = await chat(b), Provider(), key_file(None)
    for content in (f"{KEY}\nand a note".encode(), f"key: {KEY}".encode(), f"{KEY}…".encode(), KEY.encode("utf-16")):
        keys.write_bytes(content)
        with pytest.raises(ModelAPIError) as caught:
            await ask(b, provider, here, keys=keys)
        assert f"{keys} has to contain one key and nothing else" in str(caught.value) and KEY not in str(caught.value)
    assert provider.seen == [] and [(row[1], KEY in row[2]) for row in await calls(b)] == [(0, False)] * 4


@case
async def test_the_key_is_found_in_every_spelling(b: Bench):
    """JSON can write any letter as a number."""
    here, way_out = await chat(b), gateway(b, Provider())
    what = {"type": "invalid_request_error", "message": f"no: {KEY}", "code": 400, "status": "INVALID_ARGUMENT"}
    spelled = json.dumps({"type": "error", "error": what}).replace(KEY[0], f"\\u{ord(KEY[0]):04x}")
    way_out.wire = httpx2.MockTransport(lambda request: httpx2.Response(400, content=spelled))
    with pytest.raises(ModelAPIError) as caught:
        await way_out.model(here, model()).request(HELLO, {"max_tokens": 100}, ModelRequestParameters())
    [(_, cost, detail)] = await calls(b)
    assert cost == 0 and detail.endswith("no: (the key)")
    assert "no: (the key)" in str(caught.value) and KEY not in str(caught.value)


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
        price = dice.choice([price for provider in PROVIDERS.values() for price in provider.prices.values()])
        parts = [dice.choice([0, dice.randrange(3), dice.randrange(70_000)]) for _ in range(3)]
        limit = dice.randrange(1, 20_000)
        real = price.real(fresh=parts[0], wrote=parts[1], read=parts[2], output=dice.randrange(limit + 1))
        assert 0 <= real <= price.most(sum(parts) + dice.choice([0, 1, 1000]), limit)


@case
async def test_the_report_says_why_a_model_does_not_answer_now(b: Bench):
    here = await chat(b)
    await b.db.execute("update execution set state = 'RUNNING'")
    busy = [error(529, "overloaded_error", "busy"), error(401, "authentication_error", "wrong key")]
    provider = Provider(answer(say("Hi.")), *busy, answer(say("Hi again.")))
    assert (await b.show(b.db, here))["model"] is None
    await ask(b, provider, here)
    one, two = pick(claude=("$0.0008", "$0.0016"), gemini=("$0.0001", "$0.0002"))
    assert (await b.show(b.db, here))["model"] == {"name": model(), "calls": 1, "charged": one, "no_answer": None}
    for _ in busy:
        with pytest.raises(ModelAPIError):
            await ask(b, provider, here)
    [record] = await b.list(b.db)
    wrong = pick(claude="401 authentication_error", gemini="400 INVALID_ARGUMENT")
    assert record["model"]["no_answer"]["reason"] == f"{wrong}: wrong key"
    assert record["model"]["no_answer"]["failed_calls"] == 2
    await ask(b, provider, here)
    assert (await b.show(b.db, here))["model"] == {"name": model(), "calls": 4, "charged": two, "no_answer": None}


@case
async def test_a_longer_answer_gets_more_time(b: Bench):
    here = await chat(b, cap="5")
    provider = Provider(answer(say("Hi.")), answer(say("Hi.")))
    for limit in (1280, 20_480):
        await ask(b, provider, here, limit=limit)
    assert [times["read"] for times in provider.times] == [60 + 36, 60 + 576]
    assert provider.times[0]["connect"] == 10
