"""Anthropic's Messages API behind the gateway: its prices, and the only place that holds its key.

Every request passes `_Metered` exactly as it is sent, so nothing that a library adds to it goes uncounted.
What this module does not know the price of, it does not send.
"""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx2
from anthropic import AsyncAnthropic
from pydantic_ai.models import Model
from pydantic_ai.models.anthropic import AnthropicModel, AnthropicModelSettings
from pydantic_ai.profiles.anthropic import AnthropicModelProfile
from pydantic_ai.providers.anthropic import AnthropicProvider

from ..errors import CallRefused
from ..kernel.store import until_answered
from . import spending

URL = "https://api.anthropic.com"


@dataclass(frozen=True)
class Price:
    """What one token costs, in nano-dollars."""

    input: int
    output: int
    cache_write: int  # kept for five minutes
    cache_read: int
    above: tuple[int, Price] | None = None  # a request with more input tokens than this pays these prices instead

    def for_input(self, tokens: int) -> Price:
        return self.above[1] if self.above is not None and tokens > self.above[0] else self

    def most(self, tokens: int, limit: int) -> int:
        price = self.for_input(tokens)
        return tokens * max(price.input, price.cache_write) + limit * price.output

    def real(self, usage: dict[str, Any]) -> int:
        fresh, output = usage["input_tokens"], usage["output_tokens"]
        wrote, read = usage.get("cache_creation_input_tokens") or 0, usage.get("cache_read_input_tokens") or 0
        price = self.for_input(fresh + wrote + read)
        return fresh * price.input + wrote * price.cache_write + read * price.cache_read + output * price.output


# Read on 2026-12-25 at https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {
    "claude-fable-5-2": Price(8000, 40000, 10000, 200),
    "claude-opus-5-6": Price(4000, 20000, 5000, 200),
    "claude-sonnet-5-6": Price(2000, 10000, 2500, 100),
    "claude-haiku-5-5": Price(100, 500, 125, 10, above=(100_000, Price(500, 2500, 625, 50))),
}
# "Failed requests aren't charged." A request whose client stops waiting is, if it was going to succeed.
# Read on 2026-12-25 at https://support.claude.com/en/articles/8977456, in the section on prepaid credits.
ERROR_ANSWERS_ARE_FREE = True

# Anthropic adds up to 804 tokens of its own to a request with tools (same page as the prices).
_ADDED_TOKENS = 1000
# An answer that comes too late is paid for and lost. Anthropic's own library reckons with an hour for 128,000
# tokens, and asks for streaming, which this gateway does not have, if an answer can take more than ten minutes.
_SECONDS_PER_TOKEN = 3600 / 128_000
_LONGEST_ANSWER = int(600 / _SECONDS_PER_TOKEN)
_FIELDS = {
    "model", "max_tokens", "messages", "system", "tools", "tool_choice", "thinking", "output_config",
    "cache_control", "stream",
}  # fmt: skip
_CACHE = {"type": "ephemeral", "ttl": "5m"}
_BLOCKS = {"text", "thinking", "redacted_thinking", "tool_use", "tool_result"}
_BETAS = {"thinking-binding-controls-2026-08-01"}  # lets the API drop old thinking it no longer accepts
_NEVER_LEFT = (httpx2.ConnectError, httpx2.ConnectTimeout, httpx2.PoolTimeout)


def _blocks(message: dict[str, Any]) -> list[dict[str, Any]]:
    content = message.get("content")
    blocks = [] if content is None or isinstance(content, str) else list(content)
    return blocks + [inner for block in blocks if block.get("type") == "tool_result" for inner in _blocks(block)]


def _examine(request: httpx2.Request, content: bytes) -> tuple[str, int, int]:
    """The model, the most input tokens and the output limit of a request. Refuses what has no known price."""
    if request.method != "POST" or request.url.path != "/v1/messages":
        raise CallRefused(f"the gateway does not know the call {request.method} {request.url.path}")
    body = json.loads(content)
    if unknown := set(body) - _FIELDS:
        raise CallRefused(f"the gateway knows no price for a request with {sorted(unknown)}")
    if body.get("model") not in PRICES:
        raise CallRefused(f"the model {body.get('model')} is not on the price list")
    limit = body.get("max_tokens")
    if type(limit) is not int or not 0 < limit <= _LONGEST_ANSWER:
        raise CallRefused(f"a model call needs an output limit, of at most {_LONGEST_ANSWER} tokens")
    if any(tool.get("type", "custom") != "custom" for tool in body.get("tools", [])):
        raise CallRefused("the provider's own tools stay off")
    if kinds := {str(block.get("type")) for message in body["messages"] for block in _blocks(message)} - _BLOCKS:
        raise CallRefused(f"the gateway knows no price for content of type {sorted(kinds)}")
    betas = {name.strip() for name in request.headers.get("anthropic-beta", "").split(",")} - {""}
    if body.get("stream") or body.get("cache_control", _CACHE) != _CACHE or betas - _BETAS:
        raise CallRefused("the gateway does not send streams, longer caching or unknown beta features")
    if set(body.get("output_config", {})) - {"effort"}:
        raise CallRefused("the gateway knows no price for this output_config")
    return body["model"], len(content) + _ADDED_TOKENS, limit  # a token is at least one byte


def _judge(price: Price, response: httpx2.Response) -> dict[str, Any]:
    """What an answer costs, if it says so."""
    try:
        content = response.json()
        if response.status_code == 200:
            return {"cost": price.real(content["usage"]), "written": content["usage"]["output_tokens"]}
        error = content["error"]
        # Only the API's own errors are known to be free. A proxy on the way may answer for a call that goes on.
        free = ERROR_ANSWERS_ARE_FREE and response.status_code >= 400 and content["type"] == "error"
        said = f"{response.status_code} {error['type']}: {error['message']}"
        return {"cost": 0 if free else None, "failure": said[:500]}
    except (ValueError, KeyError, TypeError):
        return {"cost": None, "failure": f"an answer with status {response.status_code} that reports no cost"}


class _Metered(httpx2.AsyncBaseTransport):
    """The way out for the model calls of one Execution: charge, then send, then correct the charge."""

    def __init__(self, gateway: Gateway, execution: uuid.UUID) -> None:
        self.gateway, self.execution = gateway, execution

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        try:
            return await self._call(request)
        except (CallRefused, httpx2.TransportError):
            raise
        except Exception as error:  # a bug. The library would report it as a lost connection, which may work later
            raise CallRefused(f"the gateway failed: {type(error).__name__} {error}"[:500]) from error

    async def _call(self, request: httpx2.Request) -> httpx2.Response:
        gateway, call, content = self.gateway, uuid.uuid4(), await request.aread()
        if (request.url.scheme, request.url.host, request.url.port) != gateway.origin:
            raise CallRefused(f"the gateway does not call {request.url.host}")
        model, tokens, limit = _examine(request, content)
        price = PRICES[model]
        await until_answered(
            gateway.dsn,
            # A request can refer to earlier thinking without containing it, so everything written so far counts.
            lambda db: spending.charge(
                db, self.execution, call, model, lambda written: price.most(tokens + written, limit)
            ),
        )
        try:
            response = await gateway.send(request, content, seconds=60 + limit * _SECONDS_PER_TOKEN)
            verdict = _judge(price, response)
        except _NEVER_LEFT as error:
            await self._settle(call, {"cost": 0, "failure": f"no connection to the provider: {error}"[:500]})
            raise
        except Exception as error:
            await self._settle(call, {"cost": None, "failure": f"no answer: {type(error).__name__} {error}"[:500]})
            raise
        await self._settle(call, verdict)
        return response

    async def _settle(self, call: uuid.UUID, verdict: dict[str, Any]) -> None:
        await until_answered(self.gateway.dsn, lambda db: spending.settle(db, call, **verdict))


class Gateway:
    def __init__(
        self, dsn: str, key_file: Path, *, url: str = URL, wire: httpx2.AsyncBaseTransport | None = None
    ) -> None:  # fmt: skip
        self.dsn, self.key_file, self.url = dsn, key_file, url
        at = httpx2.URL(url)
        self.origin = (at.scheme, at.host, at.port)
        self.wire = wire or httpx2.AsyncHTTPTransport()

    def key(self) -> str | None:
        """Read again for each call, so a new key works at once."""
        try:
            return self.key_file.read_text("utf-8").strip() or None
        except OSError:
            return None

    async def send(self, request: httpx2.Request, content: bytes, seconds: float) -> httpx2.Response:
        """Add the key and send. Neither the request nor the answer that the caller sees contains it."""
        key = self.key()
        if key is None:
            why = {"type": "authentication_error", "message": f"there is no key in {self.key_file}"}
            return httpx2.Response(401, json={"type": "error", "error": why})
        headers = httpx2.Headers(request.headers)
        headers.pop("x-api-key", None)
        headers["authorization"] = f"Bearer {key}"
        times = {"timeout": httpx2.Timeout(seconds, connect=10).as_dict()}
        response = await self.wire.handle_async_request(
            httpx2.Request("POST", request.url, headers=headers, content=content, extensions=times)
        )
        if key.encode() in await response.aread():
            safe = response.content.replace(key.encode(), b"(the key)")
            return httpx2.Response(response.status_code, content=safe, headers={"content-type": "application/json"})
        return response

    def model(self, execution: str, name: str) -> Model:
        """A model for one Execution. It holds no key, and all its calls count against that Execution's cap."""
        client = AsyncAnthropic(
            api_key="the gateway holds it", base_url=self.url, max_retries=0,
            timeout=600,  # not used: `send` sets the time that each call gets
            http_client=httpx2.AsyncClient(transport=_Metered(self, uuid.UUID(execution)), trust_env=False),
        )  # fmt: skip
        settings = AnthropicModelSettings(anthropic_cache=True, max_retries=0)
        # Each model on the price list refuses its earlier thinking once the instructions or the tools have changed,
        # as a new version of a program can change them. The library then goes on without that thinking, but its
        # version 2.83.0 does not know this about the 5.6 models.
        # https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks
        profile = AnthropicModelProfile(anthropic_binds_thinking_blocks=True)
        return AnthropicModel(
            name, provider=AnthropicProvider(anthropic_client=client), profile=profile, settings=settings
        )
