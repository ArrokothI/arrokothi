"""Gemini, through Google's Gemini API."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx2
from pydantic_ai.models import Model
from pydantic_ai.models.google import GoogleModel, GoogleModelSettings
from pydantic_ai.profiles.google import GoogleModelProfile
from pydantic_ai.providers.google import GoogleProvider

from ..errors import CallRefused
from . import base
from .prices import GEMINI, Price

_PATH = re.compile(r"/v1beta/models/([^/:]+):generateContent")
_FIELDS = {"contents", "systemInstruction", "tools", "toolConfig", "generationConfig"}
_SETTINGS = {"maxOutputTokens", "thinkingConfig", "responseModalities", "responseMimeType"}
_PARTS = {"text", "thought", "thoughtSignature", "functionCall", "functionResponse"}
_RESULT = {"id", "name", "response"}  # a result can also carry files


class Gateway(base.Gateway):
    provider = GEMINI

    def model(self, execution: str, name: str) -> Model:
        provider = GoogleProvider(api_key="the gateway holds it", base_url=self.url, http_client=self.client(execution))
        # The model reads which form is wanted, and Google does not hold the answer to a schema. If Google does, Gemini
        # 3.5 Flash-Lite breaks special letters now and then: J""rgen for Jürgen. On 2026-12-29 it did that in 4 of 26
        # forms, and in none of 24 that were asked for like this.
        profile = GoogleModelProfile(default_structured_output_mode="prompted")
        return GoogleModel(name, provider=provider, profile=profile, settings=GoogleModelSettings(max_retries=0))

    def examine(self, request: httpx2.Request, content: bytes) -> tuple[Any, Any]:
        path = _PATH.fullmatch(request.url.path)
        if request.method != "POST" or path is None or request.url.query:
            raise CallRefused(f"the gateway does not know the call {request.method} {request.url.path}")
        body = base.parse(content)
        settings = body.get("generationConfig", {})
        if unknown := (set(body) - _FIELDS) | (set(settings) - _SETTINGS):
            raise CallRefused(f"the gateway knows no price for a request with {sorted(unknown)}")
        if settings.get("responseModalities", ["TEXT"]) != ["TEXT"]:
            raise CallRefused("the gateway knows no price for an answer that is not text")
        if any(set(tool) != {"functionDeclarations"} for tool in body.get("tools", [])):
            raise CallRefused("the provider's own tools stay off")
        turns = [*body["contents"], body.get("systemInstruction", {})]
        parts = [part for turn in turns for part in turn.get("parts", [])]
        kinds = {kind for part in parts for kind in part} - _PARTS
        kinds |= {kind for part in parts for kind in part.get("functionResponse", {})} - _RESULT
        if kinds:
            raise CallRefused(f"the gateway knows no price for content of type {sorted(kinds)}")
        return path[1], settings.get("maxOutputTokens")  # thinking counts toward it (tried on 2026-12-25)

    def judge(self, price: Price, status: int, content: Any) -> dict[str, Any]:
        if status == 200:
            # Google bills less than this for an answer that it blocked or that came out garbled. Here it counts in
            # full, so a model that never gets it right cannot go on for free.
            usage = content["usageMetadata"]
            read = usage.get("cachedContentTokenCount") or 0
            written = (usage.get("candidatesTokenCount") or 0) + (usage.get("thoughtsTokenCount") or 0)
            fresh = usage["promptTokenCount"] - read + (usage.get("toolUsePromptTokenCount") or 0)
            return {"cost": price.real(fresh=fresh, read=read, output=written), "written": written}
        error = content["error"]
        # Only the API's own errors are known to be free. A proxy on the way may answer for a call that goes on.
        free = self.provider.error_answers_are_free and status >= 400 and error["code"] == status
        # Google sends the same words for the limit of a minute and that of a day. Only a detail tells them apart.
        day = ", the quota for today is used up" if "PerDay" in json.dumps(error.get("details")) else ""
        return {"cost": 0 if free else None, "failure": f"{status} {error['status']}{day}: {error['message']}"[:500]}

    def sign(self, headers: httpx2.Headers, key: str) -> None:
        headers["x-goog-api-key"] = key

    def no_key(self, why: str) -> httpx2.Response:
        return httpx2.Response(401, json={"error": {"code": 401, "status": "UNAUTHENTICATED", "message": why}})
