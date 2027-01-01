"""Finds or starts the database, and makes what is missing in it."""

from __future__ import annotations

import contextlib
import signal
import sys
from collections.abc import Awaitable, Callable, Iterator
from pathlib import Path
from urllib.parse import unquote, urlsplit

import asyncpg

from . import websites
from .errors import NoAnswer, Refused
from .gateway import spending
from .kernel.store import LOST, Db, check_durable, create_tables, until_answered, upgrade_tables

IN_DOCKER = "postgresql://postgres:dev@127.0.0.1:54330"  # what the Docker command in README.md starts


@contextlib.contextmanager
def running(name: str, folder: Path) -> Iterator[str]:
    """The address of a database. On a Mac, our own Postgres runs while this is open, with its data in `folder`."""
    if sys.platform != "darwin":
        yield f"{IN_DOCKER}/{name}"
        return
    from .postgres import Postgres  # for a Mac only

    for number in (signal.SIGTERM, signal.SIGHUP):  # the second one: the terminal's window was closed
        if signal.getsignal(number) != signal.SIG_IGN:  # as with `nohup`, which wants the program to go on
            signal.signal(number, lambda *_: sys.exit(1))  # so that the last command stops the server also then
    with Postgres(folder).running() as server:
        yield f"{server}/{name}"


async def ask[T](dsn: str, decision: Callable[[Db], Awaitable[T]]) -> T:
    """Ask the database, and again for half a minute if it gives no answer. Our own Postgres is back by then.

    What a command asks for has a key, so asking twice does nothing twice.
    """
    try:
        return await until_answered(dsn, decision, tries=12)
    except LOST as error:
        raise NoAnswer(
            f"The database gives no answer ({error}). Nobody knows whether it accepted this command. Once it answers, "
            "run exactly the same command again. ArrokothI's src/arrokothi/README.md says how to start a Postgres."
        ) from None
    except (asyncpg.InvalidAuthorizationSpecificationError, asyncpg.InsufficientPrivilegeError) as error:
        raise Refused("invalid", f"Postgres does not allow it: {error}") from None


async def set_up(dsn: str, more: Callable[[Db], Awaitable[None]]) -> None:
    """Make what is missing: the database, its tables and what `more` adds. Several programs can do this at once."""

    async def new_database(admin: Db) -> None:
        name = unquote(urlsplit(dsn).path[1:])
        with contextlib.suppress(asyncpg.DuplicateDatabaseError, asyncpg.UniqueViolationError):  # by another program
            await admin.execute(f'create database "{name}"')

    async def tables(db: Db) -> None:
        await db.execute("select pg_advisory_lock(hashtext('arrokothi setup'))")  # until this connection ends
        await check_durable(db)
        if await db.fetchval("select to_regclass('execution')") is None:
            await create_tables(db)
        await upgrade_tables(db)
        await websites.create_tables(db)  # the next ones refer to them
        await spending.create_tables(db)
        await more(db)

    try:
        await ask(dsn, tables)
    except asyncpg.InvalidCatalogNameError:  # there is no such database yet
        await ask(urlsplit(dsn)._replace(path="/postgres").geturl(), new_database)
        await ask(dsn, tables)
