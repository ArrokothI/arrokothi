"""What a worker finds and what it cannot use (docs/architecture/rules/recovery.md)."""

from __future__ import annotations

import asyncio
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from bench import Bench, case

from arrokothi.adapters.email import EmailAdapter
from arrokothi.agents.scripted import ScriptedLeadAgent
from arrokothi.kernel.effects import Evidence, canonical
from arrokothi.worker import Worker

SENT = Evidence("success", {"message_id": "m-1"})


class ChangingLookupEmail:
    """First lookup returns an inconclusive failure (downgraded to unknown); second returns success."""

    name, account, timeout = "email", "leads-mailbox", 1.0

    def __init__(self) -> None:
        self.sent: list[tuple[str, str]] = []
        self.lookups = 0

    async def send(self, payload: str, key: str, in_time: Any) -> Evidence:
        self.sent.append((key, payload))
        return Evidence("unknown", note="timeout")

    async def look_up(self, payload: str, key: str) -> Evidence | None:
        self.lookups += 1
        if self.lookups == 1:
            # Under proves_failure=False, _accept_evidence downgrades this to 'unknown' under key='lookup'.
            return Evidence("failure", note="not delivered yet")
        return SENT


@case
async def test_reconcile_lookup_does_not_conflict_with_earlier_lookup(b: Bench):
    """Asking again can find something else than the last time."""
    await b.db.execute(
        "update operation set contract = $1",
        canonical({**b.operation, "can_look_up": True, "proves_failure": False}),
    )
    email = ChangingLookupEmail()
    made = (await b.new(b.db, "k", "I am Zoë, 555-0100"))["execution_id"]
    await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [email], poll=0.02, retry_pause=0.01).run(until_idle=True)
    [item] = await b.inbox(b.db)
    await b.yes(item["request"]["action_id"])

    work = asyncio.create_task(
        Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [email], poll=0.02, retry_pause=0.01).run()
    )
    try:
        async with asyncio.timeout(2.0):
            while True:
                record = await b.record(made)
                if record["state"] == "COMPLETED":
                    break
                await asyncio.sleep(0.02)
    except TimeoutError:
        record = await b.record(made)
        raise AssertionError(
            f"lookup conflicted on reused key='lookup'; after {email.lookups} lookups, "
            f"state={record['state']}, certainty={record['actions'][0]['certainty']}"
        ) from None
    finally:
        work.cancel()


@case
async def test_unrepresentable_email_reply_does_not_leave_attempt_stuck_may_have_run(b: Bench):
    """An answer that cannot be stored leaves the result unknown, so a person can report on it."""

    class SurrogateReply(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            self.rfile.read(int(self.headers["Content-Length"]))
            body = b'{"message_id": "\\ud800"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            body = b'{"status": "sent", "message_id": "\\ud800"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            pass

    await b.db.execute("update operation set contract = $1", canonical({**b.operation, "can_look_up": True}))
    server = ThreadingHTTPServer(("127.0.0.1", 0), SurrogateReply)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        adapter = EmailAdapter(f"http://127.0.0.1:{server.server_address[1]}", "leads-mailbox")
        made = (await b.new(b.db, "k", "I am Zoë, 555-0100"))["execution_id"]
        await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [adapter], poll=0.02, retry_pause=0.01).run(
            until_idle=True
        )
        [item] = await b.inbox(b.db)
        await b.yes(item["request"]["action_id"])

        work = asyncio.create_task(
            Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [adapter], poll=0.02, retry_pause=0.01).run()
        )
        try:
            async with asyncio.timeout(1.5):
                while True:
                    record = await b.record(made)
                    if record["actions"][0]["certainty"] not in ("no attempt", "may have run"):
                        break
                    await asyncio.sleep(0.02)
        except TimeoutError:
            record = await b.record(made)
            raise AssertionError(
                f"attempt stayed stuck in {record['actions'][0]['certainty']!r}; "
                "neither settled nor marked unknown, and resolve() cannot run"
            ) from None
        finally:
            work.cancel()
    finally:
        server.shutdown()
        server.server_close()


@case
async def test_missing_runtime_contract_holds_execution_with_reason(b: Bench):
    """Without its program an Execution is held with a visible reason, until the program is back."""

    class UpgradedAgent:
        contract = "scripted-lead-agent/2"
        repeatable = True

        async def run(self, activation: Any) -> dict:
            return {"progress": None, "next": {"step": "complete", "result": "v2"}}

    made = (await b.new(b.db, "k", "hello"))["execution_id"]
    # Execution is dispatched under scripted-lead-agent/1, then the worker crashes before answering.
    await b.activation()

    # The restarted worker only has scripted-lead-agent/2.
    await Worker(b.dsn, b.policy, [UpgradedAgent()], [], poll=0.02, retry_pause=0.01).run(until_idle=True)

    record = await b.record(made)
    assert record["state"] == "RUNNING"
    assert record["held"] is not None, "Execution with missing runtime_contract was silently ignored instead of held"
    assert record["permitted_next"] == ["cancel"]

    # Once a worker has the program again, the Execution goes on by itself.
    await Worker(b.dsn, b.policy, [ScriptedLeadAgent()], [], poll=0.02, retry_pause=0.01).run(until_idle=True)
    record = await b.record(made)
    assert record["state"] == "WAITING" and record["held"] is None
