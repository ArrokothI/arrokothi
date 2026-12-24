# Fake Email Service

Standalone Python 3.13 (stdlib-only) HTTP email fake backed by SQLite, built for testing systems that must never send an email twice.

## Run

```bash
python3.13 fake_email.py --port 8025 --db ledger.sqlite
```

Flags: `--host` (default `127.0.0.1`), `--port` (default `8025`), `--db` (default `ledger.sqlite`), `--quiet` (omit access logs).

Run tests:

```bash
python3.13 -m unittest -v test_fake_email.py
```

## HTTP API

- **`POST /send`** — JSON `{"to", "subject", "body"}` (all strings), optional `Idempotency-Key` header. Returns `200 {"message_id"}` on success, `409` on honored-key content mismatch, `422` on explicit rejection, `500` on injected failure, `400` on invalid payload.
- **`GET /sends/{key}`** — URL-decoded lookup of committed sends for `key`. Returns `200 {"status": "sent", "message_id": "..."}` (first committed send for `key`) or `200 {"status": "not_found"}`, or `503` when lookup unavailability is active.
- **`POST /control`** — Test-only JSON to set behaviors below; returns `200` with active control state. Omitted settings remain unchanged.
- **`GET /ledger`** — Test-only. Returns `200 {"sends": [...]}` in exact commit order (`seq`, `message_id`, `committed_at` UTC ISO-8601, `idempotency_key`, `to`, `subject`, `body`).
- **`POST /reset`** — Test-only. Clears the SQLite ledger, cancels pending delayed commits, and resets `/control` to defaults.

## Control Behaviors

Each axis accepts an optional positive integer count (revert to default after `N` requests) or omitted/`null` (until changed). Use `count` when setting one axis, or `mode_count`, `idempotency_count`, `sends_unavailable_count` when combining axes in one call.

| Setting | Values | Effect |
| --- | --- | --- |
| `mode` | `"normal"` *(default)* | Commit and return `200 {"message_id"}`. |
| `mode` | `"commit_then_drop"` | Commit, then drop the connection with no HTTP response. |
| `mode` | `"commit_then_delay"` (+ `delay` sec) | Commit immediately, wait `delay` seconds, then return `200 {"message_id"}`. |
| `mode` | `"delay_then_commit"` (+ `delay` sec) | Answer nothing (hold silent until client disconnects or `delay` elapses, then close); commit after `delay` seconds in the background so intermediate `GET /sends/{key}` returns `"not_found"`. Still commits if the client disconnects. |
| `mode` | `"reject"` | Refuse the request with `422` and commit nothing. |
| `mode` | `"fail_500"` | Return `500` before committing. |
| `idempotency` | `"honor"` *(default)* / `"ignore"` | `"honor"`: same key + exact same content returns the first `message_id` without committing; same key + different content returns `409` (concurrent identical sends commit once). `"ignore"`: every send commits a new row. |
| `sends_unavailable` | `false` *(default)* / `true` | Return `503` on `GET /sends/{key}` (counts `GET /sends/{key}` calls when bounded by a count). |

## What It Does Not Imitate

- **Crash durability of in-flight delayed commits:** a `delay_then_commit` that is still pending in memory when this service is killed or stopped is lost; only already-committed sends survive a restart in SQLite.
- **Persistent fault config:** `/control` settings are in-memory and reset to defaults on restart.
- **Real email transport:** no SMTP, delivery, address/MIME validation, attachments, bounces, or webhooks.
- **Production hardening:** no authentication, TLS, rate limits, quotas, or multi-process sharing of one SQLite file.
