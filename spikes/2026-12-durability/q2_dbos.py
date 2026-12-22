"""Question 2, beyond the kills: what DBOS does with changed requests, cancelling,
timers, upgrades, many waiting workflows, and a transaction of our own.

    python q2_dbos.py        # each check runs in its own process and database
"""
from __future__ import annotations

import asyncio, json, os, resource, signal, subprocess, sys, threading, time

ADMIN = os.environ.get("SPIKE_ADMIN", "postgresql://postgres:spike@127.0.0.1:54329/")
CHECKS = ["changed_request", "cancel_waiting", "timer", "upgrade", "many_waiting", "one_transaction"]


def start(dsn: str, version: str = "1"):
    from dbos import DBOS, DBOSClient

    @DBOS.step()
    def note(text): print(f"step {text}", flush=True); return text

    @DBOS.workflow(name="wait_for_yes")
    def wait_for_yes(text):
        note(text)
        yes = DBOS.recv("approval", timeout_seconds=3600)
        return note(f"after {yes}")

    @DBOS.workflow(name="short_wait")
    def short_wait():
        DBOS.set_event("started", time.time())
        got = DBOS.recv("never", timeout_seconds=3)
        return [got, time.time()]

    DBOS(config={"name": "spike", "system_database_url": dsn, "application_version": version, "executor_id": "local",
                 "log_level": "CRITICAL", "enable_otlp": False})
    DBOS.launch()
    DBOS.register_queue("q", polling_interval_sec=0.05)
    return DBOSClient(system_database_url=dsn)


def until(f, seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        if f(): return True
        time.sleep(0.05)
    return False


def begun(c, *ids):
    """Fail loudly if a workflow this check relies on never ran its first step."""
    if not until(lambda: all(c.list_workflow_steps(i) for i in ids)):
        raise SystemExit(f"workflow never started: {ids}")


def again(dsn, name, arg, kill_after=None) -> str:
    p = subprocess.Popen([sys.executable, __file__, name, dsn, arg], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    if kill_after:
        for line in p.stdout:
            if line.startswith("ready"): break
        time.sleep(kill_after); p.kill(); p.wait(); return ""
    return p.communicate(timeout=50)[0].strip()


def changed_request(dsn, arg=None):
    c = start(dsn)
    o = {"workflow_name": "wait_for_yes", "queue_name": "q", "workflow_id": "lead-1"}
    c.enqueue(o, "call 555-0100"); begun(c, "lead-1")
    try:
        c.enqueue(o, "call 555-0199"); told = "accepted without any error"
    except Exception as e:
        told = f"refused: {type(e).__name__}"
    kept = c.list_workflows(workflow_ids=["lead-1"])[0].input
    print(f"RESULT the same ID with different content is {told}; the stored input stays {kept['args']}")


def cancel_waiting(dsn, arg=None):
    c = start(dsn)
    c.enqueue({"workflow_name": "wait_for_yes", "queue_name": "q", "workflow_id": "w"}, "x"); begun(c, "w"); time.sleep(0.3)
    c.cancel_workflow("w"); c.send("w", "yes", "approval"); time.sleep(1.5)
    w = c.list_workflows(workflow_ids=["w"])[0]
    print(f"RESULT cancelled while waiting, then approved: status {w.status}, steps run {len(c.list_workflow_steps('w'))}")


def timer(dsn, arg=None):
    if arg is None:
        begin = time.time()
        again(dsn, "timer", "first", kill_after=0.5)
        time.sleep(max(0, 4 - (time.time() - begin)))
        print(again(dsn, "timer", "second"))
        return
    c = start(dsn)
    if arg == "first":
        c.enqueue({"workflow_name": "short_wait", "queue_name": "q", "workflow_id": "t"})
        c.get_event("t", "started", timeout_seconds=5); print("ready", flush=True); time.sleep(30)
    t0 = time.time()
    until(lambda: c.list_workflows(workflow_ids=["t"])[0].status == "SUCCESS")
    print(f"RESULT a 3 s wait, killed, restarted after its end: {c.list_workflows(workflow_ids=['t'])[0].status} {time.time() - t0:.1f} s after the restart")


def upgrade(dsn, arg=None):
    if arg is None:
        again(dsn, "upgrade", "1", kill_after=0.7)
        print(again(dsn, "upgrade", "2")); print(again(dsn, "upgrade", "1b"))
        return
    c = start(dsn, version=arg[0])
    if arg == "1":
        c.enqueue({"workflow_name": "wait_for_yes", "queue_name": "q", "workflow_id": "u"}, "x"); begun(c, "u"); print("ready", flush=True); time.sleep(30)
    c.send("u", "yes", "approval", idempotency_key="k")
    done = until(lambda: c.list_workflows(workflow_ids=["u"])[0].status == "SUCCESS", 4)
    print(f"RESULT started under version 1, process now runs version {arg[0]}: {'finished' if done else 'not picked up'} ({c.list_workflows(workflow_ids=['u'])[0].status})")


def many_waiting(dsn, arg=None):
    c = start(dsn)
    n0, r0 = threading.active_count(), resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    for i in range(300):
        c.enqueue({"workflow_name": "wait_for_yes", "queue_name": "q", "workflow_id": f"m{i}"}, "x")
    until(lambda: len(c.list_workflows(status="PENDING", limit=1000)) == 300, 25); time.sleep(2)
    begun(c, "m0", "m150", "m299")
    pending = len(c.list_workflows(status="PENDING", limit=1000))
    print(f"RESULT 300 workflows waiting: {pending} running in memory, {threading.active_count() - n0} more threads, "
          f"{(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss - r0) / 2**20:.0f} MB more memory")


def one_transaction(dsn, arg=None):
    c = start(dsn)

    async def run():
        import asyncpg
        db = await asyncpg.connect(dsn)
        await db.execute("create table outcome (id text primary key, conversation text)")
        sql = "select dbos.enqueue_workflow(workflow_name => 'wait_for_yes', queue_name => 'q', workflow_id => $1, positional_args => array[to_json('x'::text)])"
        for name, fail in (("rolled-back", True), ("committed", False)):
            try:
                async with db.transaction():
                    await db.execute("insert into outcome values ($1, 'the conversation')", name)
                    await db.fetchval(sql, name)
                    if fail: raise RuntimeError
            except RuntimeError: pass
        await asyncio.to_thread(begun, c, "committed")
        ours = [r["id"] for r in await db.fetch("select id from outcome")]
        tables = await db.fetchval("select count(*) from information_schema.tables where table_schema='dbos'")
        theirs = [w.workflow_id for w in c.list_workflows()]
        print(f"RESULT our row and a DBOS dispatch in one asyncpg transaction: ours {ours}, DBOS {theirs}")
        print(f"RESULT DBOS keeps {tables} tables of its own")
    asyncio.run(run())


def main():
    import psycopg
    def psql(q):
        with psycopg.connect(ADMIN + "postgres", autocommit=True) as db: db.execute(q)
    psql("drop database if exists q2_template with (force)"); psql("create database q2_template")
    subprocess.run([sys.executable, __file__, "setup", ADMIN + "q2_template"], check=True, stdout=subprocess.DEVNULL)
    for n in CHECKS:
        psql(f"drop database if exists q2_{n} with (force)"); psql(f"create database q2_{n} template q2_template")
    ps = [(n, subprocess.Popen([sys.executable, __file__, n, ADMIN + f"q2_{n}"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)) for n in CHECKS]
    for n, p in ps:
        text = p.communicate(timeout=100)[0]
        lines = [l[7:] for l in text.splitlines() if l.startswith("RESULT ")]
        print(f"{n}:"); print("   " + "\n   ".join(lines or text.splitlines()[-4:]))
        psql(f"drop database q2_{n} with (force)")
    psql("drop database q2_template with (force)")


if __name__ == "__main__":
    if len(sys.argv) == 1: main()
    else:
        if sys.argv[1] == "setup": start(sys.argv[2])
        else: globals()[sys.argv[1]](*sys.argv[2:])
        sys.stdout.flush(); os._exit(0)
