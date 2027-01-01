"""`arrokothi serve`: the worker and two web services in one process.

One is the owner's, with a test chat and the inbox. The other one is for the visitors of websites, on a port of its
own. Both answer on this computer only, so the internet reaches only what a tunnel or a proxy leads to: the visitors'
port, and never the owner's. Emails go to a stand-in that keeps its own list, unless ARROKOTHI_EMAIL_URL names another
service.
"""

from __future__ import annotations

import asyncio
import contextlib
import dataclasses
import importlib.util
import os
import secrets
import socket
import sys
import threading
from pathlib import Path
from typing import Any

import asyncpg
import uvicorn
from fastapi import APIRouter

from .application import SETTINGS, Server, invite, listen, work
from .errors import Refused
from .kernel.consent import POWERS, Policy
from .kernel.store import pool
from .lab import HOME, OWNER, SCOPE, VISITORS_PORT, Lab, visitors_address
from .service import building, files, visitors
from .service.door import Caller, behind_door, key_in


class EmailStandIn:
    """The stand-in for an email service. Its list is a file, so it outlives this program, as a real one's would.

    Its address holds a secret. Any program on this computer, and any website open on it, could write to it otherwise.
    """

    def __init__(self, file: Path) -> None:
        source = Path(__file__).parents[2] / "tests/fakes/email/fake_email.py"
        spec = importlib.util.spec_from_file_location("arrokothi_test_emails", source)
        if spec is None or spec.loader is None or not source.exists():
            raise Refused(
                "invalid", "the test email service comes with the repository. Set ARROKOTHI_EMAIL_URL instead"
            )
        fake = sys.modules[spec.name] = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(fake)
        file.parent.mkdir(parents=True, exist_ok=True)
        self.state = fake.EmailServiceState(str(file))
        secret = secrets.token_urlsafe(32)

        class OnlyForUs(fake.FakeEmailHandler):
            def parse_request(self) -> bool:
                if not super().parse_request():
                    return False
                given, _, rest = self.path[1:].partition("/")
                if secrets.compare_digest(given.encode(), secret.encode()):
                    self.path = f"/{rest}"
                else:
                    self.path = "/"  # where nothing is
                    with contextlib.suppress(fake.BadRequestError):
                        self._read_body()  # or the next request on this connection would begin with it
                return True

        self.server = fake.FakeEmailServer(("127.0.0.1", 0), self.state, quiet=True)
        self.server.RequestHandlerClass = OnlyForUs
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/{secret}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()


def _about(router: APIRouter, lab: Lab, emails: EmailStandIn | None) -> None:
    """What only this demo has. The factory will know the blueprints, and a real email service has a list of its own."""

    @router.get("/lab/about", include_in_schema=False)
    async def about() -> dict[str, Any]:
        return {"blueprint": lab.definition, "model": lab.model, "test_emails": emails is not None}

    if emails is None:
        return

    @router.get("/lab/emails", include_in_schema=False)
    def sent() -> dict[str, Any]:
        """What the test email service really sent, from its own list and not from the Kernel's record."""
        return {"emails": emails.state.get_ledger()}

    @router.post("/lab/lose", include_in_schema=False)
    def lose() -> dict[str, Any]:
        """The next email goes out, and its answer gets lost."""
        emails.state.update_control({"mode": "commit_then_drop", "count": 1})
        return {"lost": "the next answer"}


def main(port: int, visitors_port: int | None) -> None:
    listener, for_visitors = listen(port), None
    try:
        for_visitors = listen(VISITORS_PORT if visitors_port is None else visitors_port, "--visitors-port")
    except Refused as no:
        if visitors_port is not None:
            raise
        print(f"Note: no website can show its chat now, because {no}.\n")  # as while a second program is tried out
    home = HOME.expanduser()
    emails = None
    if "ARROKOTHI_EMAIL_URL" not in os.environ:
        emails = EmailStandIn(home / "test-emails.db")
        os.environ["ARROKOTHI_EMAIL_URL"] = emails.url
        os.environ.setdefault("ARROKOTHI_EMAIL_TIMEOUT", "2")
    lab = Lab()
    lab.policy = for_page(lab)
    key = key_in(Path(os.environ.get("ARROKOTHI_SIGN_IN_KEY_FILE", home / "sign-in.key")).expanduser())
    asyncio.run(_run(lab, emails, key, listener, for_visitors))


def for_page(lab: Lab) -> Policy:
    """Whoever has the link is the business owner, and plays the visitor of the test chat too."""
    powers = {SCOPE: {**lab.policy.powers[SCOPE], OWNER: set(POWERS)}}
    return dataclasses.replace(lab.policy, name="page/1", powers=powers)


def web(
    lab: Lab,
    connections: asyncpg.Pool,
    key: str,
    emails: EmailStandIn | None = None,
    visitors_port: int = VISITORS_PORT,
) -> Server:
    """The whole web service: the functions, the page, what the demo adds, and the door in front of it all."""
    on = building.Deployment(
        connections, lab.policy, defaults=lab.defaults, has_key=lab.has_key, visitors=visitors_address(visitors_port)
    )
    app, extra = building.create_app(on), APIRouter()
    open_paths = [files.add(extra, files.ours(name)) for name in files.FOR_OWNER]  # no secret in them, so no key
    _about(extra, lab, emails)
    app.include_router(extra)
    door = behind_door(app, key, Caller(OWNER, SCOPE), open_paths=open_paths)
    return Server(uvicorn.Config(door, **SETTINGS), on)


def web_for_visitors(lab: Lab, connections: asyncpg.Pool) -> Server:
    """Its connections to the database are its own, so a flood of visitors takes none from the owner or the worker."""
    on = visitors.Entry(connections, lab.policy)
    return Server(uvicorn.Config(visitors.create_app(on), limit_concurrency=500, **SETTINGS), on)


async def _run(
    lab: Lab, emails: EmailStandIn | None, key: str, listener: socket.socket, for_visitors: socket.socket | None
) -> None:
    await lab.setup()
    async with pool(lab.dsn) as connections, pool(lab.dsn) as more:
        port = for_visitors.getsockname()[1] if for_visitors else VISITORS_PORT
        servers = {web(lab, connections, key, emails, port): listener}
        about = ""
        if for_visitors is not None:
            servers[web_for_visitors(lab, more)] = for_visitors
            about = f"The visitors of your websites come to port {port} of this computer."
        await work(lab.worker(every_agent=True), servers, lambda: invite(listener, key, about))
