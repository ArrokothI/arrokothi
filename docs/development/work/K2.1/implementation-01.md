# Implementation report — K2.1, round 1

## Identity

- **Packet:** K2.1, atomic Effect intents (K21-1 to K21-8). Records: [release 01](release-01.md);
  [brief 01](brief-01.md) with the owner's answers; [design 01](design-01.md); design check 01 (GPT-6,
  `codex/k2.1-design-check-01` at `c095cb95`), NOT APPROVED; [owner choice 01](owner-choice-01.md)
  ("Accept all", decisions 1–10); [design 02](design-02.md); design check 02 (GPT-6,
  `codex/k2.1-design-check-02` at `7c56e990`), approved with no findings. Design 02 governs where it
  differs from design 01. Process: [006](../../006-development-process.md), [008](../../008-implementation-report.md),
  [012](../../012-review-methods.md), [017](../../017-known-limitations.md).
- **Prerequisite:** K1.4-gate accepted and integrated (`7a685b1a`, PR #74); release merged in B (PR #76).
- **Implementer:** Claude Code desktop, Claude Opus 5.5 (`claude-opus-5-5`), on the owner's Mac (arm64),
  2026-12-02 to 2026-12-03, one session continued across context compaction. Node v26.10.0 from
  `~/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin`, npm 11.19.1, Python 3, `gh`. No subagents. It
  wrote designs 01 and 02; it is not the design checker or the reviewer.
- **Branch:** `claude/k2.1`. Base B `4c66af477f4380cd33101ecdc1fbc441ef04728c` (main after PR #76).
  Payload C `6c7b252f5670b8b2a2286db4c556ac9721983cc0`. No earlier review.
- **Candidate H:** the commit containing this report. C..H changes exactly the spec's administrative
  allowlist: this report and the 007 row.
- **Push:** C was pushed before the CI dispatch; H's SHA goes in the external handoff.

## Changes (B..C)

| Group | Files |
|---|---|
| **Effect records and dispatch.** Branded Effect and attempt IDs (`packIdentity` of the Execution, Activation and proposal key; of the Effect ID and `"1"`), intent, binding, attempt, admission view, request, report capability, the answer union | `packages/kernel/src/effect-dispatch.ts` (new) |
| **The test factory.** `declareTestAdmission` (branded) and `createTestEffectCoordinator`, returning a frozen `{ coordinator, effects }` facade; not exported from `index.ts` | `packages/kernel/src/test-admission.ts` (new) |
| **Capture.** Effect mode captures `effects` (fields, the communication-family refusal, duplicate key, per-Outcome limit), `{ effect: <key> }` wait references bound as inert slots, and the terminal-step rule. K1 mode keeps `refuseEffects` and its message unchanged | `outcome.ts` |
| **Acceptance and dispatch.** Intents and bindings stored in the frozen `AcceptedOutcome` (the existing `acceptedOutcomes` insert); completion refused while intents exist; `attemptEffect` (answer order, re-entry guard, admission, re-check, attempt plan, then adapter); `reportAttempt` (first report wins) | `coordinator.ts`, `plan.ts`, `state.ts`, `state-records.ts` |
| **Tests.** K21-1 to K21-7 and owner decisions 2–9; surface checks 1–5 against B; the clause-(3) ablation; shared kit | `packages/kernel/tests/effects-*.ts`, `surface-declarations.ts`, `surface-b.json` |
| **Guards extended.** Planner shapes, arms and writers; reader witnesses; ambient reads; zone analysis and inventory; the poison catalog (`effectCatalog`); K1.0 landing zone and state-ownership fixtures | `control-commits`, `state-plans`, `ambient-reads`, `poison-catalog` tests; `zone-analysis.ts`, `zone-inventory.ts`; two architecture tests |
| **Fault sweep.** `attemptEffect` control; Effects state, checks `effectsView`, `pendingSet`, `attemptProbe`, `noSendDuringCall`, `attemptAnswer`; K2.1 accept, refuse and attempt scenarios; negative controls appended to `fault-oracle.test.ts` | `packages/kernel/tests/sweep/*`, `fault-oracle.test.ts` |
| **Packet-tool fixtures (additions only).** Five `oracle.*` cases and controls (count 382); twelve adoption register entries and the regenerated preserved table; five coverage cases; two modules in the value-cost source inventory; the test counts of the families that run `control-commits.test.ts` (98 → 102) | `tests/fixtures/packet-tools/*` |
| **Documents (K21-8).** Layer 3: execution-cycle, actions, waits, lifecycle mechanisms; rewrite-index, sources; 002's "Effect intent API (K2.1, test mode)"; 017 L-41 rewritten, L-28 sentence, L-46 to L-49; DX-7; package description; headers | see [claims inventory](claims-inventory.md) |
| **Packet records.** Designs, owner choice 01, claims inventory, verification spec | `docs/development/work/K2.1/` |

Preserved at B and checked by the spec: `tests/conformance/k0`, `tests/conformance/k0-candidate`,
`tests/fixtures/k0`, `packages/sdk`, `packages/core`, `scripts`, `tests/tooling`, `examples`, every other
packet's records. **Ownership:** Kernel (intent records, acceptance, attempt bookkeeping); the admission and
adapter are test doubles behind the internal factory. No Driver, Runtime or deployment change.

## Why each criterion is met (implementer's assessment, not acceptance)

- **K21-1 (amended by decision 1).** Intents and bindings live in `AcceptedOutcome`, inserted by the one
  existing `mapSet`; no statement is added to `#applyOutcome`. `effects-acceptance` shows a capture-time
  observer sees the "before" state and a later one the whole decision. The sweep runs the K2.1 scenarios
  with the per-prefix table of design 02 § 1 (Pre/Post/Complete), checked by the five new CHECKS; each
  CHECK has an oracle mutant killed by `oracle-probe` and negative controls in `fault-oracle.test.ts`.
- **K21-2, K21-3.** `effects-refusal`: a malformed Effect 2, a duplicate key, an unknown or conflicting
  wait reference, the limit, the communication family, a terminal step with new Effects; a superseded
  epoch, missing or wrong grant, the cancellation fence, a terminal and a hidden Execution. Each leaves no
  intent, no acknowledgment, no progress and zero admission and adapter calls.
- **K21-4.** `effects-replay`: an exact replay, before and after an attempt and after cancellation,
  returns the original receipt with intent count, rows and calls unchanged.
- **K21-5, K21-6.** `effects-dispatch`: an adapter inspecting at invocation sees its own attempt row;
  the answer order of design 02 § 5; re-entry (same Effect once and 100 times, another Effect, inside
  `invoke`); refused or throwing admission clears the guard; a throwing or failing adapter keeps Effect 1's
  row and Effect 2's intent, recorded `failed`, never retried; the first report wins; decisions 7–9.
- **K21-7.** `effects-binding`: key and Effect ID are distinct, the binding is inspectable, and the
  wait wording of decision 3 holds (mixed waits wake on input; an Effect-only wait ends by deadline or
  cancellation).
- **Decision 4.** `effects-surface` pins B's export names, coordinator members and arity, declaration
  surface, construction reads and import graph.
- **K21-8.** The [claims inventory](claims-inventory.md) gives the search, exclusions and each remaining
  hit's disposition.

## Deviations from design 02, and self-found gaps

1. **Guard representation (§ 5).** The "in-flight set" is a stack of plain-write frames
   (`AdmissionGuard`), searched by key and popped in `finally`. A `Set` calls intercepted built-ins, so a
   fault in its `delete` could leave a key stuck, breaking "cleared on every exit". Answers and
   finiteness are as designed.
2. **`attemptEffect` exits (§ 1).** Its scenarios are judged by `attemptDecisions` (the `attemptAnswer`
   CHECK), outside the sweep's four-control exit inventory, which stays 63/63.
3. **Placement.** The K2.1 oracle tail is appended to `fault-oracle.test.ts` so earlier registrations
   keep their places. The ablation lives in `effects-ablation.test.ts`, because copying the tree inside
   `fault-oracle.test.ts` changed 36 adoption members' statuses.
4. **Ablation strength (§ 1), self-found.** Design 02 says removing clause (3) must fail "every Post
   prefix of every Effect scenario". The test asserts each of the three accept scenarios fails and every
   failure comes from the attempt probe; it does not count prefixes. A manual run at C observed 2, 2 and 4
   violations, exactly the Post prefixes (`receipts`' append; also `retired`'s in the retired-wait scenario).
   No Pre prefix can fail, since the probe answers `unknown_effect`. A stronger assertion is a P3 for review.
5. **Default `effectMode` (CI round 2), self-found.** Value-cost mutant MO1 calls `captureOutcome` with
   B's arguments; the omitted `effectMode` read as Effect mode and threw. An omitted `effectMode` is now K1 mode.
6. **A stray file, self-found.** `5e266192` committed `scripts/__pycache__/packet_tools.cpython-313.pyc`;
   `51eef031` removes it, and `scripts/` equals B. The spec's preserve rule did not catch an *added* file
   under a preserved path; that tooling gap is outside K2.1.
7. **Two spec entries, self-found.** The `candidate` check (which CI's `verify` does not run) refused the
   spec: it lacked the preserve pair for K1.4-candidate's whitespace exception
   (`K1.3/review-01/coverage-comparison.log` at `72e6f5ec`, byte-identical at B), and it preserved
   `docs/development/work/K1.1`, which B no longer holds. `6c7b252f` fixes both; `candidate` then
   answered `facts_verified` for B, C and a trial H with this report and the 007 row.

## Validation

- **Packet verify** at C, [run 47052238833](https://github.com/ArrokothI/arrokothi/actions/runs/47052238833)
  (`packet-verify.yml`, spec [`verification.json`](verification.json); Linux x86_64, Node v26.10.0, npm 11.19.1,
  Python 3.13.18; artifact `verify.json` sha256 `b7e74a41614dae6391d302e915645e220dcc7201db103cf3986de7a2134cfb78`): `checks_passed`,
  20 of 20 checks, 2026-12-03 06:44–08:17 UTC. Tool tests 777; mutants killed: registered 356, refusal 358,
  value-cost 238; adoption 1549 origins, 415 members; repository tests 5469/5469; K2.1 tests 81/81.
- **Earlier runs, superseded:** 46954248075 (coverage family lacked the five oracle cases), 46962201891
  (13 + 18 baselines invalid: the test counts and source inventory above; then MO1, deviation 5),
  46987589294 (passed on `af66b569`, which still carried the stray file of deviation 6) and 47019223101
  (passed, 20 of 20, on `51eef031`, before deviation 7's spec fix).
- **Fresh clone of `51eef031`**, which differs from C only in `verification.json` (read by no test or
  tool besides Packet verify), on the owner's Mac (Darwin arm64, Node v26.10.0, npm 11.19.1), 2026-12-03:
  `npm ci`, `npm run typecheck`, architecture tests 390/390, `npm run check:builder-docs`, `npm test` 5469/5469,
  `npm run test:kernel-sweeps` (exit inventory 63/63; fault sweep 87 scenarios, 22590 runs, 0 violations;
  poison sweep over 71 Kernel test files passed); all exit 0, worktree clean afterwards. An earlier clone of
  `5e266192` had one failure, B-ENQUEUE-LOST-CAP in `packages/sdk/tests/bridge-progress.test.ts` (unchanged
  since B; a 30 ms timing window), which passed three times alone and passed in both full runs above.
- **Not run:** the spec's `profiles_not_run` (live-provider canaries; large-memory timing), by owner choice 01.

## Limits and risks

- L-46 to L-49 (017): Effect mode reachable only by convention inside the repository; Effect-only waits
  cannot wake until result ingress (K2.3); completion refused while intents exist; attempt rows are
  test bookkeeping, not admission records or evidence. L-28 still bounds the fault claim.
- Strongest remaining risk: the binding's provisional form (decision 2) and the dispatcher's `OPEN`
  marker (decision 6) are working answers that K2.2/K2.3 may replace.
- Third-party material: none added; no dependency changed.

## Handoff

Ready for independent review (GPT-6, review of record). B, C and H with the verified remote SHA are in the
external handoff. No self-acceptance; cleanup, integration and any successor release stay the owner's.
