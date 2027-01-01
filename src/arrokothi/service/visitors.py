"""The visitors' entry: the only part of ArrokothI that may be reached from the internet.

It is a web service of its own, on a port of its own. It has four functions, and each does less than the function of
the same name in the catalog. It has nothing of the owner's, and does not know the owner's key. A tunnel or a proxy in
front of it does the encryption. Rules: docs/architecture/rules/requests.md, "Accepting a request through a website
widget".

Each request names a publishable key and the website that shows the chat. Unless it starts a conversation, it also
brings the visitor token of one. The chat is a page of this service in a frame of the website. That page is made for
one website, and tells the browser to show it on no other one. So in a browser, what it says about its website is
true. No other page can speak for it, because the browser says where a request comes from, and no script can change
that. A program that is not a browser can write what it likes. The limits bound what it can use up.
"""

from __future__ import annotations

import html
import json
import math
import re
import time
from collections import OrderedDict, deque
from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal, cast

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse, Response
from pydantic import BaseModel, Field
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .. import websites
from ..errors import Refused
from ..gateway import spending
from ..kernel import consent, inspection, requests
from ..kernel.store import Db
from . import files
from .api import Approval, Ask, At, Decide, Deployment, StrictRoute, build, function, refusal

LOOKS = 120  # inspections of one conversation in a minute. An open chat window asks about once a second
MAX_BODY = 64 * 1024

# What a visitor may read about a refusal. The Kernel's own words can name what is internal.
_WHY = {
    "not_allowed": "this chat key does not allow this",
    "not_found": "there is no such conversation",
    "conflict": "this does not match what was asked or sent before",
    "ended": "this is over, and cannot be changed any more",
    "full": "there is no room for this now",
    "too_many": "too many requests in a short time",
}
_HEADERS = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin",
    "cache-control": "no-store",
}


# ------------------------------------------------------------------------------- limits


class TooMany(Refused):
    def __init__(self, wait: float) -> None:
        super().__init__("too_many", _WHY["too_many"])
        self.wait = wait


class Limit:
    """So many requests in so many seconds, for each name. The count is in memory: a restart begins a new one."""

    def __init__(self, seconds: float) -> None:
        self.seconds = seconds
        self.taken: OrderedDict[str, deque[float]] = OrderedDict()  # whoever came last is at the end

    def take(self, name: str, most: int) -> None:
        since = time.monotonic() - self.seconds
        while self.taken and next(iter(self.taken.values()))[-1] <= since:
            self.taken.popitem(last=False)  # so that only those who came lately take up memory
        times = self.taken.get(name, deque())
        while times and times[0] <= since:
            times.popleft()
        if len(times) >= most:
            raise TooMany(times[0] - since)
        times.append(since + self.seconds)
        self.taken[name] = times
        self.taken.move_to_end(name)


@dataclass
class Entry(Deployment):
    """What the visitors' entry works on, and how often somebody came."""

    created: Limit = field(default_factory=lambda: Limit(3600))  # by publishable key
    said: Limit = field(default_factory=lambda: Limit(60))  # by conversation: messages and decisions
    looked: Limit = field(default_factory=lambda: Limit(60))


# ----------------------------------------------------------------------- who is asking


def from_the_window(headers: Mapping[str, str]) -> bool:
    """Whether a page of this service made the request. The browser writes these headers, and no script can."""
    if (site := headers.get("sec-fetch-site")) is not None:
        return site == "same-origin"
    return headers.get("origin", "").partition("://")[2] == headers.get("host")  # a browser from before 2023


@dataclass(frozen=True)
class _Here:
    on: Entry
    db: Db
    website: websites.Website
    token: str

    def visitor(self, execution: str, limit: Limit, most: int) -> str:
        """The caller of a request about one conversation. Without its token, it does not even count."""
        if not self.website.fits(self.token, execution):
            raise Refused("not_found", "the visitor token does not fit")
        limit.take(execution, most)
        return consent.visitor_of(execution)


async def _here(request: Request) -> AsyncIterator[_Here]:
    on, headers = request.app.state.on, request.headers
    if not from_the_window(headers):
        raise Refused("not_allowed", "this request does not come from the chat window")
    scheme, _, token = headers.get("authorization", "").partition(" ")
    async with on.pool.acquire(timeout=5) as db:
        db = cast(Db, db)
        website = await websites.find(db, headers.get("website-key", ""), headers.get("website", ""))
        yield _Here(on, db, website, token.strip() if scheme.lower() == "bearer" else "")


Here = Annotated[_Here, Depends(_here)]


# -------------------------------------------------------------- what goes in and comes out

Text = Annotated[str, Field(min_length=1, max_length=20_000)]


class Start(Ask):
    request_key: str = Field(
        min_length=32, max_length=200,
        description="Random, and a secret of this browser: whoever repeats the request gets the visitor token.",
    )  # fmt: skip
    text: Text


class Say(Ask):
    request_key: str = Field(min_length=1, max_length=200)
    execution_id: str
    text: Text


class Look(Ask):
    execution_id: str
    after: int = Field(default=0, ge=0, lt=2**63, description="Only messages after this position.")


class DecideHere(Decide):
    execution_id: str


class Started(BaseModel):
    execution_id: str
    visitor_token: str = Field(description="Reaches this one conversation, together with the same website key.")


class Said(BaseModel):
    position: int


class Decided(BaseModel):
    approved: bool = Field(description="The first decision is final, so this can differ from what was sent.")


class ChatMessage(BaseModel):
    position: int
    accepted_at: At
    who: Literal["visitor", "agent"]
    payload: Any


class LabeledAction(BaseModel):
    """An action that the builder gave a label for visitors. `state` is the Kernel's word for it, never the agent's."""

    position: int
    created_at: At
    label: str
    state: Literal["waits", "done", "not done", "unknown"]
    asked: Approval | None = Field(description="The exact request, while it waits for this visitor's yes.")


class Conversation(BaseModel):
    state: Literal["READY", "RUNNING", "WAITING", "COMPLETED", "FAILED", "CANCELLED"]
    waits_for_message: bool
    messages: list[ChatMessage]
    actions: list[LabeledAction]


# ------------------------------------------------------------------------ the functions

router = APIRouter(prefix="/v1", route_class=StrictRoute)


@function("execution.create", on=router, response_model=Started)
async def create(here: Here, ask: Start) -> Any:
    """Start a conversation with the agent that this website shows. A repeat returns the same conversation."""
    website = here.website
    here.on.created.take(website.key, website.an_hour)
    made = await requests.create(
        here.db, here.on.policy, website.caller, key=ask.request_key, scope=website.scope,
        definition=website.definition, payload={"text": ask.text}, deployed=True,
        check=lambda db: spending.day_is_open(db, website),
    )  # fmt: skip
    return made | {"visitor_token": website.token(made["execution_id"])}


@function("execution.send_input", on=router, response_model=Said)
async def send_input(here: Here, ask: Say) -> Any:
    """Add the visitor's next message."""
    visitor = here.visitor(ask.execution_id, here.on.said, here.website.a_minute)
    accepted = await requests.send_input(
        here.db, here.on.policy, visitor, ask.execution_id, key=ask.request_key, payload={"text": ask.text}
    )
    return {"position": accepted["event_id"]}


@function("execution.inspect", on=router, response_model=Conversation)
async def inspect(here: Here, ask: Look) -> Any:
    """Return where the conversation stands, its messages after one position, and its actions that have a label."""
    visitor = here.visitor(ask.execution_id, here.on.looked, LOOKS)
    return await inspection.for_visitor(here.db, here.on.policy, visitor, ask.execution_id, ask.after)


@function("approval.decide", on=router, response_model=Decided)
async def decide(here: Here, ask: DecideHere) -> Any:
    """The visitor's yes or no to one exact request, if the blueprint leaves it to the visitor."""
    visitor = here.visitor(ask.execution_id, here.on.said, here.website.a_minute)
    return await consent.decide(
        here.db, here.on.policy, visitor, ask.action_id,
        key=ask.request_key, request_hash=ask.request_hash, approve=ask.approve,
    )  # fmt: skip


# ---------------------------------------------------------------------- the chat window

_POLICY = (
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; "
    "form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'; frame-ancestors "
)
# The website itself loads this file, each time somebody opens one of its pages. The others belong to the chat alone.
_FOR_ALL = {"cross-origin-resource-policy": "cross-origin", "cache-control": "public, max-age=300"}


def _window() -> APIRouter:
    router, empty = APIRouter(include_in_schema=False), files.ours("chat.html").read_text("utf-8")
    for name in files.FOR_VISITORS:
        files.add(router, files.ours(name), _FOR_ALL if name == "widget.js" else None)

    @router.get("/chat/{key}")
    async def chat(request: Request, key: str, site: str = "") -> Response:
        """The chat window for one website. The browser shows it in a frame of that website, and nowhere else."""
        try:
            if request.headers.get("sec-fetch-dest", "iframe") != "iframe":
                raise Refused("not_allowed", "a window of its own belongs to no website")
            async with request.app.state.on.pool.acquire(timeout=5) as db:
                website = await websites.find(cast(Db, db), key, site)
                agent = await db.fetchval("select content from definition where id = $1", website.definition)
        except Refused:
            return PlainTextResponse("This chat is not set up for this website.", status_code=403)
        opening = json.loads(agent).get("opening", {})  # of the agent that a new conversation starts with
        questions = [each if isinstance(each, str) else each["question"] for each in opening.get("questions", [])]
        about = {
            "message": website.message, "patience": str(website.patience),
            "greeting": opening.get("greeting", ""), "questions": json.dumps(questions),
        }  # fmt: skip
        page = re.sub(r"\{(\w+)\}", lambda name: html.escape(about[name[1]]), empty)
        return HTMLResponse(page, headers={"content-security-policy": _POLICY + site})

    return router


async def _refused(_: Request, no: Any) -> JSONResponse:
    answer = refusal(no, _WHY.get(no.code, "this request is not valid"))
    if isinstance(no, TooMany):
        answer.headers["retry-after"] = str(math.ceil(no.wait))
    return answer


def create_app(on: Entry) -> FastAPI:
    title = "ArrokothI, for the visitors of a website"
    app = build(on, router, refused=_refused, max_body=MAX_BODY, title=title, openapi_url=None)
    app.include_router(_window())
    app.add_middleware(_Headers)
    return app


class _Headers:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        async def guarded(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in _HEADERS.items():
                    headers.setdefault(name, value)
            await send(message)

        await self.app(scope, receive, guarded)
