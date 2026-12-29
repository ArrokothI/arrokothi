"""A stand-in for a model provider inside the test's own process, and a chat agent that talks to it.

It plays Claude or Gemini, as `use` says. The tests write answers and read requests in the words of Claude's API. For
Gemini, `gemini.py` translates both, so what passes through the gateway is what the real one takes and gives.
"""

from __future__ import annotations

import asyncio
import contextlib
import gzip
import itertools
import json
import tempfile
import threading
import uuid
from collections.abc import Iterator, Sequence
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import gemini
import httpx2
from bench import Bench

from arrokothi.agents.loop import AgentLoop
from arrokothi.gateway import anthropic, base, google
from arrokothi.gateway.prices import PROVIDERS, Price
from arrokothi.kernel import effects
from arrokothi.values import canonical
from arrokothi.worker import Worker

KEY, URL = "sk-test-0123456789", "https://provider.test"
MODEL = "claude-opus-5-6"
MODELS = {"claude": MODEL, "gemini": "gemini-3.5-flash-lite"}
_plays = "claude"
_numbers = itertools.count(1)
_files = tempfile.TemporaryDirectory()


def use(name: str) -> None:
    global _plays
    _plays = name


def plays() -> str:
    return _plays


def model() -> str:
    return MODELS[_plays]


def price() -> Price:
    return PROVIDERS[_plays].prices[model()]


def pick(*, claude: Any, gemini: Any) -> Any:
    """What differs between the two: prices, and the words of an error."""
    return claude if _plays == "claude" else gemini


def say(text: str) -> dict:
    return {"type": "text", "text": text}


def call(name: str, /, **arguments: Any) -> dict:
    return {"type": "tool_use", "id": f"toolu_{next(_numbers)}", "name": name, "input": arguments}


def think() -> dict:
    return {"type": "thinking", "thinking": "", "signature": f"signature-{next(_numbers)}"}


def answer(*blocks: dict, stop: str | None = None, **usage: int) -> httpx2.Response:
    stop = stop or ("tool_use" if any(block["type"] == "tool_use" for block in blocks) else "end_turn")
    content = {
        "id": f"msg_{next(_numbers)}", "type": "message", "role": "assistant", "model": model(),
        "content": list(blocks), "stop_reason": stop, "stop_sequence": None,
        "usage": {"input_tokens": 100, "output_tokens": 20} | usage,
    }  # fmt: skip
    return httpx2.Response(200, json=content)


def filled(**values: Any) -> httpx2.Response:
    """The model's answer to a form. A name's underscores stand for spaces."""
    form = {name.replace("_", " "): value for name, value in values.items()}
    return answer(say(json.dumps(form, ensure_ascii=False)))


def error(status: int, kind: str, message: str, **headers: str) -> httpx2.Response:
    names = {name.replace("_", "-"): value for name, value in headers.items()}
    return httpx2.Response(status, json={"type": "error", "error": {"type": kind, "message": message}}, headers=names)


class Provider(httpx2.AsyncBaseTransport):
    """Answers from a list, remembers what it was sent, and refuses what the real one refuses.

    An answer is a response, an exception, or an async function that gets the request's body and returns one.
    Requests to fill in a form come at the same time as others, so they have a list of their own.
    """

    def __init__(self, *answers: Any, forms: Sequence[Any] = ()) -> None:
        self.answers, self.forms = list(answers), list(forms)
        self.plays = plays()
        self.seen: list[dict] = []
        self.asked: list[dict] = []  # to fill in a form
        self.sizes: list[int] = []  # of the same requests, in bytes as they were sent
        self.headers: list[httpx2.Headers] = []
        self.times: list[Any] = []
        self.wrote: dict[str, tuple[Any, str]] = {}  # by conversation: its answer, and the instructions it had
        self.prepared: set[str] = set()  # texts of the assistant that no model wrote. A provider takes them as well

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        body = json.loads(await request.aread())
        if self.plays == "claude":
            signed = request.headers.get("authorization") == f"Bearer {KEY}" and "x-api-key" not in request.headers
            return await self.reply(request, body, signed)
        signed = request.headers.get("x-goog-api-key") == KEY and "authorization" not in request.headers
        wrong = signed and gemini.wrong(body)
        if wrong:
            return gemini.answer(error(400, "invalid_request_error", wrong))
        return gemini.answer(await self.reply(request, gemini.request(request.url.path, body), signed))

    async def reply(self, request: httpx2.Request, body: dict, signed: bool) -> httpx2.Response:
        form = body.get("output_config", {}).get("format")
        (self.asked if form else self.seen).append(body)
        self.sizes.append(len(request.content))
        self.headers.append(request.headers)
        self.times.append(request.extensions.get("timeout"))
        if not signed:
            return error(401, "authentication_error", "invalid API key")
        if wrong := self.wrong(body):
            return error(400, "invalid_request_error", wrong)
        binding = body.get("thinking", {}).get("block_binding", {}).get("prefix_mismatch_behavior")
        if (stale := self.stale(body)) and binding != "drop_block":
            return error(400, "invalid_request_error", f"{stale[0]}: The block is bound to a different conversation.")
        answers = self.forms if form else self.answers
        if not answers:
            return error(400, "invalid_request_error", "the test has no answer left")
        given = answers.pop(0)
        if callable(given):
            given = await given(body)
        if isinstance(given, Exception):
            raise given
        with contextlib.suppress(ValueError, KeyError, TypeError):  # an error, or an answer that makes no sense
            self.wrote[canonical(body["messages"])] = json.loads(given.content)["content"], _frame(body)
        if stale:
            dropped = [{"type": "thinking_dropped", "path": p, "reason": "prefix_binding_mismatch"} for p in stale]
            return httpx2.Response(200, json=json.loads(given.content) | {"input_transformations": dropped})
        return given

    def wrong(self, body: dict) -> str | None:
        """What the model wrote comes back unchanged, after the same messages, and each call has one result."""
        messages = body["messages"]
        if messages[0]["role"] != "user":
            return "the first message is not the user's"
        form = body.get("output_config", {}).get("format")
        if form and (form["type"] != "json_schema" or form["schema"].get("additionalProperties") is not False):
            return "additionalProperties has to be false"
        for i, message in enumerate(messages):
            if message["role"] != "assistant" or self._prepared(message):
                continue
            if self.wrote.get(canonical(messages[:i]), [None])[0] != message["content"]:
                return f"message {i} is not what the model wrote after the messages before it"
            calls = [block["id"] for block in message["content"] if block["type"] == "tool_use"]
            after = messages[i + 1]["content"] if i + 1 < len(messages) else []
            results = [block["tool_use_id"] for block in after[: len(calls)] if block["type"] == "tool_result"]
            if sorted(calls) != sorted(results):
                return f"the calls {calls} got the results {results}"
        return None

    def stale(self, body: dict) -> list[str]:
        """Thinking that the model did under other instructions or with other tools. The real Claude refuses it."""
        messages = body["messages"] if self.plays == "claude" else []
        return [
            f"messages.{i}.content.{j}"
            for i, message in enumerate(messages)
            if message["role"] == "assistant"
            and not self._prepared(message)
            and self.wrote[canonical(messages[:i])][1] != _frame(body)
            for j, block in enumerate(message["content"])
            if block["type"] == "thinking"
        ]

    def _prepared(self, message: dict) -> bool:
        content = message["content"]
        texts = [content] if isinstance(content, str) else [block.get("text") for block in content]
        return len(texts) == 1 and texts[0] in self.prepared

    def last(self) -> list[Any]:
        """What the model read in its latest call that it had not read before."""
        messages = self.seen[-1]["messages"]
        old = max((i for i, message in enumerate(messages) if message["role"] == "assistant"), default=-1)
        return messages[old + 1 :]


def _frame(body: dict) -> str:
    return canonical([body.get("system"), body.get("tools")])


@contextlib.contextmanager
def served(provider: Provider) -> Iterator[str]:
    """The stand-in behind a real port, for a worker in a process of its own."""

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            content = self.rfile.read(int(self.headers["content-length"]))
            request = httpx2.Request("POST", URL + self.path, headers=dict(self.headers), content=content)
            response = asyncio.run(provider.handle_async_request(request))
            packed = gzip.compress(response.content)  # as a real service may do
            with contextlib.suppress(ConnectionError):  # nobody waits for it any more
                self.send_response(response.status_code)
                self.send_header("content-type", "application/json")
                self.send_header("content-encoding", "gzip")
                self.send_header("content-length", str(len(packed)))
                self.end_headers()
                self.wfile.write(packed)

        def log_message(self, format: str, *args: Any) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()


def key_file(key: str | None = KEY) -> Path:
    path = Path(_files.name) / uuid.uuid4().hex
    if key is not None:
        path.write_text(key + "\n")
    return path


def gateway(b: Bench, provider: Provider, keys: Path | None = None) -> base.Gateway:
    kind = anthropic.Gateway if provider.plays == "claude" else google.Gateway
    return kind(b.dsn, keys or key_file(), url=URL, wire=provider)


async def blueprint(
    b: Bench, *, approver: str | None = "business-owner", cap: str | None = "0.50", **more: Any
) -> None:
    """From here on, the bench's new conversations have the agent that uses a model."""
    use = {"name": "send_email", "version": b.operation["version"], "fixed": {"to": "owner@example.test"}}
    content = {
        "runtime_contract": AgentLoop.contract,
        "instructions": "Collect a lead.",
        "model": {"name": model(), "max_tokens": 1000, "effort": "low"},
        "operations": [use | ({"approver": approver, "label": "Your message"} if approver else {})],
        "spending_cap_usd": cap,
    } | more
    b.definition = f"chat@{uuid.uuid4().hex}"
    await effects.declare_definition(b.db, b.definition, {k: v for k, v in content.items() if v is not None})


def chat_worker(
    b: Bench, provider: Provider, email: Any, *, keys: Path | None = None, pause: float = 0.01, grace: float = 5.0
) -> Worker:
    program = AgentLoop(gateway(b, provider, keys).model, first_pause=pause, longest_pause=2 * pause, grace=grace)
    return Worker(b.dsn, b.policy, [program], [email], poll=0.02, retry_pause=0.01)
