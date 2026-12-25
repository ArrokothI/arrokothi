"""Real owner and visitor listeners, one private home and one database per lab."""

import contextlib
import json
import os
import re
import runpy
import secrets
import signal
import socket
import subprocess
import sys
import time
from dataclasses import dataclass
from http.client import HTTPConnection, HTTPException

from .harness import CORRECTION, LEAD
from .launcher import CTX, EmailAdapter, _process_lock, instrument
from .test_http_recovery import decide
from .test_http_server import Server, lab

CREATE = "execution.create"
SAY = "execution.send_input"
LOOK = "execution.inspect"
DECIDE = "approval.decide"
SITE = "https://first.example"


@dataclass(frozen=True)
class Website:
    key: str
    site: str


def website(env, *args):
    return subprocess.check_output(["arrokothi", "website", *args], env=os.environ | env, text=True)


def add(env, site=SITE, *options):
    if "--a-minute" not in options:
        options = (*options, "--a-minute", "2000")
    output = website(env, "add", site, "--message", "Call us", *options)
    return Website(re.search(r'data-key="([^"]+)"', output)[1], site)


def create(text=LEAD):
    return {"request_key": secrets.token_urlsafe(), "text": text}


def look(started):
    return {"execution_id": started["execution_id"]}


def say(started, text=CORRECTION):
    return look(started) | create(text)


def decision(started, item, approve=True):
    return look(started) | decide(item, approve)


def serve(env, owner, visitors, pipe, target):
    os.environ.update(env)
    if target in ("before send", "after send"):
        send = EmailAdapter._send

        def interrupt(self, *args, **kwargs):
            if target == "after send":
                send(self, *args, **kwargs)
            pipe.send((target, [target]))
            os.kill(os.getpid(), signal.SIGKILL)

        EmailAdapter._send = interrupt
    elif target:

        class Tail:
            def send(self, message):
                _, steps = message
                pipe.send((len(steps), steps[-4:]))

        instrument(Tail(), target)
    sys.argv = ["arrokothi", "serve", "--port", str(owner), "--visitors-port", str(visitors)]
    with open(os.devnull, "w") as out, contextlib.redirect_stdout(out):
        runpy.run_module("arrokothi", run_name="__main__", alter_sys=True)


class Chat(Server):
    @contextlib.contextmanager
    def running(self, target=None):
        with socket.socket() as owner, socket.socket() as visitors:
            owner.bind(("127.0.0.1", 0))
            visitors.bind(("127.0.0.1", 0))
            self.port = owner.getsockname()[1]
            self.visitors = visitors.getsockname()[1]
        reader, writer = CTX.Pipe(duplex=False)
        with reader, writer:
            process = CTX.Process(target=serve, args=(self.env, self.port, self.visitors, writer, target))
            with _process_lock:
                process.start()
            writer.close()
            try:
                deadline = time.monotonic() + 12
                for port in (self.port, self.visitors):
                    while True:
                        try:
                            with socket.create_connection(("127.0.0.1", port), timeout=1):
                                break
                        except (ConnectionRefusedError, TimeoutError):
                            if reader.poll(0.01) or time.monotonic() > deadline:
                                raise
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
                        n, self.cut = reader.recv()
                    except EOFError:
                        pass
                    else:
                        assert (n, code) == (target, -signal.SIGKILL)

    def post(self, site, name, body, visitor=None, *, browser=None):
        headers = {"Website-Key": site.key, "Website": site.site, "Content-Type": "application/json"}
        headers.update({"Sec-Fetch-Site": "same-origin"} if browser is None else browser)
        if visitor:
            headers["Authorization"] = "Bearer " + visitor["visitor_token"]
        with contextlib.closing(HTTPConnection("127.0.0.1", self.visitors, timeout=15)) as conn:
            conn.request("POST", "/v1/" + name, json.dumps(body), headers)
            with conn.getresponse() as reply:
                raw = reply.read()
                if reply.status >= 500:
                    raise HTTPException((name, reply.status, raw))
                answer = json.loads(raw)
                if reply.status == 200:
                    check_shape(name, answer)
                else:
                    assert answer.keys() == {"code", "why"}
                    assert all(isinstance(v, str) for v in answer.values())
                return reply.status, answer, reply.getheader("Retry-After")

    def visit(self, *args, **kwargs):
        status, answer, _ = self.post(*args, **kwargs)
        assert status == 200, (args[1], status, answer)
        return answer


@contextlib.contextmanager
def chat(dsn):
    with lab(dsn) as (server, mail):
        yield Chat(server.env, server.key), mail


def until(read, ready):
    deadline = time.monotonic() + 15
    while True:
        result = read()
        if ready(result):
            return result
        assert time.monotonic() < deadline, result
        time.sleep(0.05)


def waiting(server, site, visitor, count=1):
    return until(
        lambda: server.visit(site, LOOK, look(visitor), visitor),
        lambda r: r["state"] == "WAITING" and len(r["actions"]) == count,
    )


def check_shape(name, answer):
    """Check every successful body, including intermediate reads during recovery."""
    fields = {
        CREATE: {"execution_id", "visitor_token"},
        SAY: {"position"},
        DECIDE: {"approved"},
        LOOK: {"state", "waits_for_message", "messages", "actions"},
    }
    assert answer.keys() == fields[name]
    if name != LOOK:
        return
    assert type(answer["waits_for_message"]) is bool
    for message in answer["messages"]:
        assert message.keys() == {"position", "accepted_at", "who", "payload"}
        assert message["who"] in ("visitor", "agent")
        assert message["payload"].keys() == {"text"}
    for action in answer["actions"]:
        assert action.keys() == {"position", "created_at", "label", "state", "asked"}
        assert action["label"].strip()
        assert action["state"] in ("waits", "done", "not done", "unknown")
        if action["asked"] is not None:
            assert action["state"] == "waits"
            item = action["asked"]
            assert item.keys() == {"request", "request_hash", "fixed_arguments", "asked_at"}
            assert item["request"].keys() == {
                "execution_id",
                "principal",
                "action_id",
                "operation",
                "version",
                "account",
                "arguments",
            }
