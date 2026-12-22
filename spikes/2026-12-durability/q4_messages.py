"""What can an agent do with a message that arrives while it is waiting or working?

    python q4_messages.py        # needs no database; every step is saved as text and loaded again

Part 1: an email waits for approval. Part 2: the agent is in the middle of its work.
"""
from __future__ import annotations

import asyncio, os

os.environ.update(PYDANTIC_AI_NO_BANNER="1", PYDANTIC_AI_NO_VERSION_CHECK="1")

from pydantic_ai import Agent
from pydantic_ai.messages import (ModelMessagesTypeAdapter, ModelRequest, ModelResponse, TextPart, ToolCallPart,
                                  ToolReturnPart, UserPromptPart)
from pydantic_ai.models.function import FunctionModel
from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults, ToolDefinition
from pydantic_ai.toolsets import ExternalToolset

ok = []


def check(name, passed, seen):
    ok.append(passed)
    print(f"{'ok  ' if passed else 'FAIL'} {name}: {seen}")


def load(text):
    return ModelMessagesTypeAdapter.validate_json(text) if text else None


def save(messages) -> str:
    return ModelMessagesTypeAdapter.dump_json(messages).decode()


# ------------------------------------------- 1. an email waits for approval

def lead_model(messages, info):
    said = " ".join(str(p.content) for p in messages[-1].parts if isinstance(p, UserPromptPart))
    if "number is" in said:      # a correction: take the old email back and propose a new one, in one reply
        return ModelResponse(parts=[ToolCallPart("withdraw", {"action": "call-1"}, tool_call_id="call-2"),
                                    ToolCallPart("send_email", {"body": "Zoë, 555-0199"}, tool_call_id="call-3")])
    if "thanks" in said:
        return ModelResponse(parts=[TextPart("You're welcome!")])
    if "was sent" in said:
        return ModelResponse(parts=[TextPart("They have your details.")])
    return ModelResponse(parts=[ToolCallPart("send_email", {"body": "Zoë, 555-0100"}, tool_call_id="call-1")])


def tool(name, arg):
    return ToolDefinition(name=name, parameters_json_schema={
        "type": "object", "properties": {arg: {"type": "string"}}, "required": [arg], "additionalProperties": False})


async def while_waiting():
    agent = Agent(FunctionModel(lead_model), output_type=[str, DeferredToolRequests],
                  toolsets=[ExternalToolset([tool("send_email", "body"), tool("withdraw", "action")])])

    async def step(history, prompt, results=None):
        r = await agent.run(prompt, message_history=load(history),
                            deferred_tool_results=DeferredToolResults(calls=results) if results else None)
        out = [c.tool_name for c in r.output.calls] if isinstance(r.output, DeferredToolRequests) else r.output
        return save(r.all_messages()), out

    not_yet = {"call-1": "Not sent. It waits for a person's yes."}
    asked, out = await step(None, "I am Zoë, call 555-0100")
    check("the agent proposes an email", out == ["send_email"], out)
    _, out = await step(asked, "wait, my number is 555-0199", not_yet)
    check("a correction", out == ["withdraw", "send_email"], out)
    chatted, out = await step(asked, "thanks!", not_yet)
    check("a message that corrects nothing", out == "You're welcome!", out)
    _, out = await step(chatted, "wait, my number is 555-0199")
    check("a correction after that", out == ["withdraw", "send_email"], out)
    _, out = await step(chatted, "[system] The email was sent.")
    check("the result arrives after that", out == "They have your details.", out)


# ------------------------------------------- 2. the agent is working

async def while_working(interrupt: bool):
    """Three searches, then an answer. A message arrives during the second model call."""
    searches, calls, mailbox, thinking = [], [], [], asyncio.Event()

    async def model(messages, info):
        calls.append([type(p).__name__ for p in messages[-1].parts])
        if len(calls) == 2:
            mailbox.append("only look at 2026"); thinking.set()
            await asyncio.sleep(0.2)
        said = " ".join(str(p.content) for m in messages if isinstance(m, ModelRequest) for p in m.parts if isinstance(p, UserPromptPart))
        if "2026" in said:
            return ModelResponse(parts=[TextPart(f"Only 2026, using {len(searches)} earlier searches.")])
        if len(searches) == 3:
            return ModelResponse(parts=[TextPart("All years.")])
        return ModelResponse(parts=[ToolCallPart("search", {"q": f"part {len(searches) + 1}"}, tool_call_id=f"s{len(calls)}")])

    agent = Agent(FunctionModel(model))

    @agent.tool_plain
    def search(q: str) -> str:
        searches.append(q)
        return f"results for {q}"

    # One Activation. It looks into the mailbox between model calls and ends early if there is something.
    saved = None
    async with agent.iter("compare the sales") as run:
        node = run.next_node
        while not Agent.is_end_node(node):
            if Agent.is_model_request_node(node):
                saved = save([*run.all_messages(), node.request])     # everything up to this model call
                if mailbox:
                    break
                if interrupt:      # drop the model call that is under way as soon as a message arrives
                    going, message = asyncio.ensure_future(run.next(node)), asyncio.ensure_future(thinking.wait())
                    await asyncio.wait({going, message}, return_when=asyncio.FIRST_COMPLETED)
                    message.cancel()
                    if not going.done():
                        going.cancel()
                        await asyncio.gather(going, return_exceptions=True)
                        break
                    node = going.result()
                    continue
            node = await run.next(node)
    before = list(searches)

    # The next Activation, from the saved conversation, with the message as its new input.
    r = await agent.run(mailbox.pop(), message_history=load(saved))
    want = 1 if interrupt else 2
    check("stop at once" if interrupt else "stop after the current step",
          before == searches and len(before) == want and r.output == f"Only 2026, using {want} earlier searches.",
          f"{r.output} Model calls: {len(calls)}. No search ran twice")


async def main():
    await while_waiting()
    for interrupt in (False, True):
        try:
            await while_working(interrupt)
        except Exception as e:
            check("stop at once" if interrupt else "stop after the current step", False, f"{type(e).__name__}: {e}")
    raise SystemExit(0 if all(ok) else 1)


if __name__ == "__main__":
    asyncio.run(main())
