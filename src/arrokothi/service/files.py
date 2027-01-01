"""The files of the two pages, as the browser gets them. They are built from web/, and each service serves its own."""

from __future__ import annotations

from collections.abc import Iterator
from importlib.resources import files
from importlib.resources.abc import Traversable

from fastapi import APIRouter
from fastapi.responses import Response

FOR_OWNER = (
    "index.html", "page.css",
    "page.js", "agents.js", "ask.js", "changes.js", "form.js", "parts.js", "talk.js", "wizard.js", "words.js",
)  # fmt: skip
FOR_VISITORS = ("chat.css", "chat.js", "parts.js", "widget.js", "words.js")  # and chat.html, made for one website
_KINDS = {"html": "text/html", "js": "text/javascript", "css": "text/css"}


def ours(name: str) -> Traversable:
    return files(__package__).joinpath("page", name)


def of(folder: Traversable) -> Iterator[Traversable]:
    """The files in the folder of an application's page that a page can consist of."""
    return (file for file in folder.iterdir() if file.name.rpartition(".")[2] in _KINDS)


def add(router: APIRouter, file: Traversable, headers: dict[str, str] | None = None) -> str:
    """Serve one file, as it was when the program started, and return its path."""
    content, kind = file.read_bytes(), _KINDS[file.name.rpartition(".")[2]]
    path = "/" if file.name == "index.html" else f"/{file.name}"
    router.add_api_route(path, lambda: Response(content, media_type=kind, headers=headers), include_in_schema=False)
    return path
