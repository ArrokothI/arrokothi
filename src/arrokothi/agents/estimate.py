"""About how far a spending cap goes for an agent. Nothing here stops a call. The gateway's `spending.py` does that."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..gateway.prices import MODELS, PROVIDERS
from ..gateway.spending import dollars, money
from . import fields

FEW = 10  # messages in a conversation, or conversations a day: fewer than that need a warning
_SHORT = 6  # messages in a short conversation
# An ordinary conversation of the lead agent, measured on 2026-12-25: a request has 3 to 6 thousand bytes, which the
# gateway counts as so many tokens before it knows better. In the end it has about 1,500 tokens. The answer has 150, or
# 300 when the model thinks more. The instructions come on top here, because every request contains them.
_REQUEST, _REAL_REQUEST, _REAL_ANSWER = 6200, 1300, {"low": 150, "medium": 300, "high": 600}
# Beside each answer, a call saves the details. With Gemini 3.5 Flash-Lite it had about 2,000 bytes on 2026-12-28, which
# were 300 tokens, and an answer of 35. These numbers leave room for longer conversations, and for models that think.
_FORM, _REAL_FORM, _REAL_FORM_ANSWER = 4000, 500, 100


def one_message(content: Mapping[str, Any]) -> tuple[int, int]:
    """What the answer to one message costs: the most, which is charged first, and about what it is in the end."""
    name, limit = content["model"]["name"], content["model"]["max_tokens"]
    price, length = PROVIDERS[MODELS[name]].prices[name], len(content["instructions"].encode())
    most = price.most(_REQUEST + length, limit)
    real = price.real(fresh=_REAL_REQUEST + length // 4, output=_REAL_ANSWER[content["model"]["effort"]])
    if content.get("fields"):
        most += price.most(_FORM, min(fields.TOKENS, limit))
        real += price.real(fresh=_REAL_FORM, output=_REAL_FORM_ANSWER)
    return most, real


def covered(content: Mapping[str, Any], day: int) -> tuple[str, list[str]]:
    """How far the money goes with this agent's model, in one conversation and on one website's day. And a warning for
    each of the two that is too little."""
    if "model" not in content:
        return "This agent follows a script and calls no model, so it costs nothing.", []
    name, cap, (most, real) = content["model"]["name"], money(content["spending_cap_usd"]), one_message(content)
    some, chats, warnings = messages(content), day // (_SHORT * real), []
    if some < FEW:
        warnings.append(
            f"{dollars(cap, 2)} is too little for a conversation with {name}. It would end after very few messages. "
            f"About {dollars(most + 20 * real, 2)} covers 20."
        )
    if chats < FEW:
        warnings.append(
            f"{dollars(day, 2)} a day is too little for {name}. New visitors would soon be refused until the next day. "
            f"About {dollars(2 * FEW * _SHORT * real, 2)} covers {2 * FEW} short conversations."
        )
    return (
        f"With {name}, {dollars(cap, 2)} covers about {some} messages of a visitor in one conversation, and "
        f"{dollars(day, 2)} about {chats} short conversations a day. These are estimates."
    ), warnings


def messages(content: Mapping[str, Any]) -> int:
    """About how many messages one conversation's cap covers."""
    cap, (most, real) = money(content["spending_cap_usd"]), one_message(content)
    return 0 if most > cap else 1 + (cap - most) // real
