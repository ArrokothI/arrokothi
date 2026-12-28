"""What the tests share: a way to act out one side of the Kernel's protocol by hand."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any

import asyncpg
import pytest

from arrokothi.errors import Refused
from arrokothi.kernel import effects, exchange
from arrokothi.kernel.effects import Evidence
from arrokothi.kernel.exchange import Activation
from arrokothi.kernel.store import connect
from arrokothi.lab import Lab

CONTRACT = "scripted-lead-agent/1"
MESSAGES = {"step": "await", "wait": {"inputs": ["message"]}}
EMAIL = {"to": "owner@example.test", "subject": "New lead", "body": "Zoë, 555-0100"}


class Bench(Lab):
    """The lab's deployment on one test database, with the Runtime played by the test."""

    db: asyncpg.Connection

    async def activation(self) -> tuple[Activation, str]:
        handed = await exchange.dispatch(self.db, [CONTRACT])
        assert handed is not None, "nothing is READY"
        return handed

    def outcome(self, activation: Activation, next: Any = MESSAGES, **parts: Any) -> dict:
        return {
            "execution_id": activation.execution_id,
            "activation_id": activation.activation_id,
            "base_progress_revision": activation.base_progress_revision,
            "progress": {"seen": len(activation.events)},
            "next": next,
            **parts,
        }

    async def accept(self, outcome: Any, token: str) -> dict:
        return await exchange.accept_outcome(self.db, self.policy, outcome, token)

    async def answer(self, next: Any = MESSAGES, **parts: Any) -> tuple[Activation, dict]:
        """Run the one READY Execution for one exchange."""
        activation, token = await self.activation()
        return activation, await self.accept(self.outcome(activation, next, **parts), token)

    def email(self, key: str = "email-1", **changes: Any) -> dict:
        version = self.operation["version"]
        return {"key": key, "operation": "send_email", "version": version, "arguments": {**EMAIL, **changes}}

    async def propose(self, *effects: dict, text: str = "hello") -> tuple[str, Activation, list[str]]:
        """A new Execution whose first Outcome proposes emails and waits for them and for messages."""
        proposals = effects or (self.email(),)
        await self.new(self.db, f"key-{text}", text)
        wait = {"inputs": ["message"], "effects": [{"key": e["key"]} for e in proposals]}
        activation, answer = await self.answer({"step": "await", "wait": wait}, effects=list(proposals))
        return activation.execution_id, activation, list(answer["effects"].values())

    async def yes(self, action: str, yes: bool = True, key: str = "decision-1") -> dict:
        shown = {item["request"]["action_id"]: item["request_hash"] for item in await self.inbox(self.db)}
        return await self.decide(self.db, action, key, shown.get(action, "gone"), yes)

    async def admit(self, margin: float = 0) -> Any:
        await effects.take_admission_lock(self.db)
        return await effects.admit(self.db, self.policy, self.worker().id, ["email:leads-mailbox"], 0, margin=margin)

    async def settle(self, attempt: Any, certainty: str, key: str = "reply", **more: Any) -> str:
        result = {"message_id": "m-1"} if certainty == "success" else None
        evidence = Evidence(certainty, more.pop("result", result), more.pop("note", None))
        owner = {"adapter": "email", "account": "leads-mailbox"} | more
        return await effects.settle(self.db, attempt, key=key, evidence=evidence, **owner)

    async def record(self, execution: str) -> dict:
        return await self.show(self.db, execution)


class Breaks:
    """A connection that is gone before one of its statements."""

    def __init__(self, db: Any, after: int) -> None:
        self.db, self.left = db, after

    def __getattr__(self, name: str) -> Any:
        found = getattr(self.db, name)
        if name not in ("execute", "fetch", "fetchrow", "fetchval"):
            return found

        async def statement(*given: Any) -> Any:
            if self.left == 0:
                raise ConnectionError("gone")
            self.left -= 1
            return await found(*given)

        return statement


@asynccontextmanager
async def refused(code: str, text: str = ""):
    with pytest.raises(Refused) as caught:
        yield caught
    assert caught.value.code == code, caught.value.message
    assert text in caught.value.message


def case(test: Callable[[Bench], Awaitable[None]]) -> Callable[[str], None]:
    """Run an async test with a Bench on a database of its own."""

    def run(dsn: str) -> None:
        async def body() -> None:
            bench = Bench()
            bench.dsn = dsn
            bench.db = await connect(dsn)
            try:
                await test(bench)
            finally:
                await bench.db.close()

        asyncio.run(body())

    run.__name__, run.__doc__ = test.__name__, test.__doc__
    return run
