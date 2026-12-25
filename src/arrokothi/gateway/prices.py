"""The price list: every model that this deployment may call, and what its provider bills.

A model that is not here is not called. Prices are in nano-dollars for one token: $1 per million tokens is 1000.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Price:
    input: int
    output: int  # the model's thinking included
    cache_write: int  # input that the provider also keeps for a few minutes
    cache_read: int
    above: tuple[int, Price] | None = None  # a request with more input tokens than this pays these prices instead

    def for_input(self, tokens: int) -> Price:
        return self.above[1] if self.above is not None and tokens > self.above[0] else self

    def most(self, tokens: int, limit: int) -> int:
        price = self.for_input(tokens)
        return tokens * max(price.input, price.cache_write) + limit * price.output

    def real(self, *, fresh: int, output: int, wrote: int = 0, read: int = 0) -> int:
        price = self.for_input(fresh + wrote + read)
        return fresh * price.input + wrote * price.cache_write + read * price.cache_read + output * price.output


@dataclass(frozen=True)
class Provider:
    url: str
    prices: dict[str, Price]
    error_answers_are_free: bool


CLAUDE = Provider(
    url="https://api.anthropic.com",
    # Read on 2026-12-25 at https://platform.claude.com/docs/en/about-claude/pricing
    prices={
        "claude-fable-5-2": Price(8000, 40000, 10000, 200),
        "claude-opus-5-6": Price(4000, 20000, 5000, 200),
        "claude-sonnet-5-6": Price(2000, 10000, 2500, 100),
        "claude-haiku-5-5": Price(100, 500, 125, 10, above=(100_000, Price(500, 2500, 625, 50))),
    },
    # "Failed requests aren't charged." A request whose client stops waiting is, if it was going to succeed.
    # Read on 2026-12-25 at https://support.claude.com/en/articles/8977456, in the section on prepaid credits.
    error_answers_are_free=True,
)

GEMINI = Provider(
    url="https://generativelanguage.googleapis.com",
    # The paid tier, read on 2026-12-25 at https://aistudio.google.com/docs/pricing. The free tier costs nothing, but
    # an answer does not say which tier it came from, so its calls count the same.
    # Helium and Hydrogen take $1.50 for a million input tokens. From 2027-01-12 they take a quarter more for input
    # that Google caches. How much that was is not known from the answer, so all of it counts at the higher price.
    prices={
        "gemini-3.5-flash-lite": Price(300, 2500, 300, 30),
        "gemini-helium": Price(1875, 7500, 1875, 75),
        "gemini-4-hydrogen": Price(1875, 7500, 1875, 75),
    },
    # "HTTP 4xx or 5xx error (request still counts against quota)": not billed.
    # Read on 2026-12-25 at https://aistudio.google.com/docs/billing, under "Am I charged for failed requests?"
    error_answers_are_free=True,
)

PROVIDERS = {"claude": CLAUDE, "gemini": GEMINI}


MODELS = {model: name for name, provider in PROVIDERS.items() for model in provider.prices}
