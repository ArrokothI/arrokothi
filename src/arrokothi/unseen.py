"""Characters that a reader does not see, such as one that turns the text around.

The page has the same rule for whatever a person approves (`exact` in web/words.ts).
"""

from __future__ import annotations

import re

# Python takes all of these for printable. Unicode lets a program leave most of them out when it shows a text
# (Default_Ignorable_Code_Point). The other three are blanks: a cell of Braille, a filler and a note without a head.
_BLANK = re.compile(
    "[\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180d\u180f\u3164\ufe00-\ufe0f\uffa0\U000e0100-\U000e01ef"
    "\u2800\U00016fe4\U0001d159]"
)
# Between two letters of a script that joins its letters, a joiner is a part of the spelling, and one sees what it does.
_JOINED = "[\u0600-\u0dff\u1000-\u109f\u1780-\u17ff]"
_SPELLING = re.compile(f"(?<={_JOINED})[\u200c\u200d](?={_JOINED})")


def _seen(character: str) -> bool:
    return character.isprintable() and not _BLANK.match(character)


def written_out(text: str) -> str:
    """For somebody who has to see exactly what is there."""
    return "".join(c if _seen(c) else c.encode("unicode_escape").decode() for c in text)


def only_seen(text: str) -> str:
    """Without them. Spaces, tabs and new lines stay."""
    text = "\n".join(text.splitlines())
    spelling = {found.start() for found in _SPELLING.finditer(text)}
    return "".join(c for at, c in enumerate(text) if _seen(c) or c.isspace() or at in spelling)
