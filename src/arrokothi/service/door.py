"""Who may come in. Every request meets this first, before anything else of it is read.

The person who runs the service opens a private link. It ends in a key, after a `#`, so the browser keeps the key to
itself: it is in no request line and in no log. The page sends it in a header of each request. A cookie would go along
with requests that another website makes, and to every other program that answers on the same computer. This does not.

Whoever has the key is the business owner to the Kernel (docs/architecture/rules/authority.md, "Establishing who is
asking"). Nothing outside this file knows how a person signs in.
"""

from __future__ import annotations

import os
import re
import secrets
from collections.abc import Collection
from dataclasses import dataclass
from pathlib import Path

from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from ..errors import Refused

HOSTS = ("127.0.0.1", "localhost")  # a website that points its own name at this computer is turned away
_KEY = re.compile(r"[A-Za-z0-9_-]{43}")  # 256 random bits

# The page loads and calls nothing outside this service, runs no script but its own file, turns no text into HTML,
# and appears in no other website, where someone could be led to click on a hidden "yes".
_HEADERS = {
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
    "img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
    "require-trusted-types-for 'script'; trusted-types 'none'",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin",
    "cross-origin-opener-policy": "same-origin",
    "cache-control": "no-store",
}


@dataclass(frozen=True)
class Caller:
    """Who the door let in: a name that the policy knows, and the scope in which this person starts Executions."""

    name: str
    scope: str


def key_in(file: Path) -> str:
    """The key of the sign-in link. The first call makes it. Whoever deletes the file gets a new one."""
    file.parent.mkdir(parents=True, exist_ok=True)
    try:
        with open(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as new:
            new.write(secrets.token_urlsafe(32) + "\n")
    except FileExistsError:
        pass
    key = file.read_text("utf-8", errors="replace").strip()
    if not _KEY.fullmatch(key):
        raise Refused("invalid", f"{file} does not contain a sign-in key. Delete it, and a new one is made")
    return key


def behind_door(app: ASGIApp, key: str, caller: Caller, *, open_paths: Collection[str]) -> ASGIApp:
    return TrustedHostMiddleware(_Door(app, key, caller, open_paths), allowed_hosts=HOSTS, www_redirect=False)


class _Door:
    """Whoever shows the key is the caller. Without it, only the page's own files are to be had."""

    def __init__(self, app: ASGIApp, key: str, caller: Caller, open_paths: Collection[str]) -> None:
        self.app, self.key, self.caller, self.open_paths = app, key, caller, open_paths

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            raise RuntimeError("this service speaks HTTP only")

        async def guarded(message: Message) -> None:
            if message["type"] == "http.response.start":
                MutableHeaders(scope=message).update(_HEADERS)
            await send(message)

        if scope["path"] in self.open_paths:
            await self.app(scope, receive, guarded)
        elif self._knows(Headers(scope=scope).get("authorization", "")):
            scope.setdefault("state", {})["caller"] = self.caller
            await self.app(scope, receive, guarded)
        else:
            no = {"code": "not_signed_in", "why": "open the private link that the program printed when it started"}
            await JSONResponse(no, 401, {"www-authenticate": "Bearer"})(scope, receive, guarded)

    def _knows(self, authorization: str) -> bool:
        scheme, _, key = authorization.partition(" ")
        return scheme.lower() == "bearer" and secrets.compare_digest(key.strip().encode(), self.key.encode())
