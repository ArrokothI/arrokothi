"""A bad startup must neither replace an accepted lead nor stop a stranger."""

import os
import re
import subprocess
from contextlib import ExitStack, contextmanager

import pytest

from .harness import NEW
from .test_database_home import Home, mac

pytestmark = mac


@pytest.fixture(scope="module")
def accepted():
    with Home() as seed:
        _, created = seed.run(("setup",), NEW)
        seed.stopped()
        yield seed, ("show", created["execution_id"])


def check_start(home, show, before, reason, path=None):
    record, diagnostic = home.try_command(show, path=path)
    if record is None:
        assert re.search(reason, diagnostic, re.IGNORECASE), diagnostic
    else:
        assert record == before
    home.stopped()


@contextmanager
def other_process(home, case):
    if case == "program":
        with subprocess.Popen(["/bin/sleep", "120"], env={"HOME": str(home.path)}) as sleeper:
            try:
                yield sleeper.pid
                assert sleeper.poll() is None
            finally:
                sleeper.terminate()
    elif case == "postgres":
        with Home() as other, other.command(("setup",), pause="connected") as child:
            child.paused()
            server = other.server()
            yield server.pid
            assert server.is_running() and other.server() == server
            child.resume()
            child.finish()
            other.stopped()
    else:
        yield None


@pytest.mark.parametrize("case", ["stale", "empty", "damaged", "program", "postgres"])
def test_postmaster_pid(accepted, case):
    with Home() as home:
        seed, show = accepted
        home.copy(seed)
        pidfile = home.data / "postmaster.pid"
        with home.command(show, pause="connected") as child:
            child.paused()
            first, rest = pidfile.read_text().split("\n", 1)
            assert int(first) == home.server().pid
            child.resume()
            before = child.finish()
        home.stopped()
        with other_process(home, case) as pid:
            if case == "stale":
                with pytest.raises(ProcessLookupError):
                    os.kill(int(first), 0)
            contents = f"{pid or first}\n{rest}"
            pidfile.write_text({"empty": "", "damaged": "bad pid\n"}.get(case, contents))
            try:
                check_start(home, show, before, r"pid|lock|already running|in use|could not start|failed to start")
            finally:
                home.stopped()
                pidfile.unlink(missing_ok=True)
            assert home.run(show) == [before]
            home.stopped()


@pytest.mark.parametrize(
    ("case", "reason"),
    [
        ("space", r"path|space|directory|socket"),
        ("symlink", r"path|link|directory|socket"),
        ("long", r"too long|length|shorter|socket|103"),
        ("read-only", r"permission|writ|access|read.only"),
        ("version", r"version|incompatible|upgrade"),
    ],
    ids=["space", "symlink", "long", "read-only", "version"],
)
def test_database_folder(accepted, case, reason):
    with Home() as home:
        seed, show = accepted
        home.copy(seed)
        (before,) = home.run(show)
        home.stopped()
        path = home.path
        with ExitStack() as restore:
            if case in ("space", "long"):
                suffix = " with spaces" if case == "space" else "x" * 110
                path = home.path.with_name(home.path.name + suffix)
                home.path.rename(path)
                restore.callback(path.rename, home.path)
            elif case == "symlink":
                path = home.path.with_name(home.path.name + "-link")
                path.symlink_to(home.path, target_is_directory=True)
                restore.callback(path.unlink)
            elif case == "read-only":
                for folder in (path, path / ".config", home.root.parent, home.root, home.data):
                    restore.callback(folder.chmod, folder.stat().st_mode)
                    folder.chmod(0o500)
            else:
                version = home.data / "PG_VERSION"
                original = version.read_bytes()
                restore.callback(version.write_bytes, original)
                version.write_text(f"{int(original) - 1}\n")
            check_start(home, show, before, reason, path)
        assert home.run(show) == [before]
        home.stopped()
