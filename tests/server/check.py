"""Follow the server part of deploy/README.md word for word, on a fresh Ubuntu in Docker.

    uv run python tests/server/check.py

It types the guide's own commands into a terminal, one block after the other. Then it uses the server as a visitor and
as the owner. This server has no address on the internet, so four things are not as in the guide: the program is the
last commit of this repository, the certificate is made here, the key is invented, and the agent follows its script.
"""

from __future__ import annotations

import json
import os
import pty
import re
import select
import subprocess
import tempfile
import textwrap
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

REPOSITORY = Path(__file__).parents[2]
SERVER, CHAT, SITE = "arrokothi-guide-check", "chat.example.com", "https://www.example.com"
STAYS_OPEN = ("nano ", "-u arrokothi -f", "ssh -N")
CERTIFICATE = """\
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=$CHAT -addext subjectAltName=DNS:$CHAT \\
  -keyout /etc/ssl/private/chat.pem -out /etc/ssl/chat.pem 2>/dev/null
sudo certbot install --nginx --cert-name chat --cert-path /etc/ssl/chat.pem --fullchain-path /etc/ssl/chat.pem \\
  --key-path /etc/ssl/private/chat.pem -d $CHAT --redirect -n
"""


def run(*command: str) -> str:
    done = subprocess.run(command, capture_output=True, text=True, timeout=300)
    assert done.returncode == 0, f"{' '.join(command)}\n{done.stdout}{done.stderr}"
    return done.stdout.strip()


def on_server(command: str) -> str:
    return run("docker", "exec", SERVER, "bash", "-c", command)


def port_of(port: int) -> str:
    return run("docker", "port", SERVER, str(port)).rpartition(":")[2]


def until(true: Callable[[], bool], what: str) -> None:
    for _ in range(60):
        if true():
            return
        time.sleep(0.5)
    raise AssertionError(f"not within half a minute: {what}")


def is_up(*names: str) -> bool:
    states = subprocess.run(
        ["docker", "exec", SERVER, "systemctl", "is-active", *names], capture_output=True, text=True
    )
    return states.stdout.split() == ["active"] * len(names)


def rent(folder: Path) -> None:
    """A fresh server. Its systemd needs SYS_ADMIN to shield services, as the root user of a real one has."""
    run("docker", "build", "-q", "-t", SERVER, str(Path(__file__).parent))
    subprocess.run(["docker", "rm", "-f", SERVER], capture_output=True)
    run(
        "docker", "run", "-d", "--name", SERVER, "--hostname", "server", "--cap-add", "SYS_ADMIN",
        "--cgroupns", "private", "--security-opt", "writable-cgroups=true", "--tmpfs", "/run", "--tmpfs", "/tmp:exec",
        "-p", "127.0.0.1::22", "-p", "127.0.0.1::443", SERVER,
    )  # fmt: skip
    until(lambda: is_up("dbus"), "the server starts")
    copy, key = str(folder / "copy"), str(folder / "key")
    run("git", "clone", "-q", "--bare", str(REPOSITORY), copy)
    run("git", "-C", copy, "branch", "-f", "planner/execution-layer", run("git", "rev-parse", "HEAD"))
    run("ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", key)
    run("docker", "cp", "-q", copy, f"{SERVER}:/copy")
    run("docker", "cp", "-q", f"{key}.pub", f"{SERVER}:/key.pub")
    on_server(
        "git config --system --add safe.directory /copy; chown -R root:root /copy;"
        "git config --system url./copy.insteadOf https://github.com/ArrokothI/arrokothi;"
        "cd /home/ubuntu; install -d -m 700 -o ubuntu .ssh; install -m 600 -o ubuntu /key.pub .ssh/authorized_keys"
    )


class Terminal:
    """What a person pastes into a terminal on the server, and what they read there."""

    READY = "\x1b[?2004h"  # the shell prints this when it waits for the next command

    def __init__(self) -> None:
        child, self.screen = pty.fork()
        if child == 0:
            os.execlp("docker", "docker", "exec", "-it", "-u", "ubuntu", "-w", "/home/ubuntu", SERVER, "bash", "-l")
        self.read(self.READY)
        self.watch()

    def watch(self) -> None:
        self.paste("trap 'echo ::fail''ed' ERR")  # in two halves, so that only what it prints is found below

    def paste(self, block: str, answer: str = "") -> str:
        os.write(self.screen, f"\x1b[200~{block.strip()}\x1b[201~\r".encode())
        if answer:
            self.read("not shown")
            os.write(self.screen, f"{answer}\r".encode())
        return self.read(self.READY)

    def read(self, end: str) -> str:
        said, late = "", time.monotonic() + 240
        while end not in said:
            assert time.monotonic() < late, f"no end after four minutes:\n{said}"
            if select.select([self.screen], [], [], 1)[0]:
                said += os.read(self.screen, 65536).decode(errors="replace")
        said = re.sub(
            r"\x1b(\[[0-9;?]*[A-Za-z]|\][^\x07\x1b]*(\x07|\x1b\\\\))", "", said
        )  # colors, and the window's title
        assert "::failed" not in said, said
        return said


def follow() -> str:
    """Type every command of the guide's server part. The website's key comes back."""
    guide = (REPOSITORY / "deploy/README.md").read_text("utf-8")
    part = guide[guide.index("\n## On a server\n") : guide.index("\n## When something")]
    terminal, key = Terminal(), ""
    for block in re.findall(r"^```bash\n(.*?)^```$", part, re.M | re.S):
        if any(word in block for word in STAYS_OPEN):
            print("  (not typed)", block.splitlines()[0])
            continue
        print("  $", textwrap.shorten(block, 110))
        block = CERTIFICATE if "certbot --nginx" in block else re.sub(r"^ARROKOTHI_MODEL=.*\n", "", block, flags=re.M)
        said = terminal.paste(block.replace("KEY", key), answer="an-invented-key" if "arrokothi key" in block else "")
        if block == "sudo -iu arrokothi\n":
            terminal.watch()
        if "website add" in block:
            [key] = re.findall(r'data-key="([\w-]+)"', said)
        if "systemctl status" in block:
            assert "active (running)" in said, said
        if "grep '/#'" in block:
            assert re.search(r"http://127\.0\.0\.1:8000/#[\w-]{43}\r", said), said
        if "ss -Htln" in block:
            listening = re.findall(r"^(\S+):(\d+)\r$", said, re.M)
            assert {port for at, port in listening if not at.startswith(("127.", "[::1]"))} == {"22", "80", "443"}, said
    return key


def visit(folder: Path, key: str) -> None:
    """A visitor leaves a lead over https, and says yes to the email. The owner finds it over ssh."""
    (folder / "chat.pem").write_text(on_server("cat /etc/ssl/chat.pem"))
    address = f"{CHAT}:{port_of(443)}"
    curl = ("curl", "-sS", "--cacert", str(folder / "chat.pem"), "--resolve", f"{address}:127.0.0.1")
    headers = {"Content-Type": "application/json", "Website-Key": key, "Website": SITE, "Sec-Fetch-Site": "same-origin"}

    def ask(function: str, **request: Any) -> dict[str, Any]:
        sent = [part for name, value in headers.items() for part in ("-H", f"{name}: {value}")]
        return json.loads(run(*curl, *sent, "-d", json.dumps(request), f"https://{address}/v1/{function}"))

    assert "createElement" in run(*curl, f"https://{address}/widget.js")
    assert ask("execution.list")["code"] == "not_found"  # nothing of the owner's is there
    made = ask("execution.create", request_key="k" * 32, text="I am Zoe, call me on 555-0100")
    headers["Authorization"] = f"Bearer {made['visitor_token']}"

    def email(state: str) -> dict[str, Any] | None:
        seen = ask("execution.inspect", execution_id=made["execution_id"])["actions"]
        return seen[-1] if seen and seen[-1]["state"] == state else None

    until(lambda: email("waits") is not None, "the email waits for the visitor's yes")
    asked = email("waits")["asked"]  # type: ignore[index]
    yes = {"action_id": asked["request"]["action_id"], "request_hash": asked["request_hash"], "approve": True}
    ask("approval.decide", request_key="y", execution_id=made["execution_id"], **yes)
    until(lambda: email("done") is not None, "the email goes out")

    tunnel = subprocess.Popen(
        ["ssh", "-N", "-L", "18000:127.0.0.1:8000", "-i", str(folder / "key"), "-p", port_of(22), "ubuntu@127.0.0.1",
         "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "LogLevel=ERROR"]
    )  # fmt: skip
    try:
        private = on_server("cat /srv/arrokothi/.config/arrokothi/sign-in.key")
        owner = ("curl", "-sS", "--retry", "20", "--retry-connrefused", "--retry-delay", "1")
        sent = run(*owner, "-H", f"Authorization: Bearer {private}", "http://127.0.0.1:18000/lab/emails")
        assert [email["subject"] for email in json.loads(sent)["emails"]] == ["New lead: 555-0100"], sent
    finally:
        tunnel.kill()


def main() -> None:
    with tempfile.TemporaryDirectory() as place:
        folder = Path(place)
        print("Renting a server", flush=True)
        rent(folder)
        print("Following the guide", flush=True)
        key = follow()
        print("Visiting the chat, and the owner's page", flush=True)
        visit(folder, key)
    print("Starting the server again", flush=True)
    run("docker", "restart", "-t", "20", SERVER)
    until(lambda: is_up("postgresql", "arrokothi", "nginx"), "everything starts by itself")
    print(f"Everything works. This removes the server: docker rm -f {SERVER}")


if __name__ == "__main__":
    main()
