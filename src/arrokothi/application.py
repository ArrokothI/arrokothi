"""Starts an application on the execution layer, and stops it without losing anything.

An application is a package of its own. It says what it consists of, and `run` does the rest: the database, the worker,
the public functions over HTTP, the application's own page, and a private link that lets one person in. `arrokothi
serve` is made of the same parts. tests/notebook is a small application to start from.
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import signal
import socket
import sys
from collections.abc import Awaitable, Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from importlib.resources.abc import Traversable
from pathlib import Path
from typing import Any

import asyncpg
import uvicorn
from fastapi import APIRouter

from . import database
from .errors import NoAnswer, Refused
from .kernel import effects
from .kernel.consent import Policy
from .kernel.store import Db, pool
from .service import api, files
from .service.door import Caller, behind_door, key_in
from .worker import Adapter, Program, Worker

SETTINGS: dict[str, Any] = {
    "log_level": "warning", "access_log": False, "server_header": False, "timeout_graceful_shutdown": 5,
    "lifespan": "off", "ws": "none",
}  # fmt: skip


@dataclass(frozen=True)
class Application:
    """What an application consists of."""

    policy: Policy
    caller: Caller  # whoever has the private link. The policy says what this caller may do
    programs: Sequence[Program]
    adapters: Sequence[Adapter] = ()
    operations: Sequence[Mapping[str, Any]] = ()  # the contracts of what the adapters carry out
    definitions: Mapping[str, Mapping[str, Any]] = field(default_factory=dict)  # by name and version: "notebook@1"
    tables: Callable[[Db], Awaitable[None]] | None = None  # makes its own tables, if they are not there yet
    router: APIRouter | None = None  # its own functions, for the caller only. `service.api.Here` has their database
    page: Traversable | None = None  # a folder with index.html and its files. They need no key, so they hold no secret


def run(
    name: str, build: Callable[[str], Application], folder: Path, *, port: int = 8000, dsn: str | None = None
) -> int:  # fmt: skip
    """Start an application, print its private link, and work until somebody stops it. Returns the program's exit code.

    `build` gets the address of the database, because adapters and programs may need it. `folder` holds the key of the
    link and, on a Mac, the data of a Postgres that runs as long as the application does. `dsn` names another database
    instead. What was accepted stays there, and the next start goes on with it.
    """
    try:
        listener = listen(port)
        key = key_in(folder / "sign-in.key")
        with contextlib.nullcontext(dsn) if dsn else database.running(name, folder / "postgres") as address:
            asyncio.run(_run(name, build(address), address, key, listener))
    except Refused as no:
        print(no.message, file=sys.stderr)
        return 2
    except NoAnswer as error:
        print(error, file=sys.stderr)
        return 1
    except KeyboardInterrupt:  # before it was ready
        return 130
    return 0


async def _run(name: str, it: Application, dsn: str, key: str, listener: socket.socket) -> None:
    async def own(db: Db) -> None:
        if it.tables is not None:
            await it.tables(db)
        for operation in it.operations:
            await effects.declare_operation(db, operation)
        for definition, content in it.definitions.items():
            await effects.declare_definition(db, definition, content)

    await database.set_up(dsn, own)
    async with pool(dsn) as connections:
        worker = Worker(dsn, it.policy, it.programs, it.adapters)
        await work(worker, {_web(name, it, connections, key): listener}, lambda: invite(listener, key))


def _web(name: str, it: Application, connections: asyncpg.Pool, key: str) -> Server:
    on = api.Deployment(connections, it.policy)
    app = api.build(on, api.router, title=name, description=api.ABOUT)
    own = it.router or APIRouter()
    open_paths = [] if it.page is None else [files.add(own, file) for file in files.of(it.page)]
    app.include_router(own)
    return Server(uvicorn.Config(behind_door(app, key, it.caller, open_paths=open_paths), **SETTINGS), on)


# ------------------------------------------------------------------- the parts, for `serve` too


class Server(uvicorn.Server):
    def __init__(self, config: uvicorn.Config, on: api.Deployment) -> None:
        super().__init__(config)
        self.on = on

    @contextlib.contextmanager
    def capture_signals(self) -> Iterator[None]:
        yield  # `work` listens to them, because it has more to stop than this server

    async def shutdown(self, sockets: list[socket.socket] | None = None) -> None:
        self.on.stopping.set()  # an open stream would keep the program from stopping
        await super().shutdown(sockets)


def listen(port: int, option: str = "--port") -> socket.socket:
    """Take a port of this computer, which only programs on it can reach."""
    listener = socket.socket()
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        listener.bind(("127.0.0.1", port))
        listener.listen()  # only now it is taken on Linux
    except (OSError, OverflowError):
        listener.close()
        raise Refused("invalid", f"port {port} is not free. Name another one, such as {option} 8010") from None
    return listener


def invite(listener: socket.socket, key: str, more: str = "") -> None:
    link = f"http://127.0.0.1:{listener.getsockname()[1]}/#{key}"
    print(f"Open this link. It is private: whoever has it can act as you.\n\n  {link}\n")
    if more:
        print(more)
    print("Press Ctrl-C to stop. What was accepted stays in the database, and the link stays the same.", flush=True)


def _tell_systemd() -> None:
    """On a server, systemd started this program and waits until it is ready. Then `systemctl start` can say so."""
    if address := os.environ.get("NOTIFY_SOCKET"):
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as to:
            to.sendto(b"READY=1", address)


async def work(worker: Worker, servers: Mapping[Server, socket.socket], ready: Callable[[], None]) -> None:
    """Let the worker work and the servers answer until somebody stops the program."""
    works = asyncio.create_task(worker.run())
    answers = [asyncio.create_task(server.serve(sockets=[on])) for server, on in servers.items()]
    ready()
    _tell_systemd()

    def stop(number: int) -> None:
        for server in servers:
            server.handle_exit(number, None)

    for number in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):  # the last one: its terminal was closed
        if number != signal.SIGHUP or signal.getsignal(number) != signal.SIG_IGN:  # as with `nohup`
            asyncio.get_running_loop().add_signal_handler(number, stop, number)
    try:
        await asyncio.wait({works, *answers}, return_when=asyncio.FIRST_COMPLETED)
        if works.done():
            works.result()  # a page without a worker would look alive, so its error ends the program
    finally:
        for server in servers:
            server.should_exit = True
        works.cancel()
        await asyncio.wait({works, *answers})
        if worker.sending:  # what is on its way gets its answer, so that nobody has to find out later
            longest = max(adapter.timeout for adapter in worker.adapters.values())
            await asyncio.wait(worker.sending.values(), timeout=longest + 1)
