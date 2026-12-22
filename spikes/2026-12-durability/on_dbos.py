"""The same path on DBOS: one Execution is one DBOS workflow.

The same commands as plain.py. SPIKE_GUARD=0 sends the email in an ordinary DBOS
step. SPIKE_GUARD=1 first records an action attempt of our own.
"""
from __future__ import annotations

import json, os, sys, time
import psycopg
from dbos import DBOS, DBOSClient, DBOSConfig
from shared import CAN_LOOK_UP, DSN, HONORS_KEYS, LEAD, crash, digest, look_up, run_agent, send_email

GUARD = os.environ.get("SPIKE_GUARD", "1") == "1"
WAIT = 30 * 24 * 3600


@DBOS.step()
def think(history, prompt, results):
    out = run_agent(history, prompt, results)
    crash("model.after_reply")
    return out


@DBOS.step()
def send(payload, key):
    if GUARD:
        with psycopg.connect(DSN) as db:       # our record of the attempt, committed before the send
            first = db.execute("insert into attempt (effect, payload) values (%s,%s) on conflict do nothing returning effect",
                               (key, json.dumps(payload))).fetchone()
        crash("admit.after_commit")
        if first is None and not HONORS_KEYS:  # DBOS is running this step again: it may have sent already
            return look_up(key) if CAN_LOOK_UP else ("unknown", None)
    else:
        crash("admit.after_commit")
    out = send_email(payload, key)
    crash("send.after_reply")
    return out


@DBOS.step()
def find_out(payload, key):
    if HONORS_KEYS:
        return send_email(payload, key)
    return look_up(key) if CAN_LOOK_UP else ("unknown", None)


@DBOS.workflow()
def lead(message):
    crash("dispatch.after_commit")
    first = think(None, message, None)
    crash("outcome.after_commit")
    effect = first["effects"][0]
    shown = digest(effect["args"])
    DBOS.set_event("effect", {"digest": shown, "args": effect["args"], "history": first["history"]})
    DBOS.set_event("stage", "waiting for approval")
    while (yes := DBOS.recv("approval", timeout_seconds=WAIT)) is None or yes["digest"] != shown:
        pass
    DBOS.set_event("stage", "approved")
    key = f"{DBOS.workflow_id}/{effect['tool_call_id']}"
    certainty, message_id = send(effect["args"], key)
    crash("settle.after_commit")
    while certainty != "sent":
        DBOS.set_event("stage", "unknown")
        DBOS.sleep(0.5)
        certainty, message_id = find_out(effect["args"], key)
    second = think(first["history"], None, {effect["tool_call_id"]: {"message_id": message_id}})
    crash("outcome.after_commit")
    DBOS.set_event("history", second["history"])
    return second["text"]


def client() -> DBOSClient:
    return DBOSClient(system_database_url=DSN)


def launch() -> None:
    config: DBOSConfig = {"name": "spike", "system_database_url": DSN, "application_version": "1", "executor_id": "local",
                          "log_level": "ERROR", "enable_otlp": False}
    DBOS(config=config)
    DBOS.launch()
    DBOS.register_queue("leads", polling_interval_sec=0.05)


def state(c: DBOSClient) -> dict:
    flows = [w for w in c.list_workflows(name="lead")]
    if not flows:
        return {"executions": 0, "status": None, "stage": None}
    w = flows[0]
    return {"executions": len(flows), "status": w.status, "id": w.workflow_id, "output": w.output,
            "stage": c.get_event(w.workflow_id, "stage", timeout_seconds=0)}


def main() -> None:
    command, *args = sys.argv[1:]
    if command == "setup":
        launch()
        with psycopg.connect(DSN) as db:
            db.execute("create table attempt (effect text primary key, payload text not null, admitted_at timestamptz default now())")
    elif command == "create":
        c = client()
        h = c.enqueue({"workflow_name": "lead", "queue_name": "leads", "workflow_id": args[0]}, args[1] if len(args) > 1 else LEAD)
        crash("create.after_commit")
        print(h.get_workflow_id())
    elif command == "approve":
        c = client()
        w = state(c)
        shown = c.get_event(w["id"], "effect", timeout_seconds=0)
        c.send(w["id"], {"digest": shown["digest"]}, topic="approval", idempotency_key="approve-1")
        crash("approve.after_commit")
        print("approved")
    elif command == "work":
        before = state(client())
        launch()
        c, start, unknown_since = client(), time.time(), None
        while time.time() - start < 12:
            s = state(c)
            if s["status"] in ("SUCCESS", "ERROR", "CANCELLED"):
                break
            if s["stage"] == "waiting for approval" and before["stage"] != "waiting for approval":
                break
            if s["stage"] == "unknown":
                unknown_since = unknown_since or time.time()
                if time.time() - unknown_since > 1.2:
                    break
            time.sleep(0.05)
    elif command == "show":
        c = client()
        s = state(c)
        effect = c.get_event(s["id"], "effect", timeout_seconds=0) or {}
        with psycopg.connect(DSN) as db:
            attempts = db.execute("select count(*) from attempt").fetchone()[0]
        done = s["status"] == "SUCCESS"
        print(json.dumps({
            "executions": s["executions"], "state": "COMPLETED" if done else "WAITING", "status": s["status"], "result": s["output"],
            "attempts": attempts, "certainty": "sent" if done else "unknown" if s["stage"] == "unknown" else None,
            "approval": s["stage"], "approved": effect.get("args"),
            "progress": c.get_event(s["id"], "history", timeout_seconds=0) if done else effect.get("history")}))
    sys.stdout.flush()
    os._exit(0)          # a waiting workflow holds a thread, so the process would not end by itself


if __name__ == "__main__":
    main()
