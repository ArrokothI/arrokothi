"""The websites that show an agent, and what the publishable key of each one may do.

Rules: docs/architecture/rules/requests.md, "Accepting a request through a website widget". A key is no secret, because
everybody can read it in the website's code. So it can only start conversations with one blueprint, within its limits.
"""

from __future__ import annotations

import base64
import hmac
import re
import secrets
from collections.abc import Sequence
from dataclasses import dataclass
from importlib.resources import files
from typing import Any
from urllib.parse import urlsplit

from .errors import Refused
from .kernel.store import Db, Row

SITE = "site"  # the policy's name for whoever comes with a publishable key
_KEY = re.compile(r"[\w-]{22}", re.ASCII)
_HOST = re.compile(r"(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*")
_LOCAL = ("localhost", "127.0.0.1")


@dataclass(frozen=True)
class Website:
    key: str
    scope: str
    sites: tuple[str, ...]
    definition: str
    an_hour: int
    a_minute: int
    day_cap: int
    hard_stop: int
    message: str
    secret: bytes
    patience: int = 30

    @property
    def caller(self) -> str:
        return f"{SITE}:{self.key}"

    def token(self, execution: str) -> str:
        """The visitor token of one Execution. The same each time, so a repeated create request gets it again.

        It cannot be guessed without this website's secret, so it fits no other Execution and no other key.
        """
        made = hmac.digest(self.secret, execution.encode("utf-8", "surrogatepass"), "sha256")
        return base64.urlsafe_b64encode(made).rstrip(b"=").decode()

    def fits(self, token: str, execution: str) -> bool:
        return hmac.compare_digest(token.encode(), self.token(execution).encode())  # neither says how much is right


async def create_tables(db: Db) -> None:
    """Also bring a table from before 2026-12-29 up to date, where every website had the same patience."""
    await db.execute(files(__package__).joinpath("websites.sql").read_text("utf-8"))
    there = "select true from pg_attribute where attrelid = 'website'::regclass and attname = 'patience'"
    if not await db.fetchval(there):
        added = "add column if not exists patience int not null default 30 check (patience > 0)"
        await db.execute(f"alter table website {added}")


def as_site(address: str) -> str:
    """The address of a website as a browser names it: https://www.example.com, without a path."""
    try:
        parts = urlsplit(address.strip().lower())
        host = (parts.hostname or "").encode("idna").decode()
        port = f":{parts.port}" if parts.port not in (None, {"https": 443, "http": 80}.get(parts.scheme)) else ""
    except ValueError:  # the port, or a name that cannot be one
        host, port, parts = "", "", urlsplit("")
    if not _HOST.fullmatch(host) or parts.path not in ("", "/") or parts.query or parts.fragment or parts.username:
        raise Refused("invalid", f"{address} is not the address of a website, such as https://www.example.com")
    if parts.scheme != "https" and not (parts.scheme == "http" and host in _LOCAL):
        raise Refused("invalid", f"{address} has to begin with https://, so that nobody can change the chat on its way")
    return f"{parts.scheme}://{host}{port}"


async def add(
    db: Db, *, scope: str, sites: Sequence[str], definition: str, day_cap: int, hard_stop: int, an_hour: int,
    a_minute: int, message: str, patience: int = 30,
) -> Website:  # fmt: skip
    """Make a publishable key for one blueprint and the websites that may show it."""
    if not sites:
        raise Refused("invalid", "name at least one website")
    if min(an_hour, a_minute, day_cap, patience) <= 0:
        raise Refused("invalid", "a limit has to be more than nothing")
    if hard_stop < day_cap:
        raise Refused("invalid", "the hard stop cannot be less than the cap for the day")
    if not message.strip():
        raise Refused("invalid", "write what a visitor reads when the chat cannot go on, such as a number to call")
    new = Website(
        secrets.token_urlsafe(16), scope, tuple(dict.fromkeys(as_site(site) for site in sites)), definition,
        an_hour, a_minute, day_cap, hard_stop, message.strip(), secrets.token_bytes(32), patience,
    )  # fmt: skip
    await db.execute(
        "insert into website "
        "(key, scope, sites, definition, an_hour, a_minute, day_cap, hard_stop, message, secret, patience) "
        "values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)",
        new.key, new.scope, list(new.sites), new.definition, new.an_hour, new.a_minute, new.day_cap, new.hard_stop,
        new.message, new.secret, new.patience,
    )  # fmt: skip
    return new


def _as_website(row: Row) -> Website:
    others = {name: row[name] for name in Website.__dataclass_fields__ if name != "sites"}
    return Website(sites=tuple(row["sites"]), **others)


async def find(db: Db, key: str, site: str) -> Website:
    """The key and the site of a request, settled before anything else. Both are read again at every request."""
    query = "select * from website where key = $1 and ended_at is null"
    if not _KEY.fullmatch(key) or (row := await db.fetchrow(query, key)) is None:
        raise Refused("not_allowed", "this chat key is not valid, or it is no longer used")
    if site not in row["sites"]:
        raise Refused("not_allowed", "this chat key does not allow this website")
    return _as_website(row)


async def deploy(db: Db, key: str, definition: str) -> None:
    """New conversations start with this blueprint version from now on. Open ones keep theirs."""
    await _change(db, key, "definition = $2", definition)


async def end(db: Db, key: str) -> None:
    """Refuse every request with this key from now on, also those of open conversations."""
    await _change(db, key, "ended_at = now()")


async def _change(db: Db, key: str, change: str, *values: Any) -> None:
    query = f"update website set {change} where key = $1 and ended_at is null returning true"
    if not await db.fetchval(query, key, *values):
        raise Refused("not_found", f"no website uses the key {key}")
