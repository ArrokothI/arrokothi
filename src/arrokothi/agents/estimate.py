"""About how far a spending cap goes for an agent. Nothing here stops a call. The gateway's `spending.py` does that."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..gateway.prices import MODELS, PROVIDERS
from ..gateway.spending import money
from . import fields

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


def messages(content: Mapping[str, Any]) -> int:
    """About how many messages one conversation's cap covers."""
    cap, (most, real) = money(content["spending_cap_usd"]), one_message(content)
    return 0 if most > cap else 1 + (cap - most) // real
