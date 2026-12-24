"""Isolate each cut, including the provider, even when the template contains an approved action."""

import asyncio
import json
import os
import threading
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass

import asyncpg
from fakes.email.fake_email import EmailServiceState, FakeEmailHandler, FakeEmailServer

from .launcher import WORK, run, start

SERVER = os.environ.get("ARROKOTHI_TEST_SERVER", "postgresql://postgres:dev@127.0.0.1:54330")
LEAD = "I am Zoe, call me on 555-0100"
NEW = ("new", "visitor-1", LEAD)
CORRECTION = "Correction, my number is 555-0200"


async def query(dsn, sql, *args):
    db = await asyncpg.connect(dsn, timeout=5)
    try:
        return await db.fetch(sql, *args, timeout=15)
    finally:
        await db.close()


@contextmanager
def database(template, server=SERVER):
    name = "s1_kill_" + uuid.uuid4().hex
    admin = f"{server}/postgres"
    asyncio.run(query(admin, f"create database {name} template {template}"))
    try:
        yield f"{server}/{name}"
    finally:
        asyncio.run(query(admin, f"drop database {name} with (force)"))


def settings(dsn, url, promise):
    return {
        "ARROKOTHI_DATABASE": dsn,
        "ARROKOTHI_EMAIL_URL": url,
        "ARROKOTHI_EMAIL_SAME_KEY_ONCE": str(int(promise == "once")),
        "ARROKOTHI_EMAIL_CAN_LOOK_UP": str(int(promise == "lookup")),
        "ARROKOTHI_RETRY_PAUSE": "0" if promise == "once" else "1",
        "ARROKOTHI_EMAIL_TIMEOUT": "5",
    }


@dataclass
class Seed:
    template: str
    promise: str
    execution: str = ""
    approval: dict | None = None

    @property
    def show(self):
        return ("show", self.execution)

    @property
    def say(self):
        return ("say", self.execution, "visitor-2", CORRECTION)

    @property
    def cancel(self):
        return ("cancel", self.execution, "stop")

    def decide(self, answer="yes"):
        return decision(self.approval, answer)


def decision(item, answer="yes"):
    return ("decide", item["request"]["action_id"], "owner", item["request_hash"], answer)


@contextmanager
def prepared(template, stage="approved", promise="none"):
    # No service is ever contacted in the seed. The first possible send is in a clone.
    with database(template) as dsn:
        env = settings(dsn, "http://127.0.0.1:1", promise)
        seed = Seed(dsn.rsplit("/", 1)[1], promise)
        if promise != "none":
            run(env, ("setup",))
        if stage != "empty":
            seed.execution = run(env, NEW)[0]["execution_id"]
        if stage in ("waiting", "approved"):
            _, (seed.approval,) = run(env, WORK, ("inbox",))
        if stage == "approved":
            assert run(env, seed.decide())[0]["approved"]
        yield seed


class Service(EmailServiceState):
    """Keep a count of calls as well. An empty ledger cannot detect a retried 500."""

    def __init__(self):
        super().__init__(":memory:")
        self.calls = []
        self.requests = []
        self.lookups = []
        self.delayed = []

    def consume_send_behavior(self):
        behavior = super().consume_send_behavior()
        self.calls.append(behavior[0])
        return behavior

    def lookup_send(self, key):
        found = super().lookup_send(key)
        self.lookups.append((key, found))
        return found

    def schedule_delayed_commit(self, **kwargs):
        entry = super().schedule_delayed_commit(**kwargs)
        self.delayed.append(entry)
        return entry

    def ledger(self):
        for entry in self.delayed:
            assert entry.done.wait(5), "provider still owes a commit"
        with urllib.request.urlopen(self.url + "/ledger", timeout=5) as response:
            return json.load(response)["sends"]


class ObserveRequests(FakeEmailHandler):
    """Capture even the requests which never reach the ledger."""

    def _read_json(self):
        data = super()._read_json()
        if self.path == "/send":
            self.server.state.requests.append((self.headers.get("Idempotency-Key"), data))
        return data


class HoldReply(Service):
    def __init__(self):
        super().__init__()
        self.committed = threading.Event()
        self.release = threading.Event()

    def commit_send(self, **kwargs):
        result = super().commit_send(**kwargs)
        self.committed.set()
        self.release.wait(30)
        return result


@contextmanager
def service(dsn, promise="none", mode="normal", provider=None):
    fake = provider or Service()
    controls = {"idempotency": "honor" if promise == "once" else "ignore", "mode": mode, "mode_count": 1}
    if mode == "delay_then_commit":
        controls["delay"] = 0.32
    fake.update_control(controls)
    with FakeEmailServer(("127.0.0.1", 0), fake, quiet=True) as http:
        http.RequestHandlerClass = ObserveRequests
        fake.url = f"http://127.0.0.1:{http.server_port}"
        env = settings(dsn, fake.url, promise)
        if mode == "delay_then_commit":
            env["ARROKOTHI_EMAIL_TIMEOUT"] = "0.08"
        thread = threading.Thread(target=http.serve_forever, args=(0.005,))
        thread.start()
        try:
            yield env, fake
        finally:
            http.shutdown()
            thread.join()
            fake.close()


def sweep(seed, command, check, mode="normal", before=None):
    """Try consecutive N in groups of six. Keep going after a bad recovery to report every cut."""

    def case(n):
        with database(seed.template) as dsn, service(dsn, seed.promise, mode) as (env, fake):
            if before:
                before(env, fake)
            with start(env, command, target=n) as child:
                original = child.receive()
            assert child.killed == (len(child.steps) == n)
            try:
                check(env, fake, original)
            except Exception as error:
                error.add_note(f"{command} {mode}/{seed.promise} N={n} last steps {child.steps[-4:]}")
                return child, error
            return child, None

    failures = []
    killed = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        first = 1
        while True:
            batch = list(pool.map(case, range(first, first + 6)))
            for n, (child, error) in enumerate(batch, first):
                if error is not None:
                    failures.append(error)
                if child.killed:
                    killed.append(n)
            if any(not child.killed for child, _ in batch):
                break
            first += 6
    gaps = sorted(set(range(1, killed[-1] + 1)) - set(killed))
    print(f"{command[0]} {seed.promise}/{mode} killed {len(killed)} points, last {killed[-1]}, gaps {gaps}")
    if failures:
        raise ExceptionGroup("recovery failures", failures)
