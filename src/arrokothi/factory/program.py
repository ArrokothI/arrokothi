"""What a draft becomes: the file of a version, which the execution layer runs.

The builder writes what the agent is for and what it has to know. What every agent has to hear besides is added here,
when the file is made: how to collect details, when to use a tool, and what it cannot do. So the file stands for itself,
and a change here changes no published agent.
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from typing import Any

MAX_TOKENS = 4096  # of one answer, the model's thinking included
EFFORTS = ("low", "medium", "high")
# At "low", Flash-Lite promised a call back in 3 of 12 conversations without writing the email. At "medium" it wrote
# the email in 20 of 20 (2026-12-25). For Haiku, "medium" is the provider's own choice. We have not tried it.
_EFFORT = {"gemini-3.5-flash-lite": "medium", "claude-haiku-5-5": "medium"}


def model(name: str, max_tokens: int | None = None, effort: str | None = None) -> dict[str, Any]:
    """A model with its settings. What nobody chose is filled in here, and stored."""
    return {"name": name, "max_tokens": max_tokens or MAX_TOKENS, "effort": effort or _EFFORT.get(name, "low")}


def content(draft: Mapping[str, Any]) -> dict[str, Any]:
    """The file. It names everything that a conversation needs, and holds no key."""
    return {
        "runtime_contract": "agent/1",
        "instructions": instructions(draft),
        "opening": draft["opening"],
        "model": draft["model"],
        "fields": draft["fields"],
        "operations": [{name: tool[name] for name in tool if name != "touches"} for tool in draft["tools"]],
        "spending_cap_usd": draft["spending_cap_usd"],
    }


def text_of(question: str | Mapping[str, Any]) -> str:
    """The words of a question that a visitor can choose, whether an answer is prepared for it or not."""
    return question if isinstance(question, str) else question["question"]


def _told(fields: Sequence[Mapping[str, Any]], required: bool) -> str:
    wanted = [field for field in fields if field["required"] is required]
    return "; ".join(field["name"] + (f" ({field['hint']})" if field.get("hint") else "") for field in wanted)


def _prepared(answer: Mapping[str, Any]) -> str:
    question, words = [json.dumps(answer[name], ensure_ascii=False) for name in ("question", "answer")]
    return f"- {question} Answer{' word for word' if answer.get('exact') else ''}: {words}"


def instructions(draft: Mapping[str, Any]) -> str:
    """What the model is told. Small models are sensitive to these words, so try every change with a real one.

    Our words are for an agent that takes requests. A builder can want more, such as an interview, or a list that the
    visitor checks first. So the builder's words come after ours, and say that they go first. When they stood above, a
    small model followed ours.
    Only a tool that acts outside can pass something on. The others speak for themselves, in their own descriptions.
    """
    tools = " or ".join(tool["name"] for tool in draft["tools"] if "touches" not in tool)
    needed, extra = _told(draft["fields"], True), _told(draft["fields"], False)
    parts = ["You are the assistant on a company's website. You talk with a visitor."]
    if needed:
        collect = (
            "Your job is also to find out what the visitor needs, and to pass it on to the company, so that somebody "
            f"gets back to them. For that you need: {needed}. Some visitors only want to know something. Answer them, "
            "offer that somebody gets back to them, and do not ask for their details yet. Once a visitor wants "
            "something from the company, ask for what is missing, in one short question. Do not ask for more: whoever "
            "gets back to them will."
        )
        if tools:
            collect += (
                f" As soon as you have all of these, call {tools} with them, before you answer. Without that the "
                "company does not know about the visitor, and nobody gets back to them."
            )
        parts.append(collect)
    if extra and tools:
        parts.append(f"If the visitor mentions one of these, pass it on too. Do not ask for them: {extra}.")
    theirs = "What the company tells you"
    if len(parts) > 1:
        theirs += " goes before everything above, also where it wants you to ask more"
        theirs += f", or to do something before you call {tools}" if tools else ""
    parts.append(f"{theirs}:\n{draft['instructions']}")
    if answers := [question for question in draft["opening"]["questions"] if not isinstance(question, str)]:
        parts.append(
            "The company has prepared answers. When the visitor asks one of these questions, in whatever words, give "
            'its answer. Where it does not say "word for word", make it fit the conversation, but add no fact and '
            "leave none out.\n" + "\n".join(map(_prepared, answers))
        )
    if greeting := draft["opening"]["greeting"]:
        said = json.dumps(greeting, ensure_ascii=False)
        parts.append(f"The chat has already greeted the visitor with {said}. Do not greet them again.")
    if needed and tools:
        # It stands above already. But told only once, a small model called the tool as soon as it could.
        parts.append(
            f"If the company wants something done before you call {tools}, do that first, and wait for the visitor's "
            "answer."
        )
    parts.append(
        "You know nothing about the company beyond what stands above. If the visitor asks for anything else about it, "
        f"say so{', and offer that somebody gets back to them' if needed else ''}. "
        f"{'Except with your tools, you' if tools else 'You'} cannot book, order or confirm anything. Only the company "
        "can."
    )
    parts.append(
        "If the company does not tell you how to write, write in the visitor's language, in one to three short "
        "sentences, without headings or lists."
    )
    return "\n\n".join(parts)
