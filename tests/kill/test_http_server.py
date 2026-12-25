"""Run the real serve command with the terminal suite's cut points, in a fresh child."""

import contextlib
import json
import os
import runpy
import secrets
import signal
import socket
import sys
import tempfile
import time
from http.client import HTTPConnection, HTTPException
from pathlib import Path

from .harness import service
from .launcher import CTX, EmailAdapter, _process_lock, instrument


def serve(env, port, pipe, target):
    os.environ.update(env)
    if target in ("before send", "after send"):
        # Polls can move either boundary between successive N in the sweep.
        send = EmailAdapter._send

        def interrupt(self, *args, **kwargs):
            if target == "after send":
                send(self, *args, **kwargs)
            pipe.send(("killed", target, [target]))
            os.kill(os.getpid(), signal.SIGKILL)

        EmailAdapter._send = interrupt
    elif target:
        # A pipe full of SQL would block the child before it could kill itself.
        class Tail:
            def send(self, message):
                status, steps = message
                pipe.send((status, len(steps), steps[-4:]))

        instrument(Tail(), target)
    sys.argv = ["arrokothi", "serve", "--port", str(port)]
    with open(os.devnull, "w") as out, contextlib.redirect_stdout(out):
        runpy.run_module("arrokothi", run_name="__main__", alter_sys=True)


@contextlib.contextmanager
def lab(dsn, **options):
    with service(dsn, **options) as (env, fake), tempfile.TemporaryDirectory() as home:
        path = Path(home) / "key"
        key = secrets.token_urlsafe(32)
        path.write_text(key)
        path.chmod(0o600)
        env.update(HOME=home, ARROKOTHI_SIGN_IN_KEY_FILE=str(path))
        yield Server(env, key), fake


class Server:
    def __init__(self, env, key):
        self.env = env
        self.key = key
        self.cut = None

    @contextlib.contextmanager
    def running(self, target=None):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        reader, writer = CTX.Pipe(duplex=False)
        with reader, writer:
            process = CTX.Process(target=serve, args=(self.env, self.port, writer, target))
            with _process_lock:
                process.start()
            self.process = process
            writer.close()
            try:
                deadline = time.monotonic() + 12
                while True:
                    try:
                        with socket.create_connection(("127.0.0.1", self.port), timeout=1):
                            break
                    except (ConnectionRefusedError, TimeoutError):
                        if reader.poll(0.01):
                            raise
                        assert time.monotonic() < deadline, "serve did not start"
                yield self
            finally:
                with _process_lock:
                    if process.is_alive():
                        process.kill()
                    process.join(5)
                    code = process.exitcode
                    process.close()
                if target and reader.poll():
                    try:
                        status, n, steps = reader.recv()
                    except EOFError:
                        pass
                    else:
                        assert (status, n, code) == ("killed", target, -signal.SIGKILL)
                        self.cut = steps

    def stop(self, sig):
        start = time.monotonic()
        os.kill(self.process.pid, sig)
        self.process.join(10)
        assert self.process.exitcode in (0, -sig), (sig, self.process.exitcode)
        assert time.monotonic() - start <= 10

    @contextlib.contextmanager
    def request(self, path, body=None, *, auth=True, host=None):
        headers = {"Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = "Bearer " + (self.key if auth is True else auth)
        if host:
            headers["Host"] = host
        with contextlib.closing(HTTPConnection("127.0.0.1", self.port, timeout=15)) as conn:
            if body is None:
                conn.request("GET", path, headers=headers)
            else:
                conn.request("POST", path, json.dumps(body), headers)
            with conn.getresponse() as reply:
                yield reply

    def call(self, name, body, *, expected=200):
        with self.request("/v1/" + name, body) as reply:
            data = reply.read()
            if reply.status >= 500:
                raise HTTPException((name, reply.status, data))
            assert reply.status == expected, (name, reply.status, data)
            return json.loads(data)


class Reader:
    """Advance only on a complete SSE frame. Progress shares the output cursor."""

    def __init__(self):
        self.after = 0
        self.outputs = {}
        self.progress = None

    def frames(self, server, execution):
        with server.request("/v1/execution.stream", execution | {"after": self.after}) as reply:
            assert reply.status == 200, reply.status
            fields = {}
            for line in reply:
                if line.strip():
                    name, _, value = line.decode().partition(":")
                    fields[name] = value.strip()
                elif "data" in fields:
                    item = json.loads(fields["data"])
                    pos = int(fields["id"])
                    assert pos == item["position"]
                    if fields["event"] == "output":
                        if pos in self.outputs:
                            assert self.outputs[pos] == item
                        else:
                            assert pos > self.after, (pos, self.after)
                            self.outputs[pos] = item
                    else:
                        assert fields["event"] == "progress", fields
                        if pos >= self.after:
                            self.progress = item
                    self.after = max(pos, self.after)
                    fields = {}
                    yield item
            raise EOFError("stream closed before completion")
