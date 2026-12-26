"""CLI children, one loopback provider pair and one cloned database per cut."""

import asyncio
import contextlib
import json
import multiprocessing
import os
import signal
import threading
import traceback
import uuid
from collections import Counter
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

import asyncpg
from fakes.model.as_gemini import GeminiHandler
from fakes.model.fake_model import Handler, provider
from provider import model as model_name
from provider import pick, price

from arrokothi.adapters.email import EmailAdapter

from .harness import CORRECTION, Seed, database, query, service
from .launcher import CTX, WORK, Child, _process_lock, invoke
from .oracle import check_record

# Share only imports. Every CLI process constructs its own Lab and connections.
multiprocessing.set_forkserver_preload(
    ["arrokothi.lab", "arrokothi.agents.loop", "arrokothi.gateway.anthropic", "arrokothi.gateway.google"]
)

LEAD = "I am Zoe. I need a quote. Call 555-0100."
NEW = ("new", "lead", LEAD)
INBOX = ("inbox",)


def instrument(pipe, target, late):
    from arrokothi.gateway.base import Gateway, _Metered

    steps, counts, lock = [], Counter(), threading.Lock()
    call = 0
    metering = None

    def point(label):
        # Address a particular SQL statement by occurrence. A concurrent
        # scheduler poll cannot displace an HTTP boundary or a settlement.
        with lock:
            counts[label] += 1
            step = (label, counts[label])
            steps.append(step)
            if step == target:
                pipe.send(("killed", steps))
                os.kill(os.getpid(), signal.SIGKILL)

    def wrap(method):
        async def counted(self, query, *args, **kwargs):
            result = await method(self, query, *args, **kwargs)
            scope = f"model {call}" if asyncio.current_task() is metering else "db"
            point(f"{scope} {method.__name__} {' '.join(query.split())[:100]}")
            return result

        return counted

    for name in ("execute", "fetch", "fetchrow", "fetchval"):
        setattr(asyncpg.Connection, name, wrap(getattr(asyncpg.Connection, name)))

    meter = _Metered.handle_async_request
    send = Gateway.send
    email = EmailAdapter._send

    async def counted_call(self, request):
        nonlocal call, metering
        call += 1
        metering = asyncio.current_task()
        try:
            return await meter(self, request)
        finally:
            metering = None

    async def counted_send(self, request, content, seconds):
        point(f"model {call} before HTTP")
        try:
            # Let the client leave before the late reply without a minutes-long wait.
            return await send(self, request, content, seconds=0.25 if late and call == 1 else seconds)
        finally:
            point(f"model {call} after HTTP")

    def counted_email(self, *args):
        point("before email")
        result = email(self, *args)
        point("after email")
        return result

    _Metered.handle_async_request = counted_call
    Gateway.send = counted_send
    EmailAdapter._send = counted_email
    return steps


def launch(pipe, env, commands, target, log, late):
    os.environ.update(env)
    with open(log, "a", buffering=1) as stream, contextlib.redirect_stderr(stream):
        try:
            steps = instrument(pipe, target, late) if target or late else []
            replies = []
            for command in commands:
                reply = invoke(command)
                print(json.dumps(reply), file=stream)
                replies.append(reply)
            pipe.send(("done", steps, replies))
        except BaseException:
            pipe.send(("error", traceback.format_exc()))
            raise


class Case:
    def __init__(self, env, model, mail, folder, key, reservations):
        self.env, self.model, self.mail = env, model, mail
        self.dsn = env["ARROKOTHI_DATABASE"]
        self.log, self.key = folder / "cli.log", key
        self.cap = int(Decimal(env["ARROKOTHI_SPENDING_CAP"]) * 10**9)
        self.reservations = dict(reservations)
        self.model.observe = self.observe

    def observe(self, call):
        # The worker cannot yet have received a reply. Read committed
        # reservations on a separate connection from the provider thread.
        rows = asyncio.run(
            query(
                self.dsn,
                "select c.position, c.charged, c.state, s.charged total from model_call c "
                "join spending s using (execution) order by c.position desc limit 1",
            )
        )
        if rows:
            row = rows[0]
            self.reservations[row["position"]] = (row["charged"], row["state"], row["total"])

    @contextlib.contextmanager
    def start(self, *commands, target=None, late=False):
        reader, writer = CTX.Pipe(duplex=False)
        process = CTX.Process(target=launch, args=(writer, self.env, commands, target, self.log, late))
        with reader, writer:
            with _process_lock:
                process.start()
            writer.close()
            try:
                yield Child(process, reader, self.dsn)
            finally:
                with _process_lock:
                    if process.is_alive():
                        process.kill()
                    process.join(5)
                    process.close()

    def run(self, *commands, **options):
        with self.start(*commands, **options) as child:
            return child.receive()

    def audit(self, record):
        assert self.key not in self.log.read_text()
        assert self.key not in repr(self.model.ledger)
        calls, charged = asyncio.run(audit_database(self.dsn, self.key))
        assert sum(c.billed for c in self.model.ledger) <= charged <= self.cap
        assert sum(row["charged"] for row in calls) == charged
        if calls:
            assert record["model"]["calls"] == len(calls)
            assert record["model"]["charged"] == f"${charged / 10**9:.4f}"
        else:
            assert record["model"] is None
        assert len(self.reservations) == len(self.model.ledger)
        subtotal = 0
        sent = iter(self.model.ledger)
        for row in calls:
            paid = row["charged"]
            subtotal += paid
            if row["position"] not in self.reservations:
                # Killed after COMMIT but before the provider saw anything.
                assert row["state"] == "sent" and paid >= 4096 * price().output
                continue
            call = next(sent)
            amount, state, total = self.reservations[row["position"]]
            assert state == "sent" and total == subtotal - paid + amount and total <= self.cap
            assert (
                amount
                >= call.request["max_tokens"] * price().output
                + call.answer.get("usage", {}).get("input_tokens", 0) * price().input
            )
            if row["state"] == "sent" or call.mode in ("half", "drop", "late", "502"):
                assert paid == amount
            else:
                assert paid == call.billed
        assert next(sent, None) is None


async def audit_database(dsn, key):
    db = await asyncpg.connect(dsn, timeout=5)
    try:
        tables = await db.fetch("select quote_ident(tablename) from pg_tables where schemaname='public'")
        sql = " union all ".join(f"select row_to_json(t)::text from public.{row[0]} t" for row in tables)
        for row in await db.fetch(sql):
            assert key not in row[0]
        rows = await db.fetch("select * from model_call order by position")
        return rows, await db.fetchval("select coalesce(sum(charged),0) from spending")
    finally:
        await db.close()


@contextlib.contextmanager
def case(template, *modes, cap="0.50", previous=None):
    with (
        TemporaryDirectory(dir=".") as tmp,
        database(template) as dsn,
        service(dsn) as (env, mail),
    ):
        folder = Path(tmp).resolve()
        key = "invented-" + uuid.uuid4().hex
        path = folder / "model.key"
        path.write_text(key + "\n")
        path.chmod(0o600)
        history = previous.model.ledger if previous else ()
        with provider(key, *modes, history=history, handler=pick(claude=Handler, gemini=GeminiHandler)) as model:
            env.update(
                ARROKOTHI_MODEL=model_name(),
                ARROKOTHI_MODEL_URL=model.url,
                ARROKOTHI_MODEL_KEY_FILE=str(path),
                ARROKOTHI_SPENDING_CAP=cap,
            )
            run = Case(env, model, mail, folder, key, previous.reservations if previous else {})
            if previous is None:
                run.run(("setup",))
            yield run


def waiting(run, seed, record, corrected=False):
    inputs = (LEAD, CORRECTION) if corrected else (LEAD,)
    assert not check_record(record, run.mail, inputs=inputs)
    assert record["id"] == seed.execution and record["state"] == "WAITING"
    assert len(record["actions"]) == len(inputs)
    last = record["actions"][-1]
    assert last["disposition"] == "waiting for approval"
    assert last["id"] in record["waits_for"]["actions"]
    number = "555-0200" if corrected else "555-0100"
    assert last["arguments"]["body"] == f"Zoe at {number} needs a quote."
    if corrected:
        assert record["actions"][0]["disposition"] == "withdrawn"
    assert all(item["payload"]["text"] == "Waiting for approval." for item in record["emissions"])
    run.audit(record)


def prepare(run, stage):
    seed = Seed(run.dsn.rsplit("/", 1)[1], "none")
    seed.execution = run.run(NEW)[0]["execution_id"]
    if stage != "lead":
        _, record, (seed.approval,) = run.run(WORK, seed.show, INBOX)
        waiting(run, seed, record)
        run.run(seed.say)
    if stage in ("yes", "send"):
        _, record, (seed.approval,) = run.run(WORK, seed.show, INBOX)
        waiting(run, seed, record, True)
    if stage == "send":
        assert run.run(seed.decide())[0]["approved"]
    return seed
