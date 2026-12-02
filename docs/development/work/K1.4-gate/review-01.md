# K1.4-gate — independent review 01

**Verdict: ACCEPT of H `a82b0afea8be963bee95aeb25e703d6ccd9982c8`.**
KG-1 to KG-5 pass. The cited benchmark identities resolve, the pinned Kernel bytes are unchanged
from `e0064da4` through B, C and H, and a fresh benchmark clone reproduces
`ZERO_VIOLATIONS_IN_K1_SCOPE` with 12 in-scope PASS and the 3 declared exclusions REFUSED. The
changed live pages claim no more than that. One P3 finding is optional. This accepts the gate
packet; it is not integration, K1 milestone closure or a successor release.

## Identity, authority and access

- Reviewer: Claude Code desktop session, model `claude-opus-5-5` (Opus 5.5), high effort, the
  owner-selected fresh reviewer of release 01 decision 4. Date: 2026-12-01. This session did not
  plan or implement the packet and did not read the planner's notes directory (`~/.claude/projects`).
  No subagents were used.
- B: **19f6927977390c70b45058f02798531ef1e83e86** (main after PR #73, the release merge).
- C: **e5e4cefc8f53a4780e7a76504f270b4e71e1af07**.
- H: **a82b0afea8be963bee95aeb25e703d6ccd9982c8**, `origin/codex/k1.4-gate`, fetched and matched.
  B is an ancestor of C and C of H. The K1.4-candidate integration
  **e0064da4820579b89faca44316053171ab4ab63c** is an ancestor of B.
- Contract: [brief 01](brief-01.md) blob `dc2c4f258cf5e9bced276126796cf90f97547d5e` and
  [release 01](release-01.md) blob `0b90d48ebaeb5e072041b65704f0317e14d1226b`, identical at B and H,
  with the owner's verbatim "Accept all (Recommended)". No design note, by decision 3.
- Policy baseline: AGENTS.md, 006, 008, 009 and 012 have identical blobs at B and H.
- Scope: one bounded pass over KG-1 to KG-5 and the bytes B..H, as the review launcher asked.
  Kernel and benchmark `src/` sources were not read; the packet changes neither.

## What was rerun and what was inspected

Rerun by this review, with Node v26.10.0 and npm 11.19.1 from
`~/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin`, Darwin arm64:

| Check | Where | Result |
|---|---|---|
| Benchmark identities and pins | fresh clone of `https://github.com/ArrokothI/benchmark`, main `7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed` | see KG-1 |
| Pinned-path diff | this repository, `e0064da4` against B, C and H | 0 paths each |
| `npm ci` then `ARROKOTHI_K0_CHECKOUT=~/Documents/ArrokothI/e1-subject-e0064da4 npm run validate:e1` | the benchmark clone | exit 0 each; see KG-3 |
| `npm ci`, `npm test`, `node --test --experimental-strip-types tests/conformance/architecture/*.test.ts`, `npm run check:builder-docs` | fresh `--no-hardlinks` clone detached at C | all exit 0. `npm test`: 5,322 tests in 570 suites, 5,322 pass. Architecture: 390 tests in 39 suites, 390 pass. Both: 0 fail, cancelled, skipped or todo. Builder docs: 75 Markdown files, 2,391 local links/anchors, 58 public package imports. Clone clean afterwards. |
| `shasum -a 256 -c` of `validation-01/SHA256SUMS` | H | every listed file OK |
| `git grep -n K1.4-gate` outside `docs/development/work/` | H | 26 lines in 7 files; see KG-5 |

Inspected: the B..H diff of 002, 007, 014 and 017 in full (word diff); the C..H diff; the
implementation report; the validation manifest and logs as cross-checks. The packet has no
counterexample corpus or mutation registry of its own; the existing test suites above stand in for
"existing tests remain intact".

## Per-criterion results

### KG-1 — PASS

In the fresh benchmark clone (HEAD = `origin/main` = `7f6df7ba…`), each cited SHA is a commit and
`git merge-base --is-ancestor <sha> origin/main` exits 0:

| Cited identity | SHA | Ancestor of main |
|---|---|---|
| E1 accepted H | `9f8a81a67cdbea48307ae02fcf839abaad3c927d` | yes |
| Review 09 decision commit ("E1 review 09: ACCEPT decision") | `dfe0de67eb5a4aa1acb1b46c59d40c7d73379761` | yes |
| Integration merge, PR #2 | `38ff10f8fd51ef5aff724f773a5996acbe26f9d1` | yes |
| Benchmark main after PR #3 | `7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed` | yes (equal) |

`docs/development/work/E1/review-09.md` line 3 reads "Decision: ACCEPT" for H `9f8a81a6…`, and
`integration-18.md` names that H and merge commit `38ff10f8…`. The subject pin hash
`sha256:c06ba3f5d8fdac990752685197c22c990ef4958a0c43557af82930b2fedbff3f` equals
`kernelSubjectPinHash` in `fixtures/e1/kernel-subject-pin.json` and in `capture-set.json`,
`schedule-set.json` and `invariant-report.json`. The fixture pin hash
`sha256:0fc902abf9011fc14a977a83f1576f572dc205e1ec64eea11201f5063402e093` equals
`kernelFixturePinHash` in `kernel-fixture-pin.json` and the same three records. The gate record
(007's K1.4-gate row and the implementation report) cites each by full SHA or full hash.

### KG-2 — PASS

`git diff --name-only e0064da4 <rev> -- packages/kernel tests/conformance package.json package-lock.json`
prints nothing for B, for C and for H. B..H changes only `docs/development/` files
(002, 007, 014, 017 and `work/K1.4-gate/`); no code, test, script, manifest or `mental-model/`
path changes. The committed [log](validation-01/kg2-pinned-paths.log) agrees.

### KG-3 — PASS

In the fresh benchmark clone, `npm ci` exited 0 and `npm run validate:e1` against the subject
checkout exited 0. The subject checkout was at `e0064da4820579b89faca44316053171ab4ab63c` before and
after, with no tracked or untracked change (only its pre-existing ignored `node_modules/`). The
benchmark clone was clean after the run apart from its ignored `node_modules/`. Result lines:

```text
subject capture: in scope 12 PASS, 0 FAIL, 0 REFUSED of 12; excluded before capture 3 REFUSED of 3
  excluded control-stale-timer-and-lost-wake: REFUSED — E1 K2 extension …
  excluded wait-structure-not-satisfiability: REFUSED — E1 K2 extension, as above.
  excluded cited-decision-edges: REFUSED — E1 K2 extension for the dependency-alternative half. …
VERIFIED      pin-recapture: 54 captured schedules reproduced byte-identically …
VERIFIED      k1-result: the K1 part of the roadmap E1 gate was decided over the twelve declared in-scope schedules …
VERIFIED      report-comparison: the committed invariant report is byte-identical to this run
capture invariants: 13 satisfied, 0 violated, 0 not performed
K1 result in this run: ZERO_VIOLATIONS_IN_K1_SCOPE …
  retained The K2 part … No result. Not met, not claimed, not waived.
  retained The K4 part … No result. Not met, not claimed, not waived.
```

This matches the committed [run log](validation-01/kg3-validate-e1.log) and the brief's expected
result. The evidence distinguishes a wrong outcome: a changed subject byte fails `subject-digests`,
and any in-scope FAIL or REFUSED changes the counted line and the byte-identical report comparison.

### KG-4 — PASS

- 007's K1.4-gate row records the build decision (12 in-scope PASS, no FAIL or in-scope REFUSED,
  3 declared exclusions REFUSED, `ZERO_VIOLATIONS_IN_K1_SCOPE`), binds the benchmark identities by
  full SHA, keeps the 3 exclusions and D01-CHK-04 with K2.4's K2/E2 gate, and has the one sentence
  "The benchmark calls that part E1's K2 extension." It leaves independent acceptance and K1
  closure pending; it does not self-certify ACCEPTED.
- 007's K1 milestone row keeps its closure condition and adds the same bounded evidence, pending
  K1.4-gate's acceptance, with the K2 extension sentence.
- 017 gains L-45. It links benchmark L-E1-01 and L-E1-02 at `7f6df7ba…`; both anchors exist in the
  benchmark's `docs/development/017-known-limitations.md`. Its paraphrases match them: E1 assumes a
  cooperative operator and its launch/process/containment checks carry no claim; the declaration
  order is established for the reviewed rerun, not the original capture. It states the offline,
  in-process, fake-Driver, one-Darwin-arm64-host bound and denies real-Driver, persistence and
  isolation results. L-43's trigger column now points to 007 and L-45 instead of naming the packet
  as pending.
- 014's K1 / E1 line states the reproduced 12 PASS / 3 excluded REFUSED result, "supports K1
  closure, pending K1.4-gate's independent acceptance", and the K2 extension sentence.
- Over-claim search: every added line in 002, 007, 014 and 017 was searched for durability,
  persistence, isolation, real-Driver, production and K2/K4 wording. Each hit is a denial
  (L-43, L-45, 014's "establishes no K2/K4, real-Driver, durability, isolation or model-quality
  result"). No added line claims a K2/K4, real-Driver, durability or isolation result.

### KG-5 — PASS

`git grep -n K1.4-gate -- ':!docs/development/work/**'` at H gives 26 lines in 7 files, none in
`mental-model/`. This review classified each independently:

| Hits at H | Classification |
|---|---|
| 002:1000 | Updated: reports the benchmark capture and the reproduction, points review and closure to 007. |
| 007:7, 724, 759 | Updated live status (introduction, packet row, milestone row); no self-acceptance. |
| 007:411, 425, 427, 450, 482 | Scope text, section heading and dependency lines; true as written. |
| 007:722, 723 | Dated K1.4 and K1.4-candidate history; unchanged. |
| 014:3, 12, 34, 35, 186, 423, 426, 428, 445 | Updated snapshot, result, next step and O-3 answer; none says planned or pending start. |
| 014:150 | K1.4 bridge attribution ("the K1/E1 gate (K14-G) is K1.4-gate's"); still true. |
| 017:117, 119 | L-43 points to 007; L-45 is the new entry. |
| research/2026-11-14-apache-spark-lessons.md:525 | Dated research snapshot; history. |
| tests/conformance/k0-candidate/README.md:8, verdicts.test.ts:10 | Inside pinned paths (KG-2 forbids change); they say a local run is not an E1 result, which stays true. |

No live page outside `work/` still calls K1.4-gate planned or not started. No `mental-model/`
page changes, so no spec page gains status.

## Search beyond the criteria

- C..H is exactly the report's allowlist: 007 (one change, IN_PROGRESS → WAITING_FOR_REVIEW plus the
  report link), `implementation-01.md` and ten `validation-01/` files.
- The superseded first-payload logs are labelled as such and the final validation is rerun at C;
  this review's own C run agrees with the final logs.
- 014's snapshot line names B and says the gate evidence was prepared on the implementation branch,
  which is accurate for H.
- Not searched: Kernel or benchmark source, typecheck, evals, live providers, isolation or durability
  campaigns. The brief makes none of these a criterion and the packet changes no code.

## Findings

### K1.4-gate-R01-01 — P3 (optional)

- **Where:** `docs/development/007-work-packets.md` line 724, the K1.4-gate row at H.
- **What:** the rewrite dropped the row's "Owner release 2026-12-01" prefix and the role
  assignment ("GPT-6 implements, a fresh Claude reviews") that the K1.4 and K1.4-candidate rows keep
  as dated history. The release record it links still carries both, and the K1.4 split remains in
  the K1.4 row, so nothing is lost from the repository.
- **Outcome:** optional. The cleanup may restore the dated release prefix to match the other rows.

No P0, P1 or P2 finding.

## Verdict and handoff

Every criterion's closing mechanism holds and was rerun or recomputed by this review; the declared
search found no unsupported claim. Transcribe **K1.4-gate: ACCEPTED**, bound to
**H a82b0afea8be963bee95aeb25e703d6ccd9982c8** over B/C above, citing this review. Cleanup
(Prompt C, GPT-6), owner integration and the K1 milestone closure decision remain the owner's.
The 3 excluded schedules and D01-CHK-04 stay with K2.4's K2/E2 gate. No successor is released.

ACCEPT
