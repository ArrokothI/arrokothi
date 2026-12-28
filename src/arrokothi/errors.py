"""How the Kernel says no, and how the model gateway does."""

from typing import Any


class Refused(Exception):
    """A request the Kernel refuses. Nothing it asked for has changed.

    `code` is for programs, the message for people:
    not_found, not_allowed, conflict, invalid, ended, full, stale, token, cancelled.
    `more` is what else a program can read in the answer.
    """

    def __init__(self, code: str, message: str, **more: Any) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.more = more


class NoAnswer(Exception):
    """The database gave no answer, so nobody knows whether it accepted what was asked. This is not a no."""


class CallRefused(Exception):
    """The model gateway's no to a call, or a failure of its own. Asking again would not help. The message says why."""
