"""An application on the execution layer, started as its developer would: tests/notebook."""

import asyncio
import contextlib
import dataclasses
import re
import signal
import sys
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import httpx2
import pytest
from conftest import admin
from notebook.app import KEEP_NOTE, notebook

from arrokothi import database
from arrokothi.application import listen, run
from arrokothi.kernel.effects import declare_operation
from arrokothi.kernel.store import until_answered
from arrokothi.service import files

APP = Path(__file__).parent / "notebook/app.py"


class Notebook:
    """The running application, and a page with the key of its link."""

    def __init__(self, process: asyncio.subprocess.Process, link: str, client: httpx2.AsyncClient) -> None:
        self.process, self.link, self.client = process, link, client

    async def ask(self, name: str, **body: Any) -> dict:
        reply = await self.client.post(f"/v1/{name}", json=body)
        assert reply.status_code == 200, reply.text
        return reply.json()

    async def write(self, text: str, key: str = "first") -> str:
        ask = {"request_key": key, "blueprint": "notebook@1", "payload": {"text": text}}
        return (await self.ask("execution.create", **ask))["execution_id"]

    async def until(self, note: str, state: str) -> dict:
        async with asyncio.timeout(10):
            while (record := await self.ask("execution.inspect", execution_id=note))["state"] != state:
                await asyncio.sleep(0.02)
        return record

    async def decide(self, yes: bool = True) -> None:
        [waiting] = (await self.ask("approval.list"))["approvals"]
        about = {"action_id": waiting["request"]["action_id"], "request_hash": waiting["request_hash"]}
        await self.ask("approval.decide", request_key=f"yes to {about['action_id']}", approve=yes, **about)

    async def kept(self) -> list[str]:
        return (await self.client.get("/notes")).json()

    async def stop(self, number: signal.Signals) -> str:
        """Returns what it said after the first lines."""
        self.process.send_signal(number)
        async with asyncio.timeout(10):
            said, _ = await self.process.communicate()
        return said.decode()


@asynccontextmanager
async def started(folder: Path, *options: str):
    process = await asyncio.create_subprocess_exec(
        sys.executable, str(APP), str(folder), "--port", "0", *options,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
    )  # fmt: skip
    try:
        said = ""
        async with asyncio.timeout(30):
            while "Press Ctrl-C" not in said:
                assert process.stdout is not None
                assert (line := await process.stdout.readline()), said
                said += line.decode()
        found = re.search(r"(http://127\.0\.0\.1:\d+)/#(\S+)", said)
        assert found is not None, said
        headers = {"authorization": f"Bearer {found[2]}"}
        async with httpx2.AsyncClient(base_url=found[1], headers=headers, timeout=10) as client:
            yield Notebook(process, found[0], client)
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()


@pytest.fixture
def fresh(dsn: str):
    """The address of a database that nobody has made yet."""
    yield f"{dsn}_fresh"
    asyncio.run(admin(f'drop database if exists "{dsn.rpartition("/")[2]}_fresh" with (force)'))


def awaited(test: Callable[[Path, str], Awaitable[None]]) -> Callable[[Path, str], None]:
    def body(tmp_path: Path, fresh: str) -> None:
        asyncio.run(test(tmp_path, fresh))

    body.__name__, body.__doc__ = test.__name__, test.__doc__
    return body


@awaited
async def test_from_the_first_start_to_the_next_one(folder: Path, dsn: str) -> None:
    async with started(folder, "--database", dsn) as app:
        note = await app.write("  buy   milk ")
        await app.until(note, "WAITING")
        assert await app.kept() == []
        await app.decide()
        record = await app.until(note, "COMPLETED")
        assert (record["result"], await app.kept()) == ({"kept": True}, ["Buy milk"])
        assert app.process.returncode is None
        assert await app.stop(signal.SIGTERM) == "" and app.process.returncode == 0
    async with started(folder, "--database", dsn) as again:
        assert again.link.partition("#")[2] == app.link.partition("#")[2]
        assert await again.write("  buy   milk ") == note and await again.kept() == ["Buy milk"]
        other = await again.write("Sell the car", "second")
        await again.until(other, "WAITING")
        await again.decide(yes=False)
        assert (await again.until(other, "COMPLETED"))["result"] == {"kept": False}
        assert [each["id"] for each in (await again.ask("execution.list"))["executions"]] == [other, note]
        assert await again.kept() == ["Buy milk"]
        assert await again.stop(signal.SIGINT) == "" and again.process.returncode == 0


@awaited
async def test_what_a_browser_gets_without_the_key(folder: Path, dsn: str) -> None:
    async with started(folder, "--database", dsn) as app, httpx2.AsyncClient(base_url=app.client.base_url) as stranger:
        for path, kind in {"/": "text/html", "/page.js": "text/javascript"}.items():
            reply = await stranger.get(path)
            assert reply.status_code == 200 and reply.headers["content-type"].startswith(kind)
            assert "default-src 'none'" in reply.headers["content-security-policy"]
        for path in ("/notes", "/app.py", "/../app.py", "/openapi.json", "/lab/about"):
            assert (await stranger.get(path)).status_code == 401
        assert (await stranger.post("/v1/execution.list", json={})).status_code == 401
        assert (await app.client.get("/app.py")).status_code == 404


def test_a_page_can_lie_beside_other_files(tmp_path: Path) -> None:
    for name in ("index.html", "page.js", "page.ts", ".DS_Store", "README.md"):  # Finder makes .DS_Store by itself
        (tmp_path / name).touch()
    assert sorted(file.name for file in files.of(tmp_path)) == ["index.html", "page.js"]


@awaited
async def test_killed_while_a_yes_is_on_its_way(folder: Path, dsn: str) -> None:
    async with started(folder, "--database", dsn) as app:
        note = await app.write("Buy milk")
        await app.until(note, "WAITING")
        await app.decide()
        app.process.kill()
    async with started(folder, "--database", dsn) as again:
        await again.until(note, "COMPLETED")
        assert await again.kept() == ["Buy milk"]


@awaited
async def test_two_applications_at_the_same_time(folder: Path, dsn: str) -> None:
    other = dsn.removesuffix("_fresh") + "_other"
    try:
        async with started(folder / "a", "--database", dsn) as a, started(folder / "b", "--database", other) as b:
            notes = [await a.write("Buy milk"), await b.write("Sell the car")]
            for app, note in zip((a, b), notes, strict=True):
                await app.until(note, "WAITING")
                await app.decide()
                await app.until(note, "COMPLETED")
            assert (await a.kept(), await b.kept()) == (["Buy milk"], ["Sell the car"])
            key = a.link.partition("#")[2]
            reply = await httpx2.AsyncClient(base_url=b.client.base_url).get("/notes", headers={"authorization": key})
            assert reply.status_code == 401
    finally:
        await admin(f'drop database if exists "{other.rpartition("/")[2]}" with (force)')


def test_it_says_why_it_does_not_start(
    tmp_path: Path, fresh: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def said(code: int, *, port: int = 0, dsn: str = fresh, **other: Any) -> str:
        """What a start says that ends with this code. `other` are parts that the application has instead of its own."""
        assert (
            run("notebook", lambda at: dataclasses.replace(notebook(at), **other), tmp_path, port=port, dsn=dsn) == code
        )
        told = capsys.readouterr()
        assert told.out == ""
        return told.err

    with contextlib.closing(listen(0)) as taken:
        assert "is not free. Name another one, such as --port 8010" in said(2, port=taken.getsockname()[1])
    burn = {"runtime_contract": "notebook/1", "operations": [{"name": "burn_note", "version": "1"}]}
    assert "no operation burn_note@1" in said(2, definitions={"notebook@2": burn})
    asyncio.run(database.set_up(fresh, lambda db: declare_operation(db, KEEP_NOTE)))  # by an earlier start
    changed = KEEP_NOTE | {"same_key_once_for": 0}
    assert "keep_note@1 is already declared with different content" in said(2, operations=[changed])
    monkeypatch.setattr(database, "until_answered", lambda dsn, decision, tries: until_answered(dsn, decision, 2))
    assert "run exactly the same command again" in said(1, dsn="postgresql://nobody@127.0.0.1:9/none")
    (tmp_path / "sign-in.key").write_text("short")
    assert "does not contain a sign-in key" in said(2)
