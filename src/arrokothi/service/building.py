"""The factory's functions over HTTP, and the owner's whole web service: these, and those of the execution layer.

As in `api.py`, a function's route is its name, and this file decides nothing. Whoever the door lets in may build.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, FastAPI, Request
from pydantic import BaseModel, Field

from ..factory import blueprints
from ..factory.blueprints import NOBODY, Factory
from . import api
from .api import Ask, At, Created, Here, Key, StrictRoute, function


@dataclass(kw_only=True)
class Deployment(api.Deployment):
    """What the owner's service works on: also what a new blueprint begins with."""

    defaults: blueprints.Defaults


async def _factory(request: Request, here: Here) -> Factory:
    return Factory(here.db, here.policy, here.caller.name, here.caller.scope, request.app.state.on.defaults)


Work = Annotated[Factory, Depends(_factory)]

# ------------------------------------------------------------------- what goes in

Hash = Annotated[str, Field(description="Of the content that the person looked at.")]
Usd = Annotated[str, Field(description='Dollars and whole cents, such as "0.10".')]


class Nothing(Ask):
    pass


class Create(Ask):
    request_key: Key
    name: str = Field(description="For people. It can change later.")


class Which(Ask):
    blueprint: str


class Rename(Which):
    name: str


class SetInstructions(Which):
    text: str = Field(description="What the agent is for, how it behaves, and what it has to know.")


class SetOpening(Which):
    greeting: str = ""
    questions: list[str] = Field(default=[], description="A visitor can choose one instead of writing.")


class SetModel(Which):
    model: str
    max_tokens: int | None = Field(default=None, description="Of one answer, the model's thinking included.")
    effort: Literal["low", "medium", "high"] | None = Field(default=None, description="How long the model may think.")


class SetSpendingCap(Which):
    usd: Usd


class Detail(Ask):
    """One field that the agent collects."""

    name: str
    type: Literal["text", "number", "yes_no"] = "text"
    required: bool = False
    hint: str | None = Field(default=None, description="For the model: what belongs in this field.")


class SetFields(Which):
    fields: list[Detail]


class AddTool(Which):
    tool: str
    version: str | None = Field(default=None, description="Only needed if several are offered.")
    fixed: dict[str, Any] = Field(default={}, description="Arguments that the agent cannot choose.")
    approver: str | None = Field(
        default=None,
        description=f'Whose yes each use needs. "{NOBODY}" asks for none. Left out, it is the deployment\'s default, '
        "or nobody's for a tool that stays inside.",
    )
    at_most: int | None = Field(default=None, description="How often in one conversation. Without it, no limit.")
    label: str | None = Field(default=None, description="Under which a visitor sees what became of it.")


class RemoveTool(Which):
    tool: str


class ShowCard(Which):
    version: int | None = Field(default=None, description="Left out, it is the draft.")
    compared_with: int | None = Field(default=None, description="Left out, it is the version before.")


class Publish(Which):
    hash: Hash


class ListVersions(Which):
    before: int | None = None
    after: int | None = Field(default=None, description="With `before`: show what is different between the two.")


class Chat(Which):
    request_key: Key
    hash: Hash
    text: str = Field(min_length=1, description="The first message of the person who plays the visitor.")


# ------------------------------------------------------------------ what comes out


class Model(BaseModel):
    name: str
    max_tokens: int
    effort: str


class ModelOffer(BaseModel):
    name: str
    provider: str


Touches = Literal["acts outside", "reads outside", "stays inside"]


class ToolOffer(BaseModel):
    name: str
    version: str
    input: dict[str, Any] = Field(description="What it takes, as a JSON Schema.")
    touches: Touches = Field(description="Only a tool that stays inside needs nobody's yes from the start.")


class Defaults(BaseModel):
    model: Model
    approver: str
    spending_cap_usd: Usd


class Workspace(BaseModel):
    models: list[ModelOffer]
    tools: list[ToolOffer]
    approvers: list[str]
    defaults: Defaults


class Opening(BaseModel):
    greeting: str
    questions: list[str]


class DetailShown(BaseModel):
    name: str
    type: Literal["text", "number", "yes_no"]
    required: bool
    hint: str | None = None


class ToolUse(BaseModel):
    name: str
    version: str
    fixed: dict[str, Any] = {}
    approver: str | None = Field(default=None, description="With null, the agent acts without anybody's yes.")
    at_most: int | None = None
    label: str | None = None
    touches: Touches = "acts outside"


class Draft(BaseModel):
    instructions: str
    opening: Opening
    model: Model
    fields: list[DetailShown]
    tools: list[ToolUse]
    spending_cap_usd: Usd


class Version(BaseModel):
    number: int
    hash: str
    definition: str = Field(description="What `execution.create` and `execution.list` call this version.")
    published_by: str
    published_at: At


class Listed(BaseModel):
    blueprint: str
    name: str
    changed_at: At
    hash: str = Field(description="Of what the draft would become now.")
    published: Version | None = Field(description="The last version. It is the draft if it has the same hash.")


class Blueprint(Listed):
    draft: Draft


class Blueprints(BaseModel):
    blueprints: list[Listed]


class Checked(BaseModel):
    hash: str
    problems: list[str] = Field(description="Each one stops the draft from running.")
    warnings: list[str]


class Card(BaseModel):
    """What the draft or a version may do. Nobody wrote it: it is made from the limits that hold the agent."""

    name: str
    version: int | None
    hash: str
    can: list[str]
    cannot: list[str]
    spends: list[str]
    compared_with: int | None
    new: list[str] = Field(description="Lines that the other version's card does not have.")
    gone: list[str] = Field(description="Lines that only the other version's card has.")
    changed: list[str] = Field(
        description='The parts that differ, such as "instructions". An update of ArrokothI can change "program", the '
        "words that it adds to every agent."
    )


class Difference(BaseModel):
    part: str
    before: Any
    after: Any


class Versions(BaseModel):
    versions: list[Version]
    difference: list[Difference] | None


# ------------------------------------------------------------------------ the functions

router = APIRouter(prefix="/v1", route_class=StrictRoute)


@function("workspace.inspect", on=router, response_model=Workspace)
async def inspect_workspace(work: Work, _: Nothing = Nothing()) -> Any:  # noqa: B008
    """Return what a builder can choose from: the models, the tools, and who can approve. Also the defaults."""
    return await work.workspace()


@function("blueprint.create", on=router, response_model=Blueprint)
async def create(work: Work, ask: Create) -> Any:
    """Create an empty draft of an agent. A repeat returns the same one."""
    return await work.create(ask.request_key, ask.name)


@function("blueprint.list", on=router, response_model=Blueprints)
async def list_blueprints(work: Work, _: Nothing = Nothing()) -> Any:  # noqa: B008
    """List all blueprints without their drafts, the one that changed last first."""
    return {"blueprints": await work.blueprints()}


@function("blueprint.open", on=router, response_model=Blueprint)
async def open_blueprint(work: Work, ask: Which) -> Any:
    """Return the draft, its hash and its last version."""
    return await work.open(ask.blueprint)


@function("blueprint.rename", on=router, response_model=Blueprint)
async def rename(work: Work, ask: Rename) -> Any:
    """Change the name, which is only for people."""
    return await work.rename(ask.blueprint, ask.name)


@function("blueprint.set_instructions", on=router, response_model=Blueprint)
async def set_instructions(work: Work, ask: SetInstructions) -> Any:
    """Set what the agent is for and how it behaves."""
    return await work.set_instructions(ask.blueprint, ask.text)


@function("blueprint.set_opening", on=router, response_model=Blueprint)
async def set_opening(work: Work, ask: SetOpening) -> Any:
    """Set what the chat shows before the visitor writes: a greeting, and questions to choose from."""
    return await work.set_opening(ask.blueprint, ask.greeting, ask.questions)


@function("blueprint.set_model", on=router, response_model=Blueprint)
async def set_model(work: Work, ask: SetModel) -> Any:
    """Choose the model. Settings that are left out get the ones that we tried with it."""
    return await work.set_model(ask.blueprint, ask.model, ask.max_tokens, ask.effort)


@function("blueprint.set_spending_cap", on=router, response_model=Blueprint)
async def set_spending_cap(work: Work, ask: SetSpendingCap) -> Any:
    """Set the most that the model calls of one conversation may cost."""
    return await work.set_spending_cap(ask.blueprint, ask.usd)


@function("blueprint.set_fields", on=router, response_model=Blueprint)
async def set_fields(work: Work, ask: SetFields) -> Any:
    """Set all fields that the agent collects. It asks for the required ones, and notes the others."""
    fields = [
        {name: value for name, value in field.model_dump().items() if value not in (None, "")} for field in ask.fields
    ]
    return await work.set_fields(ask.blueprint, fields)


@function("blueprint.add_tool", on=router, response_model=Blueprint)
async def add_tool(work: Work, ask: AddTool) -> Any:
    """Attach a tool, or change how the draft uses it. Every use needs a yes, unless the builder turns that off or
    the tool stays inside."""
    return await work.add_tool(
        ask.blueprint, ask.tool, version=ask.version, fixed=ask.fixed, approver=ask.approver, at_most=ask.at_most,
        label=ask.label,
    )  # fmt: skip


@function("blueprint.remove_tool", on=router, response_model=Blueprint)
async def remove_tool(work: Work, ask: RemoveTool) -> Any:
    """Take a tool out of the draft again."""
    return await work.remove_tool(ask.blueprint, ask.tool)


@function("blueprint.validate", on=router, response_model=Checked)
async def validate(work: Work, ask: Which) -> Any:
    """Report what stops the draft from running."""
    return await work.validate(ask.blueprint)


@function("blueprint.card", on=router, response_model=Card)
async def card(work: Work, ask: ShowCard) -> Any:
    """Show in plain words what the draft or a version may do, and what is different from another version."""
    return await work.card(ask.blueprint, ask.version, ask.compared_with)


@function("blueprint.publish", on=router, response_model=Version)
async def publish(work: Work, ask: Publish) -> Any:
    """Freeze the draft as a new version. If it is not the content with this hash any more, nothing is published."""
    return await work.publish(ask.blueprint, ask.hash)


@function("blueprint.versions", on=router, response_model=Versions)
async def versions(work: Work, ask: ListVersions) -> Any:
    """List the versions, newest first, and show the difference between two."""
    return await work.versions(ask.blueprint, ask.before, ask.after)


@function("test.chat", on=router, response_model=Created)
async def chat(work: Work, ask: Chat) -> Any:
    """Begin a preview: a conversation with a frozen copy of the draft. What would reach outside is only simulated.

    Go on with `execution.send_input` and `execution.stream`. An action that needs a yes waits there for yours,
    whoever decides it later: give it with `approval.decide`.
    """
    return await work.chat(ask.blueprint, ask.hash, ask.request_key, ask.text)


def create_app(on: Deployment) -> FastAPI:
    """Everything that the owner's page can call. It has no lock of its own: put it behind the door."""
    app = api.build(on, api.router, title="ArrokothI", description=api.ABOUT)
    app.include_router(router)
    return app
