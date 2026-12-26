"""A worker that freezes between the admission and the send (docs/architecture/rules/effects.md)."""

import asyncio
import os
import signal
import subprocess
import sys
import threading
from contextlib import asynccontextmanager, contextmanager
from typing import Any

import pytest
from bench import Bench, case
from fakes.email.fake_email import EmailServiceState, FakeEmailServer

from arrokothi.adapters.email import EmailAdapter
from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.kernel.effects import canonical
from arrokothi.worker import Worker

# The real worker process. Right before its first send it stops itself, as if the machine went to sleep.
FREEZING = """
import signal, sys, threading
from arrokothi.adapters.email import EmailAdapter
from arrokothi.lab import main
send = EmailAdapter._send
def freeze(self, *args):
    EmailAdapter._send = send
    signal.pthread_kill(threading.get_ident(), signal.SIGSTOP)  # this thread goes no further, on Linux too
    return send(self, *args)
EmailAdapter._send = freeze
sys.argv = ["arrokothi", "work", "--until-idle"]
main()
"""


@contextmanager
def email_service():
    state = EmailServiceState(":memory:")
    with FakeEmailServer(("127.0.0.1", 0), state, quiet=True) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield state, f"http://127.0.0.1:{server.server_address[1]}"
        finally:
            server.shutdown()
            state.close()


async def approved(b: Bench, url: str) -> tuple[str, Worker]:
    worker = Worker(
        b.dsn, b.policy, [ScriptedLeadAgent()], [EmailAdapter(url, "leads-mailbox")], poll=0.02, retry_pause=0
    )
    made = (await b.new(b.db, "k", "I am Zoe, 555-0100"))["execution_id"]
    await worker.run(until_idle=True)
    [item] = await b.inbox(b.db)
    await b.yes(item["request"]["action_id"])
    return made, worker


@asynccontextmanager
async def frozen(b: Bench, url: str, within: str):
    env = {
        **os.environ, "ARROKOTHI_DATABASE": b.dsn, "ARROKOTHI_EMAIL_URL": url,
        "ARROKOTHI_SEND_WITHIN": within, "ARROKOTHI_RETRY_PAUSE": "0",
    }  # fmt: skip
    process = subprocess.Popen(  # noqa: ASYNC220
        [sys.executable, "-c", FREEZING], env=env, stdout=subprocess.DEVNULL
    )
    try:
        _, status = await asyncio.to_thread(os.waitpid, process.pid, os.WUNTRACED)
        assert os.WIFSTOPPED(status), "the worker ended before its send"
        yield process
    finally:
        process.kill()
        process.wait()


async def wake(process: subprocess.Popen) -> None:
    os.kill(process.pid, signal.SIGCONT)
    assert await asyncio.to_thread(process.wait, 20) == 0


def attempts(record: dict[str, Any]) -> list[str]:
    [action] = record["actions"]
    return [attempt["certainty"] for attempt in action["attempts"]]


@case
async def test_a_worker_that_slept_does_not_start_an_old_send(b: Bench):
    with email_service() as (service, url):
        made, _ = await approved(b, url)
        async with frozen(b, url, "1") as process:
            await asyncio.sleep(1.2)
            await wake(process)
        record = await b.record(made)
        assert attempts(record) == ["not started", "success"]  # one yes, and it still went out
        assert record["state"] == "COMPLETED" and len(service.get_ledger()) == 1


@pytest.mark.parametrize(("within", "emails"), [("1", 1), ("60", 2)], ids=["too late", "still in time"])
def test_a_worker_that_wakes_after_the_service_forgot_the_key(dsn: str, within: str, emails: int):
    """The second row is the case that version 1 accepts. It also shows that the first row tests something."""

    @case
    async def body(b: Bench) -> None:
        with email_service() as (service, url):
            made, other = await approved(b, url)
            await b.db.execute(
                "update operation set contract = $1", canonical({**b.operation, "same_key_once_for": 86400})
            )
            async with frozen(b, url, within) as process:
                await b.db.execute(
                    "select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() "
                    "and pid <> pg_backend_pid()"
                )
                await other.run(until_idle=True)  # it takes over, and tries again with the same key
                assert attempts(await b.record(made)) == ["unknown", "success"]
                service.update_control({"idempotency": "ignore"})  # the service forgets the key
                await asyncio.sleep(1.2)
                await wake(process)
            record = await b.record(made)
            assert attempts(record) == ["not started" if emails == 1 else "success", "success"]
            assert record["actions"][0]["certainty"] == "success" and not record["actions"][0]["disputed"]
            assert len(service.get_ledger()) == emails

    body(dsn)
