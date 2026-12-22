"""What both versions share: the agent, the email adapter and the kill points."""
from __future__ import annotations

import hashlib, json, os, signal, socket, threading, time, urllib.error, urllib.request

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")   # it contacts the network by default

DSN = os.environ.get("SPIKE_DSN", "postgresql://postgres:spike@127.0.0.1:54329/postgres")
EMAIL_URL = os.environ.get("SPIKE_EMAIL", "http://127.0.0.1:8025")
# What the operation's contract says about the email provider. It never guesses.
HONORS_KEYS = os.environ.get("SPIKE_HONORS_KEYS", "0") == "1"   # a repeat with one key sends once
CAN_LOOK_UP = os.environ.get("SPIKE_CAN_LOOK_UP", "0") == "1"   # it can say that a key was sent
RECIPIENT = "owner@example.test"                                # fixed by the blueprint, not the agent
LEAD = "I am Zoë, call me on 555-0100"


def crash(point: str) -> None:
    """Die here, the way a power cut would, if the test asked for this point."""
    if os.environ.get("CRASH_AT") == point:
        os.kill(os.getpid(), signal.SIGKILL)


def canonical(value) -> str:
    # Enough for this data. The product needs a real RFC 8785 library.
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest(value) -> str:
    return hashlib.sha256(canonical(value).encode()).hexdigest()


# ---------------------------------------------------------------- the agent

def run_agent(history: str | None, prompt: str | None, results: dict | None) -> dict:
    """One Activation's work: model calls only, nothing outside. Safe to repeat."""
    from pydantic_ai import Agent
    from pydantic_ai.messages import (ModelMessagesTypeAdapter, ModelRequest, ModelResponse, TextPart,
                                      ToolCallPart, ToolReturnPart)
    from pydantic_ai.models.function import FunctionModel
    from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults, ToolDefinition
    from pydantic_ai.toolsets import ExternalToolset

    def model(messages, info):
        returned = [p for m in messages if isinstance(m, ModelRequest) for p in m.parts if isinstance(p, ToolReturnPart)]
        if returned:
            return ModelResponse(parts=[TextPart(f"Sent as {returned[-1].content['message_id']}.")])
        return ModelResponse(parts=[ToolCallPart("send_email", {"subject": "New lead", "body": "Zoë, 555-0100"},
                                                 tool_call_id="call-1")])

    tool = ToolDefinition(name="send_email", description="Send the lead to the business", parameters_json_schema={
        "type": "object", "properties": {"subject": {"type": "string"}, "body": {"type": "string"}},
        "required": ["subject", "body"], "additionalProperties": False})
    agent = Agent(FunctionModel(model), output_type=[str, DeferredToolRequests], instructions="Collect a lead.",
                  toolsets=[ExternalToolset([tool])])
    if os.environ.get("SPIKE_LOG"):
        with open(os.environ["SPIKE_LOG"], "a") as f:
            f.write("model call\n")
    result = agent.run_sync(
        prompt, message_history=ModelMessagesTypeAdapter.validate_json(history) if history else None,
        deferred_tool_results=DeferredToolResults(calls=results) if results else None)
    out = {"history": result.all_messages_json().decode(), "text": None, "effects": []}
    if isinstance(result.output, DeferredToolRequests):
        for call in result.output.calls:
            args = {**call.args_as_dict(), "to": RECIPIENT}      # the fixed argument is added here
            out["effects"].append({"tool_call_id": call.tool_call_id, "operation": "send_email", "args": args})
    else:
        out["text"] = result.output
    return out


# ------------------------------------------------------- the trusted adapter

def http(method: str, path: str, body=None, headers=None, timeout: float = 1.0):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(EMAIL_URL + path, data, {"Content-Type": "application/json", **(headers or {})}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def send_email(payload: dict, key: str) -> tuple[str, str | None]:
    """Returns ("sent", id) or ("unknown", None). Silence and errors never mean "not sent"."""
    if os.environ.get("CRASH_AT") == "send.in_flight":
        # Die after the provider committed the email and before its answer is read.
        def killer():
            while not http("GET", "/ledger")["sends"]:
                time.sleep(0.01)
            os.kill(os.getpid(), signal.SIGKILL)
        http("POST", "/control", {"mode": "commit_then_delay", "delay": 3, "count": 1})
        threading.Thread(target=killer, daemon=True).start()
    try:
        return "sent", http("POST", "/send", payload, {"Idempotency-Key": key})["message_id"]
    except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError, ValueError, KeyError):
        return "unknown", None


def look_up(key: str) -> tuple[str, str | None]:
    """A provider's "not found" is not proof: the first request may still be on its way."""
    try:
        answer = http("GET", f"/sends/{key}")
        if answer["status"] == "sent":
            return "sent", answer["message_id"]
    except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError, ValueError, KeyError):
        pass
    return "unknown", None
