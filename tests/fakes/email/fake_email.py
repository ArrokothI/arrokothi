#!/usr/bin/env python3
"""Fake email HTTP service backed by SQLite for testing at-most-once email delivery."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import select
import signal
import socket
import sqlite3
import sys
import threading
from typing import Any
from urllib.parse import unquote, urlsplit
import uuid

VALID_MODES = frozenset({
    "normal",
    "commit_then_drop",
    "commit_then_delay",
    "delay_then_commit",
    "fail_500",
    "reject",
})
DELAY_MODES = frozenset({"commit_then_delay", "delay_then_commit"})
VALID_IDEMPOTENCY = frozenset({"honor", "ignore"})
ALLOWED_CONTROL_KEYS = frozenset({
    "mode",
    "delay",
    "count",
    "mode_count",
    "idempotency",
    "idempotency_count",
    "sends_unavailable",
    "sends_unavailable_count",
})
REQUIRED_SEND_KEYS = frozenset({"to", "subject", "body"})


class BadRequestError(Exception):
    """Raised when an HTTP request has invalid framing or payload."""


@dataclass(eq=False)
class PendingCommit:
    timer: threading.Timer
    done: threading.Event
    epoch: int


def _validate_optional_count(value: Any, field_name: str) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValueError(f"{field_name} must be a positive integer or null")
    return value


def _validate_delay(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("delay must be a non-negative number")
    delay = float(value)
    if not math.isfinite(delay) or delay < 0:
        raise ValueError("delay must be a finite non-negative number")
    return delay


class EmailServiceState:
    """Thread-safe SQLite ledger, fault-injection controls, and delayed-commit tracker."""

    def __init__(self, db_path: str) -> None:
        self._lock = threading.Lock()
        self.stop_event = threading.Event()
        self._closed = False
        self._reset_epoch = 0
        self._pending: set[PendingCommit] = set()

        self._mode = "normal"
        self._delay = 0.0
        self._mode_remaining: int | None = None
        self._idempotency = "honor"
        self._idempotency_remaining: int | None = None
        self._sends_unavailable = False
        self._sends_unavailable_remaining: int | None = None

        if db_path != ":memory:":
            parent = Path(db_path).parent
            if str(parent):
                parent.mkdir(parents=True, exist_ok=True)

        self._conn = sqlite3.connect(
            db_path,
            autocommit=True,
            check_same_thread=False,
        )
        self._init_db()

    def _init_db(self) -> None:
        self._conn.execute("PRAGMA journal_mode=WAL;")
        self._conn.execute("PRAGMA synchronous=FULL;")
        self._conn.execute("PRAGMA busy_timeout=5000;")
        self._conn.execute("BEGIN IMMEDIATE")
        try:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sends (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT,
                    message_id TEXT NOT NULL UNIQUE,
                    committed_at TEXT NOT NULL,
                    idempotency_key TEXT,
                    to_addr TEXT NOT NULL,
                    subject TEXT NOT NULL,
                    body TEXT NOT NULL
                )
                """
            )
            self._conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_sends_idempotency_key
                    ON sends (idempotency_key, seq)
                """
            )
            self._conn.execute("COMMIT")
        except Exception:
            if self._conn.in_transaction:
                self._conn.execute("ROLLBACK")
            raise

    def _control_snapshot_locked(self) -> dict[str, Any]:
        return {
            "mode": self._mode,
            "delay": self._delay,
            "mode_remaining": self._mode_remaining,
            "idempotency": self._idempotency,
            "idempotency_remaining": self._idempotency_remaining,
            "sends_unavailable": self._sends_unavailable,
            "sends_unavailable_remaining": self._sends_unavailable_remaining,
        }

    def update_control(self, payload: Any) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("control payload must be a JSON object")

        unknown = set(payload.keys()) - ALLOWED_CONTROL_KEYS
        if unknown:
            raise ValueError(f"unknown control field(s): {', '.join(sorted(unknown))}")

        has_mode = "mode" in payload
        has_idem = "idempotency" in payload
        has_unavail = "sends_unavailable" in payload

        axes_present = sum((has_mode, has_idem, has_unavail))

        new_mode_count: int | None = None
        new_idem_count: int | None = None
        new_unavail_count: int | None = None

        if "mode_count" in payload:
            if not has_mode:
                raise ValueError("mode_count requires mode")
            new_mode_count = _validate_optional_count(payload["mode_count"], "mode_count")

        if "idempotency_count" in payload:
            if not has_idem:
                raise ValueError("idempotency_count requires idempotency")
            new_idem_count = _validate_optional_count(
                payload["idempotency_count"], "idempotency_count"
            )

        if "sends_unavailable_count" in payload:
            if not has_unavail:
                raise ValueError("sends_unavailable_count requires sends_unavailable")
            new_unavail_count = _validate_optional_count(
                payload["sends_unavailable_count"], "sends_unavailable_count"
            )

        if "count" in payload:
            shorthand_count = _validate_optional_count(payload["count"], "count")
            if axes_present == 0:
                raise ValueError("count requires mode, idempotency, or sends_unavailable")
            if axes_present > 1:
                raise ValueError(
                    "count is ambiguous when setting multiple behaviors; "
                    "use mode_count, idempotency_count, or sends_unavailable_count"
                )
            if has_mode:
                if "mode_count" in payload:
                    raise ValueError("cannot specify both count and mode_count")
                new_mode_count = shorthand_count
            elif has_idem:
                if "idempotency_count" in payload:
                    raise ValueError("cannot specify both count and idempotency_count")
                new_idem_count = shorthand_count
            elif has_unavail:
                if "sends_unavailable_count" in payload:
                    raise ValueError("cannot specify both count and sends_unavailable_count")
                new_unavail_count = shorthand_count

        new_mode: str | None = None
        new_delay: float | None = None
        if has_mode:
            mode = payload["mode"]
            if not isinstance(mode, str) or mode not in VALID_MODES:
                raise ValueError(f"mode must be one of: {', '.join(sorted(VALID_MODES))}")
            new_mode = mode
            if mode in DELAY_MODES:
                if "delay" not in payload or payload["delay"] is None:
                    raise ValueError(f"delay is required for mode {mode!r}")
                new_delay = _validate_delay(payload["delay"])
            else:
                if "delay" in payload and payload["delay"] is not None:
                    raise ValueError(f"delay is not valid for mode {mode!r}")
                new_delay = 0.0
        elif "delay" in payload:
            raise ValueError("delay requires mode")

        new_idem: str | None = None
        if has_idem:
            idem = payload["idempotency"]
            if not isinstance(idem, str) or idem not in VALID_IDEMPOTENCY:
                raise ValueError(
                    f"idempotency must be one of: {', '.join(sorted(VALID_IDEMPOTENCY))}"
                )
            new_idem = idem

        new_unavail: bool | None = None
        if has_unavail:
            unavail = payload["sends_unavailable"]
            if not isinstance(unavail, bool):
                raise ValueError("sends_unavailable must be a boolean")
            new_unavail = unavail

        with self._lock:
            if new_mode is not None:
                self._mode = new_mode
                self._delay = new_delay if new_delay is not None else 0.0
                self._mode_remaining = new_mode_count
            if new_idem is not None:
                self._idempotency = new_idem
                self._idempotency_remaining = new_idem_count
            if new_unavail is not None:
                self._sends_unavailable = new_unavail
                self._sends_unavailable_remaining = new_unavail_count
            return self._control_snapshot_locked()

    def consume_send_behavior(self) -> tuple[str, float, bool, int]:
        with self._lock:
            mode = self._mode
            delay = self._delay
            honor = self._idempotency == "honor"
            epoch = self._reset_epoch

            if self._mode_remaining is not None:
                self._mode_remaining -= 1
                if self._mode_remaining <= 0:
                    self._mode = "normal"
                    self._delay = 0.0
                    self._mode_remaining = None

            if self._idempotency_remaining is not None:
                self._idempotency_remaining -= 1
                if self._idempotency_remaining <= 0:
                    self._idempotency = "honor"
                    self._idempotency_remaining = None

            return mode, delay, honor, epoch

    def consume_sends_unavailable(self) -> bool:
        with self._lock:
            unavailable = self._sends_unavailable
            if self._sends_unavailable_remaining is not None:
                self._sends_unavailable_remaining -= 1
                if self._sends_unavailable_remaining <= 0:
                    self._sends_unavailable = False
                    self._sends_unavailable_remaining = None
            return unavailable

    def commit_send(
        self,
        *,
        to: str,
        subject: str,
        body: str,
        key: str | None,
        honor_idempotency: bool,
        expected_reset_epoch: int | None = None,
    ) -> tuple[str, str | None]:
        with self._lock:
            if self._closed:
                return ("cancelled", None)
            if expected_reset_epoch is not None and self._reset_epoch != expected_reset_epoch:
                return ("cancelled", None)

            self._conn.execute("BEGIN IMMEDIATE")
            try:
                if honor_idempotency and key is not None:
                    row = self._conn.execute(
                        """
                        SELECT message_id, to_addr, subject, body
                        FROM sends
                        WHERE idempotency_key = ?
                        ORDER BY seq ASC
                        LIMIT 1
                        """,
                        (key,),
                    ).fetchone()
                    if row is not None:
                        self._conn.execute("COMMIT")
                        if (row[1], row[2], row[3]) == (to, subject, body):
                            return ("replayed", row[0])
                        return ("conflict", None)

                message_id = str(uuid.uuid4())
                committed_at = datetime.now(timezone.utc).isoformat(timespec="microseconds")
                self._conn.execute(
                    """
                    INSERT INTO sends (
                        message_id, committed_at, idempotency_key, to_addr, subject, body
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (message_id, committed_at, key, to, subject, body),
                )
                self._conn.execute("COMMIT")
                return ("committed", message_id)
            except Exception:
                if self._conn.in_transaction:
                    self._conn.execute("ROLLBACK")
                raise

    def schedule_delayed_commit(
        self,
        *,
        delay: float,
        to: str,
        subject: str,
        body: str,
        key: str | None,
        honor_idempotency: bool,
        epoch: int,
    ) -> PendingCommit:
        done = threading.Event()
        entry_holder: list[PendingCommit] = []

        def _run() -> None:
            try:
                self.commit_send(
                    to=to,
                    subject=subject,
                    body=body,
                    key=key,
                    honor_idempotency=honor_idempotency,
                    expected_reset_epoch=epoch,
                )
            finally:
                with self._lock:
                    if entry_holder:
                        self._pending.discard(entry_holder[0])
                done.set()

        timer = threading.Timer(delay, _run)
        timer.daemon = True
        entry = PendingCommit(timer=timer, done=done, epoch=epoch)
        entry_holder.append(entry)

        with self._lock:
            if self._closed or self._reset_epoch != epoch or self.stop_event.is_set():
                done.set()
                return entry
            self._pending.add(entry)
            timer.start()

        return entry

    def lookup_send(self, key: str) -> str | None:
        with self._lock:
            if self._closed:
                return None
            row = self._conn.execute(
                """
                SELECT message_id
                FROM sends
                WHERE idempotency_key = ?
                ORDER BY seq ASC
                LIMIT 1
                """,
                (key,),
            ).fetchone()
            return row[0] if row is not None else None

    def get_ledger(self) -> list[dict[str, Any]]:
        with self._lock:
            if self._closed:
                return []
            rows = self._conn.execute(
                """
                SELECT seq, message_id, committed_at, idempotency_key, to_addr, subject, body
                FROM sends
                ORDER BY seq ASC
                """
            ).fetchall()
            return [
                {
                    "seq": row[0],
                    "message_id": row[1],
                    "committed_at": row[2],
                    "idempotency_key": row[3],
                    "to": row[4],
                    "subject": row[5],
                    "body": row[6],
                }
                for row in rows
            ]

    def reset(self) -> None:
        with self._lock:
            if self._closed:
                return
            self._reset_epoch += 1
            for entry in list(self._pending):
                entry.timer.cancel()
                entry.done.set()
            self._pending.clear()

            self._mode = "normal"
            self._delay = 0.0
            self._mode_remaining = None
            self._idempotency = "honor"
            self._idempotency_remaining = None
            self._sends_unavailable = False
            self._sends_unavailable_remaining = None

            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._conn.execute("DELETE FROM sends")
                try:
                    self._conn.execute("DELETE FROM sqlite_sequence WHERE name = 'sends'")
                except sqlite3.OperationalError:
                    pass
                self._conn.execute("COMMIT")
            except Exception:
                if self._conn.in_transaction:
                    self._conn.execute("ROLLBACK")
                raise

    def cancel_pending(self) -> None:
        self.stop_event.set()
        with self._lock:
            self._reset_epoch += 1
            for entry in list(self._pending):
                entry.timer.cancel()
                entry.done.set()
            self._pending.clear()

    def close(self) -> None:
        self.cancel_pending()
        with self._lock:
            if self._closed:
                return
            self._closed = True
            self._conn.close()


class FakeEmailServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128

    def __init__(
        self,
        server_address: tuple[str, int],
        state: EmailServiceState,
        *,
        quiet: bool = False,
    ) -> None:
        self.state = state
        self.quiet = quiet
        super().__init__(server_address, FakeEmailHandler)

    def handle_error(self, request: Any, client_address: Any) -> None:
        exc = sys.exc_info()[1]
        if isinstance(exc, (BrokenPipeError, ConnectionResetError, ConnectionAbortedError)):
            return
        super().handle_error(request, client_address)


class FakeEmailHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: FakeEmailServer

    def log_message(self, format: str, *args: Any) -> None:
        if not self.server.quiet:
            super().log_message(format, *args)

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            self.close_connection = True

    def _read_body(self) -> bytes:
        transfer_encoding = self.headers.get("Transfer-Encoding", "")
        if "chunked" in transfer_encoding.lower():
            return self._read_chunked_body()

        raw_length = self.headers.get("Content-Length")
        if raw_length is None:
            return b""
        try:
            length = int(raw_length)
        except ValueError as exc:
            raise BadRequestError("invalid Content-Length header") from exc
        if length < 0:
            raise BadRequestError("negative Content-Length header")
        if length == 0:
            return b""
        data = self.rfile.read(length)
        if len(data) < length:
            raise BadRequestError("truncated request body")
        return data

    def _read_chunked_body(self) -> bytes:
        chunks: list[bytes] = []
        while True:
            line = self.rfile.readline()
            if not line:
                raise BadRequestError("truncated chunked body")
            size_str = line.split(b";", 1)[0].strip()
            try:
                size = int(size_str, 16)
            except ValueError as exc:
                raise BadRequestError("invalid chunk size") from exc
            if size < 0:
                raise BadRequestError("negative chunk size")
            if size == 0:
                while True:
                    trailer = self.rfile.readline()
                    if trailer in (b"", b"\r\n", b"\n"):
                        break
                break
            chunk = self.rfile.read(size)
            if len(chunk) < size:
                raise BadRequestError("truncated chunk data")
            chunks.append(chunk)
            crlf = self.rfile.readline()
            if crlf not in (b"\r\n", b"\n"):
                raise BadRequestError("missing chunk terminator")
        return b"".join(chunks)

    def _read_json(self) -> Any:
        raw = self._read_body()
        if not raw:
            raise BadRequestError("request body must be JSON")
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise BadRequestError(f"invalid JSON: {exc}") from exc

    def _wait_silently_until_done_or_disconnect(self, entry: PendingCommit) -> None:
        sock = self.connection
        watch_socket = True
        stop_event = self.server.state.stop_event

        while not entry.done.is_set() and not stop_event.is_set():
            if watch_socket:
                try:
                    readable, _, _ = select.select([sock], [], [], 0.05)
                except (OSError, ValueError):
                    break
                if readable:
                    try:
                        peek = sock.recv(1, socket.MSG_PEEK)
                    except OSError:
                        break
                    if not peek:
                        break
                    watch_socket = False
            else:
                entry.done.wait(timeout=0.05)

    def do_GET(self) -> None:
        path = urlsplit(self.path).path

        if path == "/ledger":
            sends = self.server.state.get_ledger()
            self._send_json(HTTPStatus.OK, {"sends": sends})
            return

        if path.startswith("/sends/"):
            raw_key = path[len("/sends/"):]
            if not raw_key:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "key must not be empty"})
                return
            key = unquote(raw_key)
            if self.server.state.consume_sends_unavailable():
                self._send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {"error": "sends lookup unavailable"},
                )
                return
            message_id = self.server.state.lookup_send(key)
            if message_id is None:
                self._send_json(HTTPStatus.OK, {"status": "not_found"})
            else:
                self._send_json(HTTPStatus.OK, {"status": "sent", "message_id": message_id})
            return

        if path in ("/send", "/control", "/reset"):
            self._send_json(HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

    def do_POST(self) -> None:
        path = urlsplit(self.path).path

        if path == "/send":
            self._handle_send()
            return

        if path == "/control":
            self._handle_control()
            return

        if path == "/reset":
            try:
                self._read_body()
            except BadRequestError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            self.server.state.reset()
            self._send_json(HTTPStatus.OK, {"status": "reset"})
            return

        if path == "/ledger" or path.startswith("/sends/"):
            self._send_json(HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})

    def _handle_send(self) -> None:
        try:
            payload = self._read_json()
        except BadRequestError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        if not isinstance(payload, dict):
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "body must be a JSON object"})
            return

        if set(payload.keys()) != REQUIRED_SEND_KEYS:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "body must contain exact keys: to, subject, body"},
            )
            return

        to = payload["to"]
        subject = payload["subject"]
        body = payload["body"]
        if not (isinstance(to, str) and isinstance(subject, str) and isinstance(body, str)):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "to, subject, and body must be strings"},
            )
            return

        raw_key = self.headers.get("Idempotency-Key")
        key = raw_key.strip() if raw_key is not None else None
        if key == "":
            key = None

        mode, delay, honor_idempotency, epoch = self.server.state.consume_send_behavior()

        if mode == "reject":
            self._send_json(HTTPStatus.UNPROCESSABLE_ENTITY, {"error": "rejected"})
            return

        if mode == "fail_500":
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"error": "injected failure"},
            )
            return

        if mode == "delay_then_commit":
            entry = self.server.state.schedule_delayed_commit(
                delay=delay,
                to=to,
                subject=subject,
                body=body,
                key=key,
                honor_idempotency=honor_idempotency,
                epoch=epoch,
            )
            self._wait_silently_until_done_or_disconnect(entry)
            self.close_connection = True
            return

        outcome, message_id = self.server.state.commit_send(
            to=to,
            subject=subject,
            body=body,
            key=key,
            honor_idempotency=honor_idempotency,
        )

        if outcome == "conflict":
            self._send_json(
                HTTPStatus.CONFLICT,
                {"error": "idempotency key already used with different content"},
            )
            return

        if outcome == "cancelled" or message_id is None:
            self.close_connection = True
            return

        if mode == "commit_then_drop":
            self.close_connection = True
            return

        if mode == "commit_then_delay":
            self.server.state.stop_event.wait(timeout=delay)
            if self.server.state.stop_event.is_set():
                self.close_connection = True
                return

        self._send_json(HTTPStatus.OK, {"message_id": message_id})

    def _handle_control(self) -> None:
        try:
            payload = self._read_json()
        except BadRequestError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        try:
            snapshot = self.server.state.update_control(payload)
        except ValueError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        self._send_json(HTTPStatus.OK, snapshot)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fake email HTTP service backed by SQLite.",
    )
    parser.add_argument("--host", default="127.0.0.1", help="Host to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8025, help="Port to listen on (default: 8025)")
    parser.add_argument(
        "--db",
        default="ledger.sqlite",
        help="Path to SQLite database file (default: ledger.sqlite)",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Suppress per-request access logs on stderr",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    state = EmailServiceState(args.db)
    server = FakeEmailServer((args.host, args.port), state, quiet=args.quiet)
    host, port = server.server_address[:2]

    def _handle_signal(_signum: int, _frame: Any) -> None:
        state.stop_event.set()

    signal.signal(signal.SIGTERM, _handle_signal)
    signal.signal(signal.SIGINT, _handle_signal)

    serve_thread = threading.Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.1},
        daemon=True,
    )
    serve_thread.start()
    print(f"Listening on http://{host}:{port} (db={args.db})", flush=True)

    try:
        while not state.stop_event.is_set():
            state.stop_event.wait(timeout=0.5)
    finally:
        state.cancel_pending()
        server.shutdown()
        server.server_close()
        serve_thread.join(timeout=2.0)
        state.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
