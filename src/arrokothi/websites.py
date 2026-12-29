"""The websites that show an agent, and what the publishable key of each one may do.

Rules: docs/architecture/rules/requests.md, "Accepting a request through a website widget". A key is no secret, because
everybody can read it in the website's code. So it can only start conversations with one blueprint, within its limits.
"""

from __future__ import annotations

import base64
import dataclasses
import hmac
import html
import re
import secrets
from collections.abc import Sequence
from dataclasses import dataclass
from importlib.resources import files
from typing import Any
from urllib.parse import urlsplit

from .errors import Refused
from .kernel.store import Db, Row, value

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


def snippet(address: str, key: str) -> str:
    """The line for the website's pages. The address is where visitors reach this program."""
    return f'<script src="{html.escape(address)}/widget.js" data-key="{html.escape(key)}" async></script>'


def new_key() -> str:
    """A name for a website that nobody guesses. The command line would take one that begins with "-" for an option."""
    while (key := secrets.token_urlsafe(16)).startswith("-"):
        pass
    return key


def _checked(website: Website) -> Website:
    if not website.sites:
        raise Refused("invalid", "name at least one website")
    if not 0 < min(website.an_hour, website.a_minute, website.day_cap, website.patience):
        raise Refused("invalid", "a limit has to be more than nothing")
    if max(website.an_hour, website.a_minute, website.patience) > 1_000_000:
        raise Refused("invalid", "a limit of more than a million limits nothing")
    if website.hard_stop < website.day_cap:
        raise Refused("invalid", "the hard stop cannot be less than the cap for the day")
    if not 0 < len(message := website.message.strip()) <= 500:
        raise Refused(
            "invalid",
            "write what a visitor reads when the chat cannot go on, such as a number to call, in up to 500 characters",
        )
    sites = tuple(dict.fromkeys(as_site(site) for site in website.sites))
    return dataclasses.replace(website, sites=sites, message=message)


async def add(
    db: Db, *, scope: str, sites: Sequence[str], definition: str, day_cap: int, hard_stop: int, an_hour: int,
    a_minute: int, message: str, patience: int = 30, key: str | None = None,
) -> Website:  # fmt: skip
    """Make a publishable key for one blueprint and the websites that may show it."""
    new = _checked(
        Website(
            key or new_key(), scope, tuple(sites), definition, an_hour, a_minute, day_cap, hard_stop, message,
            secrets.token_bytes(32), patience,
        )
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


async def change(db: Db, key: str, **new: Any) -> None:
    """Change what a key shows or allows, from the next request on. An open conversation keeps its blueprint version."""
    async with db.transaction():
        row = await db.fetchrow("select * from website where key = $1 and ended_at is null for update", key)
        if row is None:
            raise Refused("not_found", f"no website uses the key {key}")
        website = _checked(dataclasses.replace(_as_website(row), **new))
        await db.execute(
            "update website set sites = $2, definition = $3, an_hour = $4, a_minute = $5, day_cap = $6, "
            "hard_stop = $7, message = $8, patience = $9 where key = $1",
            key, list(website.sites), website.definition, website.an_hour, website.a_minute, website.day_cap,
            website.hard_stop, website.message, website.patience,
        )  # fmt: skip


async def deploy(db: Db, key: str, definition: str) -> None:
    """New conversations start with this blueprint version from now on. Open ones keep theirs."""
    await change(db, key, definition=definition)


async def shows(db: Db, blueprint: str) -> bool:
    """Whether any website shows a version of this blueprint now. A version's name begins with the blueprint's."""
    query = "select exists (select from website where ended_at is null and split_part(definition, '@', 1) = $1)"
    return await value(db, query, blueprint)


async def end(db: Db, key: str) -> None:
    """Refuse every request with this key from now on, also those of open conversations."""
    ended = "update website set ended_at = now() where key = $1 and ended_at is null returning true"
    if not await db.fetchval(ended, key):
        raise Refused("not_found", f"no website uses the key {key}")
