"""The factory's functions for websites: let one show a published version, list them, and end one
(docs/architecture/rules/catalog.md#factory-testing-delivering-observing).

A website's key with its limits, and what a visitor may do with it, belong to `websites.py` and the visitors' entry.
This file only says which agent a key shows, and what the builder should know about its limits.
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from typing import Any

from .. import websites
from ..agents.estimate import covered
from ..errors import Refused
from ..gateway.spending import cents, dollars, on_websites
from ..kernel.store import check_key, remember, stored_answer
from .blueprints import Factory


async def embed(
    work: Factory, request_key: str, blueprint: str, version: int, *, key: str | None = None,
    sites: Sequence[str] | None = None, message: str | None = None, patience: int | None = None,
    an_hour: int | None = None, a_day: str | None = None, hard_stop: str | None = None,
) -> dict[str, Any]:  # fmt: skip
    """Let websites show this version. New conversations start with it from now on, and open ones keep theirs.

    Without a `key`, this makes one. With it, what that key shows and allows is changed, except for what is left out.
    A repeat under the same request key changes nothing, and returns the website as it is now.
    """
    shows = await work.version(blueprint, version)
    chosen = {
        "sites": None if sites is None else tuple(sites), "message": message, "patience": patience, "an_hour": an_hour,
        "day_cap": None if a_day is None else cents(a_day),
        "hard_stop": None if hard_stop is None else cents(hard_stop),
    }  # fmt: skip
    chosen = {name: value for name, value in chosen.items() if value is not None}
    asked = {**chosen, "sites": sites and list(sites), "definition": shows["definition"], "key": key}
    target, answer = f"embed:{work.scope}", {"key": key or websites.new_key()}
    check_key(request_key)
    async with work.db.transaction():
        if not await remember(work.db, work.caller, target, request_key, asked, answer):
            answer = await stored_answer(work.db, work.caller, target, request_key, asked)
        elif key is not None:
            if [each["blueprint"] for each in await listed(work, key)] != [blueprint]:
                raise Refused("not_found", "this agent has no website with this key")
            await websites.change(work.db, key, definition=shows["definition"], **chosen)
        else:
            day = chosen.get("day_cap", cents(work.defaults.a_day_usd))
            begin = {
                "sites": (), "message": "", "patience": work.defaults.patience_seconds,
                "an_hour": work.defaults.an_hour, "a_minute": work.defaults.a_minute,
                "day_cap": day, "hard_stop": 2 * day,
            }  # fmt: skip
            here = {"key": answer["key"], "scope": work.scope, "definition": shows["definition"]}
            await websites.add(work.db, **here, **{**begin, **chosen})
    assert answer is not None
    return (await listed(work, answer["key"]))[0]


async def listed(work: Factory, key: str | None = None) -> list[dict[str, Any]]:
    """The keys of all websites, or one of them: the agent that it shows, its limits, and what today cost."""
    agents = {version["definition"]: version for version in await work.published()}
    return [_shown(row, agents.get(row["definition"])) for row in await on_websites(work.db, work.scope, key)]


async def end(work: Factory, key: str) -> dict[str, Any]:
    """Refuse every request with this key from now on, also those of open conversations. A repeat changes nothing."""
    if not (found := await listed(work, key)):
        raise Refused("not_found", "no website has this key")
    if found[0]["ended_at"] is None:
        await websites.end(work.db, key)
    return (await listed(work, key))[0]


def _shown(row: Any, agent: dict[str, Any] | None) -> dict[str, Any]:
    covers, warnings = covered(json.loads(row["content"]), row["day_cap"])
    return {
        "key": row["key"],
        "sites": row["sites"],
        "blueprint": agent and agent["blueprint"],
        "name": agent and agent["name"],
        "version": agent and agent["number"],
        "definition": row["definition"],
        "message": row["message"],
        "patience_seconds": row["patience"],
        "an_hour": row["an_hour"],
        "a_day_usd": dollars(row["day_cap"], 2)[1:],
        "hard_stop_usd": dollars(row["hard_stop"], 2)[1:],
        "today_usd": dollars(row["charged"])[1:],
        "conversations": row["started"],
        "covers": covers,
        "warnings": warnings,
        "created_at": row["created_at"].isoformat(),
        "ended_at": row["ended_at"] and row["ended_at"].isoformat(),
    }
