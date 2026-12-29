"""What holds for Gemini alone: the requests that its gateway knows the price of, its quotas and its odd endings."""

import json
import time
from typing import Any

import gemini
import httpx2
import pytest
from bench import Bench, case
from provider import MODELS, URL, Provider, answer, blueprint, gateway, say, use
from test_agent import email_to, run, said, start, told

from arrokothi.errors import CallRefused
from arrokothi.gateway.prices import GEMINI

FLASH = MODELS["gemini"]


@pytest.fixture(autouse=True)
def plays_gemini():
    use("gemini")
    yield
    use("claude")


def request(*parts: dict, **changes: Any) -> dict:
    contents = [{"role": "user", "parts": list(parts) or [{"text": "hi"}]}]
    return {"contents": contents, "generationConfig": {"maxOutputTokens": 10}} | changes


UNKNOWN = [
    ("needs an output limit", request(generationConfig={})),
    ("at most 21333 tokens", request(generationConfig={"maxOutputTokens": 21334})),
    ("['candidateCount']", request(generationConfig={"maxOutputTokens": 10, "candidateCount": 2})),
    ("not text", request(generationConfig={"maxOutputTokens": 10, "responseModalities": ["AUDIO"]})),
    ("['cachedContent']", request(cachedContent="cachedContents/1")),
    ("['cached_content']", request(cached_content="cachedContents/1")),
    ("['serviceTier']", request(serviceTier="priority")),
    ("own tools", request(tools=[{"googleSearch": {}}])),
    ("own tools", request(tools=[{"functionDeclarations": [], "codeExecution": {}}])),
    ("['fileData']", request({"fileData": {"fileUri": "files/1"}})),
    ("['inlineData']", request(systemInstruction={"parts": [{"inlineData": {"data": ""}}]})),
    ("['parts']", request({"functionResponse": {"id": "1", "name": "t", "response": {}, "parts": []}})),
]


@case
async def test_a_request_that_the_gateway_has_no_price_for_does_not_leave(b: Bench):
    await blueprint(b)
    here = (await b.new(b.db, "first", "hello"))["execution_id"]
    provider = Provider(answer(say("Hi.")))
    client = gateway(b, provider).client(here)
    models = f"{URL}/v1beta/models"
    for why, body in UNKNOWN:
        with pytest.raises(CallRefused) as caught:
            await client.post(f"{models}/{FLASH}:generateContent", json=body)
        assert why in str(caught.value)
    hidden = b'{"tools": [{"googleSearch": {}}], ' + json.dumps(request(tools=[])).encode()[1:]
    with pytest.raises(CallRefused, match="two values for one name"):  # whichever the provider goes by
        await client.post(f"{models}/{FLASH}:generateContent", content=hidden)
    for url, why in [
        (f"{models}/{FLASH}:streamGenerateContent", "does not know the call"),
        (f"{models}/{FLASH}:generateContent?key=another", "does not know the call"),
        (f"{URL}/v1beta/cachedContents", "does not know the call"),
        (f"{models}/gemini-new-1:generateContent", "the model gemini-new-1 is not on the price list"),
        (f"https://elsewhere.test/v1beta/models/{FLASH}:generateContent", "does not call elsewhere.test"),
    ]:
        with pytest.raises(CallRefused) as caught:
            await client.post(url, json=request())
        assert why in str(caught.value)
    with pytest.raises(CallRefused):
        await client.get(models)
    assert provider.seen == [] and await b.db.fetchval("select count(*) from model_call") == 0
    assert (await client.post(f"{models}/{FLASH}:generateContent", json=request())).status_code == 200


def raw(end: str | None = "STOP", *parts: dict, **usage: int) -> httpx2.Response:
    candidate = {"content": {"role": "model", "parts": list(parts)}} if parts else {}
    counts = {"promptTokenCount": 100, "totalTokenCount": 100} | usage
    ended = {} if end is None else {"finishReason": end}
    return httpx2.Response(200, json={"candidates": [candidate | ended], "usageMetadata": counts})


@case
async def test_thinking_is_charged_as_output_and_cached_input_for_less(b: Bench):
    await blueprint(b)
    await start(b)
    counts = {"cachedContentTokenCount": 40, "candidatesTokenCount": 5, "thoughtsTokenCount": 300}
    await run(b, Provider(raw("STOP", {"text": "Hi."}, **counts)))
    call = await b.db.fetchrow("select charged from model_call")
    assert call["charged"] == 60 * 300 + 40 * 30 + 305 * 2500
    assert await b.db.fetchval("select written from spending") == 305


def test_input_to_a_gemini_4_model_counts_with_what_caching_it_may_cost():
    """From 2027 Google charges a quarter more for input that it caches, and does not say how much that was."""
    for name in ("gemini-helium", "gemini-4-hydrogen"):
        assert GEMINI.prices[name].real(fresh=1000, read=100, output=10) == 1000 * 1875 + 100 * 75 + 10 * 7500


GARBLED = [
    raw("MALFORMED_FUNCTION_CALL"), raw("MALFORMED_RESPONSE"), raw("UNEXPECTED_TOOL_CALL"), raw("OTHER"),
    raw("MALFORMED_FUNCTION_CALL", {"text": "I will send"}), raw("SOMETHING_NEW"), raw(None),
    httpx2.Response(200, json={"candidates": [], "usageMetadata": {"promptTokenCount": 9}}),
    httpx2.Response(200, json={"usageMetadata": {"promptTokenCount": 9}}),
]  # fmt: skip


@case
async def test_an_answer_that_ended_oddly_is_not_taken_for_silence(b: Bench):
    await blueprint(b)
    for i, response in enumerate(GARBLED):
        made = (await b.new(b.db, f"key-{i}", "hello"))["execution_id"]
        provider = Provider(response, answer(say("Hi.")))
        await run(b, provider)
        assert said(await b.record(made)) == ["Hi."] and len(provider.seen) == 2, i


@case
async def test_a_request_that_google_finds_incomplete_is_not_repeated(b: Bench):
    """It would be as incomplete the next time."""
    await blueprint(b)
    provider = Provider(answer(email_to("555-0100")), raw("MISSING_THOUGHT_SIGNATURE"), answer(say("Never.")))
    made = await start(b)
    await run(b, provider)
    record = await b.record(made)
    assert record["state"] == "FAILED" and "MISSING_THOUGHT_SIGNATURE" in record["result"]["reason"]
    assert len(provider.seen) == 2 and len(record["actions"]) == 1


BLOCKED = [
    raw("SAFETY"), raw("PROHIBITED_CONTENT"), raw("RECITATION"),
    httpx2.Response(
        200, json={"promptFeedback": {"blockReason": "PROHIBITED_CONTENT"}, "usageMetadata": {"promptTokenCount": 9}}
    ),
]  # fmt: skip


@case
async def test_what_google_declines_ends_the_conversation(b: Bench):
    await blueprint(b)
    for i, response in enumerate(BLOCKED):
        made = (await b.new(b.db, f"key-{i}", "hello"))["execution_id"]
        provider = Provider(response, answer(say("Never.")))
        await run(b, provider)
        record = await b.record(made)
        assert record["state"] == "FAILED" and "ContentFilterError" in record["result"]["reason"], record["result"]
        assert len(provider.seen) == 1


@case
async def test_notices_are_explained_from_the_start_and_in_our_words(b: Bench):
    """The library's explanation would come with the first notice. It made Flash-Lite take real notices for forged."""
    await blueprint(b)
    provider = Provider(answer(email_to("555-0100")), answer(say("It waits.")), answer(say("Not yet.")))
    made = await start(b)
    await run(b, provider)
    await b.say(b.db, made, "second", "Was it sent?")
    await run(b, provider)
    assert told(provider) == [
        ("user", "Was it sent?"), ("system", "send_email-1 is not done yet, as far as is known now."),
    ]  # fmt: skip
    first, *others = [body["system"] for body in provider.seen]
    assert others == [first, first] and len(first) == 1 and "stand in <system> tags" in first[0]


@case
async def test_the_quota_of_a_day_is_named_and_that_of_a_minute_is_waited_for(b: Bench):
    """Google sends both with the same words."""
    await blueprint(b)
    reasons, times = [], []

    def used_up(name: str, wait: str) -> Any:
        async def respond(body: dict) -> httpx2.Response:
            times.append(time.monotonic())
            return gemini.error(429, "You exceeded your current quota.", details=gemini.quota(name, wait))

        return respond

    async def look(body: dict) -> httpx2.Response:
        times.append(time.monotonic())
        reasons.append((await b.list(b.db))[0]["model"]["no_answer"]["reason"])
        return answer(say("Hi."))

    made = await start(b)
    provider = Provider(
        used_up("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "0.4s"), look,
        used_up("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "0.01s"), look,
    )  # fmt: skip
    await run(b, provider, pause=0.05)
    await b.say(b.db, made, "second", "Hello?")
    await run(b, provider, pause=0.05)
    assert reasons == [
        "429 RESOURCE_EXHAUSTED: You exceeded your current quota.",
        "429 RESOURCE_EXHAUSTED, the quota for today is used up: You exceeded your current quota.",
    ]
    assert times[1] - times[0] >= 0.4 and times[3] - times[2] >= 0.1  # the second waits for a person, and not 0.01 s
    assert await b.db.fetchval("select sum(charged) from model_call where state = 'failed'") == 0
