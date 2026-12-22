"""The lead-email path on plain Postgres: our own tables and our own small loop.

    python plain.py create KEY      ask for one Execution, retry-safe
    python plain.py approve         approve the waiting email, exactly as shown
    python plain.py work            run until nothing more can be done
    python plain.py show            print the record as JSON

Only one worker runs at a time, as in version 1: a database lock that ends with its
process. So anything left open at start belongs to a process that is dead, or has
lost its connection. What such a process still answers is refused by its old token.
"""
from __future__ import annotations

import asyncio, json, sys, uuid
import asyncpg
from shared import CAN_LOOK_UP, DSN, HONORS_KEYS, LEAD, canonical, crash, digest, look_up, run_agent, send_email

MAX_RERUNS = 3
SCHEMA = """
create table execution (
  id uuid primary key, caller text not null, request_key text not null, fingerprint text not null,
  definition text not null, state text not null, progress text, revision int not null default 0,
  waiting_for uuid, result text, reason text, unique (caller, request_key));
create table event (
  id bigserial primary key, execution uuid not null references execution, kind text not null,
  payload text not null, handled_by uuid);
create table activation (
  id uuid primary key, execution uuid not null references execution, base_revision int not null,
  token uuid not null, reruns int not null default 0, accepted boolean not null default false);
create unique index one_open_activation on activation (execution) where not accepted;
create table effect (
  id uuid primary key, execution uuid not null references execution, tool_call_id text not null,
  operation text not null, args text not null, digest text not null, disposition text not null);
create table attempt (
  id uuid primary key, effect uuid not null references effect, payload text not null, policy text not null,
  certainty text not null, message_id text, admitted_at timestamptz not null default now());
"""


class Conflict(Exception): ...


# ---------------------------------------------------------- Kernel decisions

async def create(db, caller: str, key: str, definition: str, content: dict) -> str:
    fingerprint = digest({"definition": definition, "content": content})
    async with db.transaction():
        new = uuid.uuid4()
        row = await db.fetchrow(
            "insert into execution (id, caller, request_key, fingerprint, definition, state) values ($1,$2,$3,$4,$5,'READY') "
            "on conflict (caller, request_key) do nothing returning id", new, caller, key, fingerprint, definition)
        if row is None:
            old = await db.fetchrow("select id, fingerprint from execution where caller=$1 and request_key=$2", caller, key)
            if old["fingerprint"] != fingerprint:
                raise Conflict("same request key, different content")
            return str(old["id"])
        await db.execute("insert into event (execution, kind, payload) values ($1,'input',$2)", new, canonical(content))
        crash("create.before_commit")
    crash("create.after_commit")
    return str(new)


async def dispatch(db):
    """Open an Activation for one READY Execution, or run a dead process's open one again."""
    async with db.transaction():
        row = await db.fetchrow("select * from execution where state in ('READY','RUNNING') order by id limit 1 for update skip locked")
        if row is None:
            return None
        token = uuid.uuid4()
        if row["state"] == "RUNNING":
            act = await db.fetchrow("update activation set token=$2, reruns=reruns+1 where execution=$1 and not accepted returning *", row["id"], token)
            if act["reruns"] > MAX_RERUNS:
                await db.execute("update execution set state='HELD', reason='re-run limit reached' where id=$1", row["id"])
                return "held"
        else:
            act = await db.fetchrow("insert into activation (id, execution, base_revision, token) values ($1,$2,$3,$4) returning *",
                                    uuid.uuid4(), row["id"], row["revision"], token)
            await db.execute("update execution set state='RUNNING' where id=$1", row["id"])
        events = await db.fetch("select * from event where execution=$1 and handled_by is null order by id", row["id"])
    crash("dispatch.after_commit")
    return {"execution": row["id"], "activation": act["id"], "token": token, "progress": row["progress"],
            "base": act["base_revision"], "events": [dict(e) for e in events]}


async def accept_outcome(db, act: dict, outcome: dict) -> bool:
    """One decision: progress, handled input, Effects and the next state, or nothing."""
    async with db.transaction():
        ex = await db.fetchrow("select * from execution where id=$1 for update", act["execution"])
        ok = await db.fetchval("select token=$2 and not accepted from activation where id=$1", act["activation"], act["token"])
        if not ok or ex["revision"] != act["base"]:
            return False
        await db.execute("update activation set accepted=true where id=$1", act["activation"])
        await db.execute("update event set handled_by=$1 where id=any($2::bigint[])", act["activation"], [e["id"] for e in act["events"]])
        crash("outcome.in_transaction")
        waiting = None
        for e in outcome["effects"]:
            waiting = uuid.uuid4()
            await db.execute("insert into effect values ($1,$2,$3,$4,$5,$6,'waiting for approval')", waiting, act["execution"],
                             e["tool_call_id"], e["operation"], canonical(e["args"]), digest(e["args"]))
        await db.execute("update execution set progress=$2, revision=revision+1, state=$3, waiting_for=$4, result=$5 where id=$1",
                         act["execution"], outcome["history"], "WAITING" if waiting else "COMPLETED", waiting, outcome["text"])
    crash("outcome.after_commit")
    return True


async def approve(db, shown_digest: str) -> str:
    async with db.transaction():
        n = await db.fetchval("update effect set disposition='approved' where digest=$1 and disposition='waiting for approval' returning id", shown_digest)
    crash("approve.after_commit")
    return "approved" if n else "already decided or changed"


async def admit(db):
    """Record the action attempt before anything is sent."""
    async with db.transaction():
        e = await db.fetchrow("select e.* from effect e where disposition='approved' and not exists "
                              "(select 1 from attempt a where a.effect=e.id) limit 1 for update skip locked")
        if e is None:
            return None
        if digest(json.loads(e["args"])) != e["digest"]:
            raise Conflict("the request changed after approval")
        attempt = uuid.uuid4()
        await db.execute("insert into attempt (id, effect, payload, policy, certainty) values ($1,$2,$3,$4,'may have run')",
                         attempt, e["id"], e["args"], "approved " + e["digest"])
        crash("admit.before_commit")
    crash("admit.after_commit")
    return {"attempt": attempt, "effect": e["id"], "payload": json.loads(e["args"])}


async def settle(db, attempt, certainty: str, message_id: str | None) -> None:
    """Evidence, the result Event and the wake-up commit together."""
    async with db.transaction():
        e = await db.fetchrow("select e.* from effect e join attempt a on a.effect=e.id where a.id=$1 for update of e", attempt)
        changed = await db.fetchval("update attempt set certainty=$2, message_id=$3 where id=$1 and certainty <> 'sent' and certainty <> $2 returning id",
                                    attempt, certainty, message_id)
        if changed and certainty == "sent":
            await db.execute("insert into event (execution, kind, payload) values ($1,'action result',$2)", e["execution"],
                             canonical({"tool_call_id": e["tool_call_id"], "result": {"message_id": message_id}}))
            await db.execute("update execution set state='READY', waiting_for=null where id=$1 and waiting_for=$2", e["execution"], e["id"])
    crash("settle.after_commit")


# ------------------------------------------------------------- the loop

async def activate(act: dict) -> dict:
    prompt = results = None
    for e in act["events"]:
        payload = json.loads(e["payload"])
        if e["kind"] == "input":
            prompt = payload["message"]
        else:
            results = {payload["tool_call_id"]: payload["result"]}
    return await asyncio.to_thread(run_agent, act["progress"], prompt, results)


async def deliver(db, attempt, effect, payload) -> None:
    certainty, message_id = await asyncio.to_thread(send_email, payload, str(effect))
    crash("send.after_reply")
    await settle(db, attempt, certainty, message_id)


async def reconcile(db) -> None:
    """Find out about attempts with no known result. Never send again to find out."""
    for a in await db.fetch("select * from attempt where certainty in ('may have run','unknown')"):
        if HONORS_KEYS:      # the provider promises that the same key sends once
            await deliver(db, a["id"], a["effect"], json.loads(a["payload"]))
        else:
            found = await asyncio.to_thread(look_up, str(a["effect"])) if CAN_LOOK_UP else ("unknown", None)
            await settle(db, a["id"], *found)


async def work(db) -> None:
    await db.execute("select pg_advisory_lock(1)")      # waits until the last worker is gone
    await reconcile(db)
    while True:
        if act := await dispatch(db):
            if act != "held":
                outcome = await activate(act)
                crash("model.after_reply")
                await accept_outcome(db, act, outcome)
        elif job := await admit(db):
            await deliver(db, job["attempt"], job["effect"], job["payload"])
        else:
            return


async def show(db) -> dict:
    ex = await db.fetch("select * from execution")
    a = await db.fetch("select certainty from attempt")
    e = await db.fetch("select disposition, args from effect")
    return {"executions": len(ex), "state": ex[0]["state"], "result": ex[0]["result"], "attempts": len(a),
            "certainty": a[0]["certainty"] if a else None, "approval": e[0]["disposition"] if e else None,
            "approved": json.loads(e[0]["args"]) if e else None, "progress": ex[0]["progress"]}


async def main() -> None:
    command, *args = sys.argv[1:]
    db = await asyncpg.connect(DSN)
    if command == "setup":
        await db.execute(SCHEMA)
    elif command == "create":
        print(await create(db, "website", args[0], "lead collection v1", {"message": args[1] if len(args) > 1 else LEAD}))
    elif command == "approve":
        print(await approve(db, await db.fetchval("select digest from effect limit 1")))
    elif command == "work":
        await work(db)
    elif command == "show":
        print(json.dumps(await show(db)))
    await db.close()


if __name__ == "__main__":
    asyncio.run(main())
