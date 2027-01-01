"""A small application to start from: a notebook that asks before it keeps a note.

Somebody writes a note on the page. The program tidies it up and asks to keep it. After that person's yes, the note is
written into the application's own table: once, also when the program is killed at any moment.

    uv run python tests/notebook/app.py ~/notebook
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Any

from fastapi import APIRouter

from arrokothi.application import Application, run
from arrokothi.kernel.consent import POWERS, Policy
from arrokothi.kernel.effects import NOT_STARTED, Evidence
from arrokothi.kernel.exchange import Activation
from arrokothi.kernel.store import LOST, Db, connect
from arrokothi.service.api import Here
from arrokothi.service.door import Caller

WRITER, NOTES = "writer", "notes"
KEEP_NOTE = {
    "name": "keep_note",
    "version": "1",
    "input": {
        "type": "object",
        "properties": {"text": {"type": "string", "minLength": 1}},
        "required": ["text"],
        "additionalProperties": False,
    },
    "output": {"type": "object"},
    "adapter": "shelf",
    "account": NOTES,
    "proves_failure": False,
    "can_look_up": False,
    "same_key_once_for": 10 * 365 * 86400,  # so after a lost answer the worker may write it again
}


class Tidy:
    """The program. It computes what comes next, and does nothing itself."""

    contract = "notebook/1"
    repeatable = True

    async def run(self, activation: Activation) -> dict[str, Any]:
        event = activation.events[-1]
        if event["effect"] is None:
            text = " ".join(str(event["payload"]["text"]).split())
            keep = {"operation": "keep_note", "version": "1", "arguments": {"text": text[:1].upper() + text[1:]}}
            wait = {"effects": [{"key": "keep"}]}
            return {"progress": None, "effects": [{"key": "keep"} | keep], "next": {"step": "await", "wait": wait}}
        if event["payload"].get("certainty") == "unknown":  # the worker asks again, or a person finds out
            return {"progress": None, "next": {"step": "await", "wait": {"effects": [event["effect"]]}}}
        kept = event["payload"].get("certainty") == "success"
        return {"progress": None, "next": {"step": "complete", "result": {"kept": kept}}}


class Shelf:
    """The adapter. Only the worker calls it, and only after the yes. The same key writes the same note once."""

    name, account, timeout = "shelf", NOTES, 10.0

    def __init__(self, dsn: str) -> None:
        self.dsn = dsn

    async def send(self, payload: str, key: str, in_time: Callable[[], bool]) -> Evidence:
        try:
            db = await connect(self.dsn)
            try:
                if not in_time():
                    return NOT_STARTED
                text = json.loads(payload)["text"]
                await db.execute("insert into note values ($1, $2) on conflict do nothing", uuid.UUID(key), text)
            finally:
                db.terminate()
        except LOST as error:
            return Evidence("unknown", note=f"the database gave no answer: {type(error).__name__}")
        return Evidence("success", {})

    async def look_up(self, payload: str, key: str) -> None:
        return None


async def tables(db: Db) -> None:
    await db.execute(
        "create table if not exists note (id uuid primary key, text text not null, kept_at timestamptz default now())"
    )


router = APIRouter()


@router.get("/notes")
async def notes(here: Here) -> list[str]:
    return [row["text"] for row in await here.db.fetch("select text from note order by kept_at")]


def notebook(dsn: str) -> Application:
    return Application(
        policy=Policy("notebook/1", powers={NOTES: {WRITER: POWERS}}, operations={NOTES: {"keep_note@1"}}),
        caller=Caller(WRITER, NOTES),
        programs=[Tidy()],
        adapters=[Shelf(dsn)],
        operations=[KEEP_NOTE],
        definitions={
            "notebook@1": {
                "runtime_contract": Tidy.contract,
                "operations": [{"name": "keep_note", "version": "1", "approver": WRITER}],
            }
        },
        tables=tables,
        router=router,
        page=Path(__file__).with_name("page"),
    )


if __name__ == "__main__":
    options = argparse.ArgumentParser(description="A notebook that asks before it keeps a note.")
    options.add_argument("folder", type=Path, help="where the notes and the key of the link are kept")
    options.add_argument("--port", type=int, default=8000)
    options.add_argument("--database", help="the address of a Postgres. A Mac needs none")
    given = options.parse_args()
    sys.exit(run("notebook", notebook, given.folder.expanduser(), port=given.port, dsn=given.database))
