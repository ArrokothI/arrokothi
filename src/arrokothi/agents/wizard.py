"""The wizard: it reads what somebody wants an agent for, and proposes the calls that build it or change it.

It has no tools and changes nothing. One model call fills in a form, and this module turns the form into the calls.
Whatever a model should not decide is not in the form, such as where an email goes, a website, or a limit on money. The
result has the calls, and a person decides which of them are made (docs/architecture/rules/catalog.md#recipes).

For a draft without instructions, the model writes a first version. If there are some, a person may have written a part
of them. So the model only says which sentences to change and what to add, and this module does it. No other word of
them changes, and the result names what is new and what is gone. Details and tools that the draft has always stay.

The model reads everything that the draft tells its agent, also what it cannot change, because one fact can stand in
several places (rule 13 of the catalog). What only a person can change there is in the result as `by_hand`.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from typing import Any

from pydantic_ai.models import Model

from ..errors import Refused
from ..kernel.consent import VISITOR
from ..kernel.exchange import Activation
from ..unseen import only_seen
from . import MAX_TEXT, fields
from .calls import NoForm, Patient, fill_in

_ASSISTANT = """Such an assistant talks with a visitor and collects a few details for the business. Then somebody from \
the business gets back to the visitor. It can do nothing else, except with a tool from the owner's list: it sees no \
calendar and no stock, takes no payment, and cannot book, order or confirm anything."""
_INVENT_NOTHING = """Never make up anything about the business: no names, prices, times, products or promises."""
_SECRETS = """- Never make a field for a password, for the number of a bank card or an account, or for the number of a \
passport or an identity card. If the owner asks for one, say in "cannot" that it is left out."""
_BY_HAND = """- "by_hand" is for the parts of the form that only the owner can change: the greeting, the questions to \
click with their prepared answers, the details that the assistant collects already, and the settings of a tool, such \
as where an email goes and who has to say yes. A part belongs here only if the owner speaks of this very part, or if \
what stands in it is wrong now. "part" is its name, and "say" tells the owner in a short sentence what to do with it, \
such as "Take it out." or "It still says Monday. Write Tuesday." Then do not tell the assistant the same. The list is \
empty if there is nothing like that."""

# Tried with eleven made-up businesses in three languages. Small models are sensitive to these words, so try every
# change with one.
TASK = f"""You turn a business owner's short description into a proposal for a chat assistant on their website. The \
owner sees your proposal in a form, corrects it and decides. You do not talk with anybody.

{_ASSISTANT}

- Use only what the description says. {_INVENT_NOTHING}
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
{_SECRETS}
- "tools" are the names of the tools that the assistant needs. If the list has one that brings the details to the \
business, take it. Take another one only if the description asks for what it does.
{_BY_HAND}
- "cannot" are short sentences to the owner about what the description wants from the assistant and it cannot do, such \
as "It cannot confirm an appointment. You do that." It is empty if there is nothing like that.
- "missing" are short questions to the owner about facts that visitors will ask for and that nothing here says, such \
as prices. At most four, the most important first. It is empty if nothing is missing.
- "language" is the language of the description. Write everything else in it."""

# The same for a draft that has instructions.
AGAIN = f"""You improve the instructions of a chat assistant on a business owner's website. The owner tells you what \
should be different, and you propose the changes. The owner sees them in a form, corrects them and decides. You do not \
talk with anybody.

{_ASSISTANT}

- Change only what the owner asks for now. Use only what they say. {_INVENT_NOTHING}
- "change" are the numbered sentences that are wrong now, because the owner says something else. "number" is the \
number of the sentence, and "to" is the whole sentence as it should be, with everything in it that is still right. \
"to" is empty if nothing in it is right any more. Every other sentence stays. The list is empty if no sentence is wrong.
- "add" are the sentences that the instructions need besides: every other fact and every other rule that the owner \
names now, and that the numbered sentences do not say yet. Write them to the assistant, short and complete. How it \
collects details and uses its tools is explained to it elsewhere, so leave that out. It is empty if there is nothing \
to add.
- "fields" are the details that the assistant should collect besides those that it collects now. Take one only if the \
owner asks for it now. Name it as a person would, such as "Number of guests". "hint" says to the assistant what \
belongs in the field, and is empty if the name says it already. The list is empty if the owner asks for nothing more.
{_SECRETS}
- "tools" are the names of the tools that the assistant does not have yet, and that the owner asks for now.
{_BY_HAND}
- "cannot" are short sentences to the owner about what they want now from the assistant and it cannot do, such as "It \
cannot confirm an appointment. You do that." It is empty if there is nothing like that.
- "missing" are short questions to the owner about facts that visitors will ask for and that nothing here says, such \
as prices. At most four, the most important first. Never ask again what the owner was asked already. It is empty if \
nothing is missing.
- "language" is the language of the numbered sentences. Write everything else in it."""

# Where a sentence ends, with the space after it, which can also indent the next line. Chinese and Japanese have none.
# After a number, a dot can also mean "third" or begin an item, so there the text goes on.
_END = re.compile(r"(?:(?<=\D\.)|(?<=[!?]))\s+|(?<=[。！？])[」』”’）]*\s*|\n\s*")


class Wizard:
    contract = "wizard/1"
    repeatable = True

    def __init__(
        self, connect: Callable[[str, str], Model], *, first_pause: float = 1.0, longest_pause: float = 60.0
    ) -> None:
        """As in the agent loop: `connect` gives the model of that name for an Execution."""
        self.connect, self.first_pause, self.longest_pause = connect, first_pause, longest_pause

    async def run(self, activation: Activation) -> dict[str, Any]:
        """The first input is what `factory/wizard.py` wrote: what the person says, the tools, and the draft."""
        asked, chosen = activation.events[0]["payload"], activation.program["model"]
        model = Patient(self.connect(activation.execution_id, chosen["name"]), self.first_pause, self.longest_pause)
        task, proposal = (AGAIN, _improved) if asked["now"]["instructions"] else (TASK, _first)
        try:
            result = await fill_in(
                model, task, _question(asked), _shape(asked), lambda form: proposal(asked, _tidy(form)),
                max_tokens=chosen["max_tokens"], effort=chosen["effort"],
            )  # fmt: skip
        except NoForm as reason:
            step = {"step": "fail", "error": {"reason": str(reason)}}
        else:
            step = {"step": "complete", "result": result}
        return {"progress": {}, "next": step}


# ------------------------------------------------------------------- what the model reads


def _question(asked: dict[str, Any]) -> str:
    now, answers = asked["now"], asked.get("answers", [])
    said = [f"- {each['question']}\n  {each['answer']}" for each in answers if each["answer"]]
    collects = [f"- detail {number}: {_collected(field)}" for number, field in enumerate(now["fields"], 1)]
    sentences = [f"{number}. {each.strip()}" for number, each in enumerate(_sentences(now["instructions"]), 1)]
    parts = [
        ("The owner says:" if sentences else "The description:", [asked["text"]] if asked["text"] else []),
        ("The owner was asked this, and answers:", said),
        ("The owner was asked this already:", [f"- {each['question']}" for each in answers if not each["answer"]]),
        ("What the assistant is told now:", sentences),
        ("How the chat begins now:", _beginning(now["opening"]) if "opening" in now else []),  # an older run has none
        ("What the assistant collects now:", collects or ["- nothing"] if sentences else []),
        ('The assistant collects this already, so leave it out of "fields":', [] if sentences else collects),
        ("The owner's list of tools:", [_offered(tool) for tool in asked["tools"]]),
    ]
    return "\n\n".join("\n".join([words, *lines]) for words, lines in parts if lines)


def _collected(field: dict[str, Any]) -> str:
    hint = f": {field['hint']}" if field.get("hint") else ""
    return f"{field['name']} ({'required' if field['required'] else 'not required'}){hint}"


def _beginning(opening: dict[str, Any]) -> list[str]:
    """What the visitor sees before they write, and what is prepared for the questions that they can click."""
    lines = [f"- greeting: {_quoted(opening['greeting'])}"] if opening["greeting"] else []
    for number, each in enumerate(opening["questions"], 1):
        if isinstance(each, str):
            lines.append(f"- question {number}: {_quoted(each)}")
            continue
        exact = ", word for word" if each.get("exact") else ""
        lines.append(f"- question {number}: {_quoted(each['question'])}")
        lines.append(f"  Its prepared answer{exact}: {_quoted(each['answer'])}")
    return lines


def _parts(asked: dict[str, Any]) -> dict[str, str]:
    """The parts of the form that a proposal never changes. A closed list, or a small model names one that is not there.
    The model reads the short names, and a person the long ones."""
    now, parts = asked["now"], {"greeting": "The greeting"}
    for number, each in enumerate(now.get("opening", {}).get("questions", []), 1):
        parts[f"question {number}"] = f'The question "{each if isinstance(each, str) else each["question"]}"'
    for number, field in enumerate(now["fields"], 1):
        parts[f"detail {number}"] = f'The detail "{field["name"]}"'
    return parts | {f"tool {name}": f"The tool {name}" for name in (tool["add"]["tool"] for tool in asked["tools"])}


def _quoted(text: str) -> str:
    return json.dumps(text, ensure_ascii=False)


def _offered(tool: dict[str, Any]) -> str:
    """A tool, and how it is used. Without that, a model believes that the visitor can never see an email first."""
    line = f"- {tool['add']['tool']}: {tool['description']}"
    if tool["there"]:
        line += " The assistant has it already."
    asks = tool.get("asks", [])  # which a run that an older version began does not have
    who = {"the visitor" if each == VISITOR else "somebody from the business" for each in asks}
    if who:
        line += (
            f" Before each use, {' or '.join(sorted(who))} sees exactly what the assistant wants to do, and has to say "
            f"yes.{' The owner chooses who.' if len(who) > 1 else ''}"
        )
    return line


def _sentences(text: str) -> list[str]:
    """The text in pieces, each with the space after it. Together, they are the text. After an "e.g." it goes on."""
    ends = [end.end() for end in _END.finditer(text) if "\n" in end[0] or not text[end.end() :][:1].islower()]
    return [text[start:end] for start, end in zip([0, *ends], [*ends, len(text)], strict=True) if start < end]


def _shape(asked: dict[str, Any]) -> dict[str, Any]:
    text, texts = {"type": "string"}, {"type": "array", "items": {"type": "string"}}
    names = [tool["add"]["tool"] for tool in asked["tools"] if not tool["there"]]
    field = {
        "name": text, "type": {"type": "string", "enum": list(fields.TYPES)}, "required": {"type": "boolean"},
        "hint": text,
    }  # fmt: skip
    changes = {"type": "array", "items": _object({"number": {"type": "integer"}, "to": text})}
    form = {
        "language": text,  # first, and only for the model: before, it once answered an English description in German
        **({"change": changes, "add": texts} if asked["now"]["instructions"] else {"about": text}),
        "fields": {"type": "array", "items": _object(field)},
        **({"tools": {"type": "array", "items": {"type": "string", "enum": names}}} if names else {}),
        "by_hand": {
            "type": "array",
            "items": _object({"part": {"type": "string", "enum": list(_parts(asked))}, "say": text}),
        },
        "cannot": texts, "missing": texts,
    }  # fmt: skip
    return _object(form)


def _object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object", "properties": properties, "required": list(properties), "additionalProperties": False,
    }  # fmt: skip


# --------------------------------------------------------------- what comes of its answer


def _tidy(value: Any) -> Any:
    """Without what is empty, and without what a person would not see before they agree to it."""
    match value:
        case str():
            return only_seen(value).strip()
        case list():
            return [each for each in map(_tidy, value) if each != ""]
        case dict():
            return {name: each for name, old in value.items() if (each := _tidy(old)) != ""}
    return value


def _first(asked: dict[str, Any], form: dict[str, Any]) -> dict[str, Any]:
    return _proposal(asked, form, form.get("about", ""))


def _improved(asked: dict[str, Any], form: dict[str, Any]) -> dict[str, Any]:
    """What stands in the draft stays word for word, except for the sentences that the model names."""
    now, text, added, removed = asked["now"], "", [], []
    numbered = dict(enumerate(_sentences(now["instructions"]), 1))
    changes: dict[int, str] = {}
    for each in form["change"]:  # it can make two sentences of one
        changes[each["number"]] = f"{changes.get(each['number'], '')} {each.get('to', '')}".strip()
    if wrong := changes.keys() - numbered.keys():
        raise Refused("invalid", f"there is no sentence {min(wrong)}")
    for number, piece in numbered.items():
        old, space = piece.strip(), piece[len(piece.rstrip()) :]
        new = changes.get(number, old)
        if new == old or (not new and old in form["add"]):
            text += piece
            continue
        removed.append(old)
        if new:
            added.append(new)
            text += new + space
        elif "\n" in space and not text.endswith("\n"):  # the next one still begins a line
            text = text.rstrip() + space
    more = [each for each in form["add"] if each not in text]
    text = "\n".join(filter(None, [text.strip(), *more]))
    return _proposal(asked, form, text) | {"added": [*added, *more], "removed": removed}


def _proposal(asked: dict[str, Any], form: dict[str, Any], about: str) -> dict[str, Any]:
    """The calls that change the draft like this. Each names what stood there when somebody asked for this. Refused if
    the draft could not have it."""
    if not about:
        raise Refused("invalid", "it says nothing about the business")
    if len(about) > MAX_TEXT:
        raise Refused("invalid", f"what the assistant is told has at most {MAX_TEXT} characters")
    now, calls, before = asked["now"], [], {each["question"].casefold() for each in asked.get("answers", [])}
    parts = _parts(asked)
    known = {field["name"].casefold() for field in now["fields"]}
    more = [field for field in form["fields"] if field.get("name", "").casefold() not in known]
    details = [*now["fields"], *more]
    fields.check(details)
    if about != now["instructions"]:
        calls.append(("set_instructions", {"text": about, "replaces": now["instructions"]}))
    if details != now["fields"]:
        calls.append(("set_fields", {"fields": details, "replaces": now["fields"]}))
    for tool in asked["tools"]:
        if tool["add"]["tool"] in form.get("tools", []) and not tool["there"]:
            calls.append(("add_tool", {**tool["add"], "replaces": None}))
    return {
        "calls": [
            {"function": f"blueprint.{name}", "arguments": {"blueprint": asked["blueprint"], **arguments}}
            for name, arguments in calls
        ],
        "by_hand": [f"{parts[each['part']]}: {each['say']}" for each in form["by_hand"] if each.get("say")],
        "cannot": form["cannot"],
        "missing": [each for each in form["missing"] if each.casefold() not in before],
    }
