"""Reaching the database, and the two things every decision does: lock and remember.

Every decision is one transaction. It locks its Execution's row first, so for one Execution
there is always a first and a second, never a tie.
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import uuid
from collections.abc import Awaitable, Callable
from importlib.resources import files
from typing import Any

import asyncpg

from ..errors import Refused
from ..values import canonical, fingerprint

log = logging.getLogger("arrokothi.store")

type Db = asyncpg.Connection
type Row = asyncpg.Record

LIVE = ("READY", "RUNNING", "WAITING")

LOST = (
    asyncpg.PostgresConnectionError,
    asyncpg.InterfaceError,
    asyncpg.InternalClientError,  # what asyncpg often raises after Postgres ended an idle connection
    asyncpg.exceptions.OperatorInterventionError,  # Postgres is stopping or starting
    asyncpg.exceptions.IdleInTransactionSessionTimeoutError,
    asyncpg.exceptions.InsufficientResourcesError,  # too many connections, no disk space
    asyncpg.exceptions.TransactionRollbackError,  # Postgres undid the transaction, so nothing was decided
    OSError,
    TimeoutError,
)

# A frozen process must not hold a row lock without end, and a machine that vanished must lose its locks.
_SETTINGS = {
    "application_name": "arrokothi",
    "idle_in_transaction_session_timeout": "30000",
    "tcp_keepalives_idle": "10",
    "tcp_keepalives_interval": "5",
    "tcp_keepalives_count": "3",
}


async def connect(dsn: str) -> Db:
    return await asyncpg.connect(dsn, server_settings=_SETTINGS, timeout=10)


def pool(dsn: str) -> asyncpg.Pool:
    """Connections for a process that answers many short requests. It opens them when they are needed."""
    return asyncpg.create_pool(dsn, min_size=0, max_size=10, server_settings=_SETTINGS, timeout=10)


async def until_answered[T](dsn: str, decision: Callable[[Db], Awaitable[T]], tries: float = math.inf) -> T:
    """Submit the same thing until the database decides. Silence and a lost connection are not a decision."""
    pause = 0.1
    while True:
        try:
            db = await connect(dsn)
            try:
                return await decision(db)
            finally:
                db.terminate()
        except LOST as error:
            tries -= 1
            if tries < 1:
                raise
            log.warning("no answer from the database, submitting again: %s", error)
            await asyncio.sleep(pause)
            pause = min(pause * 2, 5)


async def check_durable(db: Db) -> None:
    """What was accepted has to survive a power cut (docs/architecture/rules/hosts.md)."""
    settings = ("fsync", "full_page_writes", "synchronous_commit")
    if off := [name for name in settings if await value(db, "select current_setting($1)", name) == "off"]:
        raise Refused("invalid", f"this Postgres confirms what a power cut can still undo. Turn on: {', '.join(off)}")


async def create_tables(db: Db) -> None:
    async with db.transaction():
        await db.execute(files(__package__).joinpath("schema.sql").read_text("utf-8"))


async def upgrade_tables(db: Db) -> None:
    """Bring a database that an older version made up to date.

    One from before 2026-12-25 gets the one order of everything accepted. Until then each table had its own. Its rows
    keep their numbers, because progress and batches name them. So the page may show what an older conversation held
    until now in the wrong order. One from before 2026-12-28 has no previews yet.
    """
    tables = ("action", "action_attempt", "event", "emission", "evidence", "history")
    added = {
        "execution": ("preview", "boolean not null default false"),
        "definition": ("published", "boolean not null default true"),
    }
    there = "select true from pg_attribute where attrelid = $1::regclass and attname = $2"
    async with db.transaction():
        for table, (column, kind) in added.items():
            if not await db.fetchval(there, table, column):
                await db.execute(f"alter table {table} add column {column} {kind}")
        if await db.fetchval("select to_regclass('emission_execution')") is None:
            await db.execute("create index emission_execution on emission (execution, position)")
        if await db.fetchval("select to_regclass('accepted')") is not None:
            return
        await db.execute("create sequence accepted")
        for table in tables:
            await db.execute(
                f"alter table {table} alter position drop identity, alter position set default nextval('accepted')"
            )
        highest = ", ".join(f"(select max(position) from {table})" for table in tables)
        await db.execute(f"select setval('accepted', greatest({highest}, 1))")


def as_id(text: Any) -> uuid.UUID | None:
    """An ID as the Kernel writes it, or None."""
    try:
        value = uuid.UUID(text) if isinstance(text, str) else None
    except ValueError:
        return None
    return value if value is not None and str(value) == text else None


async def value(db: Db, query: str, *arguments: Any) -> Any:
    """One value that the query always returns."""
    return await db.fetchval(query, *arguments)


async def lock(db: Db, execution: uuid.UUID | None) -> Row | None:
    if execution is None:
        return None
    return await db.fetchrow("select * from execution where id = $1 for update", execution)


async def record(db: Db, execution: uuid.UUID, what: str, **detail: Any) -> None:
    await db.execute(
        "insert into history (execution, what, detail) values ($1, $2, $3)", execution, what, canonical(detail)
    )


def check_key(key: Any) -> str:
    if not isinstance(key, str) or not 0 < len(key) <= 200:
        raise Refused("invalid", "a key is a text of 1 to 200 characters")
    canonical(key)
    return key


async def stored_answer(db: Db, caller: str, target: str, key: str, content: Any) -> Any | None:
    """The answer this exact request already got, or None. Changed content is a conflict."""
    row = await db.fetchrow(
        "select fingerprint, answer from request where caller = $1 and target = $2 and key = $3",
        caller, target, key,
    )  # fmt: skip
    if row is None:
        return None
    if row["fingerprint"] != fingerprint(content):
        raise Refused("conflict", "this request key was already used for a different request")
    return json.loads(row["answer"])


async def remember(db: Db, caller: str, target: str, key: str, content: Any, answer: Any) -> bool:
    """Store the answer with the decision it answers. False if the identity is already taken."""
    done = await db.fetchval(
        "insert into request (caller, target, key, fingerprint, answer) values ($1, $2, $3, $4, $5) "
        "on conflict do nothing returning true",
        caller, target, key, fingerprint(content), canonical(answer),
    )  # fmt: skip
    return done is True
