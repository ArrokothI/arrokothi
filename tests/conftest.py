"""Every test gets a database of its own on a real Postgres (see src/arrokothi/README.md)."""

from __future__ import annotations

import asyncio
import os
import uuid

import asyncpg
import pytest

from arrokothi.lab import Lab

SERVER = os.environ.get("ARROKOTHI_TEST_SERVER", "postgresql://postgres:dev@127.0.0.1:54330")


async def _admin(sql: str) -> None:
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
    asyncio.run(_admin(f"drop database {name} with (force)"))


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
    asyncio.run(_admin(f"create database {name} template {template}"))
    yield f"{SERVER}/{name}"
    asyncio.run(_admin(f"drop database {name} with (force)"))
