"""How the Kernel says no."""


class Refused(Exception):
    """A request the Kernel refuses. Nothing it asked for has changed.

    `code` is for programs, the message for people:
    not_found, not_allowed, conflict, invalid, ended, full, stale, token, cancelled.
    """

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
