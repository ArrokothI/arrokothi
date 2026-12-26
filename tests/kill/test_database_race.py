"""Overlapping commands share one server, including when the last to start ends first."""

from contextlib import ExitStack

import pytest

from .test_database_home import Home, mac

pytestmark = mac


def contents(home):
    (rows,) = home.run(("list",))
    ids = {row["first_input"]["text"]: row["id"] for row in rows}
    assert len(rows) == len(ids) == len(set(ids.values()))
    return ids


@pytest.mark.parametrize(
    "count, crash", [(2, False), (3, False), (4, False), (2, True), (3, True), (4, True), (5, True), (6, True)]
)
def test_overlapping_writers(count, crash):
    commands = [("new", f"visitor-{i}", f"Message {i}") for i in range(count)]
    accepted = {}
    failures = []
    with Home() as home:
        home.run(("setup",))
        home.stopped()
        with ExitStack() as stack:
            running = {}

            def start(wave):
                for cmd in wave:
                    pause = "commit" if (crash or count == 4) and cmd == commands[1] else "connected"
                    running[cmd] = stack.enter_context(home.command(cmd, pause=pause))
                for cmd in wave:
                    running[cmd].paused()

            start(commands[:4])
            server = home.server()
            if count >= 3:
                first = commands[min(count, 4) - 1]
                child = running.pop(first)
                child.resume()
                accepted[first[2]] = child.finish()["execution_id"]
                assert home.server() == server
            if crash or count == 4:
                # At most three writers are still alive while the observer runs.
                # It sees the committed input before its writer can return an answer.
                victim = commands[1]
                accepted[victim[2]] = contents(home)[victim[2]]
                running.pop(victim).kill()
                assert home.server() == server
                start(commands[4:])
                assert home.server() == server

            if crash:
                home.crash()
            for child in running.values():
                child.resume()
            for cmd, child in running.items():
                try:
                    accepted[cmd[2]] = child.finish()["execution_id"]
                except Exception as error:
                    error.add_note(f"writer {cmd}")
                    failures.append(error)

        home.stopped()
        # A repeat could recreate a lost input. Check the original IDs first.
        observed = contents(home)
        assert accepted.items() <= observed.items()
        if failures:
            raise ExceptionGroup("surviving writers", failures)
        assert observed == accepted
        for cmd, reply in zip(commands, home.run(*commands), strict=True):
            assert reply["execution_id"] == accepted[cmd[2]]
        assert contents(home) == accepted
        home.stopped()
