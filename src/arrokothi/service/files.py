"""The files of the two pages, as the browser gets them. They are built from web/, and each service serves its own."""

from __future__ import annotations

from importlib.resources import files

from fastapi import APIRouter
from fastapi.responses import Response

FOR_OWNER = (
    "index.html", "page.css",
    "page.js", "agents.js", "ask.js", "changes.js", "form.js", "parts.js", "talk.js", "wizard.js", "words.js",
)  # fmt: skip
FOR_VISITORS = ("chat.css", "chat.js", "parts.js", "widget.js", "words.js")  # and chat.html, made for one website
_KINDS = {"html": "text/html", "js": "text/javascript", "css": "text/css"}


def read(name: str) -> bytes:
    return files(__package__).joinpath("page", name).read_bytes()


def add(router: APIRouter, name: str, headers: dict[str, str] | None = None) -> str:
    """Serve one file, as it was when the program started, and return its path."""
    content, kind = read(name), _KINDS[name.rpartition(".")[2]]
    path = "/" if name == "index.html" else f"/{name}"
    router.add_api_route(path, lambda: Response(content, media_type=kind, headers=headers), include_in_schema=False)
    return path
