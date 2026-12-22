"""Checks on the plain version that need no kill: what it refuses, and when it stops.

    python q3_plain.py        # uses its own database and removes it afterwards
"""
from __future__ import annotations

import asyncio, os

ADMIN = os.environ.get("SPIKE_ADMIN", "postgresql://postgres:spike@127.0.0.1:54329/")
NAME = "q3_plain"
os.environ["SPIKE_DSN"] = ADMIN + NAME

import asyncpg
import plain


async def fresh():
    admin = await asyncpg.connect(ADMIN + "postgres")
    await admin.execute(f"drop database if exists {NAME} with (force)")
    await admin.execute(f"create database {NAME}")
    await admin.close()
    db = await asyncpg.connect(ADMIN + NAME)
    await db.execute(plain.SCHEMA)
    return db


def check(name, ok, seen):
    print(f"{'ok  ' if ok else 'FAIL'} {name}: {seen}")
    return ok


async def main():
    results = []
    db = await fresh()

    first = await plain.create(db, "website", "k", "v1", {"message": "call 555-0100"})
    again = await plain.create(db, "website", "k", "v1", {"message": "call 555-0100"})
    try:
        await plain.create(db, "website", "k", "v1", {"message": "call 555-0199"}); told = "accepted"
    except plain.Conflict:
        told = "refused"
    kept = await db.fetch("select payload from event")
    results.append(check("same key, same content", first == again and len(kept) == 1, "the first Execution is returned"))
    results.append(check("same key, changed content", told == "refused" and "0100" in kept[0]["payload"], told))

    # An old attempt answers after a new one has taken over.
    old = await plain.dispatch(db)
    new = await plain.dispatch(db)
    outcome = await plain.activate(old)
    late = await plain.accept_outcome(db, old, outcome)
    empty = await db.fetchval("select count(*) from effect")
    good = await plain.accept_outcome(db, new, outcome)
    twice = await plain.accept_outcome(db, new, outcome)
    results.append(check("answer from a replaced attempt", not late and empty == 0, "refused, nothing saved" if not late else "accepted"))
    results.append(check("the same answer twice", good and not twice and await db.fetchval("select count(*) from effect") == 1, "accepted once, one Effect"))

    wrong = await plain.approve(db, "0" * 64)
    unsent = await plain.admit(db)
    results.append(check("approval of something else", unsent is None, wrong))
    shown = await db.fetchval("select digest from effect")
    await db.execute("update effect set args = replace(args, 'owner@example.test', 'other@example.test')")
    await plain.approve(db, shown)
    try:
        await plain.admit(db); told = "admitted"
    except plain.Conflict:
        told = "refused at admission"
    results.append(check("request changed after it was shown", told != "admitted" and await db.fetchval("select count(*) from attempt") == 0, told))
    await db.close()

    # A process that dies every time it works on the same Activation.
    db = await fresh()
    await plain.create(db, "website", "k", "v1", {"message": "call 555-0100"})
    runs = 0
    while (act := await plain.dispatch(db)) not in (None, "held") and runs < 20:
        runs += 1
    row = await db.fetchrow("select state, reason from execution")
    results.append(check("dies every time", runs == 1 + plain.MAX_RERUNS and row["state"] == "HELD", f"{runs} runs, then {row['state']}: {row['reason']}"))
    await db.close()

    admin = await asyncpg.connect(ADMIN + "postgres")
    await admin.execute(f"drop database {NAME} with (force)")
    await admin.close()
    raise SystemExit(0 if all(results) else 1)


if __name__ == "__main__":
    asyncio.run(main())
