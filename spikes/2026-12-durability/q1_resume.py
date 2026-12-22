"""Question 1: does a paused Pydantic AI run survive a real process kill?

Each part that pauses runs in its own process, commits to Postgres, and dies by
SIGKILL. The part that resumes is a new process that has only the database.

    python q1_resume.py            # runs every check
"""
from __future__ import annotations

import asyncio, json, os, signal, subprocess, sys

os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")   # it contacts the network by default
import asyncpg
from pydantic_ai import Agent, RunContext
from pydantic_ai.messages import (
    ModelMessagesTypeAdapter, ModelRequest, ModelResponse, TextPart, ThinkingPart, ToolCallPart, ToolReturnPart,
)
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults, ToolDefinition
from pydantic_ai.toolsets import ExternalToolset

DSN = os.environ.get("SPIKE_DSN", "postgresql://postgres:spike@127.0.0.1:54329/postgres")

SEND_EMAIL = ToolDefinition(
    name="send_email", description="Send the lead to the business",
    parameters_json_schema={"type": "object", "properties": {"subject": {"type": "string"}, "body": {"type": "string"}},
                            "required": ["subject", "body"], "additionalProperties": False})
CHARGE = ToolDefinition(name="charge_card", description="Charge", parameters_json_schema={
    "type": "object", "properties": {"cents": {"type": "integer"}}, "required": ["cents"]})

seen: list[list] = []          # what the model was shown, call by call
local_runs: list[str] = []     # how often the local tool really ran


def script(kind: str):
    def model(messages, info: AgentInfo) -> ModelResponse:
        seen.append(list(messages))
        returned = {p.tool_call_id for m in messages if isinstance(m, ModelRequest) for p in m.parts
                    if isinstance(p, ToolReturnPart)}
        if returned:
            return ModelResponse(parts=[TextPart("Your request was sent.")])
        email = ToolCallPart("send_email", {"subject": "New lead", "body": "Zoë, 555-0100", }, tool_call_id="call-1")
        parts = {
            "one": [ThinkingPart("Ask first.", signature="sig-abc", provider_name="fake"), TextPart("Let me send this."), email],
            "mixed": [ToolCallPart("look_up", {"q": "hours"}, tool_call_id="local-1"), email],
            "two": [email, ToolCallPart("charge_card", {"cents": 100}, tool_call_id="call-2")],
        }[kind]
        return ModelResponse(parts=parts, provider_details={"id": "resp-1"})
    return FunctionModel(model)


def agent(kind: str) -> Agent:
    a = Agent(script(kind), output_type=[str, DeferredToolRequests], instructions="Collect a lead.",
              toolsets=[ExternalToolset([SEND_EMAIL, CHARGE])])

    @a.tool
    def look_up(ctx: RunContext, q: str) -> str:
        local_runs.append(q)
        return "9 to 5"
    return a


async def save(kind: str, column: str) -> None:
    result = await agent(kind).run("I am Zoë, call me on 555-0100")
    assert isinstance(result.output, DeferredToolRequests), result.output
    data = result.all_messages_json()
    db = await asyncpg.connect(DSN)
    async with db.transaction():
        await db.execute("insert into q1 values ($1,$2,$3,$4) on conflict (name) do update set "
                         "as_text=excluded.as_text, as_jsonb=excluded.as_jsonb, local_runs=excluded.local_runs",
                         column, data.decode(), data.decode(), len(local_runs))
    os.kill(os.getpid(), signal.SIGKILL)


async def load(name: str, column: str = "as_text"):
    db = await asyncpg.connect(DSN)
    raw = await db.fetchval(f"select {column}::text from q1 where name=$1", name)
    await db.close()
    return raw, ModelMessagesTypeAdapter.validate_json(raw)


def report(name: str, ok: bool, detail: str) -> bool:
    print(f"{'PASS' if ok else 'NOTE'}  {name}: {detail}")
    return ok


def paused(kind: str, name: str) -> int:
    return subprocess.run([sys.executable, __file__, "save", kind, name]).returncode


async def main() -> None:
    db = await asyncpg.connect(DSN)
    await db.execute("drop table if exists q1; create table q1 (name text primary key, as_text text, as_jsonb jsonb, local_runs int)")
    await db.close()
    results = {"message_id": "m-1"}

    for kind in ("one", "mixed", "two"):
        assert paused(kind, kind) == -signal.SIGKILL

    # a. The same conversation, with and without the kill
    raw, history = await load("one")
    report("history round trip", ModelMessagesTypeAdapter.dump_json(history).decode() == raw, "load then dump gives the same bytes")
    seen.clear()
    out = await agent("one").run(message_history=history, deferred_tool_results=DeferredToolResults(calls={"call-1": results}))
    after_kill = [m for m in seen[-1]]
    first = await agent("one").run("I am Zoë, call me on 555-0100")
    seen.clear()
    same = await agent("one").run(message_history=first.all_messages(), deferred_tool_results=DeferredToolResults(calls={"call-1": results}))
    strip = lambda ms: json.loads(json.dumps(ModelMessagesTypeAdapter.dump_python(ms, mode="json")), object_hook=lambda d: {
        k: v for k, v in d.items() if k not in ("timestamp", "request_timestamp", "duration", "run_id", "conversation_id")})
    report("resume after kill", strip(after_kill) == strip(seen[-1]) and out.output == same.output,
           "the model is shown the same messages as in a run that was never killed (times and run IDs aside)")
    report("model calls on resume", len(seen) == 1, f"{len(seen)} model call, the paused call is not asked again")

    # b. jsonb
    raw_b, history_b = await load("one", "as_jsonb")
    report("jsonb keeps the meaning", history_b == history, "messages are equal")
    report("jsonb keeps the bytes", ModelMessagesTypeAdapter.dump_json(history_b).decode() == raw, "it does not: jsonb reorders keys, so store the conversation as text")

    # c. A local tool in the same reply as the paused one
    _, history = await load("mixed")
    db = await asyncpg.connect(DSN); before = await db.fetchval("select local_runs from q1 where name='mixed'"); await db.close()
    local_runs.clear()
    await agent("mixed").run(message_history=history, deferred_tool_results=DeferredToolResults(calls={"call-1": results}))
    report("local tool beside a paused one", (before, len(local_runs)) == (1, 0), f"ran {before} time before the pause, {len(local_runs)} on resume")

    # d. Two paused calls, one result
    _, history = await load("two")
    try:
        seen.clear()
        r = await agent("two").run(message_history=history, deferred_tool_results=DeferredToolResults(calls={"call-1": results}))
        report("two paused calls, one result", False, f"no error; output {type(r.output).__name__}, model calls {len(seen)}")
    except Exception as e:
        report("two paused calls, one result", True, f"refused: {type(e).__name__}: {str(e)[:150]}")

    # e. A result under an unknown ID
    _, history = await load("one")
    try:
        r = await agent("one").run(message_history=history, deferred_tool_results=DeferredToolResults(calls={"wrong": results}))
        report("result under a wrong ID", False, f"no error; output {r.output!r}")
    except Exception as e:
        report("result under a wrong ID", True, f"refused: {type(e).__name__}: {str(e)[:150]}")

    # f. New user input while the call is still open
    for label, kw in (("input without the result", {}), ("input together with the result", {"deferred_tool_results": DeferredToolResults(calls={"call-1": results})})):
        try:
            seen.clear()
            r = await agent("one").run("Wait, my number is 555-0199", message_history=history, **kw)
            last = [type(p).__name__ + (":" + str(p.content)[:60] if hasattr(p, "content") else "") for p in seen[0][-1].parts]
            report(label, bool(kw), f"accepted; the model is shown {last}")
        except Exception as e:
            report(label, not kw, f"refused: {type(e).__name__}: {str(e)[:170]}")


if __name__ == "__main__":
    asyncio.run(save(*sys.argv[2:4]) if sys.argv[1:2] == ["save"] else main())
