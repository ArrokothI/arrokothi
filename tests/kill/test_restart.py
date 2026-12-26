"""Only restart the throwaway container created here, identified by Docker's full ID."""

import socket
import subprocess
import sys
import time
from contextlib import contextmanager

import pytest

from .harness import NEW, HoldReply, decision, service
from .launcher import WORK, run, start
from .oracle import check_record


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True, timeout=45).strip()


def ready(container):
    limit = time.monotonic() + 30
    while True:
        try:
            docker("exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres")
            return
        except subprocess.CalledProcessError:
            if time.monotonic() > limit:
                raise
            time.sleep(0.15)


@contextmanager
def postgres():
    # Docker can assign a different host port on restart if we leave it unspecified.
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    container = docker(
        "run", "--pull=never", "-d", "-p", f"127.0.0.1:{port}:5432", "-e", "POSTGRES_PASSWORD=dev", "postgres:17-alpine"
    )
    try:
        ready(container)
        address = docker("port", container, "5432/tcp")
        yield container, f"postgresql://postgres:dev@{address}/s1_restart"
    finally:
        docker("rm", "--force", "--volumes", container)


def docker_runs():
    return subprocess.run("docker info", shell=True, capture_output=True).returncode == 0


@pytest.mark.skipif(
    sys.platform == "darwin" and not docker_runs(), reason="test_database_worker.py does it with our own Postgres"
)
def test_postgres_restart():
    with postgres() as (container, dsn), service(dsn, provider=HoldReply()) as (env, fake):
        env["ARROKOTHI_EMAIL_TIMEOUT"] = "30"
        _, created, _, (approval,) = run(env, ("setup",), NEW, WORK, ("inbox",))
        show = ("show", created["execution_id"])
        run(env, decision(approval))
        with start(env, WORK) as worker:
            try:
                assert fake.committed.wait(5)
                (before,) = run(env, show)
                (attempt,) = before["actions"][0]["attempts"]
                assert len(fake.ledger()) == 1 and not before["actions"][0]["evidence"]
                docker("restart", "--time", "0", container)
                ready(container)
            finally:
                fake.release.set()
            assert worker.receive(30) == [{"idle": True}]

        _, record = run(env, WORK, show)
        assert len(check_record(record, fake, approval)) == 1
        assert fake.calls == ["normal"]
        (action,) = record["actions"]
        assert [t["id"] for t in action["attempts"]] == [attempt["id"]]
        assert action["certainty"] == "success" and record["state"] == "COMPLETED"
