"""The wizard: it sets up an agent together with the person who wants it, in rounds.

In each round, one model call reads what the person says and the whole draft as it is now, and fills in a form. This
module turns the form into calls of the factory's functions. It makes none of them itself: the result lists them, and
whoever began the round makes them (docs/architecture/rules/catalog.md#recipes).

Some things hold whatever the model writes. Where something goes, such as the address of an email, counts only if the
person has written exactly that. The model can choose who says yes to a tool, but not that nobody has to. And what it
must not decide at all is not in the form: the agent's model, the limits on money, the websites, and publishing.

Once a draft has instructions, a person may have written a part of them. So the model only says which sentences to
change and what to add, and this module does it. No other word of them changes, and the result names what is new and
what is gone.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterable
from typing import Any

from pydantic_ai.models import Model

from ..errors import Refused
from ..kernel.consent import VISITOR
from ..kernel.exchange import Activation
from ..unseen import only_seen
from . import MAX_ANSWER, MAX_GREETING, MAX_NAME, MAX_QUESTION, MAX_QUESTIONS, MAX_TEXT, fields
from .calls import NoForm, Patient, fill_in

AT_ONCE, IN_ALL = 3, 10  # questions to the person: in one round, and in all rounds together. Values to start with
NEW, NOT_SAID = "new", "not said"
YES, NO, NO_NEED = "yes", "no", "no need"  # whether the assistant knows what visitors ask
STILL = "still"  # what a question is about if a number was changed in one place, and not in another

# Where a sentence ends, with the space after it, which can also indent the next line. Chinese and Japanese have none.
# After a number, a dot can also mean "third" or begin an item, so there the text goes on.
_END = re.compile(r"(?:(?<=\D\.)|(?<=[!?]))\s+|(?<=[。！？])[」』”’）]*\s*|\n\s*")
_NUMBER = re.compile(r"\d+(?:[.,:]\d+)*")


class Wizard:
    contract = "wizard/2"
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
        try:
            result = await fill_in(
                model, task(asked), question(asked), shape(asked), lambda form: outcome(asked, _tidy(form)),
                max_tokens=chosen["max_tokens"], effort=chosen["effort"], forgiving=True,
            )  # fmt: skip
        except NoForm as reason:
            step = {"step": "fail", "error": {"reason": str(reason)}}
        else:
            step = {"step": "complete", "result": result}
        return {"progress": {}, "next": step}


def _questions_left(asked: dict[str, Any]) -> int:
    return max(0, min(AT_ONCE, IN_ALL - len(asked["answers"])))


# ------------------------------------------------------------------- what the model is told
#
# Small models are sensitive to these words, so try every change with one.

_BEGIN = """You set up a chat assistant for the website of a business, together with the owner of the business. You \
do this in rounds: the owner says what they want, and you answer with a filled-in form. Whatever stands in your form \
is put into the settings of the assistant at once, and the owner sees what has changed.

The assistant talks with visitors and collects a few details for the business. Then somebody from the business gets \
back to the visitor. It can do nothing else, except with a tool from the list: it sees no calendar and no stock, takes \
no payment, and cannot book, order or confirm anything.

Use only what the owner says. Never make up anything about the business: no names, prices, times, products or \
promises."""
_LATER = """Change only what the owner asks for now. But one fact can stand in several places, such as a sentence, the \
greeting and a prepared answer. Then change it in each of them. Whatever you do not name stays as it is.

Never write "we" in a sentence for the assistant: call the owner "the business", or by its name."""

# What each part of the form is for: in the first round, and then in a later one.
_FIRST_FORM = {
    "owner_language": """is the language in which the owner writes to you. Write "cannot", "say" and every question to \
the owner in it.""",
    "visitor_language": """is the language of the assistant and its visitors: the same one, unless the owner says \
otherwise. Write everything else in it.""",
    "cannot": """has a part for each thing that owners ask for and that does not work, unless a tool of the list does \
it:{limits}
  In each part, "asked" is "{yes}" only if the owner asks for that now. Then "answer" is one short sentence to the \
owner about the assistant, in the language of the owner, and never with "I": it names what they want and the assistant \
cannot do, and says why. Otherwise "answer" is empty. "other" is for everything else that they ask for now and neither \
the assistant nor you can do. Only the owner can choose the model and the limits on money, let a tool act without \
anybody's yes, put the assistant on a website and publish it. They do that on this page. What does not work stands \
only here, and in no other part of your form.""",
    "name": """is a short name for this assistant in the owner's list, such as the name of the business.""",
    "about": """is what the assistant has to know about this business: what it does, what visitors come for, what the \
assistant may tell them, and what it has to leave to the business. Write it to the assistant, in short sentences, and \
never with "I": call the owner "the business", or by its name. The assistant knows nothing else. So keep every fact \
that the owner says, such as each price and time, and every rule for the assistant, such as what it must not talk \
about. How it holds the conversation stands in "talk", and not here. It is empty if the owner has not said yet what \
the assistant is for.""",
    "talk": """is for an owner who says how the assistant should hold the conversation: what it asks about and in \
which order, how far it goes into something, how it sounds, and what it does before it uses a tool. Then keep all of \
that here, as orders to the assistant in short sentences. If something has to come before a tool, name that tool. It \
is empty if the owner says nothing about it, because then the assistant knows how to do it. Repeat nothing from \
"about".""",
    "greeting": """is what the chat says before the visitor writes. Always write it: one or two short sentences, with \
a welcome and what the visitor can do here. If the owner says the words, take exactly these.""",
    "questions": """are questions that a visitor can click instead of writing. Always write two or three short ones \
that visitors will have and that "about" answers. There can be {questions} in all. {answer}""",
    "details": """are what the assistant asks a visitor for. The business needs them to get back to the visitor: \
always the visitor's name, a way to reach them and what they want, and every detail that the owner asks for. Take few, \
at most seven: every question more loses visitors. {detail}""",
    "take_out": """are the parts of the settings that the owner wants to be gone. It is empty if they name none.""",
    "tools": """has a part for each tool of the list. "needed" is true for one that brings the details to the \
business, and for another one only if the owner asks for what it does. {tool}""",
    "say": """is one or two short sentences to the owner: the answer to what they ask you, or one idea how the \
assistant could be better. A program shows them what has changed and asks them your questions, so leave out both. It \
is empty if there is nothing else to say.""",
    "gaps": """has your questions to the owner. Read "about" as if you were a visitor: what will visitors ask that it \
does not answer? {gaps}"other" has two more questions that visitors of just this business will have, and that "about" \
does not answer. Always write these two, and none that you ask already. Write each question to the owner, short, and \
in the language of the owner.""",
    "ask": """asks the owner for what a tool needs and they have not said: "about" names it, and "question" is your \
question. The list is empty if no tool that you name needs it.""",
}
_LATER_FORM = _FIRST_FORM | {
    "visitor_language": """is the language of the sentences that the assistant is told now. Write everything else in \
it.""",
    "name": """is a new name for this assistant in the owner's list, if they ask for one. Otherwise it is empty.""",
    "change": """are the numbered sentences that are wrong now, because the owner says something else. "number" is the \
number of the sentence, and "to" is the whole sentence as it should be, with everything in it that is still right. \
"to" is empty if nothing in it is right any more. The list is empty if no sentence is wrong.""",
    "answers": """has a part for each answer of the owner to your last questions that the assistant has to know. Write \
it to the assistant, in one or two complete sentences that it understands without the question. A part is empty only \
if the answer says nothing, such as "I do not know".""",
    "add": """are the sentences that the assistant has to be told besides: every other fact and every other rule that \
the owner names now, and that {told} says yet. How the assistant should hold the conversation belongs here too: what \
it asks about and in which order, how far it goes into something, how it sounds, and what it does before it uses a \
tool. Write them to the assistant, short and complete. If something has to come before a tool, name that tool. The \
list is empty if there is nothing to add.""",
    "greeting": """is the new greeting, whole, if the owner wants another one or if it is wrong now. If the owner says \
the words, take exactly these. Otherwise it is empty, and the greeting stays.""",
    "questions": """are questions that a visitor can click instead of writing. Name only the ones that the owner wants \
to have, or that are different now. There can be {questions} in all. {answer}""",
    "details": """are what the assistant asks a visitor for. Name only the ones that the owner wants to have besides, \
or that are different now. {detail}""",
    "tools": """has a part for each tool of the list. "needed" is for one that the assistant does not have: it is \
true if the owner wants it now. {tool}""",
    "gaps": """has your next questions to the owner. Read everything that the assistant is told, with what you change \
now, as if you were a visitor: what will visitors ask that it cannot answer? {gaps}"other" has up to three more \
questions that visitors of just this business will have, and that the owner was not asked before. Write each question \
to the owner, short, and in the language of the owner.""",
}
# What owners ask for, and no assistant can do. In an open list, a small model forgot most of it, and told the assistant
# to do it.
_LIMITS = {
    "hidden": """a note, a score or anything else that the visitor must not see, in the chat or in something that the \
visitor has to say yes to. The visitor reads all of both""",
    "later": "a reminder, or anything else after the conversation. It only answers what a visitor writes",
    "systems": "a booking, or anything else in a calendar, a stock or a list of customers. It is connected to none",
    "money": "a payment. It can take none",
    "elsewhere": "a call, or a message outside this chat, such as an SMS. It writes only here",
    "files": "a file, a photo or a website that it should read. It reads only what somebody writes in the chat",
    "person": "a person who takes over the chat. Nobody from the business can write there",
    "secrets": """a password, or the number of a bank card, an account, a passport or an identity card. It must not \
ask for any of these""",
}
# What visitors ask nearly every business. The owner is asked for each of these at most once. In an open list, a small
# model would forget most of them.
_BASICS = {
    "offer": "what exactly the business offers",
    "prices": "what it costs",
    "times": "when it is open, or when something takes place",
    "place": "where it is",
    "next": "what happens after a visitor has left their details",
}
_KNOWN = """For each of these, "known" is "{yes}" only if a sentence for the assistant says it, and "{no}" if none \
does. It is "{no_need}" if no visitor of this business would ask that, or if the business wants to answer it itself. \
With "{no}", "question" asks the owner for it, and otherwise it is empty. And """
_WHICH = """"which" says which one you change, and what is empty stays as it was. With "new", it comes in besides."""
_ANSWER = """"answer" stays empty, and then the assistant answers by itself. Only if the owner says what the answer \
is, write it there. "word_for_word" is "{yes}" if they say that exactly these words have to come, "{no}" if they say \
that the assistant can find its own words, and otherwise "{not_said}"."""
_DETAIL = """Name each one as a person would, such as "Number of guests". A detail is required if the owner asks for \
it, or if the business can do nothing without it. "hint" says to the assistant what belongs there, such as "a phone \
number or an email address". It is empty if the name says it already. Never take a password, the number of a bank card \
or an account, or the number of a passport or an identity card. If the owner asks for one, say so in "secrets"."""
_GOES = """{where} is the address to which it goes. Take that from the owner's words, exactly as they have written \
it. It is empty if they have not written one: a name such as "the office" is no address. An address belongs only here, \
and not in what the assistant is told. """
_USED = """"agrees" is who has to say yes before each use, and "at_most" is how often it can be used in one \
conversation. Fill them in if the owner says so, and only then. Otherwise they are "{not_said}" and null. "title" is \
what the visitor reads over it, in two or three words, such as "Your request"."""


def task(asked: dict[str, Any]) -> str:
    """It explains each part of the form that this round has."""
    later, form = bool(asked["now"]["instructions"]), shape(asked)["properties"]
    where = " and ".join(f'"{name}"' for name in _where(asked))
    basics = ", ".join(f'"{name}" is about {_BASICS[name]}' for name in _basics(asked))
    known = _KNOWN.format(yes=YES, no=NO, no_need=NO_NEED)
    limits = "".join(f'\n  - "{name}": {what}.' for name, what in _LIMITS.items())
    words = {
        "yes": YES, "limits": limits, "questions": MAX_QUESTIONS, "detail": _DETAIL,
        "answer": _ANSWER.format(yes=YES, no=NO, not_said=NOT_SAID),
        "tool": (_GOES.format(where=where) if where else "") + _USED.format(not_said=NOT_SAID),
        "gaps": f"{basics}. {known}" if basics else "",
        "told": 'neither a numbered sentence nor "answers"' if "answers" in form else "no numbered sentence",
    }  # fmt: skip
    texts = _LATER_FORM | ({"name": _FIRST_FORM["name"]} if asked["unnamed"] else {}) if later else _FIRST_FORM
    lines = [f'"{name}" {texts[name].format(**words)}' for name in form]
    lines += [_WHICH] if asked["now"]["opening"]["questions"] or asked["now"]["fields"] else []
    return "\n\n".join([_BEGIN, *([_LATER] if later else []), "The parts of your form:\n- " + "\n- ".join(lines)])


# ------------------------------------------------------------------- what the model reads


def question(asked: dict[str, Any]) -> str:
    now, answers, last = asked["now"], asked["answers"], _last(asked)
    open_, said = ("(They have not answered this here.)", asked["text"])
    parts = [
        (
            "Your last questions to the owner, with their answers:",
            [f"{number}. {each['question']}\n   {each['answer'] or open_}" for number, each in enumerate(last, 1)],
        ),
        ("You have asked this before:", [f"- {each['question']}" for each in answers if each["earlier"]]),
        ("The owner says now:", [said] if said else []),
        ("The name of the assistant:", [] if asked["unnamed"] else [now["name"]]),
        (
            "What the assistant is told now:",
            [f"{number}. {each.strip()}" for number, each in enumerate(_sentences(now["instructions"]), 1)],
        ),
        ("How the chat begins now:", _beginning(now["opening"])),
        (
            "What the assistant asks a visitor for now:",
            [f"- detail {number}: {_collected(field)}" for number, field in enumerate(now["fields"], 1)],
        ),
        ("The list of tools:", [_offered(tool) for tool in asked["tools"]]),
    ]
    return "\n\n".join("\n".join([words, *lines]) for words, lines in parts if lines)


def _beginning(opening: dict[str, Any]) -> list[str]:
    """What the visitor sees before they write, and what is prepared for the questions that they can click."""
    lines = [f"- greeting: {_quoted(opening['greeting'])}"] if opening["greeting"] else []
    for number, each in enumerate(_all(opening), 1):
        lines.append(f"- question {number}: {_quoted(each['question'])}")
        if each["answer"]:
            exact = ", word for word" if each["exact"] else ""
            lines.append(f"  Its prepared answer{exact}: {_quoted(each['answer'])}")
    return lines


def _all(opening: dict[str, Any]) -> list[dict[str, Any]]:
    return [_whole(each) for each in opening["questions"]]


def _whole(question: str | dict[str, Any]) -> dict[str, Any]:
    """A question to click as a draft stores it, with all that belongs to one."""
    return {"answer": "", "exact": False} | (question if isinstance(question, dict) else {"question": question})


def _collected(field: dict[str, Any]) -> str:
    kind = {"yes_no": "yes or no", "number": "a number"}.get(field["type"], "a text")
    hint = f": {field['hint']}" if field.get("hint") else ""
    return f"{field['name']} ({kind}, {'required' if field['required'] else 'not required'}){hint}"


def _quoted(text: str) -> str:
    return json.dumps(text, ensure_ascii=False)


def _offered(tool: dict[str, Any]) -> str:
    """A tool, and how it is used. Without that, a model believes that the visitor can never see an email first."""
    line, now, use = f"- {tool['name']}: {tool['description']}", tool["now"], tool["use"]
    if now is None:
        line += " The assistant does not have it."
        asks = sorted({_who(each) for each in tool["approvers"]})
        return line + (f" Before each use, {' or '.join(asks)} has to say yes to exactly that." if asks else "")
    line += " The assistant has it."
    line += "".join(f" {_quoted(name)} is always {_quoted(value)}." for name, value in use["fixed"].items())
    asks = now.get("approver")
    line += f" Before each use, {_who(asks)} has to say yes to exactly that." if asks else " It needs nobody's yes."
    line += f" At most {use['at_most']} times in one conversation." if use["at_most"] else ""
    return line + (f" Its title is {_quoted(use['label'])}." if use["label"] else "")


def _who(approver: str) -> str:
    return "the visitor" if approver == VISITOR else f"the {approver.replace('-', ' ')}"


def _sentences(text: str) -> list[str]:
    """The text in pieces, each with the space after it. Together, they are the text. After an "e.g." it goes on."""
    ends = [end.end() for end in _END.finditer(text) if "\n" in end[0] or not text[end.end() :][:1].islower()]
    return [text[start:end] for start, end in zip([0, *ends], [*ends, len(text)], strict=True) if start < end]


# ------------------------------------------------------------------------------- its form


def _parts(asked: dict[str, Any]) -> list[str]:
    """What a round can change or take out. A closed list, or else a small model names what is not there."""
    now, tools = asked["now"], [tool["name"] for tool in asked["tools"] if tool["now"] is not None]
    return [
        *(["greeting"] if now["opening"]["greeting"] else []),
        *(f"question {number}" for number, _ in enumerate(now["opening"]["questions"], 1)),
        *(f"detail {number}" for number, _ in enumerate(now["fields"], 1)),
        *(f"tool {name}" for name in tools),
    ]


def _where(asked: dict[str, Any]) -> list[str]:
    """The arguments that say where something goes, of all tools together."""
    return sorted({name for tool in asked["tools"] for name in tool["where"]})


def _homeless(asked: dict[str, Any]) -> list[str]:
    """The arguments of this kind that nobody has fixed yet, each with its tool."""
    return [f"{tool['name']} {name}" for tool in asked["tools"] for name in _open(tool)]


def _open(tool: dict[str, Any]) -> list[str]:
    """If the draft has the tool, then a person has decided about them, also if they leave one to the agent."""
    return [] if tool["now"] is not None else tool["where"]


def _basics(asked: dict[str, Any]) -> list[str]:
    had = {each["about"] for each in asked["answers"]}
    return [name for name in _BASICS if name not in had]


def _last(asked: dict[str, Any]) -> list[dict[str, Any]]:
    """The questions of the last round, with their answers."""
    return [each for each in asked["answers"] if not each["earlier"]]


def _to_tell(asked: dict[str, Any]) -> list[str]:
    """The answers to them that belong in what the assistant is told. Each has a part of its own in the form, because
    a small model reads an answer, and then forgets it. The other ones belong in other parts of the draft."""
    elsewhere = {"greeting", "details", STILL, *_topics(asked)}
    last = enumerate(_last(asked), 1)
    return [f"answer {number}" for number, each in last if each["answer"] and each["about"] not in elsewhere]


def _topics(asked: dict[str, Any]) -> set[str]:
    """What a question is about if it asks where a tool sends something."""
    return {f"{tool['name']} {name}" for tool in asked["tools"] for name in tool["where"]}


def shape(asked: dict[str, Any]) -> dict[str, Any]:
    text, yes_no, parts = {"type": "string"}, {"type": "boolean"}, _parts(asked)

    def which(kind: str) -> dict[str, Any]:
        there = [part for part in parts if part.startswith(kind)]
        return {"which": {"type": "string", "enum": [NEW, *there]}} if there else {}

    kinds, exact = ({"type": "string", "enum": each} for each in ([*fields.TYPES], [NOT_SAID, YES, NO]))
    topics = [each for each in _homeless(asked) if each not in {each["about"] for each in asked["answers"]}]
    ask = {"ask": _list({"about": {"type": "string", "enum": topics}, "question": text})} if topics else {}
    known = _object({"known": {"type": "string", "enum": [YES, NO, NO_NEED]}, "question": text})
    gaps = _object({**dict.fromkeys(_basics(asked), known), "other": _texts()})
    answers = {"answers": _object(dict.fromkeys(_to_tell(asked), text))} if _to_tell(asked) else {}
    limit = _object({"asked": {"type": "string", "enum": [NO, YES]}, "answer": text})

    def used(tool: dict[str, Any]) -> dict[str, Any]:
        return _object({
            **({} if tool["now"] is not None else {"needed": yes_no}), **dict.fromkeys(tool["where"], text),
            "agrees": {"type": "string", "enum": [NOT_SAID, *tool["approvers"]]},
            "at_most": {"type": ["integer", "null"]}, "title": text,
        })  # fmt: skip

    form = {
        # First, and only for the model: before, it once answered an English description in German.
        "owner_language": text, "visitor_language": text,
        # Before the texts for the assistant, or else they already have in them what does not work.
        "cannot": _object({**dict.fromkeys(_LIMITS, limit), "other": _texts()}),
        "name": text,
        **(
            {"change": _list({"number": {"type": "integer"}, "to": text}), **answers, "add": _texts()}
            if asked["now"]["instructions"]
            else {"about": text, "talk": text}
        ),
        "greeting": text,
        "questions": _list({**which("question"), "question": text, "answer": text, "word_for_word": exact}),
        "details": _list({**which("detail"), "name": text, "type": kinds, "required": yes_no, "hint": text}),
        **({"take_out": {"type": "array", "items": {"type": "string", "enum": parts}}} if parts else {}),
        **({"tools": _object({tool["name"]: used(tool) for tool in asked["tools"]})} if asked["tools"] else {}),
        "say": text,
        **({**ask, "gaps": gaps} if _questions_left(asked) else {}),
    }  # fmt: skip
    return _object(form)


def _texts() -> dict[str, Any]:
    return {"type": "array", "items": {"type": "string"}}


def _list(properties: dict[str, Any]) -> dict[str, Any]:
    return {"type": "array", "items": _object(properties)}


def _object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object", "properties": properties, "required": list(properties), "additionalProperties": False,
    }  # fmt: skip


# --------------------------------------------------------------- what comes of its answer


def _tidy(value: Any) -> Any:
    """Without what a person would not see, and without what is empty in a list."""
    match value:
        case str():
            return only_seen(value).strip()
        case list():
            return [each for each in map(_tidy, value) if each != ""]
        case dict():
            return {name: _tidy(each) for name, each in value.items()}
    return value


def outcome(asked: dict[str, Any], form: dict[str, Any]) -> dict[str, Any]:
    """The calls that change the draft like this, and what there is to say about it. Each call names what stood there
    when the round began. Refused if the draft could not have it."""
    now, calls = asked["now"], []

    def call(function: str, replaces: Any, **arguments: Any) -> None:
        given = {"blueprint": asked["blueprint"], **arguments, "replaces": replaces}
        calls.append({"function": f"blueprint.{function}", "arguments": given})

    text, pairs, more = _told(now["instructions"], form)
    gone, left, open_, still = set(form.get("take_out", [])), [], {}, []
    if not (now["instructions"] or form["about"]) and not _gaps(form):
        open_[""] = "What does your business do, and what should the agent do for its visitors?"
    if text:  # or else nobody has said yet what the agent is for, so there is nothing to set up
        if form["name"] and form["name"] != now["name"]:
            call("rename", now["name"], name=form["name"][:MAX_NAME])
        if text != now["instructions"]:
            call("set_instructions", now["instructions"], text=text)
        opening = _opening(now["opening"], form, gone, left)
        if opening != now["opening"]:
            call("set_opening", now["opening"], **opening)
        if not opening["greeting"] and "greeting" not in gone:
            open_["greeting"] = "What should the chat say before the visitor writes?"
        still = _still(now, text, pairs, opening)
        details = _details(now["fields"], form, gone)
        if details != now["fields"]:
            call("set_fields", now["fields"], fields=details)
        elif not details:
            open_["details"] = "What should the agent ask a visitor for, such as their name and a phone number?"
        for tool in asked["tools"]:
            _use(tool, form["tools"][tool["name"]], gone, asked, call, open_, left)
    if all(each["function"] in ("blueprint.add_tool", "blueprint.remove_tool") for each in calls):
        given = [each for each in _last(asked) if each["answer"] and each["about"] not in _topics(asked)]
        left += [f'Your answer to "{each["question"]}"' for each in given]  # it must not get lost without a word
    added, removed = [new for _, new in pairs if new] + more, [old for old, _ in pairs]
    ask = _asks(asked, form, open_, still, calls)
    return {
        "calls": calls, "added": added, "removed": removed, "left": left, "cannot": _impossible(form),
        "say": form["say"], "ask": ask, "enough": bool(text) and not ask and _questions_left(asked) > 0,
    }  # fmt: skip


def _asks(
    asked: dict[str, Any], form: dict[str, Any], open_: dict[str, str], still: list[str], calls: list[dict[str, Any]]
) -> list[dict[str, str]]:
    """The questions for the person, without those that they have had. What the draft still needs comes first, also if
    the model has forgotten it: `open_` has a question for each of these topics. As long as nobody has said what the
    agent is for, that is asked again."""
    used = [each["arguments"] for each in calls if each["function"] == "blueprint.add_tool"]
    known = {f"{use['tool']} {argument}" for use in used for argument in use["fixed"]}
    known |= {each["about"] for each in asked["answers"]} - {"", STILL}
    needs = open_ | {each["about"]: each["question"] for each in form.get("ask", []) if each["question"]}
    more = [*((STILL, words) for words in still), *_gaps(form)]
    had = {each["question"].casefold() for each in asked["answers"]}
    questions: dict[str, str] = {}
    for about, words in [*needs.items(), *(each for each in more if each[1].casefold() not in had)]:
        if about not in known:
            questions.setdefault(words, about)
    return [{"question": words, "about": about} for words, about in questions.items()][: _questions_left(asked)]


def _impossible(form: dict[str, Any]) -> list[str]:
    """What the person asks for and does not get, in sentences for them."""
    parts = form["cannot"]
    told = [
        parts[name]["answer"] or f"You asked for something that no agent can do: {what}."
        for name, what in _LIMITS.items()
        if parts[name]["asked"] == YES
    ]
    return list(dict.fromkeys(filter(None, [*told, *parts["other"]])))


def _gaps(form: dict[str, Any]) -> list[tuple[str, str]]:
    """What the model wants to know from the person, with what each question is about."""
    gaps = {"other": []} | form.get("gaps", {})
    basics = [(name, gaps[name]["question"]) for name in _BASICS if name in gaps and gaps[name]["known"] == NO]
    return [each for each in [*basics, *(("", words) for words in gaps["other"])] if each[1]]


def _still(now: dict[str, Any], text: str, pairs: list[tuple[str, str]], opening: dict[str, Any]) -> list[str]:
    """Where a number still stands that this round has changed in another place. A small model changes a price in one
    sentence, and forgets the prepared answer. So the person is asked whether that is still right. `pairs` has the
    sentences that this round has changed."""

    def places(opening: dict[str, Any]) -> dict[str, str]:
        answers = {f'The prepared answer to "{each["question"]}" is': each["answer"] for each in _all(opening)}
        return {"The greeting is": opening["greeting"], **answers}

    before, after = places(now["opening"]), places(opening)
    old: set[str] = set()
    for was, words in [*pairs, *((before[place], words) for place, words in after.items() if place in before)]:
        had, has = set(_NUMBER.findall(was)), set(_NUMBER.findall(words))
        old |= had - has or (had if has - had else set())  # "45 euros, and from May on 50" says something new about 45
    same = {place: words for place, words in after.items() if words in before.values()}
    same |= {"The agent is told": text} if text == now["instructions"] else {}
    return [
        f'{place}: "{sentence.strip()[:200]}" Is that still right? If not, what should it say?'
        for place, words in same.items() for sentence in _sentences(words) if old & set(_NUMBER.findall(sentence))
    ]  # fmt: skip


def _told(before: str, form: dict[str, Any]) -> tuple[str, list[tuple[str, str]], list[str]]:
    """What the agent is told now, each sentence that has changed with what it was, and the ones that are new. A first
    version is new as a whole. Later, what stands there stays word for word, except for what the model names."""
    pairs: list[tuple[str, str]] = []
    more: list[str] = []
    if not before:
        talk = "".join(each for each in _sentences(form["talk"]) if each.strip() not in form["about"])
        text = "\n".join(filter(None, [form["about"], talk.strip()]))
    else:
        text, numbered = "", dict(enumerate(_sentences(before), 1))
        changes: dict[int, str] = {}
        for each in form["change"]:  # it can make two sentences of one
            number, to = each["number"], each["to"]
            if number not in numbered:
                raise Refused("invalid", f"there is no sentence {number}")
            if not numbered[number].startswith(f"{number}."):  # the model has read the number before the sentence
                to = to.removeprefix(f"{number}.").strip()
            changes[number] = f"{changes.get(number, '')} {to}".strip()
        for number, piece in numbered.items():
            old, space = piece.strip(), piece[len(piece.rstrip()) :]
            new = changes.get(number, old)
            if new == old or (not new and old in form["add"]):
                text += piece
                continue
            pairs.append((old, new))
            if new:
                text += new + space
            elif "\n" in space and not text.endswith("\n"):  # the next one still begins a line
                text = text.rstrip() + space
        more = [each for each in [*form.get("answers", {}).values(), *form["add"]] if each and each not in text]
        more = list(dict.fromkeys(more))
        text = "\n".join(filter(None, [text.strip(), *more]))
        if not text:
            raise Refused("invalid", "nothing would be left of what the assistant is told")
    if len(text) > MAX_TEXT:
        raise Refused("invalid", f"what the assistant is told has at most {MAX_TEXT} characters")
    return text, pairs, more


def _number(which: str) -> int:
    """The place in the draft of "question 2" or "detail 2"."""
    return int(which.rpartition(" ")[2]) - 1


def _places(kind: str, before: Iterable[Any], gone: set[str]) -> dict[int, Any]:
    """What the draft has, by its place, without what goes."""
    return {number: each for number, each in enumerate(before) if f"{kind} {number + 1}" not in gone}


def _opening(before: dict[str, Any], form: dict[str, Any], gone: set[str], left: list[str]) -> dict[str, Any]:
    greeting = "" if "greeting" in gone else form["greeting"] or before["greeting"]
    if len(greeting) > MAX_GREETING:
        raise Refused("invalid", f"a greeting has at most {MAX_GREETING} characters")
    questions = _places("question", before["questions"], gone)
    for each in form["questions"]:
        place = len(before["questions"]) + len(questions)
        old = _whole("")
        if each.get("which", NEW) != NEW:
            place = _number(each["which"])
            if place not in questions:
                continue  # it goes
            old = _whole(questions[place])
        asks, answer = each["question"] or old["question"], each["answer"] or old["answer"]
        same = {text for at, one in questions.items() if at != place for text in [_whole(one)["question"].casefold()]}
        if not asks or asks.casefold() in same:
            continue
        if len(asks) > MAX_QUESTION or len(answer) > MAX_ANSWER:
            left.append(f'The question "{asks[:MAX_QUESTION]}": it has at most {MAX_QUESTION} characters, and its '
                        f"answer {MAX_ANSWER}")  # fmt: skip
        elif place not in questions and len(questions) == MAX_QUESTIONS:
            left.append(f'The question "{asks}": a visitor can choose from at most {MAX_QUESTIONS}')
        elif answer:
            exact = {NOT_SAID: old["exact"], YES: True, NO: False}[each["word_for_word"]]
            questions[place] = {"question": asks, "answer": answer} | ({"exact": True} if exact else {})
        else:
            questions[place] = asks
    return {"greeting": greeting, "questions": [questions[place] for place in sorted(questions)]}


def _details(before: list[dict[str, Any]], form: dict[str, Any], gone: set[str]) -> list[dict[str, Any]]:
    details = _places("detail", before, gone)
    for each in form["details"]:
        place = len(before) + len(details)
        old: dict[str, Any] = {}
        if each.get("which", NEW) != NEW:
            place = _number(each["which"])
            if place not in details:
                continue  # it goes
            old = details[place]
        name, hint = each["name"] or old.get("name", ""), each["hint"] or old.get("hint", "")
        same = {one["name"].casefold() for at, one in details.items() if at != place}
        if name and name.casefold() not in same:
            made = {"name": name, "type": each["type"], "required": each["required"]}
            details[place] = made | ({"hint": hint} if hint else {})
    result = [details[place] for place in sorted(details)]
    fields.check(result)
    return result


def _use(
    tool: dict[str, Any], wanted: dict[str, Any], gone: set[str], asked: dict[str, Any],
    call: Callable[..., None], open_: dict[str, str], left: list[str],
) -> None:  # fmt: skip
    """How the draft uses one tool from now on. As long as nobody has said where it goes, it does not come in. The
    person is asked for that once."""
    name, now, use = tool["name"], tool["now"], tool["use"]
    if now is not None and f"tool {name}" in gone:
        return call("remove_tool", now, tool=name)
    # Only a new answer brings a tool in by itself. The person can have taken it out since an earlier one.
    answered = {each["about"]: each["answer"] for each in asked["answers"] if not each["earlier"]}
    about = {argument: f"{name} {argument}" for argument in tool["where"]}
    named = wanted.get("needed") or any(wanted[each] for each in about)
    if now is None and not named and not any(answered.get(each) for each in about.values()):
        return None
    fixed, words = dict(use["fixed"]), "\n".join([asked["text"], *(each["answer"] for each in asked["answers"])])
    for argument, topic in about.items():
        goes = _address(wanted[argument], words)
        if not goes and argument not in fixed and re.fullmatch("[!-~]+", answered.get(topic, "")):
            goes = _address(answered[topic], words)  # nothing else is in the answer, and the model has left it out
        if goes:
            fixed[argument] = goes
        elif now is None:
            if topic in {each["about"] for each in asked["answers"]}:
                left.append(
                    f"The tool {name}: there is no address in what you wrote, so the agent does not have it yet"
                )
            else:
                open_[topic] = f'Where should the tool {name} send it? Please write the address ("{argument}").'
            return None
    most, agrees = wanted["at_most"], wanted["agrees"]
    new = {
        **use, "fixed": fixed,
        "approver": agrees if agrees in tool["approvers"] else use["approver"],
        "at_most": most if most and most > 0 else use["at_most"],
        "label": wanted["title"] or use["label"],
    }  # fmt: skip
    if now is None or new != use:
        call("add_tool", now, tool=name, **new)
    return None


def _address(value: str, words: str) -> str:
    """An address as the person has written it, or nothing if they have not. A part of a longer one does not count, and
    neither does a description such as "the office"."""
    several_words = re.search(r"\s", value) and re.search(r"[^\W\d_]", value)
    if several_words or not re.search(r"@|#\w|://|\w\.\w|\d{3}", value):
        return ""
    found = re.search(rf"(?<![\w.%+@-]){re.escape(value)}(?![\w%+@-]|\.\w)", words, re.IGNORECASE | re.ASCII)
    return found[0] if found else ""
