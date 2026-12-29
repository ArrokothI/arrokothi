"""One call to a model: patient when it fails, and a form that the model fills in. Every program here that uses a model
goes through this module, and behind it through the gateway."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from typing import Any, Literal

from pydantic_ai import ModelSettings
from pydantic_ai.direct import model_request
from pydantic_ai.exceptions import (
    AgentRunError,
    ModelAPIError,
    ModelAuthenticationError,
    ModelConnectionError,
    ModelEmptyResponseError,
    ModelQuotaExceededError,
    ModelRateLimitError,
    ModelRequestTimeout,
    ModelServerError,
    ModelUnavailableError,
    UnexpectedModelBehavior,
    UserError,
)
from pydantic_ai.messages import ModelMessage, ModelRequest, ModelResponse, UserPromptPart
from pydantic_ai.models import Model, ModelRequestParameters
from pydantic_ai.models.wrapper import WrapperModel
from pydantic_ai.output import OutputObjectDefinition

from ..errors import CallRefused, Refused
from ..values import misfit, read

log = logging.getLogger("arrokothi.agent")

TRIES = 3  # how often in a row a model may get something wrong, such as a form or a tool's arguments
FAILURES = (AgentRunError, UserError, CallRefused)  # what ends a call for good

_A_PERSON_CAN_FIX = (ModelAuthenticationError, ModelQuotaExceededError)
_MAY_WORK_LATER = (
    ModelConnectionError, ModelRequestTimeout, ModelRateLimitError, ModelUnavailableError, ModelServerError,
    ModelEmptyResponseError,
)  # fmt: skip


class NoForm(Exception):
    """The model has not filled in the form. The message says why."""


async def fill_in[T](
    model: Model, task: str, question: str, shape: dict[str, Any], take: Callable[[dict[str, Any]], T], *,
    max_tokens: int, effort: Literal["low", "medium", "high"] | None, forgiving: bool = False,
) -> T:  # fmt: skip
    """Ask a model to fill in a form, whose shape is a JSON Schema of an object. If what it wrote does not have this
    shape, or `take` refuses it, the model is asked again. A small model also makes up parts that the form does not
    have. `forgiving` leaves them out. Otherwise they are wrong, because what stands there may belong in another part.
    """
    settings = ModelSettings(max_tokens=max_tokens)
    if effort is not None:
        settings |= ModelSettings(thinking=effort, thinking_summary=False)
    form = OutputObjectDefinition(json_schema=shape, name="form")
    wanted = ModelRequestParameters(output_mode="auto", output_object=form)  # the gateway says how to ask
    ask, wrong = [ModelRequest(parts=[UserPromptPart(question)], instructions=task)], ""
    for _ in range(TRIES):
        try:
            answer = await model_request(model, ask, model_settings=settings, model_request_parameters=wanted)
            return take(_filled(shape, answer.text or "", forgiving))
        except Refused as refusal:
            wrong = refusal.message
        except FAILURES as error:
            raise NoForm(why(error)) from None
    raise NoForm(f"the model filled in its form wrong {TRIES} times ({wrong})")


def _filled(shape: dict[str, Any], text: str, forgiving: bool) -> Any:
    try:
        values = read(text.encode("utf-8"), by_model=True)
    except UnicodeEncodeError:
        raise Refused("invalid", "a text is not valid Unicode") from None
    if forgiving:
        values = _asked_for(shape, values)
    if reason := misfit(shape, values):
        raise Refused("invalid", reason)
    return values


def _asked_for(shape: dict[str, Any], value: Any) -> Any:
    """Only the parts that the form has."""
    if isinstance(value, dict) and "properties" in shape:
        keys = shape["properties"]
        return {name: _asked_for(keys[name], each) for name, each in value.items() if name in keys}
    if isinstance(value, list) and "items" in shape:
        return [_asked_for(shape["items"], each) for each in value]
    return value


class Patient(WrapperModel):
    """Repeats a failing call (docs/architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call)."""

    def __init__(self, model: Model, first_pause: float, longest_pause: float) -> None:
        super().__init__(model)
        self.first_pause, self.longest_pause = first_pause, longest_pause

    async def request(
        self, messages: list[ModelMessage], model_settings: ModelSettings | None,
        model_request_parameters: ModelRequestParameters,
    ) -> ModelResponse:  # fmt: skip
        pause, garbled = self.first_pause, 0
        while True:
            try:
                response = await super().request(messages, model_settings, model_request_parameters)
            except ModelAPIError as error:
                wait, reason = self._wait(error, pause), why(error)
                if wait is None:
                    raise
            else:
                if response.finish_reason not in (None, "error"):
                    return response
                # Such as a tool call that came out broken. What is left of it, often nothing, would pass as all
                # that the model had to say, and the request it meant to make would be lost.
                garbled, wait = garbled + 1, pause
                end = (response.provider_details or {}).get("finish_reason")
                if end == "MISSING_THOUGHT_SIGNATURE":  # missing in the request, so it would fail every time
                    raise UnexpectedModelBehavior(f"the model's provider finds the request incomplete ({end})")
                reason = f"the model's answer was garbled ({end})"
                if garbled > TRIES:
                    raise UnexpectedModelBehavior(f"{reason}, {garbled} times")
            log.warning("a model call failed, trying again in %.0f s: %s", wait, reason)
            await asyncio.sleep(wait)
            pause = min(pause * 2, self.longest_pause)

    def _wait(self, error: ModelAPIError, pause: float) -> float | None:
        """How long to wait before the same call again. None if it would fail every time, or nobody can tell."""
        if _refusal(error) is not None:
            return None
        if isinstance(error, _A_PERSON_CAN_FIX):
            return self.longest_pause
        answer = getattr(error.__cause__, "response", None)
        advice = None if answer is None else answer.headers.get("x-should-retry")  # some providers say it outright
        if advice == "true" or (advice != "false" and isinstance(error, _MAY_WORK_LATER)):
            return max(pause, min(error.retry_after or 0, 10 * self.longest_pause))
        return None


def _refusal(error: BaseException | None) -> CallRefused | None:
    """The gateway's own refusal, which a library reports as a lost connection."""
    while error is not None and not isinstance(error, CallRefused):
        error = error.__cause__
    return error


def why(error: Exception) -> str:
    """The reason of a call that failed, in a few words."""
    if (refusal := _refusal(error)) is not None:
        return str(refusal)
    body = getattr(error, "body", None)
    inner = body.get("error") if isinstance(body, dict) else None
    said = inner.get("message") if isinstance(inner, dict) else None
    own = getattr(error, "message", None) or str(error)  # the library's text form can also hold the whole answer
    return f"{type(error).__name__}: {said or own.partition(chr(10))[0]}"[:500]
