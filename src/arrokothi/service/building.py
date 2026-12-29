"""The factory's functions over HTTP, and the owner's whole web service: these, and those of the execution layer.

As in `api.py`, a function's route is its name, and this file decides nothing. Whoever the door lets in may build.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any, Literal, TypeVar

from fastapi import APIRouter, Depends, FastAPI, Request
from pydantic import BaseModel, Field

from .. import websites
from ..factory import blueprints, deploy, wizard
from ..factory.blueprints import NOBODY, UNNAMED, Factory
from . import api
from .api import Ask, At, Created, Here, Key, StrictRoute, function


@dataclass(kw_only=True)
class Deployment(api.Deployment):
    """What the owner's service works on: also what a builder needs to know about this deployment."""

    defaults: blueprints.Defaults
    has_key: Callable[[str], bool]  # whether the key of a provider of models is stored
    visitors: str  # the address of the visitors' entry, as a visitor's browser reaches it


async def _factory(request: Request, here: Here) -> Factory:
    on = request.app.state.on
    return Factory(here.db, here.policy, here.caller.name, here.caller.scope, on.defaults, on.has_key)


Work = Annotated[Factory, Depends(_factory)]

# --------------------------------------------------------------- the parts of a draft

Touches = Literal["acts outside", "reads outside", "stays inside"]


class Model(BaseModel):
    name: str
    max_tokens: int
    effort: str


class Question(BaseModel):
    """A question that a visitor can choose, and the answer that the builder has prepared for it."""

    question: str
    answer: str
    exact: bool = False


class Opening(BaseModel):
    greeting: str
    questions: list[str | Question] = Field(description="Without a prepared answer, a question is its text alone.")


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


# ------------------------------------------------------------------- what goes in

Hash = Annotated[str, Field(description="Of the content that the person looked at.")]
Usd = Annotated[str, Field(description='Dollars and whole cents, such as "0.10".')]
Part = TypeVar("Part")
Replaces = Annotated[
    Part | None,
    Field(
        description="What stood in this part when you last looked, as an answer shows it. For a tool that was not "
        "there, it is null. If something else stands there by now, nothing changes, and the refusal shows it as "
        "`now`. Left out, this change wins."
    ),
]


def _seen(ask: Ask) -> dict[str, Any]:
    """What a change replaces, in the form of a draft: it leaves out what nobody chose, and an answer fills that in."""
    if "replaces" not in ask.model_fields_set:
        return {}
    return {"replaces": ask.model_dump(exclude_defaults=True).get("replaces")}


class Nothing(Ask):
    pass


class Create(Ask):
    request_key: Key
    name: str = Field(
        default=UNNAMED, description="For people. It can change later. If it is left out, the wizard finds one."
    )


class ListBlueprints(Ask):
    archived: bool = Field(default=False, description="Also the archived ones.")


class Which(Ask):
    blueprint: str


class Rename(Which):
    name: str
    replaces: Replaces[str] = None


class Archive(Which):
    archived: bool = Field(default=True, description="With false, it comes back.")


class SetInstructions(Which):
    text: str = Field(description="What the agent is for, how it behaves, and what it has to know.")
    replaces: Replaces[str] = None


class Prepared(Ask):
    """A question for the visitor to choose, with an answer of the builder's own."""

    question: str
    answer: str = Field(default="", description="The agent gives it in words that fit. Without one, it answers itself.")
    exact: bool = Field(
        default=False,
        description="Whoever chooses the question gets the answer word for word, and no model is asked. If the visitor "
        "asks in words of their own, the agent is told to give it word for word.",
    )


class SetOpening(Which):
    greeting: str = ""
    questions: list[str | Prepared] = Field(
        default=[], description="A visitor can choose one instead of writing. Each can have a prepared answer."
    )
    replaces: Replaces[Opening] = None


class SetModel(Which):
    model: str
    max_tokens: int | None = Field(default=None, description="Of one answer, the model's thinking included.")
    effort: Literal["low", "medium", "high"] | None = Field(default=None, description="How long the model may think.")
    replaces: Replaces[Model] = None


class SetSpendingCap(Which):
    usd: Usd
    replaces: Replaces[str] = None


class Detail(Ask):
    """One field that the agent collects."""

    name: str
    type: Literal["text", "number", "yes_no"] = "text"
    required: bool = False
    hint: str | None = Field(default=None, description="For the model: what belongs in this field.")


class SetFields(Which):
    fields: list[Detail]
    replaces: Replaces[list[DetailShown]] = None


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
    replaces: Replaces[ToolUse] = None


class RemoveTool(Which):
    tool: str
    replaces: Replaces[ToolUse] = None


class Answered(Ask):
    """A question of the wizard, as it came, and what the builder says to it."""

    question: str
    about: str = ""
    answer: str = Field(default="", description="It can be empty. The question is not asked again then.")
    earlier: bool = Field(default=False, description="Whether it was asked before the last round.")


class Describe(Which):
    request_key: Key
    text: str = Field(
        default="",
        description="In the words of the person who wants it: what the agent should do. Or, if the draft has "
        "instructions, what should be different. It can also answer several questions, and be empty if `answers` do.",
    )
    answers: list[Answered] = Field(
        default=[], description="All questions that the wizard has asked for this draft so far, the oldest first."
    )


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


class Embed(Which):
    request_key: Key
    version: int | None = Field(
        default=None,
        description="Which new conversations start with from now on. Open ones keep theirs. A new key needs one.",
    )
    key: str | None = Field(
        default=None,
        description="Of a website that shows this agent already. Then this changes what is named here, and nothing "
        "else. Without it, this makes a new key.",
    )
    sites: list[str] | None = Field(
        default=None,
        description="Which websites may show the chat, each as an address such as https://www.example.com.",
    )
    message: str | None = Field(
        default=None, description="What a visitor reads when the chat cannot go on, such as a number to call."
    )
    patience_seconds: int | None = Field(
        default=None, description="How long a visitor waits for an answer until they read the message."
    )
    an_hour: int | None = Field(default=None, description="How many new conversations may start in an hour.")
    a_day_usd: Usd | None = Field(
        default=None, description="After so much for model calls, no new ones start that day."
    )
    hard_stop_usd: Usd | None = Field(
        default=None, description="After so much, the open ones stop too. For a new key it is twice the cap for a day."
    )


class End(Ask):
    key: str


# ------------------------------------------------------------------ what comes out


class ModelOffer(BaseModel):
    name: str
    provider: str
    key_stored: bool = Field(description="Whether there is a key for this provider. Without one, no model answers.")


class ToolOffer(BaseModel):
    name: str
    version: str
    input: dict[str, Any] = Field(description="What it takes, as a JSON Schema.")
    touches: Touches = Field(description="Only a tool that stays inside needs nobody's yes from the start.")
    where: list[str] = Field(
        description="Arguments that say where it goes, such as an address. A model can get them wrong, so a builder "
        "should fix them."
    )


class Defaults(BaseModel):
    """What a new draft begins with, and the limits of a new website."""

    model: Model
    approver: str
    spending_cap_usd: Usd
    at_most: int = Field(description="Uses of a tool in one conversation, if it acts outside. For a form to fill in.")
    label: str = Field(description="The heading under which a visitor sees a use of a tool. For a form to fill in.")
    an_hour: int
    a_day_usd: Usd
    patience_seconds: int


class Workspace(BaseModel):
    models: list[ModelOffer]
    tools: list[ToolOffer]
    approvers: list[str]
    defaults: Defaults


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
    definition: str = Field(
        description="What `execution.create` and `execution.list` call this version. The part before the @ is the "
        "blueprint."
    )
    published_by: str
    published_at: At


class Listed(BaseModel):
    blueprint: str
    name: str
    changed_at: At
    hash: str = Field(description="Of what the draft would become now.")
    published: Version | None = Field(description="The last version. It is the draft if it has the same hash.")
    archived_at: At | None = Field(description="Since then it is not in the list, and no website can show it.")


class Blueprint(Listed):
    draft: Draft


class Blueprints(BaseModel):
    blueprints: list[Listed]


class Checked(BaseModel):
    hash: str
    problems: list[str] = Field(description="Each one stops the draft from running.")
    warnings: list[str]


class Difference(BaseModel):
    part: str
    before: Any
    after: Any


class Card(BaseModel):
    """What the draft or a version may do. Nobody wrote it: it is made from the limits that hold the agent."""

    name: str
    version: int | None
    hash: str
    can: list[str]
    cannot: list[str]
    spends: list[str]
    compared_with: int | None
    changed: list[Difference] = Field(
        description="The parts of the draft that differ from the other version, each with what stands in both. Without "
        'another version, all parts, and `before` is null. An update of ArrokothI can change "program", the words that '
        "it adds to every agent. Then the two are what the model hears, before that update and after it."
    )


class Versions(BaseModel):
    versions: list[Version]
    difference: list[Difference] | None


class Website(BaseModel):
    """A publishable key: the agent that it shows, and its limits. The key is no secret."""

    key: str
    snippet: str = Field(description="The line for the website's pages, at the end of each one.")
    sites: list[str]
    blueprint: str | None = Field(description="Null for an agent that was not built here.")
    name: str | None
    version: int | None
    definition: str
    message: str
    patience_seconds: int
    an_hour: int
    a_day_usd: Usd
    hard_stop_usd: Usd
    today_usd: str = Field(description="What today's model calls cost so far. A day starts at 00:00 UTC.")
    conversations: int = Field(description="That it has started since it exists.")
    covers: str = Field(description="How far the money goes with this agent's model, about.")
    warnings: list[str]
    created_at: At
    ended_at: At | None = Field(description="Since then, every request with this key is refused.")


class Websites(BaseModel):
    websites: list[Website]


class Overtaken(api.Problem):
    """Something else stands there than what the change named."""

    now: Any = Field(description="What stands there now.")


# ------------------------------------------------------------------------ the functions

router = APIRouter(prefix="/v1", route_class=StrictRoute)


def changing(name: str) -> Callable[[Any], Any]:
    """Register a function that changes one part of a draft, and returns the blueprint as it is then."""
    return function(name, on=router, response_model=Blueprint, refusals={409: Overtaken})


@function("workspace.inspect", on=router, response_model=Workspace)
async def inspect_workspace(work: Work, _: Nothing = Nothing()) -> Any:  # noqa: B008
    """Return what a builder can choose from: the models, the tools, and who can approve. Also the defaults."""
    return await work.workspace()


@function("blueprint.create", on=router, response_model=Blueprint)
async def create(work: Work, ask: Create) -> Any:
    """Create an empty draft of an agent. A repeat returns the same one."""
    return await work.create(ask.request_key, ask.name)


@function("blueprint.list", on=router, response_model=Blueprints)
async def list_blueprints(work: Work, ask: ListBlueprints = ListBlueprints()) -> Any:  # noqa: B008
    """List all blueprints without their drafts, the one that changed last first."""
    return {"blueprints": await work.blueprints(archived=ask.archived)}


@function("blueprint.open", on=router, response_model=Blueprint)
async def open_blueprint(work: Work, ask: Which) -> Any:
    """Return the draft, its hash and its last version."""
    return await work.open(ask.blueprint)


@changing("blueprint.rename")
async def rename(work: Work, ask: Rename) -> Any:
    """Change the name, which is only for people."""
    return await work.rename(ask.blueprint, ask.name, **_seen(ask))


@function("blueprint.archive", on=router, response_model=Blueprint)
async def archive(work: Work, ask: Archive) -> Any:
    """Take a blueprint out of the list, or bring it back. It deletes nothing, and is refused while a website shows
    the blueprint."""
    return await deploy.archive(work, ask.blueprint, ask.archived)


@changing("blueprint.set_instructions")
async def set_instructions(work: Work, ask: SetInstructions) -> Any:
    """Set what the agent is for and how it behaves."""
    return await work.set_instructions(ask.blueprint, ask.text, **_seen(ask))


@changing("blueprint.set_opening")
async def set_opening(work: Work, ask: SetOpening) -> Any:
    """Set what the chat shows before the visitor writes: a greeting, and questions to choose from. The answer to a
    question can be prepared here, too."""
    questions = [each if isinstance(each, str) else each.model_dump() for each in ask.questions]
    return await work.set_opening(ask.blueprint, ask.greeting, questions, **_seen(ask))


@changing("blueprint.set_model")
async def set_model(work: Work, ask: SetModel) -> Any:
    """Choose the model. Settings that are left out get the ones that we tried with it."""
    return await work.set_model(ask.blueprint, ask.model, ask.max_tokens, ask.effort, **_seen(ask))


@changing("blueprint.set_spending_cap")
async def set_spending_cap(work: Work, ask: SetSpendingCap) -> Any:
    """Set the most that the model calls of one conversation may cost."""
    return await work.set_spending_cap(ask.blueprint, ask.usd, **_seen(ask))


@changing("blueprint.set_fields")
async def set_fields(work: Work, ask: SetFields) -> Any:
    """Set all fields that the agent collects. It asks for the required ones, and notes the others."""
    fields = [
        {name: value for name, value in field.model_dump().items() if value not in (None, "")} for field in ask.fields
    ]
    return await work.set_fields(ask.blueprint, fields, **_seen(ask))


@changing("blueprint.add_tool")
async def add_tool(work: Work, ask: AddTool) -> Any:
    """Attach a tool, or change how the draft uses it. Every use needs a yes, unless the builder turns that off or
    the tool stays inside."""
    return await work.add_tool(
        ask.blueprint, ask.tool, version=ask.version, fixed=ask.fixed, approver=ask.approver, at_most=ask.at_most,
        label=ask.label, **_seen(ask),
    )  # fmt: skip


@changing("blueprint.remove_tool")
async def remove_tool(work: Work, ask: RemoveTool) -> Any:
    """Take a tool out of the draft again."""
    return await work.remove_tool(ask.blueprint, ask.tool, **_seen(ask))


@function("wizard.from_description", on=router, response_model=Created)
async def from_description(work: Work, ask: Describe) -> Any:
    """Have a model read what a person wants, and find the changes to the draft that bring it. This itself changes
    nothing.

    Look at the Execution with `execution.inspect` until it has completed, or stop it with `execution.cancel`. Its
    `result` has `calls`, each with a `function` and its `arguments`, ready to be sent. They name what they replace. Of
    instructions that the draft has, only some sentences change: `removed` names those that go, and `added` those that
    are new. `say` is a message to the person, `cannot` has what neither the agent nor the wizard can do for them, and
    `left` what does not fit into the draft. `ask` has questions, each with its `question` and `about`. They belong to
    the next round, with their answers. `enough` says that the wizard finds the agent good enough to begin with.
    """
    answers = [each.model_dump() for each in ask.answers]
    return await wizard.from_description(work, ask.request_key, ask.blueprint, ask.text, answers)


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


def _with_line(request: Request, website: dict[str, Any]) -> dict[str, Any]:
    return website | {"snippet": websites.snippet(request.app.state.on.visitors, website["key"])}


@function("deploy.embed", on=router, response_model=Website)
async def embed(request: Request, work: Work, ask: Embed) -> Any:
    """Let websites show a published version in a chat window, and return the line for their pages. With the key of one
    that shows this agent already, change its version or its limits."""
    return _with_line(
        request,
        await deploy.embed(
            work, ask.request_key, ask.blueprint, ask.version, key=ask.key, sites=ask.sites, message=ask.message,
            patience=ask.patience_seconds, an_hour=ask.an_hour, a_day=ask.a_day_usd, hard_stop=ask.hard_stop_usd,
        ),
    )  # fmt: skip


@function("deploy.list", on=router, response_model=Websites)
async def list_websites(request: Request, work: Work, _: Nothing = Nothing()) -> Any:  # noqa: B008
    """List the keys of all websites, newest first, with what each one shows, allows, and cost today."""
    return {"websites": [_with_line(request, website) for website in await deploy.listed(work)]}


@function("deploy.end", on=router, response_model=Website)
async def end(request: Request, work: Work, ask: End) -> Any:
    """Refuse every request with this key from now on, also those of open conversations."""
    return _with_line(request, await deploy.end(work, ask.key))


def create_app(on: Deployment) -> FastAPI:
    """Everything that the owner's page can call. It has no lock of its own: put it behind the door."""
    app = api.build(on, api.router, title="ArrokothI", description=api.ABOUT)
    app.include_router(router)
    return app
