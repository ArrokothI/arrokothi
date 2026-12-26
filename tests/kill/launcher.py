"""Run python -m arrokothi in a disposable child. Patches never reach a recovery command."""

import asyncio
import contextlib
import io
import json
import multiprocessing
import os
import runpy
import signal
import sys
import threading
import traceback

import asyncpg

from arrokothi.adapters.email import EmailAdapter

CTX = multiprocessing.get_context("forkserver")
multiprocessing.set_forkserver_preload(["arrokothi.lab", "asyncpg"])
WORK = ("work", "--until-idle")

# Process.start polls other children. Don't let it read a forkserver exit status
# concurrently with join on a different case's thread.
_process_lock = threading.Lock()


def instrument(pipe, target):
    # The adapter runs on a thread while the event loop continues to query Postgres.
    lock = threading.Lock()
    steps = []

    def point(label):
        with lock:
            steps.append(label)
            if len(steps) == target or (target == "lose rejection" and label == "after _send (failure)"):
                pipe.send(("killed", steps))
                os.kill(os.getpid(), signal.SIGKILL)
            if target == "freeze" and label == "before _send":
                pipe.send(("stopped", steps))
                os.kill(os.getpid(), signal.SIGSTOP)

    def wrap(method):
        async def counted(self, query, *args, **kwargs):
            reply = await method(self, query, *args, **kwargs)
            point(f"{method.__name__} {' '.join(query.split())[:80]}")
            return reply

        return counted

    for name in ("execute", "fetch", "fetchrow", "fetchval"):
        setattr(asyncpg.Connection, name, wrap(getattr(asyncpg.Connection, name)))

    send = EmailAdapter._send

    def counted_send(self, payload, key, in_time):
        point("before _send")
        result = send(self, payload, key, in_time)
        point(f"after _send ({result.certainty})")
        return result

    EmailAdapter._send = counted_send
    return steps


def invoke(argv):
    sys.argv = ["arrokothi", *argv]
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            runpy.run_module("arrokothi", run_name="__main__", alter_sys=True)
        except SystemExit as error:
            if error.code not in (0, 2):
                raise
    return json.loads(out.getvalue())


def launch(pipe, env, commands, target, barrier):
    try:
        os.environ.update(env)
        steps = instrument(pipe, target) if target else []
        if barrier is not None:
            barrier.wait(timeout=15)
        replies = [invoke(argv) for argv in commands]
        pipe.send(("done", steps, replies))
    except BaseException:
        pipe.send(("error", traceback.format_exc()))
        raise


async def finished(dsn):
    """Wait until Postgres is done with a killed process. It still carries out a COMMIT that had reached it."""
    db = await asyncpg.connect(dsn, timeout=5)
    try:
        async with asyncio.timeout(15):
            while await db.fetchval(
                "select exists (select from pg_stat_activity where datname = current_database() "
                "and backend_type = 'client backend' and pid <> pg_backend_pid())"
            ):
                await asyncio.sleep(0.01)
    finally:
        await db.close()


class Child:
    def __init__(self, process, pipe, dsn):
        self.process = process
        self.pipe = pipe
        self.dsn = dsn
        self.steps = []
        self.killed = False

    def receive(self, timeout=20):
        assert self.pipe.poll(timeout), f"CLI timed out, pid {self.process.pid}"
        message = self.pipe.recv()
        status, self.steps = message[:2]
        assert status != "error", self.steps
        if status == "stopped":
            return
        with _process_lock:
            self.process.join(5)
        self.killed = status == "killed"
        assert self.process.exitcode == (-signal.SIGKILL if self.killed else 0), self.process.exitcode
        if not self.killed:
            return message[2]
        asyncio.run(finished(self.dsn))


@contextlib.contextmanager
def start(env, *commands, target=None, barrier=None):
    reader, writer = CTX.Pipe(duplex=False)
    process = CTX.Process(target=launch, args=(writer, env, commands, target, barrier))
    with reader, writer:
        with _process_lock:
            process.start()
        writer.close()
        try:
            yield Child(process, reader, env["ARROKOTHI_DATABASE"])
        finally:
            with _process_lock:
                if process.is_alive():
                    process.kill()
                process.join(5)
                process.close()


def run(env, *commands):
    with start(env, *commands) as child:
        replies = child.receive()
    for argv, reply in zip(commands, replies, strict=True):
        assert "refused" not in reply, (argv, reply)
    return replies


def repeat(env, command, original):
    reply, again = run(env, command, command)
    assert reply == again
    if original is not None:
        assert original == [reply]
    return reply
