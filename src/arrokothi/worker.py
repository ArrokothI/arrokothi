"""The one worker: it runs agents, sends admitted actions and asks about lost ones.

One connection holds the admission lock, and every dispatch and admission goes through it. If that
connection ends, the lock ends with it, so a worker that lost the lock can admit nothing more.
Outcomes and evidence use connections of their own: the attempt token and the attempt's record
protect them, and they must still arrive after the worker lost its place.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import time
import uuid
from collections.abc import Awaitable, Callable, Iterable
from typing import Any, Protocol

import asyncpg

from .errors import Refused
from .kernel import effects, exchange, lifecycle, recovery
from .kernel.consent import Policy
from .kernel.effects import Evidence, Send
from .kernel.exchange import Activation
from .kernel.store import Db, connect, value

log = logging.getLogger("arrokothi.worker")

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


def _found(evidence: Evidence) -> str:
    """The identity of what a question found: the same finding is a repeat, another one is new evidence."""
    finding = repr((evidence.certainty, evidence.result, evidence.note))
    return "lookup:" + hashlib.sha256(finding.encode("utf-8", "backslashreplace")).hexdigest()


def _clocks() -> tuple[float, float]:
    """Two clocks that go on while the machine sleeps. `time.monotonic()` stops then on macOS and on Linux.

    The first can be set back by hand, the second can miss the pause of a virtual machine.
    """
    return time.time(), time.clock_gettime(getattr(time, "CLOCK_BOOTTIME", time.CLOCK_MONOTONIC))


def _passed(since: tuple[float, float]) -> float:
    return max(now - then for now, then in zip(_clocks(), since, strict=True))


class Program(Protocol):
    """A Runtime: it computes an Outcome and touches nothing outside."""

    contract: str  # the Runtime contract version it follows
    repeatable: bool  # it acts outside only through Effects, so running it again is safe

    async def run(self, activation: Activation) -> dict[str, Any]:
        """Everything of the Outcome except the three coordinates."""
        ...


class Adapter(Protocol):
    """The trusted code that holds a key and calls one outside service."""

    name: str
    account: str
    timeout: float  # the longest it waits for an answer, in seconds

    async def send(self, payload: str, key: str, in_time: Callable[[], bool]) -> Evidence:
        """Send once. Ask `in_time` right before, and if it is too late send nothing: `NOT_STARTED`."""
        ...

    async def look_up(self, payload: str, key: str) -> Evidence | None:
        """Ask about an earlier request. None if the answer proves nothing. It never sends."""
        ...


class Worker:
    def __init__(
        self, dsn: str, policy: Policy, programs: Iterable[Program], adapters: Iterable[Adapter], *,
        poll: float = 0.2, retry_pause: float = 1.0, max_running: int = 16, send_within: float = 60.0,
    ) -> None:  # fmt: skip
        """`send_within` is how long after its admission a send may still start, in seconds."""
        if send_within <= 0:
            raise ValueError("a send needs time to start")
        self.id = uuid.uuid4()
        self.dsn, self.policy = dsn, policy
        self.programs = {program.contract: program for program in programs}
        self.adapters = {f"{adapter.name}:{adapter.account}": adapter for adapter in adapters}
        self.poll, self.retry_pause, self.max_running = poll, retry_pause, max_running
        self.send_within = send_within
        self.margin = send_within + max((adapter.timeout for adapter in self.adapters.values()), default=0.0)
        self.running: dict[uuid.UUID, asyncio.Task[None]] = {}  # by Activation
        self.sending: dict[uuid.UUID, asyncio.Task[None]] = {}  # by action attempt; also questions about one
        self.failures: dict[uuid.UUID, str] = {}  # why a run gave no answer
        self.asked: dict[uuid.UUID, tuple[int, float]] = {}  # how often we asked, and when to ask again

    async def run(self, *, until_idle: bool = False) -> None:
        """Work until stopped. With `until_idle`, return once nothing is due now."""
        pause = 0.1
        while True:
            try:
                db = await connect(self.dsn)
                try:
                    await effects.take_admission_lock(db)
                    pause = 0.1
                    return await self._serve(db, until_idle)
                finally:
                    db.terminate()
            except LOST as error:
                log.warning("lost the database, trying again: %s", error)
                await asyncio.sleep(pause)
                pause = min(pause * 2, 5)

    async def _serve(self, db: Db, until_idle: bool) -> None:
        contracts = list(self.programs)
        if missing := await recovery.hold_unknown(db, contracts):
            log.warning("%s open Executions need a program that this worker does not have", missing)
        while True:
            for tasks in (self.running, self.sending):
                for key in [key for key, task in tasks.items() if task.done()]:
                    del tasks[key]
            busy = await lifecycle.expire(db) > 0
            for activation in await recovery.unanswered(db, contracts, self.running):
                busy = True
                await self._run_again(db, activation)
            while len(self.running) < self.max_running:
                handed = await exchange.dispatch(db, contracts)
                if handed is None:
                    break
                self._start(*handed)
            while True:
                asked = _clocks()  # before the admission, so its own time counts too
                send = await effects.admit(
                    db, self.policy, self.id, self.adapters, self.retry_pause, margin=self.margin
                )  # fmt: skip
                if send is None:
                    break
                busy = True
                if isinstance(send, Send):
                    self.sending[send.attempt] = asyncio.create_task(self._deliver(send, asked))
            busy = await self._reconcile(db) or busy
            await self._interrupt(db)
            tasks = [*self.running.values(), *self.sending.values()]
            if tasks:
                await asyncio.wait(tasks, timeout=self.poll, return_when=asyncio.FIRST_COMPLETED)
            elif not busy:
                if until_idle:
                    return
                await asyncio.sleep(self.poll)

    # ------------------------------------------------------------------ running agents

    def _start(self, activation: Activation, token: str) -> None:
        self.running[uuid.UUID(activation.activation_id)] = asyncio.create_task(self._activate(activation, token))

    async def _run_again(self, db: Db, activation: uuid.UUID) -> None:
        contract = await value(
            db,
            "select e.runtime_contract from execution e join activation a on a.execution = e.id where a.id = $1",
            activation,
        )
        reason = self.failures.pop(activation, "Its worker stopped before it answered")
        handed = await recovery.run_again(db, activation, repeatable=self.programs[contract].repeatable, reason=reason)
        if handed is not None:
            self._start(*handed)

    async def _activate(self, activation: Activation, token: str) -> None:
        here = uuid.UUID(activation.activation_id)
        try:
            answer = await self.programs[activation.runtime_contract].run(activation)
            outcome = {
                "execution_id": activation.execution_id,
                "activation_id": activation.activation_id,
                "base_progress_revision": activation.base_progress_revision,
                **answer,
            }
            await self._until_answered(lambda db: exchange.accept_outcome(db, self.policy, outcome, token))
        except Refused as refusal:
            if refusal.code == "invalid":
                self.failures[here] = f"Its answer was refused: {refusal.message}"
            log.warning("Outcome of %s refused (%s): %s", here, refusal.code, refusal.message)
        except Exception as error:
            self.failures[here] = f"The program failed: {type(error).__name__}: {error}"[:500]
            log.exception("the program failed in %s", here)

    async def _interrupt(self, db: Db) -> None:
        """Stop computing for an Execution that was cancelled. The Kernel would refuse the answer anyway."""
        if self.running:
            for row in await db.fetch(
                "select id from activation where id = any($1) and state = 'cancelled'", list(self.running)
            ):
                self.running[row["id"]].cancel()

    async def _until_answered[T](self, decision: Callable[[Db], Awaitable[T]]) -> T:
        """Submit the same thing until the Kernel decides. Silence and a lost connection are not a decision."""
        pause = 0.1
        while True:
            try:
                db = await connect(self.dsn)
                try:
                    return await decision(db)
                finally:
                    db.terminate()
            except LOST as error:
                log.warning("no answer from the database, submitting again: %s", error)
                await asyncio.sleep(pause)
                pause = min(pause * 2, 5)

    # -------------------------------------------------------------------- acting outside

    async def _deliver(self, send: Send, asked: tuple[float, float]) -> None:
        """Send one attempt that this worker admitted, once, and report what came back."""
        adapter = self.adapters[f"{send.adapter}:{send.account}"]
        try:
            evidence = await adapter.send(
                send.payload, str(send.action), lambda: _passed(asked) <= self.send_within
            )  # fmt: skip
        except Exception as error:
            log.exception("the adapter failed; the action may have run")
            evidence = Evidence("unknown", note=f"the adapter failed: {type(error).__name__}")
        if evidence.certainty == "unknown" and send.can_look_up:
            found = await self._ask(adapter, send.attempt, send.payload, str(send.action))
            if found is not None:
                return await self._report(send.attempt, adapter, _found(found), found)
        await self._report(send.attempt, adapter, "reply", evidence)

    async def _ask(self, adapter: Adapter, attempt: uuid.UUID, payload: str, key: str) -> Evidence | None:
        count = self.asked.get(attempt, (0, 0.0))[0]
        pause = min(self.retry_pause * 2**count, effects.MAX_RETRY_PAUSE)
        try:
            return await adapter.look_up(payload, key)
        except Exception:
            log.exception("could not ask about %s", attempt)
            return None
        finally:
            self.asked[attempt] = (count + 1, time.monotonic() + pause)

    async def _report(self, attempt: uuid.UUID, adapter: Adapter, key: str, evidence: Evidence) -> None:
        try:
            await self._until_answered(
                lambda db: effects.settle(
                    db, attempt, key=key, adapter=adapter.name, account=adapter.account, evidence=evidence
                )
            )
        except Refused as refusal:
            log.error("evidence about %s refused (%s): %s", attempt, refusal.code, refusal.message)
            await self._until_answered(lambda db: effects.lose(db, attempt))  # an unusable answer proves nothing

    async def _reconcile(self, db: Db) -> bool:
        """Find out about attempts with no known result. It asks, and never sends again to find out."""
        lost = False
        for row in await effects.uncertain(db):
            if row["id"] in self.sending:
                continue
            adapter = self.adapters.get(f"{row['adapter']}:{row['account']}")
            if row["can_look_up"] and adapter is not None:
                if time.monotonic() >= self.asked.get(row["id"], (0, 0.0))[1]:
                    self.sending[row["id"]] = asyncio.create_task(self._look_again(row, adapter))
            elif row["certainty"] == "may have run":
                await effects.lose(db, row["id"])
                lost = True
        return lost

    async def _look_again(self, row: asyncpg.Record, adapter: Adapter) -> None:
        found = await self._ask(adapter, row["id"], row["payload"], str(row["action"]))
        if found is not None:
            await self._report(row["id"], adapter, _found(found), found)
        elif row["certainty"] == "may have run":
            await self._until_answered(lambda db: effects.lose(db, row["id"]))
