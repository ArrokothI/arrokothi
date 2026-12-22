"""Kill each version at every step, restart it, and check what the outside world saw.

    python run_crashes.py plain
    python run_crashes.py dbos-step       the email is an ordinary DBOS step
    python run_crashes.py dbos-guarded    with our own record of the attempt

Each case has its own database and its own email service. Each command is its own
process, killed with SIGKILL. The libraries are imported once and the commands are
forked from there, because importing them took most of the time.
"""
from __future__ import annotations

import importlib, json, multiprocessing, os, signal, socket, subprocess, sys, tempfile, time, traceback, urllib.request
from pathlib import Path

HERE = Path(__file__).parent
os.environ.update(PYDANTIC_AI_NO_BANNER="1", PYDANTIC_AI_NO_VERSION_CHECK="1", no_proxy="*")
ADMIN = os.environ.get("SPIKE_ADMIN", "postgresql://postgres:spike@127.0.0.1:54329/")
PROVIDERS = {"honors keys": ("honor", True, True), "can be asked": ("ignore", False, True), "says nothing": ("ignore", False, False)}
KILLS = {   # which command to kill, and where
    "create": ["create.before_commit", "create.after_commit"],
    "first work": ["dispatch.after_commit", "model.after_reply", "outcome.in_transaction", "outcome.after_commit"],
    "approve": ["approve.after_commit"],
    "second work": ["admit.before_commit", "admit.after_commit", "send.in_flight", "send.after_reply", "settle.after_commit",
                    "dispatch.after_commit", "model.after_reply", "outcome.in_transaction", "outcome.after_commit"]}
FAULTS = {"reply dropped": {"mode": "commit_then_drop", "count": 1}, "reply after 3 s": {"mode": "commit_then_delay", "delay": 3, "count": 1},
          "sent 2 s late": {"mode": "delay_then_commit", "delay": 2, "count": 1}, "error 500": {"mode": "fail_500", "count": 1}}
OVERLAP = "three workers at once"
FAULTS[OVERLAP] = {"mode": "commit_then_delay", "delay": 0.8}      # slow, but within the 1 s the adapter waits
VERSIONS = {"plain": ("plain.py", {}), "dbos-step": ("on_dbos.py", {"SPIKE_GUARD": "0"}), "dbos-guarded": ("on_dbos.py", {"SPIKE_GUARD": "1"})}
ONLY_PLAIN = {"create.before_commit", "outcome.in_transaction", "admit.before_commit"}   # DBOS has no such point of ours


def psql(sql: str) -> None:
    import psycopg
    with psycopg.connect(ADMIN + "postgres", autocommit=True) as db:
        db.execute(sql)


def http(url: str, body=None):
    req = urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.loads(r.read())


class Case:
    def __init__(self, version, provider, step=None, point=None, fault=None):
        self.version, self.provider, self.step, self.point, self.fault = version, provider, step, point, fault
        self.problems: list[str] = []

    def command(self, *args, crash=None) -> str:
        return self.finish(*self.begin(*args, crash=crash))

    def begin(self, *args, crash=None):
        out = tempfile.TemporaryFile("w+")
        pid = os.fork()
        if pid == 0:
            code = 1
            try:
                os.dup2(out.fileno(), 1); os.dup2(out.fileno(), 2)
                os.environ.update(self.env)
                if crash: os.environ["CRASH_AT"] = crash
                sys.argv = [VERSIONS[self.version][0], *args]
                module = importlib.import_module(VERSIONS[self.version][0][:-3])     # reads its settings now
                if self.version == "plain":
                    import asyncio; asyncio.run(module.main())
                else:
                    module.main()
                code = 0
            except BaseException:
                traceback.print_exc()
            finally:
                sys.stdout.flush(); os._exit(code)
        return args, pid, out

    def finish(self, args, pid, out) -> str:
        deadline = time.time() + 40
        while (done := os.waitpid(pid, os.WNOHANG))[0] == 0:
            if time.time() > deadline:
                os.kill(pid, signal.SIGKILL); self.problems.append(f"{args[0]} did not end")
            time.sleep(0.005)
        code = os.waitstatus_to_exitcode(done[1])
        out.seek(0); text = out.read().strip()
        self.killed = code == -signal.SIGKILL
        if code not in (0, -signal.SIGKILL):
            self.problems.append(f"{args[0]} failed: {text.splitlines()[-1][:200] if text else code}")
        return text

    def step_with_kill(self, name, *args) -> str:
        """Run a command. If this case kills it, run it again, as a client or a restart would."""
        r = self.command(*args, crash=self.point if self.step == name else None)
        if self.step == name:
            if not self.killed:
                self.problems.append("the kill point was never reached")
            r = self.command(*args)
        return r

    def run(self) -> dict:
        name = f"c{abs(hash((self.version, self.provider, self.step, self.point, self.fault))):x}"
        psql(f"create database {name} template template_{self.version.replace("-", "_")}")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        log = tempfile.NamedTemporaryFile(delete=False).name
        mode, honors, lookup = PROVIDERS[self.provider]
        self.env = {**os.environ, "SPIKE_DSN": ADMIN + name, "SPIKE_EMAIL": f"http://127.0.0.1:{port}", "SPIKE_LOG": log,
                    "no_proxy": "*",
                    "SPIKE_HONORS_KEYS": str(int(honors)), "SPIKE_CAN_LOOK_UP": str(int(lookup)), **VERSIONS[self.version][1]}
        email = subprocess.Popen([sys.executable, str(HERE / "fake_email/fake_email.py"), "--port", str(port), "--db", ":memory:", "--quiet"],
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            url = f"http://127.0.0.1:{port}"
            for _ in range(200):
                try: http(url + "/ledger"); break
                except OSError: time.sleep(0.02)
            http(url + "/control", {"idempotency": mode, "sends_unavailable": not lookup})
            ids = {self.step_with_kill("create", "create", "lead-1"), self.command("create", "lead-1")}
            self.step_with_kill("first work", "work")
            if http(url + "/ledger")["sends"]:
                self.problems.append("sent before approval")
            self.step_with_kill("approve", "approve")
            if self.fault:
                http(url + "/control", FAULTS[self.fault])
            if self.fault == OVERLAP:                    # a deploy: new processes start while the old one works
                workers = []
                for _ in range(3):
                    workers.append(self.begin("work")); time.sleep(0.4)
                for w in workers: self.finish(*w)
            else:
                self.step_with_kill("second work", "work")
            if self.fault or self.step == "second work":
                time.sleep(2 if self.fault == "sent 2 s late" else 0)
                self.command("work")                      # a later start finds out what it can
            shown = json.loads(self.command("show").splitlines()[-1])
            return self.check(ids, shown, http(url + "/ledger")["sends"], log)
        except Exception as e:
            self.problems.append(f"{type(e).__name__}: {e}")
            return self.result({}, [], 0)
        finally:
            email.kill(); email.wait()
            psql(f"drop database {name} with (force)")
            calls = Path(log); calls.unlink(missing_ok=True)

    def check(self, ids, shown, sends, log) -> dict:
        p = self.problems
        if len(ids) != 1 or shown["executions"] != 1: p.append(f"{shown['executions']} executions, ids {ids}")
        if len(sends) > 1: p.append(f"EMAIL SENT {len(sends)} TIMES")
        for s in sends:
            if {k: s[k] for k in ("to", "subject", "body")} != shown["approved"]: p.append("sent something else than was approved")
        if shown["state"] == "COMPLETED":
            if len(sends) != 1: p.append("completed without exactly one email")
            elif sends[0]["message_id"] not in shown["result"]: p.append("the result names another email")
            history = json.loads(shown["progress"])
            parts = [x["part_kind"] for m in history for x in m["parts"]]
            if parts != ["user-prompt", "tool-call", "tool-return", "text"]: p.append(f"conversation is {parts}")
        elif shown["certainty"] != "unknown":
            p.append(f"stuck: {shown['state']}, {shown['approval']}, {shown['certainty']}")
        return self.result(shown, sends, len(Path(log).read_text().splitlines()))

    def result(self, shown, sends, calls) -> dict:
        return {"version": self.version, "provider": self.provider, "step": self.step or "no kill", "point": self.point or self.fault or "-",
                "end": shown.get("state") if shown.get("state") == "COMPLETED" else shown.get("certainty"),
                "emails": len(sends), "model calls": calls, "problems": self.problems}


def main() -> None:
    version = sys.argv[1]
    kind = version.split("-")[0]
    template = f"template_{version.replace("-", "_")}"
    script, extra = VERSIONS[version]
    psql(f"drop database if exists {template} with (force)"); psql(f"create database {template}")
    subprocess.run([sys.executable, str(HERE / script), "setup"], stdout=subprocess.DEVNULL, env={**os.environ, "SPIKE_DSN": ADMIN + template, **extra}, check=True)
    points = [(s, p) for s, ps in KILLS.items() for p in ps if kind == "plain" or p not in ONLY_PLAIN]
    only = os.environ.get("SPIKE_ONLY")
    cases = [Case(version, pr) for pr in PROVIDERS] + [Case(version, pr, s, p) for pr in PROVIDERS for s, p in points] + \
            [Case(version, pr, fault=f) for pr in PROVIDERS for f in FAULTS]
    cases = [c for c in cases if not only or only in (c.point, c.fault)]
    start = time.time()
    import asyncpg, psycopg, dbos, pydantic_ai.models.function  # noqa: F401  before the forks
    with multiprocessing.get_context("fork").Pool(int(os.environ.get("SPIKE_JOBS", "6"))) as pool:
        results = pool.map(Case.run, cases, chunksize=1)
    psql(f"drop database {template} with (force)")
    for r in results:
        print(f"{r['provider']:13} {r['step']:12} {r['point']:24} end={r['end'] or '-':10} emails={r['emails']} model calls={r['model calls']}  "
              + ("; ".join(r["problems"]) or "ok"))
    bad = [r for r in results if r["problems"]]
    (HERE / "results").mkdir(exist_ok=True)
    (HERE / "results" / f"{version}.json").write_text(json.dumps(results, indent=1))
    print(f"\n{version}: {len(results)} cases, {len(bad)} with a problem, {time.time() - start:.0f} s")


if __name__ == "__main__":
    main()
