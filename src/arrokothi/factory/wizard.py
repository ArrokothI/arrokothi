"""The recipe that turns a description into an agent, and then into a better one, in as many rounds as the builder likes
(docs/architecture/rules/catalog.md#recipes).

A model proposes, and changes nothing. In each round it reads what the builder says, their answers to the questions of
the round before, and everything that the draft tells its agent by then. A round runs as a program in an Execution of
its own (`agents/wizard.py`), so what it costs has a cap and is on the record, and a person can look at it and stop it.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from ..errors import Refused
from ..kernel.consent import ACTS, STAYS
from ..kernel.effects import declare_definition
from ..kernel.requests import create as create_execution
from ..kernel.store import check_key, remember, stored_answer
from ..values import fingerprint
from .blueprints import Factory

MAX_TEXT, MAX_ANSWERS = 10_000, 20
MAX_TOKENS, EFFORT = 8000, "medium"  # of the whole proposal, the model's thinking included
SPENDING_CAP_USD = "0.50"  # for all tries of one run


async def from_description(
    work: Factory, request_key: str, blueprint: str, text: str, answers: Sequence[Mapping[str, str]] = ()
) -> dict[str, Any]:
    """Begin a run of the wizard for this draft, and return its Execution.

    Once that has completed, its result has `calls`: each is a function of the factory with its arguments, ready to be
    called by whoever agrees. `by_hand` says what these do not bring, and only the builder can change, such as a detail
    to take out, or a prepared answer that no longer fits. `cannot` says what the agent will not do although the
    description asks for it, and `missing` asks for facts that visitors will want to know. The `answers` to these belong
    to the next run. An empty one only says that the question was asked.

    For a draft without instructions, `text` describes the agent. Otherwise it says what should be different, and may be
    empty if there are answers. The instructions then stay as they are, except for the sentences that the result names
    as `added` and `removed`. Details and tools of the draft stay in any case: a run only proposes more of them.

    A repeat returns the same run, also if the draft has changed since.
    """
    text = text.strip()
    given = [{name: each.get(name, "").strip() for name in ("question", "answer")} for each in answers]
    if not text and not any(each["answer"] for each in given):
        raise Refused("invalid", "say what the agent should do")
    if len(given) > MAX_ANSWERS or not all(each["question"] for each in given):
        raise Refused("invalid", f"at most {MAX_ANSWERS} answers, each with its question")
    if len(text) + sum(len(words) for each in given for words in each.values()) > MAX_TEXT:
        raise Refused("invalid", f"a description has at most {MAX_TEXT} characters, with all questions and answers")
    asked: dict[str, Any] = {"blueprint": blueprint, "text": text} | ({"answers": given} if given else {})
    target = f"wizard:{work.scope}"
    check_key(request_key)
    async with work.db.transaction():
        await work.find(blueprint, lock=True)  # so an equal request that comes at the same time waits here
        if (answer := await stored_answer(work.db, work.caller, target, request_key, asked)) is not None:
            return answer
        name, content = _definition(work.defaults.model)
        await declare_definition(work.db, name, content)
        answer = await create_execution(
            work.db, work.policy, work.caller, key=request_key, scope=work.scope, definition=name,
            payload=await _payload(work, asked),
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


async def _payload(work: Factory, asked: dict[str, Any]) -> dict[str, Any]:
    """What the program reads. How a tool is used comes from the defaults here, and not from the model."""
    draft, defaults = (await work.open(asked["blueprint"]))["draft"], work.defaults
    if not asked["text"] and not draft["instructions"]:
        raise Refused("invalid", "describe the agent first")
    there, workspace = {use["name"]: use for use in draft["tools"]}, await work.workspace()
    tools = {tool["name"]: tool for tool in workspace["tools"]}  # of several versions, the last one

    def asks(tool: dict[str, Any]) -> list[str]:
        """Whose yes each use needs. For a tool that the draft does not have: who can be chosen for that."""
        if (use := there.get(tool["name"])) is not None:
            return [use["approver"]] if use.get("approver") else []
        return [] if tool["touches"] == STAYS else workspace["approvers"]

    return {
        **asked,
        "now": {name: draft[name] for name in ("instructions", "opening", "fields")},
        "tools": [
            {
                "description": tool["input"].get("description", name),
                "there": name in there,
                "asks": asks(tool),
                "add": {"tool": name, "version": tool["version"], "label": defaults.label}
                | ({"at_most": defaults.at_most} if tool["touches"] == ACTS else {}),
            }
            for name, tool in tools.items()
        ],
    }
