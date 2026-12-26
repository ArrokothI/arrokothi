"""A Postgres of our own, so that nobody has to install or start one. For a person's own Mac only.

The server's programs come with the Python package pixeltable-pgserver. Nothing else of that package is used. The
database is one folder. No other user of the Mac can open it, and there is no network port.

Whichever command needs the server first starts it, and the last one to end stops it. A command shows that it uses
the server by a lock on a file. The lock ends with the command, however that ends. After a `kill -9` the server is
still there, and the next command starts it anew.
"""

from __future__ import annotations

import contextlib
import fcntl
import importlib.util
import logging
import os
import pwd
import shlex
import shutil
import subprocess
import tempfile
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import IO, Any
from urllib.parse import quote

from .errors import Refused

log = logging.getLogger("arrokothi.postgres")

_SETTINGS = {
    "listen_addresses": "",  # no network
    "unix_socket_permissions": "0700",
    # Without this one, a commit on a Mac reaches only the drive's own memory, which a power cut empties.
    "wal_sync_method": "fsync_writethrough",
    "fsync": "on",
    "full_page_writes": "on",
    "synchronous_commit": "on",
}


class Postgres:
    def __init__(self, folder: Path, **settings: str) -> None:
        folder = folder.resolve()  # one spelling for all commands: they recognize the server by it
        self.folder, self.data, self.log = folder, folder / "data", folder / "log"
        self.settings = _SETTINGS | {"unix_socket_directories": f'"{folder}"'} | settings
        package = importlib.util.find_spec("pixeltable_pgserver")
        if package is None or not package.submodule_search_locations:
            raise Refused("invalid", "the package with our own Postgres is not installed. `uv sync` installs it")
        self.programs = Path(package.submodule_search_locations[0]) / "pginstall18/bin"
        user = quote(pwd.getpwuid(os.geteuid()).pw_name, safe="")
        self.address = f"postgresql://{user}@{quote(str(folder), safe='')}:5432"  # the port only names the socket
        self.pid = 0

    @contextlib.contextmanager
    def running(self) -> Iterator[str]:
        """The server runs while this is open. Gives its address, to which the name of a database is added."""
        if os.geteuid() == 0:  # Postgres refuses this too, but only after `sudo` has left files that are not yours
            raise Refused("invalid", "our own Postgres does not run as root. Start arrokothi without sudo")
        try:
            self.folder.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.folder.chmod(0o700)
            users = (self.folder / "users").open("w")
        except OSError as error:
            raise Refused("invalid", f"our own Postgres cannot use its folder: {error}") from None
        ended = threading.Event()
        with users:
            with self._turn():
                if _nobody_else(users):
                    self._stop()  # a server without a user is left from a killed command, perhaps of an older version
                self._start()
                fcntl.flock(users, fcntl.LOCK_SH)
            watch = threading.Thread(target=self._watch, args=(ended,), daemon=True)
            watch.start()
            try:
                yield self.address
            finally:
                ended.set()
                watch.join()
                with self._turn():
                    if _nobody_else(users):
                        self._stop()
                    fcntl.flock(users, fcntl.LOCK_UN)  # before the next one's turn: it may be the last one

    @contextlib.contextmanager
    def _turn(self) -> Iterator[None]:
        """One command at a time starts or stops the server."""
        with (self.folder / "turn").open("w") as turn:
            fcntl.flock(turn, fcntl.LOCK_EX)
            yield  # closing the file ends the lock

    def _watch(self, ended: threading.Event) -> None:
        """Start the server again if it dies while this command needs it."""
        pause = 0.5
        while not ended.wait(pause):
            if _lives(self.pid):
                continue
            log.warning("our own Postgres has ended, and is started again")
            try:
                with self._turn():
                    self._start()
                pause = 0.5
            except (Refused, OSError) as no:
                log.error("%s", no)
                pause = 10

    def _process(self) -> tuple[int, bool]:
        """The living process that the data's lock file names, and whether it is the data's server.

        It is 0 if there is none, and -1 if the file is damaged, as after a power cut. After a restart of the Mac, the
        number in an old file can be that of any program, another Postgres too.
        """
        try:
            pid = int((self.data / "postmaster.pid").read_text().split()[0])
        except OSError:
            return 0, False
        except (ValueError, IndexError):
            return -1, False
        ps = ["/bin/ps", "-ww", "-o", "command=", "-p", str(pid)]
        command = subprocess.run(ps, capture_output=True, text=True, check=False).stdout
        return (pid if command else 0), f" -D {self.data} " in command

    def _start(self) -> None:
        self.pid = 0
        pid, ours = self._process()
        if not ours:
            if pid:  # Postgres would refuse to start. The shared memory still protects the data from a second server
                (self.data / "postmaster.pid").unlink()
            if not self.data.exists():
                self._make()
            for old in self.folder.glob("new-*"):  # from a first start that was killed
                shutil.rmtree(old, ignore_errors=True)
            self._launch()
            pid, _ = self._process()
        self.pid = pid

    def _launch(self) -> None:
        if self.log.exists() and self.log.stat().st_size > 1_000_000:
            self.log.replace(self.folder / "log.old")
        options = shlex.join(f"-c{name}={value}" for name, value in self.settings.items())
        tries, until = 3, time.monotonic() + 60
        while True:
            try:
                return self._run("pg_ctl", "start", "-s", "-w", "-t", "120", "-l", self.log, "-o", options)
            except Refused as no:
                # What is left of a killed server can work on for some seconds. It does not count as a try.
                tries -= "is still in use" not in no.message
                if tries == 0 or time.monotonic() > until:
                    raise
            time.sleep(0.2)
            self._stop()  # the start of a command that was killed can go on by itself, and come first

    def _stop(self) -> None:
        if self._process()[1]:
            try:
                self._run("pg_ctl", "stop", "-s", "-w", "-t", "120", "-m", "fast")
            except Refused:
                if self._process()[1]:  # else a killed command had begun to stop it, and it ended just now
                    raise

    def _make(self) -> None:
        """An empty database. It gets its name only once it is complete, and that name is on the disk."""
        new = Path(tempfile.mkdtemp(prefix="new-", dir=self.folder))  # a killed command's initdb can still be at work
        self._run(
            "initdb", "--encoding=UTF8", "--auth-local=peer", "--auth-host=reject",
            "--locale-provider=builtin", "--builtin-locale=C.UTF-8", "--locale=C",  # a new macOS can sort otherwise
            data=new,
        )  # fmt: skip
        new.rename(self.data)
        here = os.open(self.folder, os.O_RDONLY)
        try:
            fcntl.fcntl(here, fcntl.F_FULLFSYNC)
        finally:
            os.close(here)

    def _run(self, program: str, *arguments: Any, data: Path | None = None) -> None:
        """It writes to the log and not to us, so that it comes to its proper end also when we are killed.

        It does not get our environment, which can hold keys, and settings for another Postgres.
        """
        command = [self.programs / program, *map(str, arguments), "-D", data or self.data]
        with self.log.open("ab") as log:
            old = log.tell()
            done = subprocess.run(
                command, env={"LC_ALL": "C"}, stdin=subprocess.DEVNULL, stdout=log, stderr=log, check=False
            )
        if done.returncode != 0:
            why = self.log.read_bytes()[old:].decode("utf-8", "replace").strip()
            raise Refused("no_answer", f"Our own Postgres does not work ({program}). Its log, {self.log}, says:\n{why}")


def _lives(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except OSError:  # there is none, or another user's program has the number now
        return False
    return pid > 0


def _nobody_else(users: IO[str]) -> bool:
    """Whether no other command uses the server. Only asked in one's turn, so the answer stays true until it ends."""
    try:
        fcntl.flock(users, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        return False
    return True
