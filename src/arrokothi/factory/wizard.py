"""The recipe that turns a description into an agent, and then into a better one, in rounds
(docs/architecture/rules/catalog.md#recipes).

A round changes nothing by itself. A model reads what the builder says, their answers to the questions of the round
before, and everything that the draft tells its agent by then. What comes of it is a list of calls that change the
draft, and questions for the next round. A round runs as a program in an Execution of its own (`agents/wizard.py`), so
what it costs has a cap and is on the record, and a person can look at it and stop it.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from ..agents.wizard import Wizard
from ..errors import Refused
from ..kernel.consent import ACTS, STAYS
from ..kernel.effects import declare_definition
from ..kernel.requests import create as create_execution
from ..kernel.store import check_key, remember, stored_answer
from ..values import fingerprint
from .blueprints import NOBODY, UNNAMED, Factory

MAX_TEXT, MAX_ANSWERS = 10_000, 20
MAX_TOKENS, EFFORT = 8000, "medium"  # of the whole form, the model's thinking included
SPENDING_CAP_USD = "0.50"  # for all tries of one round


async def from_description(
    work: Factory, request_key: str, blueprint: str, text: str, answers: Sequence[Mapping[str, Any]] = ()
) -> dict[str, Any]:
    """Begin a round of the wizard for this draft, and return its Execution.

    Once that has completed, its result has `calls`: each is a function of the factory with its arguments, ready to be
    called by whoever began the round. Each names what it replaces. For a draft without instructions, `text` describes
    the agent, and the calls make a first version. Otherwise it says what should be different, and may be empty if there
    are answers. The instructions then stay as they are, except for the sentences that the result names as `added` and
    `removed`.

    `say` is what the wizard has to say, `cannot` what the person wants and neither the agent nor the wizard can do, and
    `left` what does not fit into the draft. `ask` are its questions. The next round gets all questions so far as
    `answers`, each as it came, with an `answer` that can be empty. The ones from before the last round are marked as
    `earlier`. `enough` says that the wizard finds the agent good enough to begin with. If it is false and there are no
    questions, then all of them were asked.

    A repeat returns the same round, also if the draft has changed since.
    """
    text = text.strip()
    given = [
        {name: each.get(name, "").strip() for name in ("question", "answer", "about")}
        | {"earlier": each.get("earlier", False)}
        for each in answers
    ]
    if not text and not any(each["answer"] for each in given if not each["earlier"]):
        raise Refused("invalid", "say what the agent should do")
    if len(given) > MAX_ANSWERS or not all(each["question"] for each in given):
        raise Refused("invalid", f"at most {MAX_ANSWERS} answers, each with its question")
    if len(text) + sum(len(each["question"] + each["answer"] + each["about"]) for each in given) > MAX_TEXT:
        raise Refused("invalid", f"this has at most {MAX_TEXT} characters, with all questions and answers")
    asked = {"blueprint": blueprint, "text": text, "answers": given}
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
        "runtime_contract": Wizard.contract,
        "operations": [],
        "model": {"name": model, "max_tokens": MAX_TOKENS, "effort": EFFORT},
        "spending_cap_usd": SPENDING_CAP_USD,
    }
    return f"wizard@{fingerprint(content)[:12]}", content


async def _payload(work: Factory, asked: dict[str, Any]) -> dict[str, Any]:
    """What the program reads: what the person says, and the draft with its tools as they are now."""
    here, workspace = await work.open(asked["blueprint"]), await work.workspace()
    draft, defaults = here["draft"], work.defaults
    there = {use["name"]: use for use in draft["tools"]}

    def offered(tool: dict[str, Any]) -> dict[str, Any]:
        """`use` is how the draft uses this tool now, or how a new one begins if nobody says anything about it."""
        now, touches = there.get(tool["name"]), tool["touches"]
        use: dict[str, Any] = {
            "version": tool["version"], "fixed": {},
            "approver": NOBODY if touches == STAYS else defaults.approver,
            "at_most": defaults.at_most if touches == ACTS else None, "label": defaults.label,
        }  # fmt: skip
        if now is not None:
            use = {name: now.get(name) for name in use}
            use |= {"fixed": use["fixed"] or {}, "approver": use["approver"] or NOBODY}
        return {
            "name": tool["name"], "description": tool["input"].get("description", tool["name"]),
            "where": tool["where"], "approvers": workspace["approvers"], "now": now, "use": use,
        }  # fmt: skip

    return {
        **asked,
        "unnamed": here["name"] == UNNAMED,
        "now": {"name": here["name"], **{part: draft[part] for part in ("instructions", "opening", "fields")}},
        "tools": [offered(tool) for tool in {tool["name"]: tool for tool in workspace["tools"]}.values()],
    }  # of several versions of a tool, the last one
