# Brief 01 — K1.4-gate

Drafted 2026-12-01 by the owner's Claude Code desktop session (`claude-opus-5-5`, planning role) for
the owner to accept, edit or reject. **This is a brief, not a release.** The packet starts only when
the owner answers the decisions below and a release record is merged.

## Goal

Decide the K1/E1 gate: E1's predeclared K1 matrix passes with zero invariant violations against the
Kernel's public entry through K1.4-candidate, observed independently ([007](../../007-work-packets.md#k14-gate--k1e1-gate)).
If it holds, K1.4-gate is accepted and the K1 milestone row in 007 can close.

## Facts the packet starts from

- **The independent observation exists.** In the benchmark repository, E1 was accepted by review 09
  at H `9f8a81a67cdbea48307ae02fcf839abaad3c927d` and integrated at benchmark main `7f6df7b` (PRs #2
  and #3, receipt `docs/development/work/E1/integration-18.md`).
- **What E1 pinned.** E1 pins this repository at `e0064da4`, the K1.4-candidate integration. The
  subject pin hash is `sha256:c06ba3f5d8fdac990752685197c22c990ef4958a0c43557af82930b2fedbff3f` and
  the fixture pin hash is `sha256:0fc902abf9011fc14a977a83f1576f572dc205e1ec64eea11201f5063402e093`.
- **E1's result.** Over the 12 declared in-scope schedules, all 12 are `PASS`, with no `FAIL`, no
  in-scope `REFUSED` and no attribution disagreement. The 3 declared exclusions
  (`control-stale-timer-and-lost-wake`, `wait-structure-not-satisfiability`, `cited-decision-edges`)
  are `REFUSED`, as [K1.4-candidate owner choice 02](../K1.4-candidate/owner-choice-02.md) predeclared.
- **No pinned byte has changed since `e0064da4`.** `git diff --name-only e0064da4 main` over
  `packages/kernel`, `tests/conformance`, `package.json` and `package-lock.json` is empty. Main has
  only gained K1.4-candidate's receipt and a research report.
- **E1's limits.** The benchmark registers them in `docs/development/017-known-limitations.md`:
  - L-E1-01: the operator is assumed cooperative, and E1 makes no claim against code its operator
    runs inside E1's processes;
  - L-E1-02: the original capture's timing is not established; the order holds for the reviewed
    rerun;
  - L-E1-03: a stale sentence sits inside the frozen pin.

  The capture is in-process and offline, against the fixture's fake Driver, on one Darwin arm64 host.

## Criteria (finishable)

| ID | Criterion | Closes by |
|---|---|---|
| KG-1 | **The independent observation is bound.** The gate record cites benchmark E1's ACCEPT (review 09 and H), its integration commit and receipt, and the two pin hashes, each by full SHA or hash. | Deterministic: each cited SHA resolves in a fresh benchmark clone and is an ancestor of benchmark main. Each hash equals the value in benchmark main's `fixtures/e1/` pin records. |
| KG-2 | **It applies to the Kernel this repository ships.** Every path E1 pins is byte-identical between `e0064da4` and the packet's base B. | Deterministic: `git diff --name-only e0064da4 B` over the pinned paths is empty, recorded as a log. |
| KG-3 | **The result reproduces.** From a fresh clone of benchmark main, `npm run validate:e1` against the pinned subject exits 0. It reports `ZERO_VIOLATIONS_IN_K1_SCOPE`, 12 `PASS` and the 3 exclusions `REFUSED`. | Deterministic: the command, its environment and its exit status, with the result lines, in a committed log. |
| KG-4 | **The gate decision is recorded with its limits.** 007's K1.4-gate row and K1 milestone row state the decision: the K1 matrix of 12 passes, and the 3 excluded schedules stay with K2.4's K2/E2 gate. One sentence says the benchmark calls that part E1's K2 extension. 017 gains one entry pointing to the benchmark's L-E1-01 and L-E1-02 and to the fake-Driver and one-host bounds. | Bounded text review of the 007 rows, the new 017 entry and 014's K1 line. |
| KG-5 | **Current pages are true.** Every live page that calls K1.4-gate planned or pending is updated, or points to 007. These are the pages under `docs/` and `mental-model/` outside `work/`; today `002`, `014` and `017` name it. Spec pages gain no status ([status is single-owner](../../006-development-process.md)). | Deterministic: a grep for `K1.4-gate` outside `work/`, with each hit classified in the report. |

## Bounds and non-goals

- No Kernel, SDK or fixture code changes, no new harness or second oracle (AGENTS.md: Kernel
  conformance uses deterministic fake Runtimes; the benchmark owns E1), and no benchmark-repository
  change.
- No K2/K4 result and no claim about real Drivers, persistence, isolation or operator resistance.
- The scheduled `evidence.md` rewrite is not part of this packet (decision 2).

## Stop conditions

- Any pinned path differs between `e0064da4` and B. The gate cannot transfer; stop and ask.
- `validate:e1` does not reproduce the result. Record it as BLOCKED_EXTERNAL with its output; do not
  diagnose the benchmark.
- Any criterion seems to need a Kernel or fixture code change. Stop and ask.

## Owner decisions

1. **Evidence route.** The gate cites the benchmark's accepted E1 and reruns it (KG-1 to KG-3)
   instead of building an ArrokothI-side harness. *Recommended:* yes. The benchmark owns E1, and a
   second harness would be a second oracle.
2. **O-3, what triggers the `evidence.md` rewrite.** *Recommended:* K1.4-gate does not trigger it.
   The rewrite scheduled "After K1.4" in `mental-model/rewrite-index.md` runs as its own
   mental-model task once K1 closes, so this packet stays small. `evidence.md` § Attribution and
   gates already states the rules E1 followed: predeclared exclusions, refusals kept visible, and
   lab protection earning no credit.
3. **Lifecycle.** There is no Kernel semantic change, so there is no design note or design check.
   *Recommended:* brief, then build, then one independent review, then cleanup.
4. **Roles** (owner, 2026-12-01: GPT-6 implements).
   - **Implementer:** a GPT-6 session. It reads records and runs commands, and needs no Kernel or E1
     source.
   - **Reviewer:** a fresh Claude session that has not worked on the packet and does not read the
     planner's notes directory. *Recommended:* Opus 5.5 at high effort. The review is a single pass
     over KG-1 to KG-5.
   - **Cleanup:** GPT-6, using Prompt C.
5. **017 entry.** *Recommended:* add it (KG-4). A reader of the K1 gate should find E1's
   cooperative-operator and timing limits without leaving this repository.

**Owner answer (2026-12-01), verbatim:** to the five recommendations above, "Accept all
(Recommended)". [Release 01](release-01.md) releases the packet. All five recommendations stand as
written:
- the gate cites and reruns the benchmark's E1;
- K1.4-gate does not trigger the `evidence.md` rewrite;
- there is no design note;
- GPT-6 implements, a fresh Claude Opus 5.5 at high effort reviews, and GPT-6 does the cleanup;
- 017 gains the E1-limits entry.
