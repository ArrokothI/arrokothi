"""The page: what it says, and that its built files belong to their sources in web/."""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from arrokothi.service.api import create_app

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
    run("npx", "tsc", "--outDir", tmp_path)
    built = sorted(file.name for file in tmp_path.iterdir())
    assert built == sorted(file.name for file in PAGE.glob("*.js"))
    for name in built:
        assert (tmp_path / name).read_text() == (PAGE / name).read_text(), "run `npm run build` in web/"


@needs_tools
def test_the_types_of_the_page_belong_to_the_service(tmp_path: Path) -> None:
    (tmp_path / "openapi.json").write_text(json.dumps(create_app(None).openapi()))  # type: ignore[arg-type]
    run(
        "npx",
        "openapi-typescript",
        tmp_path / "openapi.json",
        "--default-non-nullable=false",
        "-o",
        tmp_path / "api.d.ts",
    )
    assert (tmp_path / "api.d.ts").read_text() == (WEB / "api.d.ts").read_text(), "run `npm run types` in web/"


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
