"""The page: what it says, and that its built files belong to their sources in web/."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from arrokothi.service.describe import describe
from arrokothi.service.files import FOR_OWNER, FOR_VISITORS

WEB = Path(__file__).parent.parent / "web"
PAGE = WEB.parent / "src/arrokothi/service/page"
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="Node is not installed")
needs_tools = pytest.mark.skipif(not (WEB / "node_modules").is_dir(), reason="run `npm ci` in web/ first")


def run(*command: str | Path) -> None:
    done = subprocess.run(command, cwd=WEB, capture_output=True, text=True)
    assert done.returncode == 0, done.stdout + done.stderr


@needs_node
def test_what_the_page_says() -> None:
    run("node", "--test")


@needs_tools
def test_the_built_page_belongs_to_its_source(tmp_path: Path) -> None:
    here = tmp_path / "built"
    run("npx", "tsc", "--outDir", here)
    built = sorted(file.name for file in here.iterdir())
    assert built == sorted(file.name for file in PAGE.glob("*.js"))
    for name in built:
        assert (here / name).read_text() == (PAGE / name).read_text(), "run `npm run build` in web/"


@needs_tools
@pytest.mark.parametrize("name", ["api", "visitors"])
def test_the_types_of_a_page_belong_to_its_service(tmp_path: Path, name: str) -> None:
    (given, made) = tmp_path / "openapi.json", tmp_path / f"{name}.d.ts"
    given.write_text(json.dumps(describe(name)))
    run("npx", "openapi-typescript", given, "--default-non-nullable=false", "-o", made)
    assert made.read_text() == (WEB / made.name).read_text(), "run `npm run types` in web/"


@pytest.mark.parametrize(
    ("needed", "served"),
    [(["index.html"], FOR_OWNER), (["chat.html", "widget.js"], ("chat.html", *FOR_VISITORS))],
    ids=["owner", "visitors"],
)
def test_a_service_has_every_file_that_its_page_asks_for(needed: list[str], served: tuple[str, ...]) -> None:
    """If one is missing, the browser shows an empty page."""
    needed = list(needed)
    for name in needed:  # it grows meanwhile
        asks = re.findall(r'"\.{0,2}/([\w-]+\.(?:js|css))"', (PAGE / name).read_text())
        needed += [each for each in dict.fromkeys(asks) if each not in needed]
    assert sorted(needed) == sorted(served)


def test_the_page_makes_no_html_from_text() -> None:
    """The browser enforces it too (`require-trusted-types-for`)."""
    for source in WEB.glob("*.ts"):
        for way in (
            "innerHTML",
            "outerHTML",
            "insertAdjacentHTML",
            "document.write",
            "DOMParser",
            "eval(",
            "Function(",
        ):
            assert way not in source.read_text(), (source.name, way)
