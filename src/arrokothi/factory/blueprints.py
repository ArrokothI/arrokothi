"""The factory's functions: make a draft, change it part by part, try it, read its card, and publish it as a version.

A draft is known by the hash of the file that it would become. Whoever tries or publishes one names that hash, so
nobody tries or publishes anything else than what they looked at. A version never changes.

Whoever changes a part of a draft can say what they last saw there, as `replaces`. If something else stands there by
now, nothing changes, and the refusal shows it. So nobody's work is overwritten unnoticed.
"""

from __future__ import annotations

import contextlib
import json
import re
import uuid
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from importlib.resources import files
from typing import Any

from ..agents import MAX_ANSWER, MAX_GREETING, MAX_NAME, MAX_QUESTION, MAX_QUESTIONS, MAX_TEXT
from ..agents import fields as details
from ..agents.estimate import FEW, messages, one_message
from ..errors import Refused
from ..gateway.prices import MODELS
from ..gateway.spending import cents, dollars
from ..kernel.consent import ACTS, STAYS, Policy, approvers, kind, whose_yes
from ..kernel.effects import check_use, contracts, declare_definition
from ..kernel.requests import create as create_execution
from ..kernel.store import Db, Row, as_id, check_key, remember, stored_answer
from ..values import accept, canonical, equal, fingerprint, misfit
from . import card, program

NOBODY = "nobody"  # in the place of an approver: the agent may act without asking
ANYTHING: Any = object()  # in the place of `replaces`: this change wins, whatever stands there
UNNAMED = "New agent"  # what a blueprint is called until somebody says something better
# Arguments of a tool that say where something goes. A model can get them wrong, so a builder should fix them.
_WHERE = re.compile(r"(to|cc|bcc|recipient|receiver|address|e?mail|phone|number|url|channel|account|calendar)s?", re.I)


@dataclass(frozen=True)
class Defaults:
    """What a new blueprint begins with, and then a website that shows it, as long as the builder chooses nothing else.
    The deployment sets it."""

    model: str
    approver: str  # whose yes a tool needs
    spending_cap_usd: str = "0.10"  # for the model calls of one conversation

    # What a form fills in for a tool. `add_tool` itself takes nothing for granted.
    at_most: int = 2  # uses in one conversation, if it acts outside
    label: str = "Your request"  # the heading under which the visitor sees it

    an_hour: int = 30  # new conversations
    a_minute: int = 10  # messages and decisions, in one conversation
    a_day_usd: str = "1.00"  # then no new conversations start. At twice of that, the open ones stop too
    patience_seconds: int = 30  # without an answer, until the visitor reads the builder's message


async def create_tables(db: Db) -> None:
    """Also bring the table of an older program up to date. There, no blueprint could be archived, and each one kept
    the key of the request that made it. These keys now stand with those of all other requests."""
    async with db.transaction():
        await db.execute(files(__package__).joinpath("factory.sql").read_text("utf-8"))
        there = "select true from pg_attribute where attrelid = 'blueprint'::regclass and attname = 'archived_at'"
        if not await db.fetchval(there):
            await db.execute(
                "alter table blueprint add column archived_at timestamptz, drop column if exists request_key"
            )


def _text(text: str, most: int, what: str) -> str:
    text = text.strip()
    if len(text) > most:
        raise Refused("invalid", f"{what} has at most {most} characters")
    return text


def _name(name: str) -> str:
    if not (name := _text(name, MAX_NAME, "a name")):
        raise Refused("invalid", "a blueprint needs a name")
    return name


def _question(given: str | Mapping[str, Any]) -> str | dict[str, Any]:
    """A question that a visitor can choose, as a draft stores it. One without a prepared answer is its text alone."""
    if isinstance(given, str):
        return _text(given, MAX_QUESTION, "a question")
    question = _text(given["question"], MAX_QUESTION, "a question")
    if answer := _text(given.get("answer", ""), MAX_ANSWER, "an answer"):
        return {"question": question, "answer": answer} | ({"exact": True} if given.get("exact") else {})
    if given.get("exact"):
        raise Refused("invalid", f'no answer is prepared for "{question}", so nothing can be given word for word')
    return question


@dataclass(frozen=True)
class Factory:
    """One builder at work: who that is, and the scope in which the agents will run."""

    db: Db
    policy: Policy
    caller: str
    scope: str
    defaults: Defaults
    has_key: Callable[[str], bool] = field(default=lambda provider: True)  # whether a provider's key is stored here

    # ------------------------------------------------------------------ finding a blueprint

    async def workspace(self) -> dict[str, Any]:
        """What there is to choose from."""
        stored = {provider: self.has_key(provider) for provider in set(MODELS.values())}
        return {
            "models": [
                {"name": name, "provider": provider, "key_stored": stored[provider]}
                for name, provider in MODELS.items()
            ],
            "tools": [
                {"name": tool["name"], "version": tool["version"], "input": tool["input"], "touches": kind(tool)}
                | {"where": _where(tool["input"])}
                for tool in await contracts(self.db, self.policy.operations.get(self.scope, ()))
            ],
            "approvers": approvers(self.policy, self.scope),
            "defaults": {
                "model": program.model(self.defaults.model),
                "approver": self.defaults.approver,
                "spending_cap_usd": self.defaults.spending_cap_usd,
                "at_most": self.defaults.at_most,
                "label": self.defaults.label,
                "an_hour": self.defaults.an_hour,
                "a_day_usd": self.defaults.a_day_usd,
                "patience_seconds": self.defaults.patience_seconds,
            },
        }

    async def blueprints(self, *, archived: bool = False) -> list[dict[str, Any]]:
        """All of them, without their drafts. The archived ones are left out, unless the caller asks for them too."""
        query = "select * from blueprint where $1 or archived_at is null order by changed_at desc"
        rows = await self.db.fetch(query, archived)
        query = "select distinct on (blueprint) * from blueprint_version order by blueprint, number desc"
        last = {version["blueprint"]: version for version in await self.db.fetch(query)}
        return [_brief(row, last.get(row["id"])) for row in rows]

    async def open(self, blueprint: str) -> dict[str, Any]:
        row = await self.find(blueprint)
        return _brief(row, await self._version(row["id"])) | {"draft": json.loads(row["draft"])}

    async def find(self, blueprint: str, *, lock: bool = False) -> Row:
        """As it is in the database. With `lock`, nobody else changes or deploys it before this transaction ends."""
        query = f"select * from blueprint where id = $1{' for update' if lock else ''}"
        row = await self.db.fetchrow(query, as_id(blueprint))
        if row is None:
            raise Refused("not_found", "no such blueprint")
        return row

    async def _version(self, blueprint: uuid.UUID, number: int | None = None) -> Row | None:
        """One version, or the last one."""
        return await self.db.fetchrow(
            "select * from blueprint_version where blueprint = $1 and ($2::int is null or number = $2) "
            "order by number desc limit 1",
            blueprint, number,
        )  # fmt: skip

    async def _this_version(self, blueprint: uuid.UUID, number: int) -> Row:
        row = await self._version(blueprint, number) if 0 < number < 2**31 else None  # or else Postgres has no answer
        if row is None:
            raise Refused("not_found", f"there is no version {number}")
        return row

    async def version(self, blueprint: str, number: int) -> dict[str, Any]:
        """One version, without its content."""
        return _published(await self._this_version((await self.find(blueprint))["id"], number))

    async def published(self) -> list[dict[str, Any]]:
        """The versions of all blueprints, each with the name that the blueprint has now. If two versions of one are
        the same, the last one stands for both."""
        rows = await self.db.fetch(
            "select distinct on (v.blueprint, v.hash) v.*, b.name from blueprint_version v "
            "join blueprint b on b.id = v.blueprint order by v.blueprint, v.hash, v.number desc"
        )
        return [_published(row) | {"blueprint": str(row["blueprint"]), "name": row["name"]} for row in rows]

    # -------------------------------------------------------------------- changing a draft

    async def create(self, key: str, name: str = UNNAMED) -> dict[str, Any]:
        """Make an empty draft. A repeat under the same request key returns the same blueprint, as it is now."""
        draft = {
            "instructions": "", "opening": {"greeting": "", "questions": []}, "fields": [], "tools": [],
            "model": program.model(self.defaults.model), "spending_cap_usd": self.defaults.spending_cap_usd,
        }  # fmt: skip
        new, asked, target = uuid.uuid4(), {"name": _name(name)}, f"blueprint:{self.scope}"
        answer: Any = {"blueprint": str(new)}
        check_key(key)
        async with self.db.transaction():
            if await remember(self.db, self.caller, target, key, asked, answer):
                query = "insert into blueprint (id, name, draft) values ($1, $2, $3)"
                await self.db.execute(query, new, asked["name"], canonical(draft))
            else:
                answer = await stored_answer(self.db, self.caller, target, key, asked)
            return await self.open(answer["blueprint"])

    async def rename(self, blueprint: str, name: str, *, replaces: Any = ANYTHING) -> dict[str, Any]:
        """The name is for people. It is no part of a version, so this publishes nothing and changes no hash."""
        return await self._change(blueprint, "name", _name(name), replaces)

    async def set_instructions(self, blueprint: str, text: str, *, replaces: Any = ANYTHING) -> dict[str, Any]:
        return await self._change(blueprint, "instructions", _text(text, MAX_TEXT, "the text"), replaces)

    async def set_opening(
        self, blueprint: str, greeting: str, questions: Sequence[str | Mapping[str, Any]], *, replaces: Any = ANYTHING
    ) -> dict[str, Any]:
        """What the chat shows before the visitor writes: a greeting, and questions to choose from.

        A question can come with an `answer` that the builder has prepared. The agent then gives that answer in words
        that fit the conversation. If it is `exact`, whoever chooses the question gets it word for word, and no model
        is asked.
        """
        chosen = [_question(question) for question in questions]
        texts = [program.text_of(question) for question in chosen]
        if len(texts) > MAX_QUESTIONS or not all(texts) or len(set(texts)) < len(texts):
            raise Refused("invalid", f"at most {MAX_QUESTIONS} questions, all different and none empty")
        opening = {"greeting": _text(greeting, MAX_GREETING, "the greeting"), "questions": chosen}
        return await self._change(blueprint, "opening", opening, replaces)

    async def set_model(
        self, blueprint: str, name: str, max_tokens: int | None = None, effort: str | None = None, *,
        replaces: Any = ANYTHING,
    ) -> dict[str, Any]:  # fmt: skip
        if name not in MODELS:
            raise Refused("invalid", f"the model {name} is not on the price list: {', '.join(MODELS)}")
        if effort not in (None, *program.EFFORTS) or (max_tokens is not None and not 0 < max_tokens <= 32_000):
            raise Refused("invalid", f"an effort is {', '.join(program.EFFORTS)}, and an answer has 1 to 32000 tokens")
        return await self._change(blueprint, "model", program.model(name, max_tokens, effort), replaces)

    async def set_spending_cap(self, blueprint: str, usd: str, *, replaces: Any = ANYTHING) -> dict[str, Any]:
        """The most that the model calls of one conversation may cost."""
        return await self._change(blueprint, "spending_cap_usd", dollars(cents(usd), 2)[1:], replaces)

    async def set_fields(
        self, blueprint: str, fields: Sequence[Mapping[str, Any]], *, replaces: Any = ANYTHING
    ) -> dict[str, Any]:
        wanted = [dict(field) for field in fields]
        details.check(wanted)
        return await self._change(blueprint, "fields", wanted, replaces)

    async def add_tool(
        self, blueprint: str, tool: str, *, version: str | None = None, fixed: Mapping[str, Any] | None = None,
        approver: str | None = None, at_most: int | None = None, label: str | None = None, replaces: Any = ANYTHING,
    ) -> dict[str, Any]:  # fmt: skip
        """Attach a tool, or change how the draft uses it. Somebody has to approve each use, unless `approver` is
        NOBODY, or is left out for a tool that stays inside. Where the deployment asks for a yes, that changes nothing.
        If the draft did not have this tool, the change replaces None.
        """
        offered = await contracts(self.db, self.policy.operations.get(self.scope, ()))
        found = [one for one in offered if one["name"] == tool and version in (None, one["version"])]
        if len(found) != 1:
            versions = ", ".join(one["version"] for one in found)
            raise Refused("invalid", f"name a version of {tool}: {versions}" if found else f"there is no tool {tool}")
        takes, chosen = found[0]["input"].get("properties", {}), dict(fixed or {})
        for name, value in chosen.items():
            if name not in takes:
                raise Refused("invalid", f"{tool} takes no {name}. It takes {', '.join(takes)}")
            if why := misfit(takes[name], value):
                raise Refused("invalid", f"{name} does not fit: {why}")
        use: dict[str, Any] = {"name": tool, "version": found[0]["version"]}
        touches = kind(found[0])
        approver = approver or (NOBODY if touches == STAYS else self.defaults.approver)
        asks = self._whose_yes(use if approver == NOBODY else use | {"approver": approver})
        more = {"fixed": chosen or None, "approver": asks, "at_most": at_most, "label": label}
        use |= {name: value for name, value in more.items() if value is not None}
        check_use(use)
        if touches != ACTS:
            use["touches"] = touches  # for the draft only: `program` tells the agent which tools pass something on
        return await self._change(blueprint, "tools", use, replaces, tool)

    async def remove_tool(self, blueprint: str, tool: str, *, replaces: Any = ANYTHING) -> dict[str, Any]:
        return await self._change(blueprint, "tools", None, replaces, tool)

    async def _change(
        self, blueprint: str, part: str, new: Any, replaces: Any, tool: str | None = None
    ) -> dict[str, Any]:
        """Put `new` in one part of the draft: in the use of `tool`, if there is one. So two people who change
        different parts do not undo each other's work."""
        async with self.db.transaction():
            row = await self.find(blueprint, lock=True)
            draft = {"name": row["name"], **json.loads(row["draft"])}
            uses = {use["name"]: use for use in draft["tools"]}
            now = draft[part] if tool is None else uses.get(tool)
            if not equal(now, new):
                if replaces is not ANYTHING and not equal(now, replaces):
                    raise Refused("conflict", "this part is not what you looked at any more. Look at it again", now=now)
                if tool is None:
                    draft[part] = new
                else:
                    draft["tools"] = [use for use in (uses | {tool: new}).values() if use]  # each one in its place
                name = draft.pop("name")
                accept(program.content(draft))  # refused if the file would be too large
                query = "update blueprint set name = $2, draft = $3, changed_at = now() where id = $1"
                await self.db.execute(query, row["id"], name, canonical(draft))
            return await self.open(blueprint)

    # ----------------------------------------------------------------- looking before leaping

    async def validate(self, blueprint: str) -> dict[str, Any]:
        """What stops the draft from running, and what the builder should know."""
        row = await self.find(blueprint)
        draft = json.loads(row["draft"])
        problems, warnings = self._examined(draft)
        return {"hash": fingerprint(program.content(draft)), "problems": problems, "warnings": warnings}

    def _examined(self, draft: Mapping[str, Any]) -> tuple[list[str], list[str]]:
        problems, warnings, content = [], [], program.content(draft)
        if not draft["instructions"]:
            problems.append("It has no instructions.")
        for use in draft["tools"]:
            try:
                self._whose_yes(use)
            except Refused as no:
                problems.append(f"The tool {use['name']} cannot be used: {no.message}.")
        name, cap = draft["model"]["name"], f"${draft['spending_cap_usd']}"
        if name not in MODELS:
            problems.append(f"The model {name} is not on the price list any more.")
        elif (some := messages(content)) < FEW:
            most, real = one_message(content)
            enough = f"About {dollars(most + 20 * real, 2)} covers 20."
            if some:
                warnings.append(f"With {name}, {cap} covers only about {some} messages of a visitor. {enough}")
            else:
                problems.append(f"With {name}, {cap} does not cover one answer. {enough}")
        if name in MODELS and not self.has_key(MODELS[name]):
            warnings.append(f"No key for {MODELS[name]} is stored here. Until there is one, {name} gives no answer.")
        return problems, warnings

    def _whose_yes(self, use: Mapping[str, Any]) -> str | None:
        """Whose yes a tool needs here. The deployment can ask for one that the builder turned off."""
        real = {"scope": self.scope, "principal": self.caller, "preview": False}
        who = whose_yes(self.policy, real, f"{use['name']}@{use['version']}", use.get("approver"))
        if who is not None and who not in approvers(self.policy, self.scope):
            raise Refused("not_allowed", f"{who} cannot approve anything here")
        return who

    async def card(
        self, blueprint: str, version: int | None = None, compared_with: int | None = None
    ) -> dict[str, Any]:
        """What the draft or one version may do, and what is different from another version: from the last one before
        it, unless the caller names one. So a person can read what they publish
        (docs/architecture/rules/catalog.md#rules, rule 14)."""
        row = await self.find(blueprint)
        if version is None:
            draft = json.loads(row["draft"])
            content, last = program.content(draft), await self._version(row["id"])
            earlier = last["number"] if last else 0
        else:
            this = await self._this_version(row["id"], version)
            draft, content, earlier = json.loads(this["draft"]), json.loads(this["content"]), version - 1
        other = {"compared_with": None, "changed": card.difference({}, draft)}
        if compared_with is not None or earlier:
            old = await self._this_version(row["id"], earlier if compared_with is None else compared_with)
            before = json.loads(old["draft"]), json.loads(old["content"])
            other = {"compared_with": old["number"], "changed": _changed(before, (draft, content))}
        shown = await self._lines(content)
        return {"name": row["name"], "version": version, "hash": fingerprint(content), **shown, **other}

    async def _lines(self, content: Mapping[str, Any]) -> dict[str, list[str]]:
        uses = []
        for use in content["operations"]:
            with contextlib.suppress(Refused):  # `validate` says why it cannot be used at all
                use = {**use, "approver": self._whose_yes(use)}
            uses.append(use)
        names = [f"{use['name']}@{use['version']}" for use in uses]
        return card.lines({**content, "operations": uses}, await contracts(self.db, names))

    async def versions(
        self, blueprint: str, before: int | None = None, after: int | None = None
    ) -> dict[str, Any]:  # fmt: skip
        """The versions, newest first, and what a builder chose differently in two of them."""
        here = (await self.find(blueprint))["id"]
        rows = await self.db.fetch("select * from blueprint_version where blueprint = $1 order by number desc", here)
        difference = None
        if before is not None and after is not None:
            old, new = [json.loads((await self._this_version(here, number))["draft"]) for number in (before, after)]
            difference = card.difference(old, new)
        return {"versions": [_published(row) for row in rows], "difference": difference}

    # ------------------------------------------------------------------- trying and publishing

    async def publish(self, blueprint: str, hash: str) -> dict[str, Any]:
        """Freeze exactly the content with this hash as the next version. If it is the last version already, a repeat
        returns that one. Running conversations keep the version that they began with."""
        async with self.db.transaction():
            row = await self.find(blueprint, lock=True)
            last = await self._version(row["id"])
            if last is not None and last["hash"] == hash != _hash(row):
                # A repeat after a lost answer, or somebody with an old card. This is true for both.
                why = f"version {last['number']} is exactly this already, and the draft has changed since"
                raise Refused("conflict", f"{why}. Look at it again")
            if last is None or last["hash"] != hash:
                content = await self._freeze(row, hash, published=True)
                await self.db.execute(
                    "insert into blueprint_version (blueprint, number, hash, content, draft, published_by) "
                    "values ($1, $2, $3, $4, $5, $6)",
                    row["id"], last["number"] + 1 if last else 1, hash, canonical(content), row["draft"], self.caller,
                )  # fmt: skip
                last = await self._version(row["id"])
            assert last is not None
            return _published(last)

    async def chat(self, blueprint: str, hash: str, key: str, text: str) -> dict[str, Any]:
        """Begin a preview with exactly the content of this hash. Nothing that the agent asks for is sent.

        A repeat returns the same preview, also if the draft has changed since.
        """
        row = await self.find(blueprint)

        async def freeze(_: Db) -> None:
            await self._freeze(row, hash, published=False)

        return await create_execution(
            self.db, self.policy, self.caller, key=key, scope=self.scope, definition=_definition(row["id"], hash),
            payload={"text": text}, preview=True, check=freeze,
        )  # fmt: skip

    async def _freeze(self, row: Row, hash: str, *, published: bool) -> dict[str, Any]:
        """Hand the draft over to the execution layer, which keeps it as it is. A preview and the version that is
        published after it have the same file. Until then, only previews can run it."""
        draft = json.loads(row["draft"])
        content = program.content(draft)
        if fingerprint(content) != hash:
            raise Refused("conflict", "the draft is not what you looked at any more. Look at it again")
        problems, _ = self._examined(draft)
        if problems:
            raise Refused("invalid", f"this draft cannot run. {' '.join(problems)}")
        await declare_definition(self.db, _definition(row["id"], hash), content, published=published)
        return content


def _where(schema: Mapping[str, Any]) -> list[str]:
    takes = schema.get("properties", {}).items()
    return [name for name, each in takes if _WHERE.fullmatch(name) and each.get("type") == "string"]


def _hash(row: Row) -> str:
    """Of what the agent would be now."""
    return fingerprint(program.content(json.loads(row["draft"])))


def _definition(blueprint: uuid.UUID, hash: str) -> str:
    """The execution layer's name for this content."""
    return f"{blueprint}@{hash[:12]}"


def _changed(old: tuple[Mapping, Mapping], new: tuple[Mapping, Mapping]) -> list[dict[str, Any]]:
    """The parts that differ between two drafts, each given with its content. "program" stands for the words that
    ArrokothI adds to every agent. It is there if one of the two has the words of today, and the other one has not."""
    changed = card.difference(old[0], new[0])
    today = [program.content(draft) == content for draft, content in (old, new)]
    if today[0] != today[1]:
        # What the model hears about one and the same draft, so that only the words of ArrokothI are different.
        draft, content = new if today[0] else old
        words = [content["instructions"], program.content(draft)["instructions"]]
        before, after = words if today[1] else reversed(words)
        changed.append({"part": "program", "before": before, "after": after})
    return changed


def _brief(row: Row, last: Row | None) -> dict[str, Any]:
    return {
        "blueprint": str(row["id"]),
        "name": row["name"],
        "changed_at": row["changed_at"].isoformat(),
        "archived_at": row["archived_at"] and row["archived_at"].isoformat(),
        "hash": _hash(row),
        "published": last and _published(last),
    }


def _published(row: Row) -> dict[str, Any]:
    return {
        "number": row["number"],
        "hash": row["hash"],
        "definition": _definition(row["blueprint"], row["hash"]),
        "published_by": row["published_by"],
        "published_at": row["published_at"].isoformat(),
    }
