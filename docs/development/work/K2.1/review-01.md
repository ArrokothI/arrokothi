# Independent review 01 — K2.1

## Identity and authority

- Reviewer: Codex desktop, GPT-6, independent review session, 2026-12-03
  (America/New_York). No previous implementation or design work on this packet in this session;
  no delegated code witness. A more specific serving-model build and session identifier are unavailable.
- Role: [009 Prompt B](../../009-universal-prompts.md), under the owner's review instruction.
  The owner authorized direct source review, three fresh-clone checks, this review commit, a separate
  007 status commit, and a non-force push. The instruction requires BLOCKED on inaccessible source;
  no source-access block occurred. `~/.claude/projects` was not read.
- Base B / governing process baseline: `4c66af477f4380cd33101ecdc1fbc441ef04728c`.
- Payload C: `6c7b252f5670b8b2a2286db4c556ac9721983cc0`.
- Reviewed candidate H: `67f4be7dff21b0b20ec57baccdd3f042c5d75fe4`, resolved from fetched
  `origin/claude/k2.1`; this supplies the `<H>` placeholder in the request.
- Review branch: `codex/k2.1-review-01`, created from H in a separate clone. Publication destination:
  `https://github.com/ArrokothI/arrokothi.git`. Push and advertised SHA are supplied in the external
  handoff after the two requested commits, not predicted here.
- Contract: [brief 01](brief-01.md), amended by [owner choice 01](owner-choice-01.md), decisions 1–10;
  [design 01](design-01.md) as superseded in the specified parts by [design 02](design-02.md).
  The design-check records were read directly from Git: [check 01 at c095cb95](https://github.com/ArrokothI/arrokothi/blob/c095cb95315e8ffa815ddb714aa02edf7fca7982/docs/development/work/K2.1/design-check-01.md)
  (NOT APPROVED), and [check 02 at 7c56e990](https://github.com/ArrokothI/arrokothi/blob/7c56e9903a3670858b2a9790498cf60a58658e84/docs/development/work/K2.1/design-check-02.md)
  (APPROVED). They are not assumed to be files present in H.
- Release: [release 01](release-01.md). K1.4-gate's accepted H is
  `a82b0afea8be963bee95aeb25e703d6ccd9982c8`; its review commit is
  `2f0111fa44a154d51725836334a6189cdad363a7`, status head
  `dcec7a010ab6cf060dea1a8828a06e834f1e469b`, and integration
  `7a685b1a6841c33b19606266886f696d7b866834`. Integration is an ancestor of B;
  B is an ancestor of C, and C of H. This is the released first K2 packet, not a successor release.
- [006](../../006-development-process.md), [008](../../008-implementation-report.md),
  009 and [012](../../012-review-methods.md) are unchanged from B to H. The exact C..H
  administrative allowlist is `docs/development/007-work-packets.md` and
  `docs/development/work/K2.1/implementation-01.md`; both were read. The candidate checker returned
  `facts_verified`. No code, tests or architecture changed between C and H.

## Scope, access and independently derived coverage

Reviewed the complete cumulative B..C diff (52 files, 6,023 insertions, 1,225 deletions), affected
surrounding implementation, [claims inventory](claims-inventory.md), [implementation report](implementation-01.md),
the canonical model/front doors and relevant research reading-map sections. Source access was direct:
all changed Kernel source, tests, static guards, sweep machinery, architecture tests, packet-tool
fixtures and documentation were available. Large output was split into smaller reads; the adoption
JSON was additionally compared structurally. **Unread because inaccessible: none.**

The obligation map was derived before relying on the implementation report: proposal versus accepted
intent; fault-free commit coherence and injected-fault prefixes; fresh refusal precedence and disclosure;
replay identity; accepted-record-only dispatch and attempt-before-invoke; reentrant admission and terminal
fencing; immutable report ownership; handoff versus external certainty; binding/wake/completion; and the
public/package and documentation boundaries. These select 012's normative tracing, deterministic
distinguishing tests, fault/race and oracle review, surface comparison, and bounded claims search.

This is Kernel review with deterministic fake Runtimes/adapters. It gives no Agent/Workflow quality,
provider fidelity, containment, production admission, settlement or persistence credit. No live canary,
new E1 capture or large-memory timing profile was run. No in-scope obligation is left unexamined;
the evidence limits below are part of the assessed contract, not silent deferrals.

## Criterion tests — K21-1 to K21-8

Test filenames below are under `packages/kernel/tests/`. All named suites ran on clean C. The
distinguishing assertions were read, not inferred from test titles. Mutation identifiers refer to the
independent experiments recorded below.

| Criterion | Result | Mechanism, named deterministic evidence, and why a broken behavior fails |
|---|---|---|
| K21-1, as amended | **PASS** | `effects-acceptance.test.ts`: “0/1/3 Effect proposals become … intents in the one Outcome decision” compares the receipt, acknowledgment, progress, Emissions, state and intent set; the capture-time observer sees the pre-decision view. `#accept` builds frozen intents/bindings before apply; `AcceptedOutcome` owns them and the replay-index insertion installs them. There is no admission/adapter call in acceptance. M1 (omit intents) fails the N=1/3 and observer tests. Design 02's Pre/Post/Complete model is checked by the fault oracle, its negative controls and `effects-ablation.test.ts`; the independent stronger ablation below confirms all 2/2/4 Post fault positions are detected. This does **not** claim rollback/all-or-nothing under L-28 host faults. |
| K21-2 | **PASS** | `effects-refusal.test.ts`, “K21-2: a malformed part refuses the whole envelope”: malformed Effect 2, noncanonical input, duplicate key, unknown/conflicting reference, unsupported family/field, terminal proposals and over-cap lists. It compares the whole accepted view (excluding permitted refusal/loser evidence), intents/bindings/attempts, pending list and zero admission/adapter calls; a direct attempt on the would-be ID also fails. M2 (accept duplicate keys) fails the duplicate and authorized-content cases. No accepted record is constructed on these exits. |
| K21-3 | **PASS** | `effects-refusal.test.ts`, “K21-3: each early refusal class creates no intent and dispatches nothing”, plus design 02 §7's confidentiality matrix: superseded epoch, absent/retired grant, cancellation and terminal failure each retain no intents or attempts and make zero calls. The dispatcher cannot read a refused proposal; even its deterministically reconstructed ID is `unknown_effect`. Fresh exchange/authority checks precede content refusal. The cross-product and positive controls below distinguish correct precedence from merely rejecting everything. |
| K21-4 | **PASS** | `effects-replay.test.ts`, “an exact replay after one attempt changes nothing” and “after a later cancellation, a scoped caller without the grant still replays”: strict identity of the original receipt, whole Effect view, pending list and call counts are checked. Changed content conflicts. M3 (skip replay lookup) fails both tests. Six additional changed-content dimensions also conflict with no Effect mutation; replay is an accepted-record read, never another append or send. |
| K21-5 | **PASS** | `effects-dispatch.test.ts`, “the adapter, inspecting at invocation, sees its own pending attempt row”, direct refused/wrong-Execution ID cases, and design 02 §5's same/sibling re-entry cases. `ExecutionReader` derives intents only from accepted Outcomes; both coordinator and state owner require the original exchange resolved, nonterminal Execution and no prior attempt. `action_attempt` is applied before the sole adapter invocation. M4 (invoke before row) fails the inspection and re-entry tests; the clause-(3) ablation catches attempts from incomplete Outcomes. Static owner/plan/commit and zone tests cover the new writers and foreign callback boundary. |
| K21-6 | **PASS** | `effects-dispatch.test.ts`, “E1 hands off, E2's adapter throws”, bounded reason/first-report cases, the maintained “SPARK-39195” external-commit-then-failure fixture, and design 02 §6's two pending attempts in both orders and two Executions with the same key/ordinal. Assertions preserve intents, the other attempt, pending list and call count; evidence remains `none`, and a second attempt is refused. M5 (ignore report) fails these tests. Bound report capabilities and exact row guards structurally prevent one report selecting another Effect. Additional nonempty-binding probes below preserve both bindings and the logical view after cancellation. |
| K21-7 | **PASS** | `effects-binding.test.ts`, “a live wait's Effect reference is bound to the Effect ID; key and ID are distinct”, retired-at-registration/mixed-input cases, Effect-only spoofed-input refusal, wait deadline and Execution deadline cases. Bindings contain generation, dependency index, key and actual intent ID; accepted dependency slots are inert, not result correlations. M6 (bind a different key's ID) fails the live-binding assertion. K21-2 supplies unknown/duplicate reference refusal; M7 confirms completion is still blocked after waiting/handoff because no settlement exists. |
| K21-8 | **PASS** | Bounded review of all owners and descriptions enumerated in `claims-inventory.md`, including actions concepts/mechanism, execution-cycle, waits, lifecycle, 002, 017, headers, package description, DX-7 and OA/EF indexes. The specified search reproduces exactly its six hits and dispositions. The documents distinguish target contracts, public K1 mode and private K2.1 mode; the detailed findings below do not change this result. This closes by declared textual review, not by a runtime test or a claim that grep proves prose true. |

### Atomicity and incomplete acceptance

Owner choice 01 decision 1 supersedes the brief's original fault-sweep “all or nothing” demand.
Under fault-free execution, data-only plans and the single owner commit keep observers outside the
commit. Under an injected intrinsic exception, L-28 admits prefixes. The source sequence and oracle agree:

| Prefix | Intents/bindings and wait | Dispatch authority |
|---|---|---|
| Before replay-index insertion | No new intents/bindings; earlier L-28 partial writes may exist | Would-be Effect is unknown; zero admission/send |
| After insertion, before completion | Frozen intents/bindings are retained with the Outcome; the new live/retired wait is not yet installed at the intercepted Post sites | The same Activation remains open; direct attempt is `not_committed`, pending list unchanged, zero admission/send |
| Completed decision | Accepted intents/bindings and the decided wait/state are coherent | Eligible only if nonterminal and not attempted, then named admission must allow |

An interrupted Post record can replay its retained receipt; that alone does not prove the commit
finished. Takeover retains the Activation ID, so it does not bypass `committedIn`; changed content
conflicts and cancellation terminates eligibility. The last faultable intrinsic in the apply sequence
precedes the plain writes that resolve the exchange. This is a bounded in-process guarantee, not
durable recovery. The review does not silently restore design 01's rejected stronger wording.

## Public surface and ordinary construction

**PASS.** `effects-surface.test.ts` checks runtime export names, static/prototype members and arity,
compiler-derived exported declaration shapes, ordinary construction, and the source import graph.
Independently regenerated `surface-b.json` from B's Kernel source using the candidate's declaration
extractor; `cmp` was exact. This avoids accepting a candidate-written baseline without checking B.

`git diff --name-only B C -- packages/sdk tests/conformance/k0 tests/conformance/k0-candidate
tests/fixtures/k0` is empty. The public export map still reaches only `index.ts`; its change is
commentary, not exports. `ExecutionCoordinator` has no new public method/option. Its private static
installer bridge is reachable only through the internal factory in the supported import graph.
Ordinary constructor tests pass Effect-looking properties and getters without enabling the mode or
calling admission/adapter. An additional probe rejects an unbranded admission at the factory.

This is the conventional module boundary stated in L-46, not containment against same-process code
which imports private source or can mutate its host. SDK/native legacy Effects remain their existing
implementation. The unchanged K0 candidate's constant `[]` is not used as proof that hidden intents
cannot exist; L-41 accurately denies that credit.

## Accepted origin and report isolation

**PASS.** The authoritative Effect index is `ExecutionRecord.acceptedOutcomes`; the refused/losing
Outcome paths have no intent index. Capture produces no record or send. `action_attempt` can append
only after finding that Effect in the Execution's accepted records, checking `committedIn`, terminal
state and absence of another attempt. The checks run again after admission, so admission re-entry,
cancellation or failure cannot reuse an obsolete basis. Same-Effect recursion is stopped by a
plain-frame guard cleared in `finally`; sibling Effects are independent. Maintained tests use recursion
depths 1 and 100, denied/throwing callbacks, and terminalization inside the callback.

The report capability closes over immutable `{ executionId, effectId, attemptId }`; the state owner
looks up that attempt, verifies the Effect ID and requires `pending`. It updates only that row's
`handoff`/`failure` and operational version. Neither a shared ordinal nor a current-attempt pointer
selects the destination. Intents and bindings are frozen; late reports after cancellation/failure can
update their own row without reopening the Execution. Duplicate/contradictory reports do nothing.
No report means external success, and failure after an external commit gives no retry permission.

Two maintained report tests compare empty binding lists because their Outcomes use `continue`.
That assertion alone is weak evidence for nonempty binding preservation. Independent probes used
two actual bindings, both report orders, same versus different Executions, and cancellation before
reporting; only the named attempt's two report fields changed. The source write restriction and these
checks close the obligation without pretending an empty-list comparison supplied that evidence.

## Refusal authority and disclosure

**PASS.** `submitOutcome` scopes the Execution before reading the envelope. For a fresh Outcome,
terminal/cancellation and independent exchange-coordinate checks run before submission-authority
comparison; Effect issues are disclosed only afterwards. Capture may compute issues eagerly, which
does not authorize returning them early. A cancellation-losing record returns its fixed refusal
reason; its key/retained coordinates do not disclose the content issue in the answer.

Design 02 §7's maintained matrix combines four content defects (malformed Effect, duplicate key,
unknown reference, Effect-count excess) with six earlier refusal conditions (stale epoch, wrong base,
wrong Activation, no grant, retired grant, cancellation). It asserts the earlier classification,
excludes the content-code strings from the answer and retained refusal, and checks absent intents
and zero calls. The separate K21-3 suite compares the whole view and includes terminal failure.
Current authorized counterparts
expose the expected issue, so suppressing all diagnostics would fail. Hidden-Execution tests additionally
assert the Effect getter is not read.

The canonical scoped accepted-Outcome replay/conflict lookup intentionally precedes fresh authority;
it neither grants a new submission nor sends again. This existing exception is explicit in
execution-cycle and the replay tests. The review's disclosure conclusion is about content diagnostics
on fresh refusal paths, not a claim that an accepted receipt needs a still-current submission grant.

## Documentation fidelity

**PASS.** Read the Layer-3 ownership chain, not just changed phrases. `execution-cycle` preserves
whole-Outcome acceptance/refusal and now requires dispatch from accepted intents; `mechanisms/actions`
keeps admission/physical attempt/settlement distinct. `concepts/actions` retains the owner-approved
`OPEN(unassigned)` dispatcher question; 002 provides the provisional host-pumped working answer.
`waits` permits same-Outcome references, preserves mixed input-subscription eligibility, and leaves
result matching to K2.3. `lifecycle` preserves terminal fencing and completion accounting.

002's “Effect intent API (K2.1, test mode)” describes the implemented factory, branded admission,
proposal cap/families, immutable ID/receipt, inert slot plus `EffectBinding`, answer order, re-entry,
attempt/report behavior and completion refusal. 017 L-28 acknowledges interrupted prefixes; L-41
keeps the public candidate's observation limitation; L-46 through L-49 state private-test-only access,
inert Effect waits, completion obligations, and absent admission receipts/settlement certainty.
These match the source. Introduced-by/status conventions remain target specification, without claiming
the public SDK shipped K2 admission or result ingress. No Layer-1/2 change is needed.

The declared case-insensitive search, with the inventory's exclusions, yields precisely:
007:78 and :183 (historical K0/K1 scope); `kernel-ownership.md:117` (DX-7/public mode);
`execution-cycle.md:107` and `lifecycle.md:38` (no-Effects profiles); and Kernel `package.json:5`
(private test mode/public refusal). The pinned refusal message and ABL-5 anchor are intentionally
unchanged. The prose-only count typo in finding K21-R01-02 is outside those runtime claims.

## Validation and corpus evidence

### Independently rerun on fresh C

The validation clone was detached at C and clean before/after the three required checks. The
candidate administrative check ran in the separate H review clone. Host: Darwin arm64;
Node `v26.10.0`, npm `11.19.1`, from
`/Users/rex-shih/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin` prepended to PATH.
Dependencies were installed with `npm ci --ignore-scripts --no-audit --no-fund --prefer-offline`.

| Command | Exit | Result |
|---|---|---|
| `npm test` | 0 | 5,469 tests / 580 suites; 5,469 pass; 0 fail, cancelled, skipped or todo |
| `npm run typecheck` | 0 | `tsc --noEmit -p tsconfig.json` passes |
| `node --test --experimental-strip-types packages/kernel/tests/effects-*.test.ts` | 0 | 81 tests / 8 suites; 81 pass; 0 fail, cancelled, skipped or todo |
| `python3 scripts/packet_tools.py candidate --payload 6c7b252f5670b8b2a2286db4c556ac9721983cc0 --head 67f4be7dff21b0b20ec57baccdd3f042c5d75fe4 --spec docs/development/work/K2.1/verification.json` | 0 | `facts_verified`; exact two-file administrative allowlist above |
| Regenerate exported declarations from B and compare with `surface-b.json` | 0 | Byte-for-byte equal |

Setup failures are not hidden: the first sandboxed dependency install encountered registry
`ENOTFOUND` for `zod-to-json-schema`. Its delayed cleanup interfered with an installation retry;
initial check launches then reported `tsc: command not found` / `ERR_MODULE_NOT_FOUND` for `typescript`.
Those are invalid-environment attempts, not passing evidence or candidate failures. After the old
install ended, a clean reinstall completed (190 packages), and all three required commands were
rerun successfully as above. No candidate source was patched to obtain a pass.

### Inspected CI evidence, not rerun in full

Reused [Packet verify run 47052238833](https://github.com/ArrokothI/arrokothi/actions/runs/47052238833)
as explicitly authorized. Downloaded and read `run.txt`, `summary.json`, `verify.json` and stderr;
checked the artifact's actual checkout identity rather than assuming the workflow-dispatch head was C.
`run.txt` names C, Linux x86_64, Node 26.10.0, npm 11.19.1, Python 3.13.18, and exit 0.
Execution interval: 2026-12-03 06:44:12–08:17:38 UTC. `verify.json`: `checks_passed`, 20/20.

Artifact ID `15697988593`, name `packet-verify-6c7b252f5670b8b2a2286db4c556ac9721983cc0`;
GitHub artifact digest `sha256:7b8bd65bc5cf77511be2ce5e50da7d88f66e86592cdc95c82d161971f175838c`.
Downloaded `verify.json` SHA-256 was independently checked:
`b7e74a41614dae6391d302e915645e220dcc7201db103cf3986de7a2134cfb78`.
GitHub reports expiry 2027-03-03; repository owner owns preservation/renewal before expiry. The linked
artifact is the accessible raw evidence; temporary local paths are not its retention mechanism.

- Tool tests: 777. Inventory provenance verified; adoption mappings complete; dimensions reported.
- Mutants: 356 registered, 358 refusal, 238 value-cost killed; no surviving selected mutant.
  Oracle census: 35 comparisons, 35 registered.
- Repository tests 5,469; K2.1 tests 81; archive tests 4; example tests 18, all passing.
- Fault sweep: 87 scenarios, 22,590 runs, zero violations, 25 intercepted operations; four-control
  exit inventory 63/63. The seven attempt scenarios use `attemptDecisions`, not that exit inventory.
- Poison sweep: 71 files / 2,331 tests in each off/count/throw/reenter mode, all passing and zero
  protected-zone firings. These observations do not claim protection from arbitrary host behavior.
- Race search: 456,976 bounded runs (depth 4, eight seeds, bounds 1 and 2), plus 20,000 supplementary
  runs; zero failures, 20 classes and 37 witnesses. Existing K1 race coverage is not a new exhaustive
  Effect-concurrency theorem.
- Typecheck, refusal census, value-cost dimensions/continuations and builder documentation pass.

Inspected the oracle itself: observations include complete Effect views, pending entries, admission
and adapter counts, and direct attempt probes; legal Outcome prefixes and attempt decisions are
separate models. Negative controls corrupt each added observation class. The five new oracle mutants
remain `mechanism_witness`/held for their declared credit, not promoted to conformance evidence.

Structurally comparing `adoption.json` shows 1,199 → 1,211 register entries (twelve appended, previous
entries unchanged); the 1,272 preserved identities/statuses/classifications stay fixed. Regenerated
read/production/reason fields account for the large textual diff, including the new Effect modules
and registrations; no old assertion is removed or hold promoted. The other fixture edits add the
five oracle controls/coverage cases, two source-inventory modules and updated affected test counts.

## Declared search beyond the maintained corpus

These are reviewer-origin experiments on clean C or disposable copies of C, with no payload changes
in the review branch. This section is their reproducible corpus/evidence entry; any maintained runner
or registry additions belong in a subsequent payload, not in H..A. Existing `effects-kit.ts` exports
(`effectKernel`, `openExchange`, `submit`, `effectsOf`, `snapshot`, `dispatchNext`, `effect`, `bytes`)
provide the setup for the following exact finite cases. No generated/random search was claimed.

### Additional input and interaction probes

All **19 cases passed**, with the following inputs and assertions:

| Cases | Construction and distinguishing observation |
|---|---|
| 3 | `effectsPerOutcome` = 1, 2, 256; a list one above the bound has a throwing getter at index 0. Refusal is `capacity_exhausted` with zero getter reads. The same open exchange then accepts exactly the bound's count, creates that many intents, and sends none. |
| 3 | A valid first operation plus a second proposal with family `human_input`, `child`, or `message`. Refusal is `effect_family_unsupported`; the complete Effect view and zero-send count stay unchanged. |
| 1 | Reuse keys `a:b`, `a\|b`, `é`, `e` + U+0301, `😀`, `constructor`, `__proto__` in each of three successive `continue` Outcomes. All 21 Effect IDs are distinct; pumping pending Effects yields 21 distinct attempt IDs, with no local-key alias. |
| 6 | Accept two Effects `a`/`b` and an await binding to `a`; replay with a wrong grant returns the exact receipt. Individually change operation, operation revision, canonical input, second key, proposal order, or binding target. Each yields `duplicate_conflict`, unchanged Effect view and zero callbacks. |
| 4 | Two pending attempts with two nonempty bindings, in one Execution or two Executions reusing `shared`, in both report orders. Cancel the first Execution. Invoke detached `failed('failure-i')`, then contradictory `handedOff()` and duplicate failure. The logical views, intents, bindings, pending lists and every other row stay equal; only the addressed row changes to its first failure. Total adapter calls remain two. |
| 1 | Accept nested input `{ nested: { value: 1 } }`, then zero the original byte array and change the original operation. The adapter sees the captured original operation/input, frozen request/input. Calling detached `failed` with an object whose `message` getter throws does not read it and records only `Action adapter failed`. |
| 1 | Call `createTestEffectCoordinator` with a plain `{ name: 'forged', decide: () => 'admit' }` admission. Construction throws the `declareTestAdmission` requirement; naming a function does not create its brand. |

### Distinguishing mutation experiments

In a disposable Kernel copy, ran the unmodified acceptance/refusal/replay/dispatch/binding suites
first: **5/5 baseline commands exited 0**. Applied each exact-once source replacement separately,
ran `node --test --test-reporter=tap --experimental-strip-types
packages/kernel/tests/effects-<suite>.test.ts`, required exit 1 **and `ERR_ASSERTION`**, then restored
the original bytes. All **seven mutants were killed** by assertions, not loader failures:

| ID | Site and replacement | Suite and observed distinguishing failure |
|---|---|---|
| M1 | `coordinator.ts`: `intents = PrimordialObjectFreeze(built)` → `intents = NO_INTENTS` | acceptance: N=1, N=3 and capture-observer cases |
| M2 | `outcome.ts`: `if (listed(keys, proposalKey))` → `if (false)` | refusal: duplicate-key whole-envelope case and authorized matrix control |
| M3 | `coordinator.ts`: `const already = record.acceptedOutcome(activationId)` → `const already = null` | replay: both exact-replay cases |
| M4 | `coordinator.ts`: swap adjacent `this.#state.apply(plan)` and `this.#invokeAdapter(mode, executionId, intent, attemptId)` | dispatch: own pending row at invoke, adapter re-entry and failure cases |
| M5 | `state.ts`: replace `row.handoff = handoff; row.failure = failure` with `row.handoff = 'pending'; row.failure = null` | dispatch: first-report, two pending rows/both orders, cross-Execution and late-report cases |
| M6 | `coordinator.ts`: binding `effectIdOf(record.executionId, activationId, reference.proposalKey)` uses literal `"wrong"` instead of the reference key | binding: live wait's binding-ID assertion |
| M7 | `coordinator.ts`: replace the `effects !== null && capture.outcome.next.step === "complete" && record.intentCount > 0` condition with `false` | dispatch: completion-obligation table and external-commit-then-failure fixture |

Independently repeated the existing clause-(3) ablation with a stronger count assertion: in a
disposable C copy replace `state.ts`'s unique
`return open === null || open.activation.activationId !== intent.activationId;` with `return true;`,
then run `node --experimental-strip-types --no-warnings packages/kernel/tests/sweep/fault-child.ts
--scenarios 'K2.1 accept'`. Parsed all three results and required respective violation counts
**2, 2, 4**, with every detail containing `Effects probe`. Exit 0 of the checking probe confirmed
that assertion. The fault positions were 860/861 and 861/861 (continue), 768/769 and 769/769 (live
wait), and positions 807/810 through 810/810 for the retired-at-registration wait. Each corresponds to an intercepted
receipt/retired-array append after replay insertion and before exchange resolution. This corroborates
the report's manually observed counts and closes the current design claim; it does not strengthen
the weaker maintained assertion automatically.

New production counterexamples or surviving non-equivalent mutants: **none**. The optional evidence
improvements below retain their exact reproduction and provenance here for the next build/tooling work.
No previous implementation-review finding exists for this packet. The design-check-01 issues are
closed by owner choice 01 and design 02, verified above; design-check-02 had no open finding. No
stop-and-redesign condition fired, and no earlier accepted semantic mechanism was found unfit.

## Findings and required outcomes

No P0, P1 or P2 finding. These are P3 improvements under 006; neither is a condition of this ACCEPT.
They are not owner-supplied supplements.

### K21-R01-01 — P3: assert the ablation's full Post-prefix coverage

- **Location:** C `packages/kernel/tests/effects-ablation.test.ts:41`; governing K21-1 (amended),
  design 02 §1 and 012's oracle scrutiny.
- **Provenance:** implementer self-disclosure, independently confirmed. The maintained test requires
  at least one violation per scenario, not every applicable Post prefix. It could keep passing if a
  future oracle change stopped detecting one of the two/four Post positions.
- **Current impact:** evidence-maintenance weakness only. The independent ablation detects exactly
  2/2/4 positions now, and the source/oracle trace finds no production defect or false atomicity claim.
- **Required outcome when addressed:** carry this entry to TOOLS-02 evidence work, or strengthen
  the test when its oracle changes, to identify every applicable Post position and require its
  attempt-probe failure. Prefer deriving the applicable positions over unexplained magic counts.
  Validation must show the control Kernel passes and disabling detection at one Post position fails.
  No candidate payload change is requested for this acceptance.

### K21-R01-02 — P3: correct the adoption-entry count in the verification narrative

- **Location:** C `docs/development/work/K2.1/verification.json:642` (`limits[1]`).
- **Provenance:** reviewer-found. It says “thirteen register entries”; structural comparison is
  1,199 → 1,211, and implementation-01 correctly says twelve. No preserved entry is replaced.
- **Current impact:** a prose count typo, not a false pass, altered threshold, missing criterion or
  credit promotion. The actual fixture, candidate checker and composed verification agree.
- **Required outcome when addressed:** use “twelve” when this spec is next revised, or retain this
  correction with the sealed evidence if it is archived unchanged. Recompute the B..C register delta
  before quoting it. Do not change historical run results or append a fictitious thirteenth entry.

Third-party review: no dependency added by B..C, and no copied/adapted third-party implementation
identified. The prior-art reports informed counterexample shapes; this review grants no license
clearance from a reference alone. No third-party material is incorporated by this review record.

## Verdict and transcription

**ACCEPT candidate H `67f4be7dff21b0b20ec57baccdd3f042c5d75fe4`, payload C
`6c7b252f5670b8b2a2286db4c556ac9721983cc0`, over B
`4c66af477f4380cd33101ecdc1fbc441ef04728c`.** All K21-1 through K21-8 PASS under the owner amendments.
This is independent acceptance of the reviewed candidate, not of a future integration or this
recording commit. No source portion is BLOCKED.

007 transcription: **K2.1 — ACCEPTED**; link review 01 and record H/C, 8/8 criteria, successful
fresh-C tests/typecheck/Effect tests, reused Packet verify run 47052238833, and the two optional P3
notes. Final cleanup, owner discussion and integration remain pending; `next_release: none`.
The two recording commits contain only this authentic review and that status transcription.
No correction brief is needed, no semantic/payload fix is made here, and K2.2 is not released.

ACCEPT
