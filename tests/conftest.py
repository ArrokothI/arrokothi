"""Every test gets a database of its own on a real Postgres (see src/arrokothi/README.md)."""

from __future__ import annotations

import asyncio
import atexit
import os
import sys
import uuid
from pathlib import Path

import asyncpg
import pytest

from arrokothi.lab import IN_DOCKER, Lab

if "ARROKOTHI_TEST_SERVER" not in os.environ and sys.platform == "darwin":
    from arrokothi.postgres import Postgres

    # One for all test runs at the same time. The kill tests need this many connections.
    ours = Postgres(Path("~/.cache/arrokothi-tests").expanduser(), max_connections="300").running()
    os.environ["ARROKOTHI_TEST_SERVER"] = ours.__enter__()
    atexit.register(ours.__exit__, None, None, None)
SERVER = os.environ.setdefault("ARROKOTHI_TEST_SERVER", IN_DOCKER)


@pytest.fixture(autouse=True)
def empty_home(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """No test in this folder sees, or overwrites, a key of the person who runs it."""
    if request.path.parent == Path(__file__).parent:
        monkeypatch.setenv("HOME", str(tmp_path))


async def admin(sql: str) -> None:
    db = await asyncpg.connect(f"{SERVER}/postgres")
    try:
        await db.execute(sql)
    finally:
        await db.close()


@pytest.fixture(scope="session")
def template():
    name = f"arrokothi_template_{uuid.uuid4().hex[:12]}"
    lab = Lab()
    lab.dsn = f"{SERVER}/{name}"
    asyncio.run(lab.setup())
    yield name
    asyncio.run(admin(f"drop database {name} with (force)"))


@pytest.fixture(params=["claude", "gemini"])
def played(request: pytest.FixtureRequest):
    """For a module whose tests hold for every provider: the stand-in plays one after the other."""
    import provider  # slow to import, so only for such a module

    provider.use(request.param)
    yield
    provider.use("claude")


@pytest.fixture
def dsn(template: str):
    name = f"arrokothi_test_{uuid.uuid4().hex[:12]}"
    asyncio.run(admin(f"create database {name} template {template}"))
    yield f"{SERVER}/{name}"
    asyncio.run(admin(f"drop database {name} with (force)"))
