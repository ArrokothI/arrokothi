"""The settings for real models: which one, whose key, and where it is sent."""

import asyncio
import os
import pwd
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit

import pytest
from bench import Bench, case
from conftest import admin
from provider import KEY, MODELS, Provider, answer, gateway, say, use
from test_agent import said

from arrokothi import database, lab
from arrokothi.kernel.store import until_answered
from arrokothi.lab import Lab

CLAUDE, FLASH = MODELS["claude"], MODELS["gemini"]


@pytest.fixture(autouse=True)
def no_settings(monkeypatch: pytest.MonkeyPatch):
    for name in ("ARROKOTHI_MODEL", "ARROKOTHI_MODEL_KEY_FILE", "ARROKOTHI_MODEL_URL"):
        monkeypatch.delenv(name, raising=False)


def test_no_test_reaches_the_keys_of_whoever_runs_it():
    real = Path(pwd.getpwuid(os.getuid()).pw_dir)
    assert not lab.HOME.expanduser().is_relative_to(real / ".config")
    assert [lab.Lab().has_key(provider) for provider in ("gemini", "claude")] == [False, False]


def test_storing_the_key(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]):
    asked = []
    monkeypatch.setattr("getpass.getpass", lambda prompt: asked.append(prompt) or f" {KEY}\n")
    place = tmp_path / ".config/arrokothi/gemini.key"
    assert lab.main(["key", "gemini"]) == 0 and "gemini key" in asked[0]
    assert place.read_text() == KEY + "\n" and place.stat().st_mode & 0o777 == 0o600
    assert [path.name for path in place.parent.iterdir()] == ["gemini.key"]
    place.chmod(0o644)
    assert lab.main(["key", "gemini"]) == 0 and place.stat().st_mode & 0o777 == 0o600
    monkeypatch.setattr("getpass.getpass", lambda prompt: "")
    assert lab.main(["key", "gemini"]) == 2 and place.read_text() == KEY + "\n"  # nothing given, nothing lost
    assert KEY not in capsys.readouterr().out
    with pytest.raises(SystemExit):
        lab.main(["key"])  # whose key it is has to be said


def test_a_model_is_chosen_for_one_run(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]):
    monkeypatch.setenv("ARROKOTHI_MODEL", CLAUDE)
    monkeypatch.setenv("ARROKOTHI_DATABASE", "postgresql://nobody@127.0.0.1:9/none")  # none is needed
    played = []

    async def play() -> None:
        played.append(Lab().model)

    monkeypatch.setattr(lab, "_play", play)
    assert lab.main(["play", "--model", "Gemini-3.5-Flash-Lite"]) == 0 and played == [FLASH]
    with pytest.raises(SystemExit):
        lab.main(["play", "--model", "gemini-4-helium"])
    assert "gemini-helium" in capsys.readouterr().err  # the names that exist
    monkeypatch.setenv("ARROKOTHI_MODEL", "gemini-9")
    assert lab.main(["setup"]) == 2
    assert "the model gemini-9 is not on the price list" in capsys.readouterr().out


def test_a_command_without_an_answer_says_what_to_do(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    monkeypatch.setenv("ARROKOTHI_DATABASE", "postgresql://nobody@127.0.0.1:9/none")
    sooner = lambda dsn, decision, tries: until_answered(dsn, decision, tries / 6)  # noqa: E731
    monkeypatch.setattr(database, "until_answered", sooner)
    for command in (["list"], ["setup"], ["serve", "--port", "0", "--visitors-port", "0"], ["website", "list"]):
        assert lab.main(command) == 1
        said = capsys.readouterr()
        assert said.out == "" and "run exactly the same command again" in said.err and "Traceback" not in said.err


def test_the_address_of_a_database_can_have_options(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    """A rented database has an address such as postgresql://USER:PASSWORD@HOST/NAME?sslmode=require."""
    fresh, options = f"{dsn}_fresh", "?application_name=a/b"
    monkeypatch.setenv("ARROKOTHI_DATABASE", fresh + options)
    try:
        assert (lab.main(["setup"]), lab.main(["setup"])) == (0, 0)  # it makes the database, and then finds it
        monkeypatch.setenv("ARROKOTHI_DATABASE", fresh)
        capsys.readouterr()
        assert (lab.main(["list"]), capsys.readouterr().out) == (0, "[]\n")
    finally:
        asyncio.run(admin(f'drop database if exists "{fresh.rpartition("/")[2]}" with (force)'))


def test_a_command_says_when_nobody_has_set_up_the_database(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    """On a computer where nothing has run yet, with a database made by hand, and after an update of the program."""
    empty = f"{dsn}_empty"
    name = empty.rpartition("/")[2]
    monkeypatch.setenv("ARROKOTHI_DATABASE", empty)

    def asked_for_setup(*commands: list[str]) -> bool:
        assert [lab.main(command) for command in commands] == [2] * len(commands)
        said = capsys.readouterr()
        return said.out.count("Run `arrokothi setup` first") == len(commands) and said.err == ""

    commands = (["list"], ["inbox"], ["new", "key", "Hello"], ["work", "--until-idle"])
    try:
        assert asked_for_setup(*commands)
        asyncio.run(admin(f'create database "{name}"'))
        assert asked_for_setup(*commands)
        assert (lab.main(["setup"]), lab.main(["list"])) == (0, 0)
        capsys.readouterr()
        asyncio.run(until_answered(empty, lambda db: db.execute("alter table execution drop column preview"), 1))
        assert asked_for_setup(["list"], ["new", "key", "Hello"])
        assert (lab.main(["setup"]), lab.main(["list"])) == (0, 0)
    finally:
        asyncio.run(admin(f'drop database if exists "{name}" with (force)'))


def test_postgres_says_why_it_lets_nobody_in(
    dsn: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
):
    """As when a step of the guide was left out."""
    there = urlsplit(dsn)
    stranger = there._replace(netloc=f"nobody_here:x@{there.netloc.rpartition('@')[2]}").geturl()
    monkeypatch.setenv("ARROKOTHI_DATABASE", stranger)
    for command in (["list"], ["website", "list"]):
        assert lab.main(command) == 2
        said = capsys.readouterr()
        assert "Postgres does not allow it" in said.out and "nobody_here" in said.out and said.err == ""


def test_a_setting_for_one_provider_does_not_reach_the_other(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    monkeypatch.setenv("ARROKOTHI_MODEL", FLASH)
    monkeypatch.setenv("ARROKOTHI_MODEL_URL", "http://127.0.0.1:9")
    monkeypatch.setenv("ARROKOTHI_MODEL_KEY_FILE", str(tmp_path / "own"))
    it = Lab()
    gemini, claude = it.gateway("gemini"), it.gateway("claude")
    assert (gemini.url, gemini.key_file) == ("http://127.0.0.1:9", tmp_path / "own")
    assert claude.url == "https://api.anthropic.com"
    assert claude.key_file == Path(os.environ["HOME"]) / ".config/arrokothi/claude.key"


def test_choosing_another_provider_leaves_the_first_ones_key_behind(monkeypatch: pytest.MonkeyPatch):
    for before, model, kept in [(None, FLASH, True), (FLASH, "gemini-helium", True), (CLAUDE, FLASH, False)]:
        monkeypatch.setenv("ARROKOTHI_MODEL", before or "")
        monkeypatch.setenv("ARROKOTHI_MODEL_KEY_FILE", "/a/key")
        monkeypatch.setenv("ARROKOTHI_MODEL_URL", "http://127.0.0.1:9")
        lab.choose_model(model)
        it = Lab().gateway("gemini")
        assert (it.key_file == Path("/a/key")) == kept and (it.url == "http://127.0.0.1:9") == kept


@case
async def test_a_conversation_keeps_the_model_that_it_started_with(b: Bench):
    labs, providers = {}, {}
    for name, model in MODELS.items():
        with pytest.MonkeyPatch.context() as patch:
            patch.setenv("ARROKOTHI_MODEL", model)
            labs[name] = Lab()
        labs[name].dsn = b.dsn
        await labs[name].setup()
        use(name)
        providers[name] = Provider(answer(say(f"{name} here.")), answer(say(f"Still {name}.")))
    use("claude")
    made = {name: (await labs[name].new(b.db, name, "Hello"))["execution_id"] for name in labs}
    for name in labs:  # whichever model the worker was started with
        labs[name].gateways = {other: gateway(b, providers[other]) for other in labs}
        await labs[name].worker().run(until_idle=True)
        for one in made.values():
            await b.say(b.db, one, f"{name}-again", "Are you there?")
    for name, one in made.items():
        record = await b.record(one)
        assert said(record) == [f"{name} here.", f"Still {name}."] and record["model"]["name"] == MODELS[name]


@case
async def test_the_last_conversation_is_found_again(b: Bench):
    play = lab._Play.__new__(lab._Play)  # without its programs
    play.lab, play.execution = b, None
    assert await play.last(b.db) is None
    one, two, ended = [(await b.new(b.db, key, "Hello"))["execution_id"] for key in ("one", "two", "ended")]
    await b.cancel(b.db, ended, "enough")
    found = await play.last(b.db)
    assert found is not None and found["id"] == two
    await play.do(b.db, "/last", "")
    assert play.execution == two
    await play.do(b.db, "/last", "")
    assert play.execution == one


@case
async def test_a_database_of_an_earlier_version_goes_on(b: Bench) -> None:
    """Until 2026-12-25 each table numbered its own rows, so nothing told an action's place among the messages."""
    tables = ("action", "action_attempt", "event", "emission", "evidence", "history")
    for table in tables:
        await b.db.execute(f"alter table {table} alter column position drop default")
        await b.db.execute(f"alter table {table} alter column position add generated always as identity")
    await b.db.execute("drop sequence accepted")
    await b.db.execute("drop index emission_execution")  # it came on 2026-12-28
    execution, _, [first] = await b.propose()

    await b.setup()
    await b.setup()  # the next start changes nothing
    await b.say(b.db, execution, "second", "the number is wrong")
    second = b.email("email-2", subject="Corrected")
    _, answer = await b.answer(
        effects=[second], emissions=[{"key": "m", "kind": "message", "payload": "I corrected it"}]
    )
    record = await b.record(execution)
    [said] = [e["position"] for e in record["events"] if e["payload"] == {"text": "the number is wrong"}]
    [shown] = [e["position"] for e in record["emissions"]]
    places = {a["id"]: a["position"] for a in record["actions"]}
    assert places[first] < said < shown < places[answer["effects"]["email-2"]]
    before = [await b.db.fetchval(f"select coalesce(max(position), 0) from {table}") for table in tables]
    assert await b.db.fetchval("select nextval('accepted')") > max(before)
    assert await b.db.fetchval("select to_regclass('emission_execution')") is not None


def test_the_live_check_starts():
    """It runs by hand and with a real model, so no other test would notice that it is broken."""
    script = Path(__file__).parent / "live/check.py"
    done = subprocess.run([sys.executable, script, "--help"], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
