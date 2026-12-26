"""Interrupt initialization, startup, use and shutdown in a private Mac HOME."""

import sys
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from .harness import LEAD, NEW
from .test_database_home import Home, alive, kill_tree, mac, segments

if sys.platform == "darwin":
    import psutil

pytestmark = mac

INIT = ("before initdb", "during initdb", "after initdb")
LIFETIME = ("before start", "during start", "after start", "connected", "before stop", "during stop", "after stop")


def initializing(tool):
    # initdb is still running a bootstrap postgres. Include even a server
    # using a temporary directory, which does not yet have a postmaster.pid.
    limit = time.monotonic() + 5
    while alive(tool) and time.monotonic() < limit:
        children = tool.children(recursive=True)
        creators = {pid for _, attached, pid in segments().values() if attached}
        for child in children:
            if child.pid in creators:
                return child
        time.sleep(0.005)
    pytest.fail("missed the bootstrap postgres")


def interrupt(home, child, moment, tree):
    pid = child.paused()
    home.interrupted = True
    tool = psutil.Process(pid) if pid else None
    if moment == "during initdb":
        bootstrap = initializing(tool)
        home.owned.add(bootstrap.pid)
    if moment == "during start":
        deadline = time.monotonic() + 5
        while not home.servers():
            assert time.monotonic() < deadline, "missed postmaster start"
    if moment in ("during start", "after start", "connected", "before stop"):
        home.server()
    if tree:
        # The helper can detach the postmaster before returning. Stop the
        # launcher first, then include the server identified by its data path.
        if tool and alive(tool):
            kill_tree(tool, home.owned)
        for process in home.servers():
            kill_tree(process, home.owned)
    child.kill()


def recover(home, argv):
    # Observe the next command without waiting for a surviving helper to exit.
    with home.command(argv) as child:
        limit = time.monotonic() + 35
        while not child.pipe.poll(0.05):
            assert time.monotonic() < limit, "recovery timed out"
            assert len(home.servers()) <= 1, home.path
        reply = child.finish()
    home.stopped()
    home.interrupted = False
    return reply


def lifecycle(moment, seed, original, before, tree):
    seeded = original is not None
    with Home() as home:
        if seeded:
            home.copy(seed)
        command = ("new", "visitor-2", "Second lead") if seeded else ("setup",)
        with home.command(command, pause=moment) as child:
            interrupt(home, child, moment, tree)
        # No cleanup, PID file edits or waiting for an orphan before retry.
        if seeded:
            show = ("show", original["execution_id"])
            assert recover(home, show) == before
            if moment in ("before stop", "during stop", "after stop"):
                # The second creation committed before shutdown. Check before replay.
                (visible,) = home.run(("list",))
                assert len(visible) == 2
            repeat, second = home.run(NEW, command)
            assert repeat == original
        else:
            recover(home, ("setup",))
            (original,) = home.run(NEW)
        (rows,) = home.run(("list",))
        expected = {original["execution_id"]: LEAD}
        if seeded:
            expected[second["execution_id"]] = command[2]
        assert len(rows) == len(expected)
        assert {row["id"]: row["first_input"]["text"] for row in rows} == expected
        home.stopped()


@pytest.mark.parametrize("seeded", [False, True], ids=["empty", "accepted"])
@pytest.mark.parametrize("tree", [False, True], ids=["command", "tree"])
def test_lifetime(seeded, tree):
    moments = LIFETIME if seeded else INIT + LIFETIME
    failures = []
    with Home() as seed, ThreadPoolExecutor(max_workers=4) as pool:
        original = before = None
        if seeded:
            _, original = seed.run(("setup",), NEW)
            (before,) = seed.run(("show", original["execution_id"]))
            seed.stopped()
        pending = [(m, pool.submit(lifecycle, m, seed, original, before, tree)) for m in moments]
        for moment, future in pending:
            try:
                future.result()
            except Exception as error:
                error.add_note(f"interrupted {moment}")
                failures.append(error)
    print(f"{len(moments)} lifetime points, {len(failures)} failures")
    if failures:
        raise ExceptionGroup("database lifetime", failures)
