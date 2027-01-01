"""Our own Postgres on a Mac: it starts by itself, keeps what was confirmed, and stops with the last command."""

import asyncio
import contextlib
import json
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import asyncpg
import pytest
from bench import Bench, case, refused
from test_application import started

from arrokothi.errors import Refused
from arrokothi.kernel.store import LOST

if sys.platform != "darwin":
    pytest.skip("only a Mac has a Postgres of its own", allow_module_level=True)

from arrokothi.postgres import Postgres

HOLD = """
import sys
from pathlib import Path
from arrokothi.postgres import Postgres
print("now", flush=True)
with Postgres(Path(sys.argv[1])).running() as address:
    print(address, flush=True)
    sys.stdin.read()
"""


@pytest.fixture
def folder() -> Iterator[Path]:
    """Short, because the path of a socket has at most 103 characters. With a space, which a home can have too."""
    with tempfile.TemporaryDirectory(prefix="arrokothi pg ", dir="/tmp") as place:
        yield Path(place) / "postgres"


def ask(address: str, query: str) -> Any:
    async def body() -> Any:
        db = await asyncpg.connect(f"{address}/postgres", timeout=10)
        try:
            return await db.fetchval(query)
        finally:
            await db.close()

    return asyncio.run(body())


def server_of(folder: Path) -> int:
    """The process that serves this folder now, or 0."""
    pid, ours = Postgres(folder)._process()
    return pid if ours else 0


@contextlib.contextmanager
def command(folder: Path) -> Iterator[subprocess.Popen[str]]:
    """Another command that uses the server until its input ends."""
    process = subprocess.Popen(
        [sys.executable, "-c", HOLD, str(folder)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True
    )
    assert process.stdout is not None and process.stdout.readline() == "now\n"
    process.address = process.stdout.readline().strip()  # type: ignore[attr-defined]
    try:
        yield process
    finally:
        process.communicate()


def test_it_is_private_writes_to_the_disk_and_keeps_its_data(folder: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PGPORT", "9999")  # meant for another Postgres
    monkeypatch.setenv("A_SECRET", "of the program")
    (folder / "new-1/base").mkdir(parents=True)  # from a first start that was interrupted
    postgres = Postgres(folder)
    with postgres.running() as address:
        ask(address, "create table kept as select 'yes' word")
        strict = ("wal_sync_method", "fsync", "full_page_writes", "synchronous_commit", "listen_addresses")
        assert [ask(address, f"show {name}") for name in strict] == ["fsync_writethrough", "on", "on", "on", ""]
        assert ask(address, "select version()").startswith("PostgreSQL 18.")
        assert ask(address, "select 'Z' < 'a' and 'z' < 'ä'")  # by code point, whatever the Mac's language is
        assert {path.stat().st_mode & 0o077 for path in (folder, folder / "data", folder / ".s.PGSQL.5432")} == {0}
        seen = subprocess.run(["ps", "-Ewwo", "command=", "-p", str(postgres.pid)], capture_output=True, text=True)
        assert " LC_ALL=C " in seen.stdout and "A_SECRET" not in seen.stdout  # so its environment can be seen
        ports = subprocess.run(["lsof", "-nP", "-a", "-p", str(postgres.pid), "-i"], capture_output=True, text=True)
        assert ports.stdout == ""
    assert server_of(folder) == 0 and not list(folder.glob("new-*"))
    with postgres.running() as address:
        assert ask(address, "select word from kept") == "yes"


def test_a_copy_of_the_folder_has_all_the_data(folder: Path) -> None:
    """The README says so. The copy is used while the original is, and neither changes the other."""
    copy = folder.parent / "copy"
    with Postgres(folder).running() as address:
        ask(address, "create table kept as select 1 number")
    subprocess.run(["cp", "-R", folder, copy], check=True)
    with Postgres(folder).running() as address, Postgres(copy).running() as of_the_copy:
        ask(address, "update kept set number = 2")
        assert ask(of_the_copy, "select number from kept") == 1


def test_the_last_command_stops_it_and_a_killed_one_does_not_count(folder: Path) -> None:
    with command(folder) as first:
        with Postgres(folder).running() as address:
            ask(address, "create table kept as select 1 number")
            server = server_of(folder)
            first.communicate()
            assert ask(address, "select number from kept") == 1 and server_of(folder) == server
        assert server_of(folder) == 0
    with command(folder) as first:
        left = server_of(folder)
        first.kill()
        first.wait()
        assert server_of(folder) == left != 0
        with command(folder):
            assert server_of(folder) not in (0, left)  # started anew, because it can be of an older version
            with Postgres(folder).running() as address:
                assert ask(address, "select number from kept") == 1
    assert server_of(folder) == 0


@pytest.mark.parametrize("end", [False, True])
def test_a_command_killed_at_any_moment_of_its_start_or_end(folder: Path, end: bool) -> None:
    """What the command has started goes on without it. The next command comes at once, and must not meet it."""

    def killed_at(moment: int) -> tuple[int, str, int]:
        own = folder / str(moment)
        process = subprocess.Popen(
            [sys.executable, "-c", HOLD, str(own)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True
        )
        assert process.stdin is not None and process.stdout is not None
        assert process.stdout.readline() == "now\n"
        if end:
            ask(process.stdout.readline().strip(), "create table kept as select 1 number")
            process.stdin.close()
        time.sleep(moment * (0.02 if end else 0.1))
        process.kill()
        process.wait()
        process.stdout.close()
        try:
            with Postgres(own).running() as address:
                if not end:
                    ask(address, "create table kept as select 1 number")
            with Postgres(own).running() as address:
                damage = "" if ask(address, "select number from kept") == 1 else "damaged"
        except (Refused, *LOST) as error:
            damage = str(error)
        time.sleep(0.5)
        return moment, damage, server_of(own)

    with ThreadPoolExecutor(4) as at_once:
        assert [case for case in at_once.map(killed_at, range(8)) if case[1:] != ("", 0)] == []


def test_commands_that_come_and_go_at_the_same_time(folder: Path) -> None:
    """A lock belongs to an open file and not to a process, so threads can play the commands."""
    together = threading.Barrier(4)

    def use(number: int) -> None:
        for turn in range(6):
            with Postgres(folder).running() as address:
                ask(address, f"insert into kept values ({number}, {turn})")
                together.wait()  # they end at the same time
            if together.wait() == 0:
                left.append(server_of(folder))
            together.wait()
        for turn in range(6, 12):  # and now they come and go as they like
            with Postgres(folder).running() as address:
                ask(address, f"insert into kept values ({number}, {turn})")

    left: list[int] = []
    with Postgres(folder).running() as address:
        ask(address, "create table kept (number int, turn int)")
    with ThreadPoolExecutor(4) as commands:
        list(commands.map(use, range(4)))
    assert left == [0] * 6 and server_of(folder) == 0
    with Postgres(folder).running() as address:
        assert ask(address, "select count(*) from kept") == 4 * 12


def test_it_comes_back_when_it_was_killed(folder: Path) -> None:
    postgres = Postgres(folder)
    with command(folder), postgres.running() as address:  # both notice it, and only one starts it
        ask(address, "create table kept (number int)")
        ask(address, "insert into kept select generate_series(1, 1000)")
        killed = postgres.pid
        os.kill(killed, signal.SIGKILL)
        until = time.monotonic() + 60
        while True:
            try:
                assert ask(address, "select count(*) from kept") == 1000
                break
            except LOST:
                assert time.monotonic() < until
                time.sleep(0.1)
        assert server_of(folder) not in (0, killed)
    assert server_of(folder) == 0


def test_an_old_lock_file_harms_neither_the_data_nor_another_program(folder: Path) -> None:
    """After the Mac was switched off, it can be damaged, or have the number of any program, another Postgres too."""
    postgres, other = Postgres(folder), Postgres(folder.parent / "other")
    with postgres.running() as address:
        ask(address, "create table kept as select 1 number")
        lock = (folder / "data/postmaster.pid").read_text()
    with other.running() as theirs, subprocess.Popen(["sleep", "60"]) as sleep:
        number = lock.split()[0]
        for old in (lock.replace(number, str(sleep.pid), 1), lock.replace(number, str(other.pid), 1), lock, "", "?\n"):
            (folder / "data/postmaster.pid").write_text(old)
            with postgres.running() as address:
                assert ask(address, "select number from kept") == 1
        assert sleep.poll() is None and ask(theirs, "select true") and server_of(other.folder) == other.pid
        sleep.kill()


@pytest.mark.parametrize("number_taken", [False, True])
def test_it_waits_for_what_is_left_of_a_killed_server(folder: Path, number_taken: bool) -> None:
    """Such a process still finishes its work, and could write to the data. Two servers at once would destroy them."""
    with command(folder) as first, subprocess.Popen(["sleep", "60"]) as sleep:
        address, server = first.address, server_of(folder)  # type: ignore[attr-defined]
        busy = "do $$ declare n int := 0; begin while n < 50000000 loop n := n + 1; end loop; end $$"

        def work() -> None:
            with contextlib.suppress(*LOST):
                ask(address, busy)

        at_work = threading.Thread(target=work)
        at_work.start()
        time.sleep(0.5)
        first.kill()
        os.kill(server, signal.SIGKILL)
        if number_taken:
            lock = folder / "data/postmaster.pid"
            lock.write_text(lock.read_text().replace(str(server), str(sleep.pid), 1))
        with Postgres(folder).running() as again:
            assert ask(again, "select 1") == 1
        assert "is still in use" in (folder / "log").read_text()
        at_work.join()
        sleep.kill()


def test_data_of_another_version_is_refused_and_not_touched(folder: Path) -> None:
    postgres = Postgres(folder)
    with postgres.running() as address:
        ask(address, "create table kept as select 1 number")
    version = folder / "data/PG_VERSION"
    version.write_text("17\n")
    with pytest.raises(
        Refused, match=r"(?s)does not work.*postgres/log, says:\n.*initialized by PostgreSQL version 17"
    ):
        postgres.running().__enter__()
    version.write_text("18\n")
    with postgres.running() as address:
        assert ask(address, "select number from kept") == 1


# ---------------------------------------------------------------------------- the commands


class Home:
    """The commands of a person who has set nothing."""

    def __init__(self, folder: Path) -> None:
        kept = {name: value for name, value in os.environ.items() if not name.startswith("ARROKOTHI_")}
        self.env = kept | {"HOME": str(folder.parent)}
        self.postgres = folder.parent / ".config/arrokothi/postgres"

    def run(self, *arguments: str) -> Any:
        command = [sys.executable, "-m", "arrokothi", *arguments]
        done = subprocess.run(command, env=self.env, capture_output=True, text=True)
        assert done.returncode == 0 and done.stderr == "", done
        return json.loads(done.stdout)

    def serve(self, *before: str) -> subprocess.Popen[str]:
        serve = subprocess.Popen(
            [*before, sys.executable, "-m", "arrokothi", "serve", "--port", "0", "--visitors-port", "0"],
            env=self.env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
            start_new_session=True,
        )  # fmt: skip
        assert serve.stdout is not None
        while "Press Ctrl-C" not in (line := serve.stdout.readline()):
            assert line, "it ended"
        return serve


def test_the_commands_need_no_setting_and_no_docker(folder: Path) -> None:
    home = Home(folder)
    home.run("setup")
    made = home.run("new", "first", "I am Zoë, call me on 555-0100")["execution_id"]
    assert server_of(home.postgres) == 0
    # Ctrl-C, and a closed window. Both reach the whole group. With `nohup` a closed window ends nothing.
    for before, stop in (([], signal.SIGINT), ([], signal.SIGHUP), (["nohup"], signal.SIGTERM)):
        serve = home.serve(*before)
        if before:
            os.killpg(serve.pid, signal.SIGHUP)
            time.sleep(0.5)
        assert home.run("list")[0]["id"] == made
        assert server_of(home.postgres) != 0 and serve.poll() is None  # `list` was not the last one
        os.killpg(serve.pid, stop)
        output, _ = serve.communicate(timeout=20)
        assert serve.returncode == 0 and output == "", output
        assert server_of(home.postgres) == 0
    [record] = home.run("list")
    assert (record["id"], record["state"]) == (made, "WAITING")


def test_the_first_commands_can_start_together(folder: Path) -> None:
    """As when somebody opens both terminals of the README at once. One of them makes the database."""
    home = Home(folder)
    with ThreadPoolExecutor(4) as at_once:
        assert list(at_once.map(lambda _: home.run("setup"), range(4))) == [home.run("setup")] * 4
    assert server_of(home.postgres) == 0


def test_play_goes_on_after_its_database_was_killed(folder: Path) -> None:
    home = Home(folder)
    play = subprocess.Popen(
        [sys.executable, "-u", "-m", "arrokothi", "play"], env=home.env, stdin=subprocess.PIPE,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
    )  # fmt: skip
    assert play.stdin is not None and play.stdout is not None
    while "The program runs" not in play.stdout.readline():
        assert play.poll() is None
    for line in ("I am Zoe, call me on 555-0100", "/yes"):
        os.kill(server_of(home.postgres), signal.SIGKILL)
        play.stdin.write(line + "\n")
        play.stdin.flush()
        while "[" not in (said := play.stdout.readline()):  # what became of it
            assert said, play.communicate()
    output, errors = play.communicate("/sent\n/quit\n", timeout=60)
    assert play.returncode == 0 and "Traceback" not in errors, errors
    assert "email: success" in said and output.count('"seq":') == 1, (said, output)  # one email was sent
    assert server_of(home.postgres) == 0


def test_the_program_goes_on_after_its_database_was_killed(folder: Path) -> None:
    home = Home(folder)
    serve = home.serve()
    home.run("new", "first", "I am Zoe, call me on 555-0100")
    os.kill(server_of(home.postgres), signal.SIGKILL)
    home.run("new", "second", "I am Ada, call me on 555-0101")
    until = time.monotonic() + 30
    while {record["state"] for record in home.run("list")} != {"WAITING"}:  # for the owner's yes: the agent has worked
        assert time.monotonic() < until
        time.sleep(0.2)
    serve.send_signal(signal.SIGINT)
    output, _ = serve.communicate(timeout=20)
    assert serve.returncode == 0 and "Traceback" not in output and "has ended, and is started again" in output, output
    assert len(home.run("list")) == 2 and server_of(home.postgres) == 0


def test_an_application_keeps_everything_in_its_folder(folder: Path) -> None:
    async def body() -> None:
        async with started(folder.parent) as app:
            note = await app.write("Buy milk")
            await app.until(note, "WAITING")
            async with started(folder.parent / "b") as other:  # at the same time, with a server of its own
                assert server_of(folder.parent / "b/postgres") not in (0, server_of(folder))
                assert (await other.ask("execution.list"))["executions"] == []
                assert await other.stop(signal.SIGHUP) == "" and other.process.returncode == 0
            await app.decide()
            await app.until(note, "COMPLETED")
            assert await app.stop(signal.SIGINT) == "" and server_of(folder) == 0
        async with started(folder.parent) as again:
            assert await again.kept() == ["Buy milk"]

    asyncio.run(body())


@case
async def test_a_database_that_confirms_too_early_is_refused(b: Bench) -> None:
    name = b.dsn.rpartition("/")[2]
    await b.setup()
    await b.db.execute(f"alter database {name} set synchronous_commit = off")
    async with refused("invalid", "synchronous_commit"):
        await b.setup()


def test_it_says_why_it_does_not_start(folder: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(Refused, match=r"(?s)does not work.*says:\n.*is too long"):
        Postgres(folder / ("long" * 20)).running().__enter__()
    folder.chmod(0o500)
    with pytest.raises(Refused, match="cannot use its folder.*Permission denied"):
        Postgres(folder / "own").running().__enter__()
    folder.chmod(0o700)
    with monkeypatch.context() as patch, pytest.raises(Refused, match="without sudo"):
        patch.setattr("os.geteuid", lambda: 0)
        Postgres(folder / "root").running().__enter__()
    assert not (folder / "root").exists()
    monkeypatch.setattr("importlib.util.find_spec", lambda name: None)
    with pytest.raises(Refused, match="uv sync"):
        Postgres(folder)
