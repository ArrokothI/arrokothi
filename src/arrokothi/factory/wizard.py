"""The recipe that turns a description into a first version of an agent (docs/architecture/rules/catalog.md#recipes).

A model proposes, and changes nothing. It runs as a program in an Execution of its own (`agents/wizard.py`), so what it
costs has a cap and is on the record, and a person can look at it and stop it.
"""

from __future__ import annotations

from typing import Any

from ..errors import Refused
from ..kernel.consent import ACTS
from ..kernel.effects import declare_definition
from ..kernel.requests import create as create_execution
from ..kernel.store import check_key, remember, stored_answer
from ..values import fingerprint
from .blueprints import Factory

MAX_TEXT = 10_000
MAX_TOKENS, EFFORT = 8000, "medium"  # of the whole proposal, the model's thinking included
SPENDING_CAP_USD = "0.50"  # for all tries of one run


async def from_description(work: Factory, request_key: str, blueprint: str, text: str) -> dict[str, Any]:
    """Begin a run of the wizard for this draft, and return its Execution.

    Once that has completed, its result has `calls`: each is a function of the factory with its arguments, ready to be
    called by whoever agrees. `cannot` says what the agent will not do although the description asks for it, and
    `missing` asks for facts that visitors will want to know. A repeat returns the same run, also if the draft has
    changed since.
    """
    if not (text := text.strip()):
        raise Refused("invalid", "describe what the agent should do")
    if len(text) > MAX_TEXT:
        raise Refused("invalid", f"a description has at most {MAX_TEXT} characters")
    asked, target = {"blueprint": blueprint, "text": text}, f"wizard:{work.scope}"
    check_key(request_key)
    async with work.db.transaction():
        await work.find(blueprint, lock=True)  # so an equal request that comes at the same time waits here
        if (answer := await stored_answer(work.db, work.caller, target, request_key, asked)) is not None:
            return answer
        name, content = _definition(work.defaults.model)
        await declare_definition(work.db, name, content)
        answer = await create_execution(
            work.db, work.policy, work.caller, key=request_key, scope=work.scope, definition=name,
            payload=await _payload(work, blueprint, text),
        )  # fmt: skip
        await remember(work.db, work.caller, target, request_key, asked, answer)
        return answer


def _definition(model: str) -> tuple[str, dict[str, Any]]:
    """The wizard itself, as the execution layer runs it. It may use no tool."""
    content = {
        "runtime_contract": "wizard/1",
        "operations": [],
        "model": {"name": model, "max_tokens": MAX_TOKENS, "effort": EFFORT},
        "spending_cap_usd": SPENDING_CAP_USD,
    }
    return f"wizard@{fingerprint(content)[:12]}", content


async def _payload(work: Factory, blueprint: str, text: str) -> dict[str, Any]:
    """What the program reads. How a tool is used comes from the defaults here, and not from the model."""
    draft, defaults = (await work.open(blueprint))["draft"], work.defaults
    there = {use["name"] for use in draft["tools"]}
    tools = {tool["name"]: tool for tool in (await work.workspace())["tools"]}  # of several versions, the last one
    return {
        "text": text,
        "blueprint": blueprint,
        "now": {"instructions": draft["instructions"], "fields": draft["fields"]},
        "tools": [
            {
                "description": tool["input"].get("description", name),
                "there": name in there,
                "add": {"tool": name, "version": tool["version"], "label": defaults.label}
                | ({"at_most": defaults.at_most} if tool["touches"] == ACTS else {}),
            }
            for name, tool in tools.items()
        ],
    }
