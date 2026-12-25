"""The way out to a model provider: charge, then send, then correct the charge.

Every request passes `_Metered` exactly as it is sent, so nothing that a library adds to it goes uncounted. What a
provider's module does not know the price of, it does not send. The gateway is the only place that holds a key.
"""

from __future__ import annotations

import contextlib
import json
import re
import uuid
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import httpx2
from pydantic_ai.models import Model

from ..errors import CallRefused
from ..kernel.store import until_answered
from . import spending
from .prices import Price, Provider

# More than a provider adds of its own to a request with tools. Anthropic says how much that is: up to 804 tokens.
_ADDED_TOKENS = 1000
# An answer that comes too late is paid for and lost. Anthropic's own library reckons with an hour for 128,000
# tokens, and asks for streaming, which this gateway does not have, if an answer can take more than ten minutes.
_SECONDS_PER_TOKEN = 3600 / 128_000
_LONGEST_ANSWER = int(600 / _SECONDS_PER_TOKEN)
_NEVER_LEFT = (httpx2.ConnectError, httpx2.ConnectTimeout, httpx2.PoolTimeout)
_KEY = re.compile(r"[A-Za-z0-9._~+/=-]+")  # what a bearer token can contain (RFC 6750)


def _once(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    if len(found := dict(pairs)) < len(pairs):
        raise CallRefused("the gateway does not send a request with two values for one name")
    return found


def parse(content: bytes) -> Any:
    """A request's JSON. Of two values for one name we would see the last, and the provider may go by the first."""
    return json.loads(content, object_pairs_hook=_once)


class Gateway(ABC):
    """One provider's way out. A subclass knows the provider's requests, its answers and where its key goes."""

    provider: Provider

    def __init__(
        self, dsn: str, key_file: Path, *, url: str | None = None, wire: httpx2.AsyncBaseTransport | None = None
    ) -> None:  # fmt: skip
        self.dsn, self.key_file, self.url = dsn, key_file, url or self.provider.url
        at = httpx2.URL(self.url)
        self.origin = (at.scheme, at.host, at.port)
        self.wire = wire or httpx2.AsyncHTTPTransport()

    @abstractmethod
    def model(self, execution: str, name: str) -> Model:
        """A model for one Execution. It holds no key, and all its calls count against that Execution's cap."""

    @abstractmethod
    def examine(self, request: httpx2.Request, content: bytes) -> tuple[Any, Any]:
        """The model and the output limit of a request. Refuses what has no known price."""

    @abstractmethod
    def judge(self, price: Price, status: int, content: Any) -> dict[str, Any]:
        """What an answer costs, for `spending.settle`. An answer that does not say it raises any error."""

    @abstractmethod
    def sign(self, headers: httpx2.Headers, key: str) -> None:
        """Put the key where the provider wants it, in place of what the library put there."""

    @abstractmethod
    def no_key(self, why: str) -> httpx2.Response:
        """What the provider answers to a request without a key."""

    def client(self, execution: str) -> httpx2.AsyncClient:
        """For the provider's library. `send` sets the time that each call gets, so this timeout is not used."""
        return httpx2.AsyncClient(transport=_Metered(self, uuid.UUID(execution)), trust_env=False, timeout=600)

    def key(self) -> str | None:
        """Read again for each call, so a new key works at once."""
        try:
            return self.key_file.read_text("utf-8", errors="replace").strip() or None
        except OSError:
            return None

    async def send(self, request: httpx2.Request, content: bytes, seconds: float) -> httpx2.Response:
        """Add the key and send. Neither the request nor the answer that the caller sees contains it."""
        key = self.key()
        if key is None:
            return self.no_key(f"there is no key in {self.key_file}")
        if not _KEY.fullmatch(key):  # such as a second line. The network library would repeat all of it in its error
            return self.no_key(f"{self.key_file} has to contain one key and nothing else")
        headers = httpx2.Headers(request.headers)
        self.sign(headers, key)
        times = {"timeout": httpx2.Timeout(seconds, connect=10).as_dict()}
        response = await self.wire.handle_async_request(
            httpx2.Request("POST", request.url, headers=headers, content=content, extensions=times)
        )
        content = await response.aread()
        with contextlib.suppress(ValueError):  # JSON can spell the key in many ways, so look for it in the plain one
            content = json.dumps(json.loads(content), ensure_ascii=False).encode()
        if key.encode() not in content and key not in str(response.headers.multi_items()):
            return response
        # The other headers stay, since one can say whether to try again. These three describe the bytes as they came.
        kept = [
            (name, value.replace(key, "(the key)"))
            for name, value in response.headers.multi_items()
            if name not in ("content-encoding", "content-length", "transfer-encoding")
        ]
        safe = content.replace(key.encode(), b"(the key)")
        return httpx2.Response(response.status_code, headers=kept, content=safe)


def _strange(response: httpx2.Response) -> str:
    return f"an answer with status {response.status_code} that reports no cost"


class _Metered(httpx2.AsyncBaseTransport):
    """The way out for the model calls of one Execution."""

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
        model, limit = gateway.examine(request, content)
        price = gateway.provider.prices.get(model) if isinstance(model, str) else None
        if price is None:
            raise CallRefused(f"the model {model} is not on the price list")
        if type(limit) is not int or not 0 < limit <= _LONGEST_ANSWER:
            raise CallRefused(f"a model call needs an output limit, of at most {_LONGEST_ANSWER} tokens")
        tokens = len(content) + _ADDED_TOKENS  # a token is at least one byte
        await until_answered(
            gateway.dsn,
            # A request can refer to earlier thinking without containing it, so everything written so far counts.
            lambda db: spending.charge(
                db, self.execution, call, model, lambda written: price.most(tokens + written, limit)
            ),
        )
        try:
            response = await gateway.send(request, content, seconds=60 + limit * _SECONDS_PER_TOKEN)
            verdict = self._judge(price, response)
        except _NEVER_LEFT as error:
            await self._settle(call, {"cost": 0, "failure": f"no connection to the provider: {error}"[:500]})
            raise
        except Exception as error:
            await self._settle(call, {"cost": None, "failure": f"no answer: {type(error).__name__} {error}"[:500]})
            raise
        await self._settle(call, verdict or {"cost": None, "failure": _strange(response)})
        if verdict is None and response.status_code < 400:
            # Something else answered, such as the login page of a network. The library would trip over it.
            raise CallRefused(_strange(response))
        return response

    def _judge(self, price: Price, response: httpx2.Response) -> dict[str, Any] | None:
        """None for what is not an answer of the provider's."""
        try:
            return self.gateway.judge(price, response.status_code, response.json())
        except (ValueError, KeyError, TypeError, AttributeError):
            return None

    async def _settle(self, call: uuid.UUID, verdict: dict[str, Any]) -> None:
        await until_answered(self.gateway.dsn, lambda db: spending.settle(db, call, **verdict))
