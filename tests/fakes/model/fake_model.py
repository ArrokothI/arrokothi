"""Loopback Messages server for one S1 conversation, including replay from an earlier turn."""

import json
import re
import threading
import time
from collections import deque
from contextlib import contextmanager
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from uuid import uuid4

MODEL = "claude-opus-5-6"
ERRORS = {
    "400": "invalid_request_error",
    "401": "authentication_error",
    "429": "rate_limit_error",
    "500": "api_error",
    "529": "overloaded_error",
}
MODES = {"normal", "drop", "late", "half", "502", *ERRORS}
PRICES = (4000, 20000)  # public standard prices of input and output, in nano-dollars per token


@dataclass
class Call:
    request: dict
    mode: str
    answer: dict
    billed: int
    at: float


def blocks(message):
    content = message["content"]
    return [{"type": "text", "text": content}] if isinstance(content, str) else content


def transcript(messages):
    # Cache breakpoints can move. JSON object order is immaterial.
    return [
        {"role": m["role"], "content": [{k: v for k, v in b.items() if k != "cache_control"} for b in blocks(m)]}
        for m in messages
    ]


def validate(body, ledger):
    if body["model"] != MODEL or body.get("stream") or type(body["max_tokens"]) is not int or body["max_tokens"] < 1:
        raise ValueError("expected non-streaming Opus 5.6 with an output limit")
    messages = transcript(body["messages"])
    if not messages or messages[-1]["role"] not in ("user", "system"):
        raise ValueError("missing user message or tool result")
    pending = set()
    for i, message in enumerate(messages):
        parts = message["content"]
        if message["role"] == "assistant":
            if pending:
                raise ValueError("missing tool result")
            pending = {b["id"] for b in parts if b["type"] == "tool_use"}
        elif message["role"] == "user" or (i and message["role"] == "system" and not pending):
            results = [b["tool_use_id"] for b in parts if b["type"] == "tool_result"]
            if (
                len(results) != len(pending)
                or set(results) != pending
                or any(b["type"] != "tool_result" for b in parts[: len(results)])
            ):
                raise ValueError("expected matching tool results first")
            pending.clear()
        else:
            raise ValueError("invalid role")

    # Compare with *any* branch the fake answered. A killed turn can restart
    # from an older prefix, even when the first attempt got several replies.
    i = max((j for j, m in enumerate(messages) if m["role"] == "assistant"), default=-1)
    if i >= 0 and not any(
        c.mode == "normal"
        and transcript(c.request["messages"]) == messages[:i]
        and c.answer["content"] == messages[i]["content"]
        and c.request.get("system") == body.get("system")
        and c.request.get("tools") == body.get("tools")
        for c in ledger
    ):
        raise ValueError("earlier messages changed")


def details(heard):
    names = re.findall(r"(?:I am|I'm|my name is) ([A-Za-z]+)", heard, re.I)
    numbers = re.findall(r"\b\d{3}-\d{4}\b", heard)
    needs = re.findall(r"I need ([^.\n]+)", heard, re.I)
    return {
        "Name": names[-1] if names else None,
        "Phone number": numbers[-1] if numbers else None,
        "What they need": needs[-1] if needs else None,
    }


def fill_form(messages):
    """Only visitor lines can supply a value. Keep an earlier one until it changes."""
    prompt = blocks(messages[-1])[-1]["text"]
    conversation, previous = prompt.rsplit("\n\nThe form so far:\n", 1)
    values = json.loads(previous)
    rows = [json.loads(line) for line in conversation.splitlines()[1:] if line]
    latest = details("\n".join(row["user"] for row in rows if "user" in row))
    values.update({key: value for key, value in latest.items() if value is not None})
    return [{"type": "text", "text": json.dumps(values)}]


def lead(messages):
    """Small grammar for the visitor and the tool receipts in this story."""

    def text(value):
        return {"type": "text", "text": value}

    def tool(name, **arguments):
        return {"type": "tool_use", "id": "toolu_" + uuid4().hex, "name": name, "input": arguments}

    visitor, sends, receipt = [], [], ""
    for message in messages:
        for block in blocks(message):
            if block["type"] == "tool_result":
                receipt = json.dumps(block["content"])
            if block["type"] == "tool_use" and block["name"] == "send_email":
                sends.append(block["input"])
            if message["role"] == "user" and block["type"] == "text":
                visitor.append(block["text"])
    fields = details("\n".join(visitor))
    missing = [
        label for label, found in zip(("name", "phone number", "request"), fields.values(), strict=True) if not found
    ]
    if missing:
        return [text("What is your " + " and ".join(missing) + "?")]
    email = {"subject": "Callback", "body": "{Name} at {Phone number} needs {What they need}.".format_map(fields)}
    if not sends:
        return [tool("send_email", **email)]
    if sends[-1] != email:
        previous = re.search(r"send_email-\d+", receipt)
        if not previous:
            raise ValueError("missing request name")
        return [tool("take_back", request=previous[0]), tool("send_email", **email)]
    if any(b["type"] == "tool_result" for b in blocks(messages[-1])):
        return [text("Waiting for approval.")]
    return [text("Thank you for getting in touch.")]


def reply(body, prices=PRICES):
    form = body.get("output_config", {}).get("format", {}).get("type") == "json_schema"
    content = fill_form(body["messages"]) if form else lead(body["messages"])
    if body.get("thinking", {}).get("type") in ("enabled", "adaptive"):
        content.insert(0, {"type": "thinking", "thinking": "", "signature": uuid4().hex})
    # Synthetic token counts.
    fresh = len(json.dumps(body).encode()) // 4
    output = min(body["max_tokens"], len(json.dumps(content)) // 4)
    usage = {"input_tokens": fresh, "output_tokens": output}
    bill = fresh * prices[0] + output * prices[1]
    return {
        "id": "msg_" + uuid4().hex,
        "model": MODEL,
        "role": "assistant",
        "type": "message",
        "content": content,
        "usage": usage,
        "stop_sequence": None,
        "stop_reason": "tool_use" if content[-1]["type"] == "tool_use" else "end_turn",
    }, bill


class Provider(ThreadingHTTPServer):
    def __init__(self, key, modes, history, handler):
        super().__init__(("127.0.0.1", 0), handler)
        self.prices = handler.prices
        self.url = f"http://127.0.0.1:{self.server_port}"
        self.key = key
        self.ledger = list(history)
        self.modes = deque(modes)
        self.lock = threading.Lock()
        self.observe = None
        self.echo_rejected_key = False
        self.received = threading.Event()
        self.release = threading.Event()
        self.release.set()
        self.late_answer = threading.Event()

    def accept_call(self, authorized, body):
        with self.lock:
            mode = self.modes.popleft() if self.modes else "normal"
            reason = f"injected {mode}"
            if not authorized:
                mode, reason = "401", "invalid key"
            else:
                try:
                    validate(body, self.ledger)
                    answer, billed = reply(body, self.prices)
                except (KeyError, TypeError, ValueError, AttributeError) as error:
                    mode, reason = "400", str(error)
            if mode in ERRORS:
                error = {"type": ERRORS[mode], "message": reason}
                answer, billed = {"type": "error", "error": error, "request_id": "req_" + uuid4().hex}, 0
            call = Call(body, mode, answer, billed, time.monotonic())
            if self.observe:
                self.observe(call)
            self.ledger.append(call)
            self.received.set()
            return call


class Handler(BaseHTTPRequestHandler):
    """The wire format of the Messages API. `as_gemini.py` has another one."""

    server: Provider
    prices = PRICES

    def log_message(self, *args):
        pass

    def credential(self):
        return self.headers.get("x-api-key") or self.headers.get("Authorization", "").removeprefix("Bearer ")

    def understand(self, body):
        """The request in the words of the Messages API. None for another path."""
        return body if self.path == "/v1/messages" else None

    def words(self, call):
        """The status, the extra headers and the content of a reply."""
        answer = call.answer
        if call.mode == "401" and self.server.echo_rejected_key:
            # Exercise redaction on the wire. Keep credentials out of the ledger.
            answer = dict(answer, error=dict(answer["error"], message=f"Rejected {self.credential()}"))
        headers = {"Retry-After": "1"} if call.mode == "429" else {}
        return int(call.mode) if call.mode.isdigit() else 200, headers, json.dumps(answer).encode()

    def do_POST(self):
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        except ValueError:
            body = {}
        body = self.understand(body)
        if body is None:
            self.send_error(404)
            return
        call = self.server.accept_call(self.credential() == self.server.key, body)
        mode = call.mode
        if mode == "drop" or not self.server.release.wait(15):
            return
        if mode == "late":
            self.connection.settimeout(15)
            try:
                if self.connection.recv(1):
                    return
            except TimeoutError:
                return
            except ConnectionResetError:
                pass
        status, headers, data = (502, {}, b"<html>Bad Gateway</html>") if mode == "502" else self.words(call)
        try:
            self.send_response(status)
            self.send_header("Content-Type", "text/html" if mode == "502" else "application/json")
            self.send_header("Content-Length", str(len(data)))
            for name, value in headers.items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(data[: len(data) // 2] if mode == "half" else data)
        except OSError:
            # The worker may have been killed after the bill was recorded.
            pass
        finally:
            if mode == "late":
                self.server.late_answer.set()


@contextmanager
def provider(key, *modes, history=(), handler=Handler):
    """Consume faults in order, then answer normally. History belongs to a cloned database."""
    if set(modes) - MODES:
        raise ValueError(modes)
    with Provider(key, modes, history, handler) as server:
        thread = threading.Thread(target=server.serve_forever, args=(0.005,))
        thread.start()
        try:
            yield server
        finally:
            server.release.set()
            server.shutdown()
            thread.join()
