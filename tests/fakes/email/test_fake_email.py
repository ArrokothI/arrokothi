#!/usr/bin/env python3
"""End-to-end tests against the real fake_email.py subprocess."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import http.client
import json
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

SCRIPT_PATH = Path(__file__).resolve().parent / "fake_email.py"
LISTEN_RE = re.compile(r"Listening on http://([^:]+):(\d+)")


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class FakeEmailProcess:
    """Manages a real fake_email.py subprocess."""

    def __init__(
        self,
        db_path: Path | str,
        port: int = 0,
        *,
        cwd: Path | None = None,
        quiet: bool = True,
        explicit_host: bool = True,
    ) -> None:
        self.db_path = db_path
        self.requested_port = port
        self.cwd = cwd
        self.quiet = quiet
        self.explicit_host = explicit_host
        self.host = "127.0.0.1"
        self.port: int | None = None
        self.proc: subprocess.Popen[str] | None = None
        self.stderr_output: str = ""

    @property
    def base_url(self) -> str:
        assert self.port is not None
        return f"http://{self.host}:{self.port}"

    def start(self) -> None:
        cmd = [
            sys.executable,
            str(SCRIPT_PATH),
            "--port",
            str(self.requested_port),
            "--db",
            str(self.db_path),
        ]
        if self.explicit_host:
            cmd.extend(["--host", self.host])
        if self.quiet:
            cmd.append("--quiet")

        self.proc = subprocess.Popen(
            cmd,
            cwd=str(self.cwd) if self.cwd is not None else None,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        assert self.proc.stdout is not None
        deadline = time.monotonic() + 5.0
        line = self.proc.stdout.readline()
        match = LISTEN_RE.search(line)
        if not match:
            stderr = self.proc.stderr.read() if self.proc.stderr else ""
            self.kill()
            raise RuntimeError(f"Server failed to start. stdout={line!r} stderr={stderr!r}")
        self.host = match.group(1)
        self.port = int(match.group(2))

        while time.monotonic() < deadline:
            try:
                status, _ = self.request("GET", "/ledger", timeout=1.0)
                if status == 200:
                    return
            except Exception:
                time.sleep(0.02)
        self.kill()
        raise RuntimeError("Server did not become ready in time")

    def stop(self) -> None:
        if self.proc is None:
            return
        if self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=3.0)
        self._collect_and_close_pipes()

    def kill(self) -> None:
        if self.proc is None:
            return
        if self.proc.poll() is None:
            self.proc.kill()
            self.proc.wait(timeout=3.0)
        self._collect_and_close_pipes()

    def _collect_and_close_pipes(self) -> None:
        if self.proc is None:
            return
        if self.proc.stderr and not self.proc.stderr.closed:
            self.stderr_output = self.proc.stderr.read()
            self.proc.stderr.close()
        if self.proc.stdout and not self.proc.stdout.closed:
            self.proc.stdout.close()

    def request(
        self,
        method: str,
        path: str,
        *,
        body: dict | None = None,
        raw_body: bytes | None = None,
        headers: dict[str, str] | None = None,
        timeout: float = 5.0,
    ) -> tuple[int, dict]:
        req_headers = dict(headers or {})
        data: bytes | None
        if raw_body is not None:
            data = raw_body
        elif body is not None:
            data = json.dumps(body).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")
        else:
            data = b"" if method == "POST" else None

        req = Request(
            f"{self.base_url}{path}",
            data=data,
            headers=req_headers,
            method=method,
        )
        try:
            with urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, json.loads(raw)
        except HTTPError as err:
            raw = err.read().decode("utf-8")
            return err.code, json.loads(raw)

    def send(
        self,
        *,
        to: str = "alice@example.com",
        subject: str = "Hello",
        body: str = "Body text",
        key: str | None = None,
        timeout: float = 5.0,
    ) -> tuple[int, dict]:
        headers = {"Idempotency-Key": key} if key is not None else {}
        return self.request(
            "POST",
            "/send",
            body={"to": to, "subject": subject, "body": body},
            headers=headers,
            timeout=timeout,
        )

    def control(self, payload: dict) -> tuple[int, dict]:
        return self.request("POST", "/control", body=payload)

    def lookup(self, key: str) -> tuple[int, dict]:
        return self.request("GET", f"/sends/{quote(key, safe='')}")

    def ledger(self) -> list[dict]:
        status, data = self.request("GET", "/ledger")
        assert status == 200, f"expected 200 from /ledger, got {status}: {data}"
        return data["sends"]

    def reset(self) -> None:
        status, _ = self.request("POST", "/reset")
        assert status == 200


class FakeEmailServiceTests(unittest.TestCase):
    tmpdir: tempfile.TemporaryDirectory[str]
    db_path: Path
    service: FakeEmailProcess

    @classmethod
    def setUpClass(cls) -> None:
        cls.tmpdir = tempfile.TemporaryDirectory(prefix="fake-email-test-")
        cls.db_path = Path(cls.tmpdir.name) / "ledger.sqlite"
        cls.service = FakeEmailProcess(cls.db_path)
        cls.service.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.service.stop()
        stderr = cls.service.stderr_output
        cls.tmpdir.cleanup()
        if stderr:
            raise AssertionError(f"Unexpected server stderr output:\n{stderr}")

    def setUp(self) -> None:
        self.service.reset()

    def test_normal_send_lookup_ledger_and_reset(self) -> None:
        status, data = self.service.lookup("missing-key")
        self.assertEqual(status, 200)
        self.assertEqual(data, {"status": "not_found"})

        special_key = "order:42/attempt 1"
        s1, d1 = self.service.send(
            to="a@example.com",
            subject="First",
            body="Line 1\nLine 2",
            key=special_key,
        )
        self.assertEqual(s1, 200)
        self.assertIn("message_id", d1)

        # Without Idempotency-Key, identical bodies commit separately.
        s2, d2 = self.service.send(to="b@example.com", subject="NoKey", body="Same")
        s3, d3 = self.service.send(to="b@example.com", subject="NoKey", body="Same")
        self.assertEqual((s2, s3), (200, 200))
        self.assertNotEqual(d2["message_id"], d3["message_id"])

        lookup_status, lookup_data = self.service.lookup(special_key)
        self.assertEqual(lookup_status, 200)
        self.assertEqual(
            lookup_data,
            {"status": "sent", "message_id": d1["message_id"]},
        )

        entries = self.service.ledger()
        self.assertEqual(len(entries), 3)
        self.assertEqual([e["seq"] for e in entries], [1, 2, 3])
        self.assertEqual(
            [e["message_id"] for e in entries],
            [d1["message_id"], d2["message_id"], d3["message_id"]],
        )
        self.assertEqual(entries[0]["idempotency_key"], special_key)
        self.assertEqual(entries[0]["to"], "a@example.com")
        self.assertEqual(entries[0]["subject"], "First")
        self.assertEqual(entries[0]["body"], "Line 1\nLine 2")
        self.assertTrue(entries[0]["committed_at"].endswith("+00:00"))
        self.assertIsNone(entries[1]["idempotency_key"])
        self.assertIsNone(entries[2]["idempotency_key"])

        # Reset clears ledger, lookups, and control state.
        self.service.control({"mode": "fail_500", "sends_unavailable": True})
        self.service.reset()
        self.assertEqual(self.service.ledger(), [])
        self.assertEqual(self.service.lookup(special_key), (200, {"status": "not_found"}))
        s4, _ = self.service.send(key="after-reset")
        self.assertEqual(s4, 200)

    def test_honor_idempotency_repeat_and_409_conflict(self) -> None:
        s1, d1 = self.service.send(
            to="a@example.com", subject="S", body="B", key="idem-1"
        )
        self.assertEqual(s1, 200)

        # Exact repeat returns first message_id and commits nothing.
        s2, d2 = self.service.send(
            to="a@example.com", subject="S", body="B", key="idem-1"
        )
        self.assertEqual(s2, 200)
        self.assertEqual(d2["message_id"], d1["message_id"])
        self.assertEqual(len(self.service.ledger()), 1)

        # Different body, subject, or recipient returns 409 and commits nothing.
        for kwargs in (
            {"to": "a@example.com", "subject": "S", "body": "B2"},
            {"to": "a@example.com", "subject": "S2", "body": "B"},
            {"to": "other@example.com", "subject": "S", "body": "B"},
        ):
            sc, _ = self.service.send(key="idem-1", **kwargs)
            self.assertEqual(sc, 409)
        self.assertEqual(len(self.service.ledger()), 1)

    def test_ignore_idempotency_until_changed_and_for_n_sends(self) -> None:
        cs, _ = self.service.control({"idempotency": "ignore"})
        self.assertEqual(cs, 200)

        s1, d1 = self.service.send(key="dup-key", body="Hello")
        s2, d2 = self.service.send(key="dup-key", body="Hello")
        self.assertEqual((s1, s2), (200, 200))
        self.assertNotEqual(d1["message_id"], d2["message_id"])
        entries = self.service.ledger()
        self.assertEqual(len(entries), 2)
        self.assertEqual([e["idempotency_key"] for e in entries], ["dup-key", "dup-key"])

        # Lookup reports sent with the first message_id.
        self.assertEqual(
            self.service.lookup("dup-key"),
            (200, {"status": "sent", "message_id": d1["message_id"]}),
        )

        # Switching back to honor deduplicates against the first committed send.
        self.service.control({"idempotency": "honor"})
        s3, d3 = self.service.send(key="dup-key", body="Hello")
        self.assertEqual(s3, 200)
        self.assertEqual(d3["message_id"], d1["message_id"])
        self.assertEqual(len(self.service.ledger()), 2)

        # Test ignore for the next N=2 sends, then automatic revert to honor.
        self.service.reset()
        self.service.control({"idempotency": "ignore", "count": 2})
        _, r1 = self.service.send(key="k-n", body="Same")
        _, r2 = self.service.send(key="k-n", body="Same")
        _, r3 = self.service.send(key="k-n", body="Same")
        self.assertNotEqual(r1["message_id"], r2["message_id"])
        self.assertEqual(r3["message_id"], r1["message_id"])
        self.assertEqual(len(self.service.ledger()), 2)

    def test_commit_then_drop_for_n_and_until_changed(self) -> None:
        self.service.control({"mode": "commit_then_drop", "count": 1})
        with self.assertRaises((http.client.RemoteDisconnected, ConnectionError, URLError)):
            self.service.send(key="drop-1", body="Committed before drop")

        # Committed despite dropped connection.
        status, lookup = self.service.lookup("drop-1")
        self.assertEqual(status, 200)
        self.assertEqual(lookup["status"], "sent")
        entries = self.service.ledger()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["message_id"], lookup["message_id"])
        self.assertEqual(entries[0]["body"], "Committed before drop")

        # Retrying with the same honored key returns the original message_id without duplicating.
        s_retry, d_retry = self.service.send(key="drop-1", body="Committed before drop")
        self.assertEqual(s_retry, 200)
        self.assertEqual(d_retry["message_id"], lookup["message_id"])
        self.assertEqual(len(self.service.ledger()), 1)

        # Next send is normal.
        s2, d2 = self.service.send(key="after-drop")
        self.assertEqual(s2, 200)
        self.assertIn("message_id", d2)

        # Until changed: drops multiple consecutive sends until switched to normal.
        self.service.control({"mode": "commit_then_drop"})
        for key in ("drop-u1", "drop-u2"):
            with self.assertRaises((http.client.RemoteDisconnected, ConnectionError, URLError)):
                self.service.send(key=key)
            self.assertEqual(self.service.lookup(key)[1]["status"], "sent")
        self.service.control({"mode": "normal"})
        self.assertEqual(self.service.send(key="normal-again")[0], 200)

    def test_commit_then_delay(self) -> None:
        self.service.control({"mode": "commit_then_delay", "delay": 0.35, "count": 1})

        result: dict[str, object] = {}

        def _do_send() -> None:
            t0 = time.monotonic()
            result["response"] = self.service.send(key="slow-1", body="Early commit")
            result["elapsed"] = time.monotonic() - t0

        thread = threading.Thread(target=_do_send)
        thread.start()

        # Commit happens before the response arrives.
        deadline = time.monotonic() + 0.25
        lookup_data = {"status": "not_found"}
        while time.monotonic() < deadline:
            _, lookup_data = self.service.lookup("slow-1")
            if lookup_data["status"] == "sent":
                break
            time.sleep(0.02)
        self.assertEqual(lookup_data["status"], "sent")
        self.assertTrue(thread.is_alive(), "POST /send answered too early")

        thread.join(timeout=2.0)
        self.assertFalse(thread.is_alive())
        status, data = result["response"]  # type: ignore[misc]
        self.assertEqual(status, 200)
        self.assertEqual(data["message_id"], lookup_data["message_id"])
        self.assertGreaterEqual(result["elapsed"], 0.30)  # type: ignore[arg-type]

        # Reverted to normal after count=1.
        t0 = time.monotonic()
        s2, _ = self.service.send(key="fast-2")
        self.assertEqual(s2, 200)
        self.assertLess(time.monotonic() - t0, 0.2)

    def test_delay_then_commit_lookup_in_between_and_disconnects(self) -> None:
        # 1) Client times out and disconnects before D; lookup in between says not_found;
        #    commit still happens after D.
        self.service.control({"mode": "delay_then_commit", "delay": 0.4, "count": 1})
        with self.assertRaises((TimeoutError, URLError)):
            self.service.send(key="late-timeout", body="Delayed body", timeout=0.08)

        self.assertEqual(self.service.lookup("late-timeout"), (200, {"status": "not_found"}))
        self.assertEqual(self.service.ledger(), [])

        time.sleep(0.45)
        status, lookup = self.service.lookup("late-timeout")
        self.assertEqual(status, 200)
        self.assertEqual(lookup["status"], "sent")
        entries = self.service.ledger()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["message_id"], lookup["message_id"])
        self.assertEqual(entries[0]["body"], "Delayed body")

        # 2) Raw TCP client sends request and immediately closes socket.
        self.service.control({"mode": "delay_then_commit", "delay": 0.3, "count": 1})
        payload = json.dumps({"to": "r@example.com", "subject": "Raw", "body": "Closed"}).encode()
        raw_req = (
            b"POST /send HTTP/1.1\r\n"
            b"Host: 127.0.0.1\r\n"
            b"Content-Type: application/json\r\n"
            b"Idempotency-Key: late-raw\r\n"
            + f"Content-Length: {len(payload)}\r\n\r\n".encode()
            + payload
        )
        assert self.service.port is not None
        with socket.create_connection((self.service.host, self.service.port), timeout=2.0) as sock:
            sock.sendall(raw_req)
        time.sleep(0.05)
        self.assertEqual(self.service.lookup("late-raw"), (200, {"status": "not_found"}))
        time.sleep(0.35)
        self.assertEqual(self.service.lookup("late-raw")[1]["status"], "sent")

        # 3) Client stays connected past D: receives no HTTP answer (connection closes after D).
        self.service.control({"mode": "delay_then_commit", "delay": 0.25, "count": 1})
        t0 = time.monotonic()
        with self.assertRaises((http.client.RemoteDisconnected, ConnectionError, URLError)):
            self.service.send(key="late-stay", timeout=2.0)
        self.assertGreaterEqual(time.monotonic() - t0, 0.2)
        self.assertEqual(self.service.lookup("late-stay")[1]["status"], "sent")

    def test_delay_then_commit_interacts_with_retry_honor_vs_ignore(self) -> None:
        # With honored key: retry during delay commits once; late timer deduplicates.
        self.service.control({"mode": "delay_then_commit", "delay": 0.35, "count": 1})
        with self.assertRaises((TimeoutError, URLError)):
            self.service.send(key="race-honor", body="Once", timeout=0.08)
        self.assertEqual(self.service.lookup("race-honor"), (200, {"status": "not_found"}))

        s_retry, d_retry = self.service.send(key="race-honor", body="Once")
        self.assertEqual(s_retry, 200)
        time.sleep(0.4)
        entries = self.service.ledger()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["message_id"], d_retry["message_id"])

        # With ignored key: retry during delay + late timer produce 2 commits in ledger.
        self.service.reset()
        self.service.control({
            "mode": "delay_then_commit",
            "delay": 0.35,
            "mode_count": 1,
            "idempotency": "ignore",
        })
        with self.assertRaises((TimeoutError, URLError)):
            self.service.send(key="race-ignore", body="Twice", timeout=0.08)
        self.assertEqual(self.service.lookup("race-ignore"), (200, {"status": "not_found"}))

        s_retry2, _ = self.service.send(key="race-ignore", body="Twice")
        self.assertEqual(s_retry2, 200)
        time.sleep(0.4)
        self.assertEqual(len(self.service.ledger()), 2)

    def test_reject_does_not_commit_or_reserve_the_key(self) -> None:
        self.service.control({"mode": "reject", "count": 1})
        self.assertEqual(self.service.send(key="refused")[0], 422)
        self.assertEqual(self.service.ledger(), [])
        self.assertEqual(self.service.lookup("refused"), (200, {"status": "not_found"}))
        self.assertEqual(self.service.send(key="refused", body="Changed")[0], 200)
        self.assertEqual(len(self.service.ledger()), 1)

    def test_fail_500_before_committing(self) -> None:
        self.service.control({"mode": "fail_500", "count": 2})

        for _ in range(2):
            status, _ = self.service.send(key="fail-key")
            self.assertEqual(status, 500)
            self.assertEqual(self.service.lookup("fail-key"), (200, {"status": "not_found"}))
            self.assertEqual(self.service.ledger(), [])

        # Third request succeeds after count=2 expires.
        status, data = self.service.send(key="fail-key")
        self.assertEqual(status, 200)
        self.assertEqual(
            self.service.lookup("fail-key"),
            (200, {"status": "sent", "message_id": data["message_id"]}),
        )
        self.assertEqual(len(self.service.ledger()), 1)

    def test_sends_unavailable_503_for_n_and_until_changed(self) -> None:
        _, sent = self.service.send(key="k-503")

        self.service.control({"sends_unavailable": True, "count": 2})
        self.assertEqual(self.service.lookup("k-503")[0], 503)
        self.assertEqual(self.service.lookup("k-503")[0], 503)
        self.assertEqual(
            self.service.lookup("k-503"),
            (200, {"status": "sent", "message_id": sent["message_id"]}),
        )

        # Until changed.
        self.service.control({"sends_unavailable": True})
        for _ in range(3):
            self.assertEqual(self.service.lookup("k-503")[0], 503)
        self.service.control({"sends_unavailable": False})
        self.assertEqual(
            self.service.lookup("k-503"),
            (200, {"status": "sent", "message_id": sent["message_id"]}),
        )

    def test_concurrent_sends_honored_key_commits_once(self) -> None:
        # 12 simultaneous identical sends with one honored key -> all return same message_id,
        # exactly 1 row in SQLite.
        workers = 12
        barrier = threading.Barrier(workers)

        def _send_same(_: int) -> tuple[int, dict]:
            barrier.wait(timeout=5.0)
            return self.service.send(
                to="team@example.com",
                subject="Concurrent",
                body="Exact same body",
                key="concurrent-same",
            )

        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(_send_same, range(workers)))

        self.assertTrue(all(status == 200 for status, _ in results))
        msg_ids = {data["message_id"] for _, data in results}
        self.assertEqual(len(msg_ids), 1)
        entries = self.service.ledger()
        self.assertEqual(len(entries), 1)
        self.assertEqual(entries[0]["message_id"], next(iter(msg_ids)))

        # 8 simultaneous sends with the same honored key and DIFFERENT bodies ->
        # exactly 1 commits (200) and 7 get 409.
        conflict_workers = 8
        conflict_barrier = threading.Barrier(conflict_workers)

        def _send_diff(idx: int) -> tuple[int, dict]:
            conflict_barrier.wait(timeout=5.0)
            return self.service.send(
                to="team@example.com",
                subject="Conflict",
                body=f"Unique body {idx}",
                key="concurrent-conflict",
            )

        with ThreadPoolExecutor(max_workers=conflict_workers) as pool:
            conflict_results = list(pool.map(_send_diff, range(conflict_workers)))

        statuses = [status for status, _ in conflict_results]
        self.assertEqual(statuses.count(200), 1)
        self.assertEqual(statuses.count(409), conflict_workers - 1)
        conflict_entries = [
            e for e in self.service.ledger() if e["idempotency_key"] == "concurrent-conflict"
        ]
        self.assertEqual(len(conflict_entries), 1)

    def test_reset_cancels_pending_delayed_commit(self) -> None:
        self.service.control({"mode": "delay_then_commit", "delay": 0.35, "count": 1})
        with self.assertRaises((TimeoutError, URLError)):
            self.service.send(key="cancelled-by-reset", timeout=0.06)

        self.service.reset()
        time.sleep(0.45)
        self.assertEqual(self.service.ledger(), [])
        self.assertEqual(
            self.service.lookup("cancelled-by-reset"), (200, {"status": "not_found"})
        )

    def test_validation_errors_do_not_consume_control_counts(self) -> None:
        self.service.control({"mode": "fail_500", "count": 1})

        # Invalid payloads return 400 and do not consume the fail_500 count.
        self.assertEqual(
            self.service.request("POST", "/send", body={"to": "a@b.com"})[0], 400
        )
        self.assertEqual(
            self.service.request(
                "POST",
                "/send",
                body={"to": "a@b.com", "subject": "S", "body": 123},
            )[0],
            400,
        )
        self.assertEqual(
            self.service.request("POST", "/send", raw_body=b"not json")[0], 400
        )

        # Next valid send still hits fail_500.
        self.assertEqual(self.service.send(key="after-400")[0], 500)
        # Following send succeeds.
        self.assertEqual(self.service.send(key="after-400")[0], 200)

        # Invalid control payloads return 400.
        for bad in (
            {"unknown": 1},
            {"mode": "bogus"},
            {"mode": "commit_then_delay"},
            {"mode": "commit_then_delay", "delay": -1},
            {"mode": "normal", "delay": 0.5},
            {"mode": "fail_500", "count": 0},
            {"mode": "fail_500", "count": True},
            {"mode": "fail_500", "idempotency": "ignore", "count": 1},
            {"sends_unavailable": "yes"},
        ):
            self.assertEqual(self.service.control(bad)[0], 400, f"expected 400 for {bad}")

        # Unknown route -> 404, wrong method -> 405.
        self.assertEqual(self.service.request("GET", "/unknown")[0], 404)
        self.assertEqual(self.service.request("GET", "/send")[0], 405)
        self.assertEqual(self.service.request("POST", "/ledger")[0], 405)

    def test_restart_preserves_committed_sends_and_loses_pending_delayed_commit(self) -> None:
        with tempfile.TemporaryDirectory(prefix="fake-email-restart-") as tmp:
            db_path = Path(tmp) / "restart.sqlite"
            port = pick_free_port()
            proc = FakeEmailProcess(db_path, port=port)
            proc.start()
            try:
                s1, d1 = proc.send(
                    to="persist@example.com",
                    subject="First",
                    body="Survives kill",
                    key="persist-1",
                )
                self.assertEqual(s1, 200)

                proc.control({"mode": "commit_then_drop", "count": 1})
                with self.assertRaises((http.client.RemoteDisconnected, ConnectionError, URLError)):
                    proc.send(
                        to="persist@example.com",
                        subject="Second",
                        body="Committed then dropped",
                        key="persist-2",
                    )
                _, lookup2_before = proc.lookup("persist-2")
                self.assertEqual(lookup2_before["status"], "sent")
                ledger_before = proc.ledger()
                self.assertEqual(len(ledger_before), 2)

                # Queue a pending delayed commit, then SIGKILL before it commits.
                proc.control({"mode": "delay_then_commit", "delay": 0.6, "count": 1})
                with self.assertRaises((TimeoutError, URLError)):
                    proc.send(key="pending-lost", body="Will be lost", timeout=0.08)
                self.assertEqual(proc.lookup("pending-lost"), (200, {"status": "not_found"}))

                proc.kill()
            finally:
                proc.kill()

            # Restart against the same SQLite DB and port.
            restarted = FakeEmailProcess(db_path, port=port)
            restarted.start()
            try:
                # Wait past the original 0.6s delay to confirm pending commit was lost.
                time.sleep(0.65)

                self.assertEqual(restarted.ledger(), ledger_before)
                self.assertEqual(
                    restarted.lookup("persist-1"),
                    (200, {"status": "sent", "message_id": d1["message_id"]}),
                )
                self.assertEqual(
                    restarted.lookup("persist-2"),
                    (200, {"status": "sent", "message_id": lookup2_before["message_id"]}),
                )
                self.assertEqual(
                    restarted.lookup("pending-lost"),
                    (200, {"status": "not_found"}),
                )

                # Honored idempotency still works against sends from before the restart.
                s_rep, d_rep = restarted.send(
                    to="persist@example.com",
                    subject="First",
                    body="Survives kill",
                    key="persist-1",
                )
                self.assertEqual(s_rep, 200)
                self.assertEqual(d_rep["message_id"], d1["message_id"])

                s_conf, _ = restarted.send(
                    to="persist@example.com",
                    subject="First",
                    body="Different body",
                    key="persist-1",
                )
                self.assertEqual(s_conf, 409)
                self.assertEqual(len(restarted.ledger()), 2)
            finally:
                restarted.stop()

    def test_commit_then_delay_client_disconnect_still_committed(self) -> None:
        self.service.control({"mode": "commit_then_delay", "delay": 0.35, "count": 1})
        with self.assertRaises((TimeoutError, URLError)):
            self.service.send(key="slow-disconnect", body="Already committed", timeout=0.08)
        self.assertEqual(self.service.lookup("slow-disconnect")[1]["status"], "sent")
        # Wait past delay so server attempts write on closed socket cleanly (no stderr traceback).
        time.sleep(0.35)
        self.assertEqual(len(self.service.ledger()), 1)

    def test_concurrent_delay_then_commit_honored_key_commits_once(self) -> None:
        self.service.control({"mode": "delay_then_commit", "delay": 0.3, "count": 2})
        barrier = threading.Barrier(2)

        def _send(_: int) -> None:
            barrier.wait(timeout=5.0)
            with self.assertRaises((TimeoutError, URLError)):
                self.service.send(key="both-delayed", body="Same", timeout=0.08)

        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(_send, range(2)))

        self.assertEqual(self.service.lookup("both-delayed"), (200, {"status": "not_found"}))
        time.sleep(0.35)
        self.assertEqual(self.service.lookup("both-delayed")[1]["status"], "sent")
        self.assertEqual(len(self.service.ledger()), 1)

    def test_combined_control_axes_keep_alive_and_relative_db_cli(self) -> None:
        # Combine all three orthogonal control axes in one request.
        status, state = self.service.control({
            "mode": "fail_500",
            "mode_count": 1,
            "idempotency": "ignore",
            "idempotency_count": 2,
            "sends_unavailable": True,
            "sends_unavailable_count": 1,
        })
        self.assertEqual(status, 200)
        self.assertEqual(state["mode"], "fail_500")
        self.assertEqual(state["idempotency"], "ignore")
        self.assertTrue(state["sends_unavailable"])

        # Persistent HTTP/1.1 connection across multiple requests.
        assert self.service.port is not None
        conn = http.client.HTTPConnection(self.service.host, self.service.port, timeout=3.0)
        try:
            conn.request("GET", "/sends/any")
            r1 = conn.getresponse()
            r1.read()
            self.assertEqual(r1.status, 503)

            conn.request("GET", "/sends/any")
            r2 = conn.getresponse()
            body2 = json.loads(r2.read().decode("utf-8"))
            self.assertEqual(r2.status, 200)
            self.assertEqual(body2, {"status": "not_found"})

            # First send hits fail_500 (also consumes 1 of 2 idempotency=ignore slots).
            payload = json.dumps({"to": "k@example.com", "subject": "S", "body": "B"}).encode()
            headers = {"Content-Type": "application/json", "Idempotency-Key": "ka-1"}
            conn.request("POST", "/send", body=payload, headers=headers)
            r3 = conn.getresponse()
            r3.read()
            self.assertEqual(r3.status, 500)

            # Second send commits under remaining ignore slot; third reverts to honor.
            conn.request("POST", "/send", body=payload, headers=headers)
            r4 = conn.getresponse()
            d4 = json.loads(r4.read().decode("utf-8"))
            self.assertEqual(r4.status, 200)

            conn.request("POST", "/send", body=payload, headers=headers)
            r5 = conn.getresponse()
            d5 = json.loads(r5.read().decode("utf-8"))
            self.assertEqual(r5.status, 200)
            self.assertEqual(d5["message_id"], d4["message_id"])
        finally:
            conn.close()

        # Verify exact CLI shape: python fake_email.py --port <port> --db ledger.sqlite
        with tempfile.TemporaryDirectory(prefix="fake-email-cli-") as tmp:
            tmp_dir = Path(tmp)
            port = pick_free_port()
            proc = FakeEmailProcess(
                "ledger.sqlite",
                port=port,
                cwd=tmp_dir,
                quiet=True,
                explicit_host=False,
            )
            proc.start()
            try:
                s, d = proc.send(key="cli-1")
                self.assertEqual(s, 200)
                self.assertTrue((tmp_dir / "ledger.sqlite").exists())
                self.assertEqual(proc.lookup("cli-1")[1]["message_id"], d["message_id"])
            finally:
                proc.stop()
            self.assertEqual(proc.stderr_output, "")


if __name__ == "__main__":
    unittest.main(verbosity=2)
