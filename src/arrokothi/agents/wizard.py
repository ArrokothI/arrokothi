"""The wizard: it reads what somebody wants an agent for, and proposes the calls that build it.

It has no tools and changes nothing. One model call fills in a form, and this module turns the form into the calls.
Whatever a model should not decide is not in the form, such as where an email goes, a website, or a limit on money. The
result has the calls, and a person decides which of them are made (docs/architecture/rules/catalog.md#recipes).
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from pydantic_ai.models import Model

from ..errors import Refused
from ..kernel.exchange import Activation
from ..unseen import only_seen
from . import MAX_TEXT, fields
from .calls import NoForm, Patient, fill_in

# Tried with ten made-up businesses in three languages. Small models are sensitive to these words, so try every change.
TASK = """You turn a business owner's short description into a proposal for a chat assistant on their website. The \
owner sees your proposal in a form, corrects it and decides. You do not talk with anybody.

Such an assistant talks with a visitor and collects a few details for the business. Then somebody from the business \
gets back to the visitor. It can do nothing else, except with a tool from the owner's list: it sees no calendar and no \
stock, takes no payment, and cannot book, order or confirm anything.

- Use only what the description says. Never make up anything about the business: no names, prices, times, products or \
promises.
- "about" is what the assistant has to know about this business: what it does, what visitors come for, what the \
assistant may tell them, and what it has to leave to the business. Write it to the assistant, in short sentences. It \
knows nothing else. So keep every fact of the description, such as each price and time, and every rule for the \
assistant, such as what it must not talk about. How it collects details and uses its tools is explained to it \
elsewhere, so leave that out.
- "fields" are the details that the business needs to get back to the visitor: always the visitor's name, a way to \
reach them and what they want, and every detail that the description asks for. Take few, at most seven: every question \
more loses visitors. Name each one as a person would, such as "Number of guests". A field is required if the \
description asks for it, or if the business can do nothing without it. "hint" says to the assistant what belongs in \
the field, such as "a phone number or an email address". It is empty if the name says it already.
- Never make a field for a password, for the number of a bank card or an account, or for the number of a passport or \
an identity card. If the description asks for one, say in "cannot" that it is left out.
- "tools" are the names of the tools that the assistant needs. If the list has one that brings the details to the \
business, take it. Take another one only if the description asks for what it does.
- "cannot" are short sentences to the owner about what the description wants from the assistant and it cannot do, such \
as "It cannot confirm an appointment. You do that." It is empty if there is nothing like that.
- "missing" are short questions to the owner about facts that visitors will ask for and that the description leaves \
out, such as prices. At most four, the most important first. It is empty if nothing is missing.
- Write everything in the language of the description."""


class Wizard:
    contract = "wizard/1"
    repeatable = True

    def __init__(
        self, connect: Callable[[str, str], Model], *, first_pause: float = 1.0, longest_pause: float = 60.0
    ) -> None:
        """As in the agent loop: `connect` gives the model of that name for an Execution."""
        self.connect, self.first_pause, self.longest_pause = connect, first_pause, longest_pause

    async def run(self, activation: Activation) -> dict[str, Any]:
        """The first input is what `factory/wizard.py` wrote: the description, the tools, and what the draft has now."""
        asked, chosen = activation.events[0]["payload"], activation.program["model"]
        model = Patient(self.connect(activation.execution_id, chosen["name"]), self.first_pause, self.longest_pause)
        try:
            form = await fill_in(
                model, TASK, _question(asked), _shape(asked), _checked,
                max_tokens=chosen["max_tokens"], effort=chosen["effort"],
            )  # fmt: skip
        except NoForm as reason:
            step = {"step": "fail", "error": {"reason": str(reason)}}
        else:
            more = {name: form[name] for name in ("cannot", "missing")}
            step = {"step": "complete", "result": {"calls": _calls(asked, form), **more}}
        return {"progress": {}, "next": step}


def _question(asked: dict[str, Any]) -> str:
    tools = "\n".join(f"- {tool['add']['tool']}: {tool['description']}" for tool in asked["tools"])
    return f"The description:\n{asked['text']}" + (f"\n\nThe owner's list of tools:\n{tools}" if tools else "")


def _shape(asked: dict[str, Any]) -> dict[str, Any]:
    text, texts = {"type": "string"}, {"type": "array", "items": {"type": "string"}}
    names = [tool["add"]["tool"] for tool in asked["tools"]]
    field = {
        "name": text, "type": {"type": "string", "enum": list(fields.TYPES)}, "required": {"type": "boolean"},
        "hint": text,
    }  # fmt: skip
    form = {
        "about": text, "fields": {"type": "array", "items": _object(field)},
        **({"tools": {"type": "array", "items": {"type": "string", "enum": names}}} if names else {}),
        "cannot": texts, "missing": texts,
    }  # fmt: skip
    return _object(form)


def _object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object", "properties": properties, "required": list(properties), "additionalProperties": False,
    }  # fmt: skip


def _checked(form: dict[str, Any]) -> dict[str, Any]:
    """Without what is empty, and without what a person would not see before they agree to it. Refused if the draft
    could not have it."""
    form = _tidy(form)
    if not (about := form.get("about")):
        raise Refused("invalid", "it says nothing about the business")
    if len(about) > MAX_TEXT:
        raise Refused("invalid", f'"about" has at most {MAX_TEXT} characters')
    fields.check(form["fields"])
    return form


def _tidy(value: Any) -> Any:
    match value:
        case str():
            return only_seen(value).strip()
        case list():
            return [each for each in map(_tidy, value) if each != ""]
        case dict():
            return {name: each for name, old in value.items() if (each := _tidy(old)) != ""}
    return value


def _calls(asked: dict[str, Any], form: dict[str, Any]) -> list[dict[str, Any]]:
    """The calls that put the form into the draft. Each names what stood there when somebody asked for this."""
    now = asked["now"]
    calls = [
        ("set_instructions", {"text": form["about"], "replaces": now["instructions"]}),
        ("set_fields", {"fields": form["fields"], "replaces": now["fields"]}),
    ]
    for tool in asked["tools"]:
        if tool["add"]["tool"] in form["tools"] and not tool["there"]:
            calls.append(("add_tool", {**tool["add"], "replaces": None}))
    return [
        {"function": f"blueprint.{name}", "arguments": {"blueprint": asked["blueprint"], **arguments}}
        for name, arguments in calls
    ]
