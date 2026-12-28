"""The card: what a version or a draft may do, in plain words, and what is different from another one.

Nobody writes a card. It is made from the content that runs, and a line stands on it only if something enforces it
(docs/architecture/rules/catalog.md#what-enforces-each-line-of-a-card).
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from typing import Any

from ..kernel.consent import ACTS, READS, STAYS, VISITOR, kind

_OFTEN = {1: "once", 2: "twice"}
# A tool that does not act outside says so on its line. That it does no more than that is its developer's part.
_KIND = {ACTS: "", READS: ", which only looks something up there", STAYS: ", which sends nothing out"}


def _and(names: Sequence[str]) -> str:
    return " and ".join([", ".join(names[:-1]), names[-1]] if len(names) > 1 else names)


def _quoted(value: Any) -> str:
    """A value that somebody chose, in quotation marks, so that it cannot pass for words of the card. Characters that
    nobody can see, such as one that turns the text around, are written out."""
    text = json.dumps(value, ensure_ascii=False)
    return "".join(c if c.isprintable() else c.encode("unicode_escape").decode() for c in text)


def _action(use: Mapping[str, Any], contract: Mapping[str, Any]) -> str:
    """One tool. The words for it come from its contract, which belongs to the deployment."""
    takes, fixed, approver = contract["input"].get("properties", {}), use.get("fixed", {}), use.get("approver")
    line = contract["input"].get("title") or use["name"].replace("_", " ")
    if fixed:
        always = [f"{name} {_quoted(value)}" for name, value in sorted(fixed.items())]
        line += f", always with {_and(always)}"
    if own := [name for name in takes if name not in fixed]:
        line += f" (the agent fills in {_and(own)})"
    line += _KIND[kind(contract)]
    if approver is None:
        line += ", without anybody's approval"
    else:
        who = "visitor of the conversation" if approver == VISITOR else approver.replace("-", " ")
        line += f", after the {who} approves"
    if most := use.get("at_most"):
        line += f", at most {_OFTEN.get(most, f'{most} times')} in one conversation"
    return line


def lines(content: Mapping[str, Any], contracts: Sequence[Mapping[str, Any]]) -> dict[str, list[str]]:
    """The card of one content. `contracts` are those of its operations, and each operation names whose yes it needs."""
    by_name = {(contract["name"], contract["version"]): contract for contract in contracts}
    tools = [(use, by_name[use["name"], use["version"]]) for use in content["operations"]]
    acts = any(kind(contract) == ACTS for _, contract in tools)
    return {
        "can": [_action(use, contract) for use, contract in tools],
        # Because the factory's own code runs these agents from start to end (catalog rule 7).
        "cannot": [f"act outside in any {'other ' if acts else ''}way"],
        "spends": [f"at most ${content['spending_cap_usd']} on model calls in one conversation"],
    }


def compare(before: Mapping[str, list[str]], after: Mapping[str, list[str]]) -> dict[str, list[str]]:
    """The lines that only one of two cards has."""
    old, new = ([f"{kind} {line}" for kind in card for line in card[kind]] for card in (before, after))
    return {"new": [line for line in new if line not in old], "gone": [line for line in old if line not in new]}


def difference(before: Mapping[str, Any], after: Mapping[str, Any]) -> list[dict[str, Any]]:
    """What a builder chose differently, part by part."""
    return [
        {"part": part, "before": before.get(part), "after": after.get(part)}
        for part in after
        if before.get(part) != after.get(part)
    ]
