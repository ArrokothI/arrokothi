"""Drive the real Mac CLI in a short, private HOME. Never signal a PID from a file."""

import contextlib
import io
import os
import pwd
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

import asyncpg
import pytest

from .launcher import CTX, _process_lock, invoke

if sys.platform == "darwin":
    import psutil

mac = pytest.mark.skipif(sys.platform != "darwin", reason="bundled Postgres on macOS")
pytestmark = mac


def launch(pipe, path, argv, env, pause):
    for key in list(os.environ):
        if key.startswith("ARROKOTHI_"):
            del os.environ[key]
    os.environ.update(env, HOME=str(path))
    os.environ.pop("ARROKOTHI_DATABASE", None)
    steps = []
    stderr = io.StringIO()

    def point(label, pid=None):
        nonlocal pause
        if pause == label or (isinstance(pause, int) and len(steps) == pause):
            pause = None
            pipe.send(("paused", pid, steps))
            pipe.recv()

    def count(method):
        async def call(self, query, *args, **kwargs):
            reply = await method(self, query, *args, **kwargs)
            sql = " ".join(query.split())
            steps.append(sql[:80])
            if len(steps) == 1:
                point("connected")
            point("commit" if sql.rstrip(";") == "COMMIT" else "sql")
            return reply

        return call

    # Observe the OS tools, without assuming how the CLI coordinates its callers.
    class Observe(subprocess.Popen):
        def __init__(self, args, *a, **kw):
            tool = Path(args[0]).name
            self.phase = args[1] if tool == "pg_ctl" else tool
            point("before " + self.phase)
            super().__init__(args, *a, **kw)
            point("during " + self.phase, self.pid)

        def wait(self, *args, **kwargs):
            status = super().wait(*args, **kwargs)
            point("after " + self.phase)
            return status

    if isinstance(pause, str) and " " in pause:
        subprocess.Popen = Observe
    if pause:
        for name in ("execute", "fetch", "fetchrow", "fetchval"):
            setattr(asyncpg.Connection, name, count(getattr(asyncpg.Connection, name)))
    with contextlib.redirect_stderr(stderr):
        try:
            result = invoke(argv)
        except (Exception, SystemExit) as error:
            pipe.send(("error", f"{stderr.getvalue()}{type(error).__name__}: {error}", steps))
        else:
            pipe.send(("done", result, steps))


def alive(process):
    try:
        return process.is_running() and process.status() != psutil.STATUS_ZOMBIE
    except psutil.NoSuchProcess:
        return False


def kill_tree(parent, owned):
    # Freeze the parent first, so it cannot fork another process under us.
    def freeze(process):
        try:
            process.suspend()
            owned.add(process.pid)
            for child in process.children():
                freeze(child)
        except psutil.NoSuchProcess:
            return
        with contextlib.suppress(psutil.NoSuchProcess):
            process.kill()

    freeze(parent)


class Command:
    def __init__(self, process, pipe):
        self.process = process
        self.pipe = pipe

    def receive(self):
        assert self.pipe.poll(35), f"CLI timed out, pid {self.process.pid}"
        status, value, self.steps = self.pipe.recv()
        if status != "paused":
            with _process_lock:
                self.process.join(5)
                assert self.process.exitcode == 0
        return status, value

    def paused(self):
        status, value = self.receive()
        assert status == "paused", (status, value, self.steps[-3:])
        return value

    def resume(self):
        self.pipe.send("continue")

    def finish(self):
        status, reply = self.receive()
        assert status == "done" and "refused" not in reply, reply
        return reply

    def kill(self):
        with _process_lock:
            self.process.kill()
            self.process.join(5)
            assert self.process.exitcode == -signal.SIGKILL


def segments():
    """Map segment ID to (owner, attachments, creator PID) on Darwin."""
    rows = subprocess.check_output(["ipcs", "-ma"], text=True).splitlines()
    header = next(row.split() for row in rows if "NATTCH" in row)
    result = {}
    for row in rows:
        if row.startswith("m "):
            fields = dict(zip(header, row.split(), strict=False))
            result[int(fields["ID"])] = fields["OWNER"], int(fields["NATTCH"]), int(fields["CPID"])
    return result


class Home:
    def __init__(self, env=None):
        self.env = env or {}
        self.before = segments()
        self.path = Path(tempfile.mkdtemp(dir="/tmp", prefix="ak-"))
        self.root = self.path / ".config/arrokothi/postgres"
        self.data = self.root / "data"
        self.directories = {self.data.resolve()}
        self.owned = set()
        self.interrupted = False

    def __enter__(self):
        return self

    def copy(self, seed):
        # The documented backup is a copy with every command stopped.
        self.root.parent.mkdir(parents=True)
        subprocess.run(["cp", "-cR", seed.root, self.root], check=True)

    @contextlib.contextmanager
    def command(self, argv, pause=None, path=None):
        path = path or self.path
        self.directories.add((path / ".config/arrokothi/postgres/data").resolve())
        reader, writer = CTX.Pipe()
        process = CTX.Process(target=launch, args=(writer, path, argv, self.env, pause))
        with reader, writer:
            with _process_lock:
                process.start()
            writer.close()
            try:
                yield Command(process, reader)
            finally:
                with _process_lock:
                    if process.is_alive():
                        process.kill()
                    process.join(5)
                    process.close()

    def try_command(self, argv, path=None):
        with self.command(argv, path=path) as child:
            status, reply = child.receive()
            if status == "error" or "refused" in reply:
                return None, str(reply)
            return reply, ""

    def run(self, *commands, path=None):
        results = []
        for argv in commands:
            with self.command(argv, path=path) as child:
                results.append(child.finish())
            self.interrupted = False
        return results

    def servers(self):
        matches = []
        for process in psutil.process_iter(["name"]):
            if process.info["name"] != "postgres":
                continue
            try:
                if process.uids().real != os.getuid():
                    continue
                args = process.cmdline()
                if len(args) >= 3 and args[1] == "-D" and Path(args[2]).resolve() in self.directories:
                    matches.append(process)
                    self.owned.add(process.pid)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
            except SystemError as error:
                # Darwin can deny KERN_PROCARGS2 while a process is in exec.
                if not isinstance(error.__cause__, PermissionError):
                    raise
        return matches

    def server(self):
        (server,) = self.servers()
        return server

    def stopped(self):
        assert not self.servers(), f"server still running for {self.path}"

    def crash(self, whole=True):
        server = self.server()
        self.interrupted = True
        if whole:
            kill_tree(server, self.owned)
        else:
            server.kill()
        server.wait(timeout=5)

    def clean_segments(self):
        owner = pwd.getpwuid(os.getuid()).pw_name
        for key, (user, attached, creator) in segments().items():
            if key not in self.before and user == owner and attached == 0 and creator in self.owned:
                if segments().get(key) == (owner, 0, creator):
                    subprocess.run(["ipcrm", "-m", str(key)], check=True)

    def __exit__(self, kind, error, tb):
        try:
            if self.interrupted or (error and self.root.exists()):
                reply, message = self.try_command(("setup",))
                if self.interrupted and reply is None:
                    raise AssertionError(f"could not recover {self.path}: {message}")
        finally:
            for server in self.servers():
                with contextlib.suppress(psutil.NoSuchProcess):
                    server.send_signal(signal.SIGINT)
                    server.wait(timeout=10)
            self.stopped()
            self.clean_segments()
        shutil.rmtree(self.path)
