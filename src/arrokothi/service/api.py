"""The execution layer's public functions over HTTP, and nothing else.

Their names and what they do come from docs/architecture/rules/catalog.md. The owner is still reading that page, so a
change there is a change here. A function's route is its name: `POST /v1/execution.create`. Each one calls the Kernel
function that decides, for the caller that the door let in. This file decides nothing.

An answer of 4xx means that nothing changed. No answer, or one of 5xx, means that nobody knows whether the request was
accepted: send exactly the same request again. Its request key makes that safe.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Callable, Coroutine, Mapping
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal, cast

import asyncpg
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator
from starlette.exceptions import HTTPException as AnyHTTPException

from ..errors import Refused
from ..gateway import spending
from ..kernel import consent, effects, inspection, lifecycle, requests
from ..kernel.consent import Policy
from ..kernel.store import LOST, Db
from ..values import MAX_BYTES, read
from .door import Caller

MAX_BODY = 4 * MAX_BYTES  # escaped text takes up to three times the room
PAUSE = 0.25  # seconds between two looks of an open stream


@dataclass
class Deployment:
    """What the functions work on. The policy is read again at every call."""

    pool: asyncpg.Pool
    policy: Policy
    stopping: asyncio.Event = field(default_factory=asyncio.Event)  # ends the open streams


# ----------------------------------------------------------------- how a request is read


class _Request(Request):
    async def json(self) -> Any:
        """One JSON value, which is refused and never repaired (docs/architecture/rules/values.md)."""
        try:
            return read(await self.body(), MAX_BODY)
        except Refused as no:
            raise HTTPException(422, no.message) from None


class StrictRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        handle = super().get_route_handler()

        async def strictly(request: Request) -> Response:
            return await handle(_Request(request.scope, request.receive))

        return strictly


@dataclass(frozen=True)
class _Here:
    caller: Caller
    policy: Policy
    db: Db


async def _here(request: Request) -> AsyncIterator[_Here]:
    on: Deployment = request.app.state.on
    async with on.pool.acquire(timeout=10) as db:
        yield _Here(request.state.caller, on.policy, cast(Db, db))


Here = Annotated[_Here, Depends(_here)]


# ------------------------------------------------------------------- what goes in


class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    @field_validator("*")
    @classmethod
    def can_be_stored(cls, given: Any) -> Any:
        if isinstance(given, str) and "\0" in given:
            raise ValueError("Postgres cannot store the character U+0000")
        return given


Key = Annotated[
    str, Field(min_length=1, max_length=200, description="Chosen by the caller. A repeat gets the first answer.")
]


class Create(Ask):
    request_key: Key
    blueprint: str
    payload: Any = Field(description='The first input. A chat message is {"text": "..."}.')
    kind: str = "message"


class SendInput(Ask):
    request_key: Key
    execution_id: str
    payload: Any
    kind: str = "message"


class Inspect(Ask):
    execution_id: str


class Cancel(Ask):
    request_key: Key
    execution_id: str
    reason: str = ""


class Stream(Ask):
    execution_id: str
    after: int = Field(
        default=0, ge=0, lt=2**63, description="Only output after this position. Use the id of the last event."
    )


class SetAside(Ask):
    request_key: Key
    execution_id: str
    fields: int = Field(description="The position of the fields that the person saw.")


class ListExecutions(Ask):
    blueprint: str | None = None
    state: str | None = None
    before: AwareDatetime | None = Field(default=None, strict=False, description="Go on after an earlier list.")
    unknown: bool = Field(
        default=False, description="Only those with an action whose result somebody may have to find out."
    )
    held: bool = Field(default=False, description="Only those on hold, which go no further by themselves.")
    undelivered: bool = Field(
        default=False,
        description="Only those whose newest fields still need somebody: no action that acts outside is known to have "
        "happened since they were saved, and nobody has set them aside.",
    )
    limit: int = Field(default=50, ge=1, le=100)


class ListApprovals(Ask):
    pass


class Decide(Ask):
    request_key: Key
    action_id: str
    request_hash: str = Field(description="Of the exact request that the person saw.")
    approve: bool


class ResolveUnknown(Ask):
    request_key: Key
    action_id: str
    answer: Literal["it happened", "the service rejected it", "nobody can tell"]
    looked_at: str = Field(description="What the person looked at to find out.")


# ------------------------------------------------------------------ what comes out

At = Annotated[str, Field(json_schema_extra={"format": "date-time"})]


class Problem(BaseModel):
    code: str = Field(description="For programs.")
    why: str = Field(description="For people.")


class Created(BaseModel):
    execution_id: str


class Accepted(BaseModel):
    event_id: int
    disposition: str | None


class Cancelled(BaseModel):
    execution_id: str
    state: str


class PutAside(BaseModel):
    execution_id: str
    fields: int


class Decided(BaseModel):
    action_id: str
    approved: bool
    decision_id: str


class Resolved(BaseModel):
    action_id: str
    certainty: str
    responsible: str


class Waits(BaseModel):
    inputs: list[str]
    actions: list[str]


class ModelTrouble(BaseModel):
    reason: str | None
    since: At
    failed_calls: int


class ModelUse(BaseModel):
    name: str | None
    calls: int
    charged: str
    no_answer: ModelTrouble | None


class ActionState(BaseModel):
    """An action in short. `state` is the Kernel's word for it, never the agent's."""

    id: str
    state: Literal["waits", "done", "not done", "unknown"]
    operation: str
    touches: Literal["acts outside", "reads outside", "stays inside"]
    disposition: str
    certainty: str
    responsible: str
    approver: str | None


class Consent(BaseModel):
    approver: str
    approved: bool
    request_hash: str
    decided_at: At


class Attempt(BaseModel):
    id: str
    certainty: str
    admitted_at: At


class Report(BaseModel):
    attempt: str
    reporter: str
    certainty: str
    result: Any = Field(description="What the service answered. After a failure, it is the service's reason.")
    result_valid: bool | None = Field(description="Whether that has the form that the contract promises.")
    note: str | None = Field(description="For people. No agent gets it.")


class Action(ActionState):
    position: int
    created_at: At
    simulated: bool = Field(description="In a preview: the Kernel answers it, and nothing leaves.")
    activation: str
    proposal_key: str
    version: str
    arguments: Any
    request_hash: str
    reason: str | None
    disputed: bool
    consent: Consent | None
    attempts: list[Attempt]
    evidence: list[Report]


class Event(BaseModel):
    position: int
    accepted_at: At
    source: str
    kind: str
    provenance: str
    action: str | None
    disposition: str | None
    payload: Any


class Output(BaseModel):
    position: int
    accepted_at: At
    key: str
    kind: str
    payload: Any


class Decision(BaseModel):
    position: int
    at: At
    what: str
    detail: dict[str, Any]


class Activation(BaseModel):
    id: str
    runs: int


class Execution(BaseModel):
    """Everything that was accepted. Positions have one order, across inputs, outputs, actions and decisions."""

    id: str
    blueprint: str = Field(validation_alias="definition")
    principal: str
    preview: bool = Field(description="If so, whatever would reach outside is only simulated.")
    state: str
    held: str | None
    end_reason: str | None
    result: Any
    deadline_at: At | None
    progress_revision: int
    activation: Activation | None
    waits_for: Waits | None
    permitted_next: list[str]
    model: ModelUse | None
    events: list[Event]
    emissions: list[Output]
    actions: list[Action]
    history: list[Decision]


class Fields(BaseModel):
    """What the agent collected, as it saved it last. It is what a model understood, and not the person's own words."""

    position: int
    accepted_at: At
    payload: Any
    set_aside: bool = Field(description="Whether a person has seen to these.")


class ExecutionSummary(BaseModel):
    id: str
    principal: str
    blueprint: str = Field(validation_alias="definition")
    state: str
    held: str | None
    created_at: At
    changed_at: At = Field(description="When the state changed for the last time.")
    first_input: Any
    fields: Fields | None
    actions: list[ActionState]
    model: ModelUse | None


class Executions(BaseModel):
    executions: list[ExecutionSummary]


class ExactRequest(BaseModel):
    """What a yes binds to."""

    execution_id: str
    principal: str
    action_id: str
    operation: str
    version: str
    account: str
    arguments: Any


class Approval(BaseModel):
    request: ExactRequest
    request_hash: str
    fixed_arguments: list[str]
    asked_at: At


class Approvals(BaseModel):
    approvals: list[Approval]


# ----------------------------------------------------------------------- the functions

router = APIRouter(prefix="/v1", route_class=StrictRoute)
_PROBLEMS: dict[int | str, dict[str, Any]] = {
    status: {"model": Problem} for status in (401, 403, 404, 409, 413, 422, 429, 503)
}


def function(
    name: str, *, on: APIRouter = router, refusals: Mapping[int, type[Problem]] = {}, **more: Any
) -> Callable[[Any], Any]:  # fmt: skip
    """Register one function of the catalog under its own name. `refusals` are those that say more than others do."""
    special = {status: {"model": model} for status, model in refusals.items()}
    return on.post(f"/{name}", operation_id=name, responses=_PROBLEMS | special, **more)


@function("execution.create", response_model=Created)
async def create(here: Here, ask: Create) -> Any:
    """Start one Execution of a pinned blueprint version with its first input. A repeat returns the same Execution."""
    return await requests.create(
        here.db, here.policy, here.caller.name, key=ask.request_key, scope=here.caller.scope,
        definition=ask.blueprint, payload=ask.payload, kind=ask.kind,
    )  # fmt: skip


@function("execution.send_input", response_model=Accepted)
async def send_input(here: Here, ask: SendInput) -> Any:
    """Add input to an Execution that has not ended."""
    return await requests.send_input(
        here.db,
        here.policy,
        here.caller.name,
        ask.execution_id,
        key=ask.request_key,
        payload=ask.payload,
        kind=ask.kind,
    )


@function("execution.inspect", response_model=Execution)
async def inspect(here: Here, ask: Inspect) -> Any:
    """Return the state, what it waits for, the state of its actions, pending approvals and outputs."""
    record = await inspection.inspect(here.db, here.policy, here.caller.name, ask.execution_id)
    return record | {"model": (await spending.report(here.db, [record["id"]])).get(record["id"])}


@function("execution.cancel", response_model=Cancelled)
async def cancel(here: Here, ask: Cancel) -> Any:
    """Stop an Execution. Actions that still wait are closed. What was sent already stays as it is."""
    return await lifecycle.cancel(
        here.db, here.policy, here.caller.name, ask.execution_id, key=ask.request_key, reason=ask.reason
    )


@function("execution.set_aside", response_model=PutAside)
async def set_aside(here: Here, ask: SetAside) -> Any:
    """Record that a person has seen to the fields that the agent collected. Refused if there are newer ones."""
    return await requests.set_aside(
        here.db, here.policy, here.caller.name, ask.execution_id, key=ask.request_key, fields=ask.fields
    )


@function("execution.list", response_model=Executions)
async def list_executions(here: Here, ask: ListExecutions = ListExecutions()) -> Any:  # noqa: B008
    """List Executions by blueprint, state or time, newest first. Previews are left out."""
    found = await inspection.executions(
        here.db, here.policy, here.caller.name, ask.limit,
        definition=ask.blueprint, state=ask.state, before=ask.before, unknown=ask.unknown, held=ask.held,
        undelivered=ask.undelivered,
    )  # fmt: skip
    model = await spending.report(here.db, [record["id"] for record in found])
    return {"executions": [record | {"model": model.get(record["id"])} for record in found]}


@function("approval.list", response_model=Approvals)
async def list_approvals(here: Here, _: ListApprovals = ListApprovals()) -> Any:  # noqa: B008
    """List the actions that wait for this person's decision, each with its exact request. Not those of a preview."""
    return {"approvals": await consent.waiting(here.db, here.policy, here.caller.name)}


@function("approval.decide", response_model=Decided)
async def decide(here: Here, ask: Decide) -> Any:
    """Approve or reject one action. The decision names the hash of the request, so it fits no other request."""
    return await consent.decide(
        here.db, here.policy, here.caller.name, ask.action_id,
        key=ask.request_key, request_hash=ask.request_hash, approve=ask.approve,
    )  # fmt: skip


@function("effect.resolve_unknown", response_model=Resolved)
async def resolve_unknown(here: Here, ask: ResolveUnknown) -> Any:
    """Record what a person found out about an action whose result is unknown. No answer sends anything."""
    return await effects.resolve(
        here.db, here.policy, here.caller.name, ask.action_id,
        key=ask.request_key, answer=ask.answer, looked_at=ask.looked_at,
    )  # fmt: skip


async def _look(on: Deployment, caller: Caller, ask: Stream, after: int) -> tuple[list[dict], dict]:
    """One look, with the caller checked again. The stream holds no connection between two looks."""
    async with on.pool.acquire(timeout=10) as db:
        db = cast(Db, db)
        output, now = await inspection.follow(db, on.policy, caller.name, ask.execution_id, after)
        return output, now | {"model": (await spending.report(db, [ask.execution_id])).get(ask.execution_id)}


async def _first_look(request: Request, ask: Stream) -> tuple[list[dict], dict]:
    """Before the stream starts, so that a refusal is an ordinary answer."""
    return await _look(request.app.state.on, request.state.caller, ask, ask.after)


@function("execution.stream", response_class=EventSourceResponse)
async def stream(
    request: Request, ask: Stream, first: Annotated[tuple[list[dict], dict], Depends(_first_look)]
) -> AsyncIterator[ServerSentEvent]:
    """Stream output and progress as it happens, as server-sent events.

    `output` is one accepted output, `progress` is where the Execution stands after a decision. The id of an event is
    its position. `refused` ends the stream when the caller may no longer read. To go on after a lost connection, ask
    again `after` the last id.
    """
    on: Deployment = request.app.state.on
    (output, now), after, told = first, ask.after, None
    while True:
        for item in output:
            after = item["position"]
            yield ServerSentEvent(event="output", id=str(after), data=item)
        if len(output) < inspection.LOOK:  # otherwise there is more, and the news about it would come too early
            if now != told:
                after, told = max(after, now["position"]), now
                yield ServerSentEvent(event="progress", id=str(now["position"]), data=now)
            try:
                await asyncio.wait_for(on.stopping.wait(), PAUSE)
                return
            except TimeoutError:
                pass
        try:
            output, now = await _look(on, request.state.caller, ask, after)
        except Refused as no:
            yield ServerSentEvent(event="refused", data={"code": no.code, "why": no.message})
            return
        except LOST:  # the caller comes back, and goes on where it was
            return


# --------------------------------------------------------------------- how it says no

_STATUS = {
    "not_allowed": 403,
    "not_found": 404,
    "conflict": 409,
    "ended": 409,
    "invalid": 422,
    "full": 429,
    "too_many": 429,
}
_CODE = {404: "not_found", 405: "not_found", 413: "too_large", 422: "invalid"}


def problem(status: int, code: str, why: str, **more: Any) -> JSONResponse:
    return JSONResponse({"code": code, "why": why, **more}, status)


def refusal(no: Refused, why: str | None = None) -> JSONResponse:
    return problem(_STATUS.get(no.code, 409), no.code, why or no.message, **no.more)


async def _refused(_: Request, no: Any) -> JSONResponse:
    return refusal(no)


async def _misshapen(_: Request, error: Any) -> JSONResponse:
    first = error.errors()[0]
    where = ".".join(str(part) for part in first["loc"] if part != "body")
    return problem(422, "invalid", f"{where or 'the request'}: {first['msg']}")


async def _http(_: Request, error: Any) -> JSONResponse:
    return problem(error.status_code, _CODE.get(error.status_code, "invalid"), str(error.detail))


async def _lost(_: Request, error: Any) -> JSONResponse:
    why = "the database gave no answer, so this may or may not be accepted. Send exactly the same request again"
    return problem(503, "no_answer", why)


ABOUT = """Every request is a POST with a JSON body and the header `Authorization: Bearer KEY`.

An answer of 4xx means that nothing changed. No answer, or one of 5xx, means that nobody knows whether the request was
accepted: send exactly the same request again. Its request key makes that safe."""


def build(
    on: Deployment, router: APIRouter, *, refused: Any = _refused, max_body: int = MAX_BODY, **about: Any
) -> FastAPI:
    app = FastAPI(
        version="1", max_body_size=max_body, docs_url=None, redoc_url=None, redirect_slashes=False, **about
    )  # fmt: skip
    app.state.on = on
    app.include_router(router)
    app.add_exception_handler(Refused, refused)
    app.add_exception_handler(RequestValidationError, _misshapen)
    app.add_exception_handler(AnyHTTPException, _http)
    for error in LOST:
        app.add_exception_handler(error, _lost)
    return app
