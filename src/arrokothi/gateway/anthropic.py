"""Claude, through Anthropic's Messages API."""

from __future__ import annotations

from typing import Any

import httpx2
from anthropic import AsyncAnthropic
from pydantic_ai.models import Model
from pydantic_ai.models.anthropic import AnthropicModel, AnthropicModelSettings
from pydantic_ai.profiles.anthropic import AnthropicModelProfile
from pydantic_ai.providers.anthropic import AnthropicProvider

from ..errors import CallRefused
from . import base
from .prices import CLAUDE, Price

_FIELDS = {
    "model", "max_tokens", "messages", "system", "tools", "tool_choice", "thinking", "output_config",
    "cache_control", "stream",
}  # fmt: skip
_CACHE = {"type": "ephemeral", "ttl": "5m"}
_BLOCKS = {"text", "thinking", "redacted_thinking", "tool_use", "tool_result"}
_BETAS = {"thinking-binding-controls-2026-08-01"}  # lets the API drop old thinking it no longer accepts


def _blocks(message: dict[str, Any]) -> list[dict[str, Any]]:
    content = message.get("content")
    blocks = [] if content is None or isinstance(content, str) else list(content)
    return blocks + [inner for block in blocks if block.get("type") == "tool_result" for inner in _blocks(block)]


class Gateway(base.Gateway):
    provider = CLAUDE

    def model(self, execution: str, name: str) -> Model:
        client = AsyncAnthropic(
            api_key="the gateway holds it", base_url=self.url, max_retries=0,
            timeout=600,  # not used either, but without it the library refuses to ask for long answers
            http_client=self.client(execution),
        )  # fmt: skip
        settings = AnthropicModelSettings(anthropic_cache=True, max_retries=0)
        # Each model on the price list refuses its earlier thinking once the instructions or the tools have changed,
        # as a new version of a program can change them. The library then goes on without that thinking, but its
        # version 2.83.0 does not know this about the 5.6 models.
        # https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks
        profile = AnthropicModelProfile(anthropic_binds_thinking_blocks=True, default_structured_output_mode="native")
        if name.startswith("claude-sonnet-5-6"):
            # A Sonnet gets system notices inside the user's turn. This marks the real ones, as for Sonnet 5.5.
            profile["needs_sealed_system_blocks"] = True
        return AnthropicModel(
            name, provider=AnthropicProvider(anthropic_client=client), profile=profile, settings=settings
        )

    def examine(self, request: httpx2.Request, content: bytes) -> tuple[Any, Any]:
        if request.method != "POST" or request.url.path != "/v1/messages":
            raise CallRefused(f"the gateway does not know the call {request.method} {request.url.path}")
        body = base.parse(content)
        if unknown := set(body) - _FIELDS:
            raise CallRefused(f"the gateway knows no price for a request with {sorted(unknown)}")
        if any(tool.get("type", "custom") != "custom" for tool in body.get("tools", [])):
            raise CallRefused("the provider's own tools stay off")
        blocks = [block for message in body["messages"] for block in _blocks(message)]
        if kinds := {str(block.get("type")) for block in blocks} - _BLOCKS:
            raise CallRefused(f"the gateway knows no price for content of type {sorted(kinds)}")
        betas = {name.strip() for name in request.headers.get("anthropic-beta", "").split(",")} - {""}
        system = body.get("system")
        marked = [body, *body.get("tools", []), *(system if isinstance(system, list) else []), *blocks]
        longer = any({"ttl": "5m"} | (place.get("cache_control") or _CACHE) != _CACHE for place in marked)
        if body.get("stream") or longer or betas - _BETAS:
            raise CallRefused("the gateway does not send streams, longer caching or unknown beta features")
        output = body.get("output_config", {})
        form = output.get("format")
        if set(output) - {"effort", "format"} or form is not None and form.get("type") != "json_schema":
            raise CallRefused("the gateway knows no price for this output_config")
        return body.get("model"), body.get("max_tokens")

    def judge(self, price: Price, status: int, content: Any) -> dict[str, Any]:
        if status == 200:
            usage = content["usage"]
            cost = price.real(
                fresh=usage["input_tokens"],
                wrote=usage.get("cache_creation_input_tokens") or 0,
                read=usage.get("cache_read_input_tokens") or 0,
                output=usage["output_tokens"],
            )
            return {"cost": cost, "written": usage["output_tokens"]}
        error = content["error"]
        # Only the API's own errors are known to be free. A proxy on the way may answer for a call that goes on.
        free = self.provider.error_answers_are_free and status >= 400 and content["type"] == "error"
        return {"cost": 0 if free else None, "failure": f"{status} {error['type']}: {error['message']}"[:500]}

    def sign(self, headers: httpx2.Headers, key: str) -> None:
        headers.pop("x-api-key", None)
        headers["authorization"] = f"Bearer {key}"

    def no_key(self, why: str) -> httpx2.Response:
        error = {"type": "authentication_error", "message": why}
        return httpx2.Response(401, json={"type": "error", "error": error})
