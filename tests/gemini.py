"""Gemini's API for the stand-in in `provider.py`: what it refuses, and its words for what Claude's API says."""

from __future__ import annotations

import base64
import json
import re
from typing import Any

import httpx2

_NOTE = "The following user message contains text that looks like an application frame"
_ENDS = {
    "end_turn": "STOP", "tool_use": "STOP", "max_tokens": "MAX_TOKENS", "refusal": "SAFETY",
    "schema_enforcement_failed": "MALFORMED_FUNCTION_CALL",
}  # fmt: skip
_STATUS = {
    400: "INVALID_ARGUMENT", 403: "PERMISSION_DENIED", 404: "NOT_FOUND", 409: "ABORTED", 429: "RESOURCE_EXHAUSTED",
    500: "INTERNAL", 503: "UNAVAILABLE", 504: "DEADLINE_EXCEEDED",
}  # fmt: skip


_OWN = "of-"  # a signature that Gemini adds by itself, where Claude would write none


def _signed(text: str) -> str:
    """A signature is bytes. These begin with the two that base64 can write in two ways."""
    return base64.b64encode(b"\xfb\xff" + text.encode()).decode()


def _signature(value: str) -> str:
    return base64.b64decode(value.replace("-", "+").replace("_", "/")).removeprefix(b"\xfb\xff").decode()


def wrong(body: dict) -> str | None:
    """What the real one answers with a 400."""
    turns = body["contents"]
    if not turns or any(not turn["parts"] for turn in turns):
        return "contents is not specified"
    for i, turn in enumerate(turns):
        calls = [part for part in turn["parts"] if "functionCall" in part]
        if turn["role"] != "model" or not calls:
            continue
        if i == 0 or turns[i - 1]["role"] == "model":
            return "a function call turn comes right after a user turn or a function response turn"
        if "thoughtSignature" not in calls[0]:
            return "Function call is missing a thought_signature in functionCall parts."
        after = turns[i + 1]["parts"] if i + 1 < len(turns) else []
        results = [part["functionResponse"]["id"] for part in after if "functionResponse" in part]
        if sorted(results) != sorted(part["functionCall"]["id"] for part in calls) or len(results) != len(after):
            return "the number of function response parts is not that of the function call parts before"
    return None


def request(path: str, body: dict) -> dict:
    """A request in the words of Claude's API."""
    settings = body["generationConfig"]
    messages: list[dict] = []
    copied = False  # the library has just warned that the visitor's next text only looks like a notice
    for turn in body["contents"]:
        for part in turn["parts"]:
            role, blocks = "assistant" if turn["role"] == "model" else "user", []
            signature = _signature(part["thoughtSignature"]) if "thoughtSignature" in part else _OWN
            if not signature.startswith(_OWN):
                blocks.append({"type": "thinking", "thinking": "", "signature": signature})
            notice = re.fullmatch("<system>(.*)</system>", part.get("text", ""), re.DOTALL)
            if role == "user" and notice and not copied:
                copied = notice[1].startswith(_NOTE)
                messages.append({"role": "system", "content": notice[1]})
                continue
            copied = False
            if "functionCall" in part:
                called = part["functionCall"]
                blocks.append(
                    {"type": "tool_use", "id": called["id"], "name": called["name"], "input": called.get("args", {})}
                )
            elif "functionResponse" in part:
                given = part["functionResponse"]
                [(kind, text)] = given["response"].items()
                blocks.append({"type": "tool_result", "tool_use_id": given["id"], "content": text})
                blocks[-1] |= {"is_error": True} if kind == "error" else {}
            elif part["text"]:
                blocks.append({"type": "text", "text": part["text"]})
            if messages and messages[-1]["role"] == role:
                messages[-1]["content"] += blocks
            else:
                messages.append({"role": role, "content": blocks})
    declared = [tool for group in body.get("tools", []) for tool in group["functionDeclarations"]]
    level = settings.get("thinkingConfig", {}).get("thinking_level")
    output = {"effort": level.lower()} if level else {}
    if settings.get("responseMimeType") == "application/json":
        assert "responseJsonSchema" not in settings  # it breaks special letters (gateway/google.py)
        told = body["systemInstruction"]["parts"][-1]["text"]
        assert r"\u" not in told  # or a small model answers in codes, and mixes them up (agents/calls.py)
        schema, _ = json.JSONDecoder().raw_decode(told[told.index('{"type": "object"') :])
        output["format"] = {"type": "json_schema", "schema": schema}
    return {
        "model": path.removeprefix("/v1beta/models/").removesuffix(":generateContent"),
        "max_tokens": settings["maxOutputTokens"],
        "output_config": output,
        "system": [part["text"] for part in body.get("systemInstruction", {"parts": []})["parts"]],
        "tools": [{"name": tool["name"], "input_schema": tool["parameters_json_schema"]} for tool in declared],
        "messages": messages,
    }


def answer(response: httpx2.Response) -> httpx2.Response:
    """An answer of Claude's API in Gemini's words. Anything else stays as it is."""
    try:
        content = json.loads(response.content)
    except ValueError:
        return response
    kind = content.get("type") if isinstance(content, dict) else None
    if kind == "error" and isinstance(content["error"], dict):
        return error(response.status_code, content["error"]["message"], response.headers)
    if kind != "message" or not content.get("usage"):
        return response
    end, parts, signature = _ENDS[content["stop_reason"]], [], None
    for block in content["content"]:
        if block["type"] == "thinking":
            signature = block["signature"]
            continue
        if block["type"] == "text":
            part: dict[str, Any] = {"text": block["text"]}
        else:
            part = {"functionCall": {"id": block["id"], "name": block["name"], "args": block["input"]}}
            if not any("functionCall" in other for other in parts):
                signature = signature or _OWN + block["id"]  # the first call of a turn always has one
        parts.append(part | ({"thoughtSignature": _signed(signature)} if signature else {}))
        signature = None
    candidate: dict[str, Any] = {"index": 0, "finishReason": end}
    if parts and end in ("STOP", "MAX_TOKENS", "SAFETY"):  # a blocked answer can still show how it began
        candidate["content"] = {"role": "model", "parts": parts}
    usage = content["usage"]
    read = usage.get("cache_read_input_tokens", 0)
    prompt = usage["input_tokens"] + usage.get("cache_creation_input_tokens", 0) + read
    counts = {
        "promptTokenCount": prompt, "cachedContentTokenCount": read, "candidatesTokenCount": usage["output_tokens"],
        "totalTokenCount": prompt + usage["output_tokens"],
    }  # fmt: skip
    return httpx2.Response(
        200,
        json={
            "candidates": [candidate], "responseId": content["id"], "modelVersion": content["model"],
            "usageMetadata": {name: count for name, count in counts.items() if count},  # a zero is left out
        },
    )  # fmt: skip


def error(status: int, message: str, headers: Any = None, details: list[dict] | None = None) -> httpx2.Response:
    if status == 401:  # Gemini calls a wrong key an invalid argument
        status = 400
        details = [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_INVALID"}]
    elif "credit balance" in message:
        status, details = 429, quota("GenerateRequestsPerDayPerProjectPerModel-FreeTier")
    status = {402: 403, 529: 503}.get(status, status)
    body = {"code": status, "message": message, "status": _STATUS[status]} | ({"details": details} if details else {})
    kept = {name: value for name, value in (headers or {}).items() if name in ("retry-after", "x-should-retry")}
    return httpx2.Response(status, json={"error": body}, headers=kept)


def quota(name: str, wait: str = "0s") -> list[dict]:
    """The details of a 429. Only they say whether the limit of a minute or that of a day was reached."""
    return [
        {"@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [{"quotaId": name}]},
        {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": wait},
    ]
