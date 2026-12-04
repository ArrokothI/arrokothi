# Design 01 — K2.1

Written 2026-12-02 by the implementer, a Claude Code desktop session (`claude-opus-5-5`), for the
GPT-6 design check. It answers [brief 01](brief-01.md) under [release 01](release-01.md). No code
exists yet. Base B: `4c66af477f4380cd33101ecdc1fbc441ef04728c`, main after the release merge
(PR #76), on branch `claude/k2.1`.

## Mechanism

**Two modes, one class.** `new ExecutionCoordinator(options)`, the public entry and the SDK host's
constructor, stays in *K1 mode*. It refuses any non-empty `effects` list through today's
`refuseEffects`, byte for byte, with the same message. `inspectEffects` answers with empty lists,
and `pendingEffects` and `attemptEffect` refuse by name through `refuseUnsupportedSurface(…, "K2.2")`.
*Effect mode* exists only through `createTestEffectCoordinator(options, { admission, adapter,
effectsPerOutcome })`. That function lives in a new module, `src/test-admission.ts`, which `index.ts`
does not re-export and the package `exports` map (`"."` only) does not reach. It accepts only an
admission made by `declareTestAdmission(name, decide)` in the same module, branded through a
module-private `WeakSet`. Anything else throws at construction. The public constructor never reads
an admission, adapter or Effect option (decision 1).

**The proposal.** In Effect mode `OutcomeEnvelope.effects` holds `EffectProposal { proposalKey,
family, operation, operationRevision, input }`. `family: "operation"` covers service calls and
governed reads, the operation-invoking family. `human_input`, `child` and `message` are refused by
name (`effect_family_unsupported`, naming communication as owner); other values are `unsupported_form`
(decision 2). Capture follows the Emission pattern. The list length is checked against
`effectsPerOutcome` (default 256) before any element is read (`capacity_exhausted`, after the
Emission check). Each element is read once, own fields only, with unknown fields refused
(K1.2-DEC-1). The three texts use the identity-text rule, `input` is one canonical-bytes value root
measured on its own (BINDING-01), and a repeated `proposalKey` is `duplicate_key`. `CapturedEffect`
joins the Outcome's injective content identity, so exact replay and conflict cover Effects.

**Same-Outcome references.** In Effect mode a dependency alternative of the `await` wait may supply
`effect: <proposal key>` in place of `correlation`. Supplying both is `conflicting_selector`, and the
reference counts as one selector toward the 256-selector bound. Capture resolves the key against the
same envelope's captured Effects, and an unknown key is `unknown_effect_reference`. In K1 mode
`effect` is an unknown field, as today.

**Completion.** In Effect mode, a `complete` or `fail` proposing Effects is refused
(`terminal_step_proposes_effects`). A `complete` while the Execution holds any intent is also refused
(`completion_obligations_outstanding`), because nothing in K2.1 can give an intent a known
disposition. Both refusals are `malformed_envelope` content issues, so no public classification is
added. See [suspect design 2](#suspect-design) and [Q-B, Q-C](#questions).

All of the above are content-group issues. They decide a refusal only after the terminal fence, the
per-coordinate exchange checks and submission authority, in today's order (K12-R11-ORDER-01). Capture
stays eager and discloses nothing before authority (DEC-10).

**Commit.** `#accept` builds one frozen `EffectIntentRecord` per captured Effect, in proposal order:
`{ effectId, proposalKey, activationId, operation, operationRevision, input, receipt }`. The receipt
is the Outcome-acceptance receipt, because this is the same decision. `#accept` rewrites each
`effect` reference to `correlation: <Effect ID>` in the accepted wait. The records go into the
retained replay record, `AcceptedOutcome.intents`. The existing commit statement
`mapSet(record.acceptedOutcomes, activationId, stored)` therefore installs every intent and the
replay entry at once. `#applyOutcome` gains no statement and `OUTCOME_APPLY` is unchanged. The bound
wait travels in `liveWait`/`retired`, which are existing writes. `AcceptedAlternative` keeps its three
fields, so W-1's accepted grammar and eligibility are unchanged.

**Identities.** These follow K1.1's rules: pure functions of accepted identities, injective
`packIdentity`, no shared counter (K11-R12-ID-01, K1.2-DEC-4).

| Identity | Value | Domain and distinctness |
|---|---|---|
| Proposal key | Runtime text, unique within one Outcome's Effects | Local name; never an ID |
| Effect ID | `effect-` + `packIdentity([executionId, activationId, proposalKey])` | One logical request (ID-5). Unique per Execution because one Outcome is accepted per Activation ID, Activation IDs are minted per Execution, and keys are unique within an Outcome. Global by ID-1. Strictly longer than its own key, so it never equals it. The prefix separates it from `emission-` and `result-` |
| Attempt ID | `effect-attempt-` + `packIdentity([effectId, "<ordinal>"])` | One physical attempt. The ordinal is per Effect and always 1 in K2.1; later retries mint new IDs without a new scheme |

Kernel-internal code types the two new IDs as branded strings (`EffectId`, `ActionAttemptId`), which
answers [research §1](../../research/2026-11-14-apache-spark-lessons.md#1-commit-arbitration-nine-years-on-one-small-component)'s
SPARK-10381 precondition at low cost. Views expose plain strings.

**Records** (state-records and plan):

| Record | Lives in | Mutability | Written by |
|---|---|---|---|
| Intent (logical action) | `AcceptedOutcome.intents` inside `ExecutionRecord.acceptedOutcomes` | Frozen | The Outcome plan's existing replay-index insert |
| Binding | The intent's `proposalKey`/`effectId` pair, plus the accepted alternative's `correlation` | Frozen | The same decision |
| Attempt | New `ExecutionRecord.actionAttempts: ActionAttempt[]`: `{ attemptId, effectId, ordinal, admittedBy, handoff, failure }` | `handoff` and `failure` only, once, from `"pending"` | New plans `action_attempt` (append) and `action_report` (first report) |

`action_attempt` is refused by the owner (`STALE_PLAN`) unless the Execution is not terminal, the
Effect ID is in a committed Outcome whose exchange is no longer open, and no row exists for it.
`action_report` is refused unless its row exists and is pending. It runs on terminal records, like
delivery settlement. Neither plan changes a governed field, so neither evaluates P (as for delivery and
settlement). Attempt rows carry no receipt and consume no acceptance position. The `effect_admission`
receipt arrives with K2.2's admission decision ([Q-E](#questions)).

**Dispatch** (host-pumped, like timers; the Kernel has no scheduler):
- `pendingEffects()` lists `{ executionId, effectId }` for intents that are committed (the exchange is
  resolved), belong to a non-terminal Execution, and have no attempt row.
- `attemptEffect({ executionId, effectId })` takes no caller, like `fireTimer`:
  1. Read the key's own fields once.
  2. Answer without recording: `unknown_effect`, `not_committed`, `execution_ended` or
     `already_attempted`.
  3. Call the admission's `decide(intentView)`, passing a frozen Kernel-built view. Only an exact
     `"admit"` proceeds. Anything else, including a throw, answers `withheld` and records nothing (it
     fails closed, like `isSafeToReplace`).
  4. Re-establish step 2's checks after the callback (K1.2-DEC-19). Bind the basis, form
     `action_attempt` and apply it.
  5. In `#invokeAdapter`, build a frozen `ActionRequest` from the committed intent and the new row
     (`executionId, effectId, attemptId, operation, operationRevision, input`). Hand it to
     `adapter.invoke(request, report)` with a fresh frozen `ActionReport { handedOff(), failed(reason) }`.
  6. Return `{ attempted: true, attemptId, handoff }`.

The adapter boundary copies the [delivery reporting boundary](../../../../mental-model/mechanisms/execution-cycle.md#delivery-reporting-boundary):
`invoke` returns `undefined`, which is never read; the first report wins and a synchronous throw is
an implicit `failed`; the methods work without a receiver; `boundDiagnostic` bounds the reason, with
the fixed text `Action adapter failed`; and a late report updates only its own row. `handedOff` reports the adapter call, not the external action. `failed` proves neither non-execution
nor permission to try again. K2.1 has no retry: one attempt per Effect, and certainty stays K2.3's.

**Inspection.** `inspectEffects(caller, executionId)` is scoped like `inspect`, so a hidden Execution
answers as unknown. It returns `{ intents, attempts }`, with intents walked from the replay index in
acceptance order. `ExecutionView`, `OutcomeAccepted`, `RefusalClassification` and
`CoordinatorOptions` are unchanged, so the SDK surface does not move. The binding shows as the wait
view's correlation equal to an intent's `effectId`.

## Why each criterion closes

**K21-1 (one atomic decision).** Every intent is built in `#accept` from the capture and Kernel data
before `apply`. It enters state only through the retained replay record, which the existing commit
inserts in one statement. No callback runs in `apply`: plans hold no function, and `state.ts` reaches
no Driver, admission or adapter module. Acceptance has no path to the admission or adapter, which only
`attemptEffect` calls. An envelope getter runs before every check (DEC-10). Every observer therefore
sees all the facts or none.

Tests: `inspect` and `inspectEffects` before and after acceptance with N = 0, 1 and 3 move together,
and a getter that inspects during capture sees the "before" state. The fault sweep gains accepting
scenarios ("continue with two Effects", "await bound to an Effect") and refusing ones. Its
observation adds `inspectEffects` and a `pendingEffects` probe, and `CHECKS.applyModel` derives
intents from the replay-index insert. For faults inside the apply window the oracle requires intents
present exactly when the prefix includes that insert, and `pendingEffects` empty for every prefix
that stops before the exchange is resolved.

One limit stays. Under [L-28](../../017-known-limitations.md), a faulted prefix can already show
acknowledgment or progress without the replay record, and now equally without intents. The sweep
shows that intents never appear apart from their accepted record. Whole-commit atomicity under host
faults stays K3's.

**K21-2 (whole-envelope refusal).** Malformed Effects, duplicate keys and unknown references are
content issues. A refusal returns before `#accept`, so no intent is built, and the refused Outcome
is not in the replay index, which is all the dispatcher reads. Tests cover Effect 2 malformed
(missing `operation`; non-canonical `input`), a duplicate key and an unknown key. Each shows
`malformed_envelope` with its code, empty intents, inspection unchanged but for the refusal record,
`pendingEffects` empty, and admission and adapter spies at 0 after the host pumps every pending Effect.

**K21-3 (stale or invalid dispatches nothing).** The existing refusal order runs before `#accept`.
A CX-6 losing record keeps captured content but is not in the replay index. There is one test per
class, with Effects in Effect mode and the same spies:
- `stale_exchange` after a takeover (epoch 1's Outcome);
- `unauthorized_submission`, with no grant and with a retired grant;
- `cancellation_terminal_conflict`;
- `terminal_destination` after `fail`.

**K21-4 (exact replay).** The replay lookup precedes all validation and returns the retained
decision. Intents exist only inside that one retained record, keyed by Activation ID, so a replay can
add none. Tests accept two Effects, attempt one, then replay: `replayed: true` with the same receipt
object, `inspectEffects` deep-equal, `pendingEffects` and spies unchanged. A changed `input` is
`duplicate_conflict` and adds nothing. This matches the worked trace's step 4.

**K21-5 (dispatch from accepted records; attempt first).** `attemptEffect` reads intents only
through the owner's reader over the replay index, and it applies `action_attempt` before
`#invokeAdapter` runs. An adapter that calls `inspectEffects` inside `invoke` sees its own pending
row, with its attempt ID and Effect ID.

Structural guard: `src/effect-dispatch.ts` (request building, answers, the report capability)
imports nothing from `outcome.ts`, so no proposal type is reachable. A source check like
`control-commits.test.ts` finds exactly one `invoke(` call site, in `#invokeAdapter`, reached only
after `this.#state.apply` of an `action_attempt` plan. `index.ts` and `packages/sdk/src` import
nothing from `test-admission.ts`, and K1 mode refuses `attemptEffect` and `pendingEffects` by name.

**K21-6 (one failure disturbs nothing else).** `action_report` writes two fields of its named row and
nothing else. `action_attempt` only appends. Intents are frozen inside the replay record. The
one-attempt rule holds twice: the owner refuses a second row, and the coordinator answers
`already_attempted`. Nothing retries, because the Kernel has no scheduler.

Tests: E1 hands off and E2's adapter throws. E2's row is `failed` with the fallback reason, E1's row
is unchanged, both intents remain, `attemptEffect(E2)` answers `already_attempted` with the adapter
count unchanged, and `pendingEffects` excludes E2. Also: a bounded `failed(reason)`; SPARK-39195,
where the adapter records an external commit and then reports `failed` (the row is `failed`, no
second attempt is made, the view claims no certainty); report-then-throw and throw-then-late-report;
a late report after cancellation updating only its row; and an admission or adapter reentering
`attemptEffect` for the same Effect, which gets `already_attempted`.

**K21-7 (same-Outcome binding).** Capture resolves each reference within the envelope, and `#accept`
writes the bound Effect ID. Tests: the live wait's alternative `correlation` equals
`intents[i].effectId`, which differs from `proposalKey`; an unknown or duplicated key refuses
(K21-2), and so does `effect` plus `correlation`; application input carrying that correlation does
not wake the wait (W-7); and the wait ends by `fireTimer` at its deadline or by cancellation
(decision 3).

**K21-8 (current claims true).** A bounded text review covers the three owners, plus `waits.md` (the
`effect` reference) and `lifecycle.md` (the "K1 has no Effects" line). It covers 002 (summary, a new
"Effect intent API" section, the Outcome API's Effect sentence) and 017: L-41 rewritten, and new
limits for the test-admission boundary, waits ending only by deadline or cancellation, completion
blocked while intents exist, and attempt rows with no admission receipt or certainty. It also covers
the `index.ts`, coordinator and `outcome.ts` headers, the coordinator's CX-3 comment, the package
description, `rewrite-index.md` (the OA/EF row and the "before K2.1" row), `sources.md` row 21 and
`kernel-ownership.md` DX-7.

Spec pages lose "K1 refuses Effects" status text and gain none. The grep is
`grep -rniE "refuses? Effects|Effects are K2's|Effects belong to K2|supports no Effects|K1 has no Effects"`.
Its declared scope excludes `docs/development/work/`, the archive, and the E1-pinned
`tests/conformance/k0`, `tests/conformance/k0-candidate` and `tests/fixtures/k0`. Those describe the
K1 world and cannot change (bounds, decision 5). It also excludes 007's K0/K1 scope rows. Every
remaining hit must describe K1 mode accurately ([Q-F](#questions)).

## Accepted designs relied on

| Design | Fit | Note |
|---|---|---|
| Outcome acceptance order, one synchronous build-then-apply commit (OA-2–OA-5, K1.2-DEC-10, decision-02) | Fit | Effects join the content group and the existing commit |
| Plans and the state owner (COORD-REFACTOR-01), `basis`, data-only plans | Fit | Two new plan kinds, with owner guards |
| Delivery reporting boundary (K1.1-correction-01, KC1-ARCH-1) | Fit | Template for `ActionReport` |
| Emission IDs (K1.2-DEC-4), `packIdentity`, no shared counter (K11-R12-ID-01), ID-1, ID-5 | Fit | Effect and attempt IDs |
| Reentrant callbacks are revalidated (K1.2-DEC-19) | Fit | Admission and adapter callbacks |
| W-1/W-2, trusted-category eligibility (W-7), inert alternatives (L-21) | Fit | `effect` is declaration-only; the accepted grammar is unchanged |
| Fault sweep oracle, `OUTCOME_APPLY`, [L-28](../../017-known-limitations.md) | Fit, with the limit above | The oracle model grows; the commit sequence does not |
| Refuse-by-name surfaces (`unsupported.ts`) | Fit | K1 mode's dispatch methods |
| Unknown fields refused (K1.2-DEC-1); CX-6 losing records | Fit | — |
| Coordinator comment: "EF-2 refusal is CX-3's first half" | **Unfit after K2.1** | Root fix in suspect design 2 |

Prior art: research §1–§2 (Spark) and [§5 fencing](../../research/2026-10-02-canonical-bytes-kernel.md#5-single-writer-fencing-and-takeover)
were read as background only. Nothing is copied or adapted, so no licence obligation arises.

## Corpus

- **Kept unchanged and green:**
  - every `packages/kernel/tests` file, including those that pin EF-1/EF-2 (Q5), and both sweeps;
  - `tests/conformance/k0` and `k0-candidate`. No change under either is needed:
    - the candidate builds the public coordinator, which stays in K1 mode;
    - `refuseEffects`, ABL-5's anchor (exactly once in `outcome.ts`) and the message
      `Effect proposals are not supported before K2` stay byte-for-byte;
    - `ExecutionView`, `OutcomeAccepted` and `CoordinatorOptions` are unchanged, so `effectIntents: []`
      stays a true constant for that assembly.
- **New named regression tests:** each K21 case above, one file per criterion family
  (`effects-acceptance`, `effects-refusal`, `effects-replay`, `effects-dispatch`, `effects-binding`,
  `effects-surface`), with the test admissions declared by name (`k21.<case>`).
- **Sweep additions:**
  - fault scenarios and exits for the Effect-mode accept and refusal paths and for `attemptEffect`.
    The permitted decisions are B; the row pending with the fault thrown (fault at capability
    construction); and the row failed with the fallback (fault inside the adapter). They mirror
    `CHECKS.deliveredAt`;
  - poison-catalog entries for the new calls;
  - the new modules added to the zone inventory (DEC-8/9).
- **Witness:** SPARK-39195 ([research §1](../../research/2026-11-14-apache-spark-lessons.md#1-commit-arbitration-nine-years-on-one-small-component)).

## Answers to the brief's questions

1. **Effect ID.** See *Identities*. The key is local text, the Effect ID is the logical request in
   the Execution's domain, and the attempt ID is one physical try under it. They have separate
   prefixes and nesting, and no counter is shared across Executions.
2. **Record shapes.** See *Records*. The intent and binding live in the retained replay record. The
   attempt is its own row list on `ExecutionRecord`.
3. **The atomic decision.** Extended in `#accept` (build) and in the retained record that
   `#applyOutcome` already inserts. The sweep newly covers Effect-mode scenarios, an observation of
   `inspectEffects` and `pendingEffects`, the intent-iff-insert and not-dispatchable prefix rules, and
   `attemptEffect`'s exits.
4. **The dispatcher contract.** The host calls it, and it reads only committed intents through the
   owner's reader. It may write one `action_attempt` row per Effect and that row's first report. A
   failure updates only its own row (K21-6).
5. **Tests that pin EF-1/EF-2** are all kept unchanged, because they run in K1 mode:
   `outcome-acceptance.test.ts:177,347,565–572,615–623`, `submission-authority.test.ts:342–471`,
   `aggregate-refusal.test.ts:135–140`, `outcome-partial-claim.test.ts:80`,
   `poison-catalog.test.ts:209`, `waits-eligibility.test.ts` (header), k0-candidate
   `conventions.test.ts:446–456` and ABL-5, and the K0 `effect-refusal…` scenarios. Comments that call refusal a property of the whole Kernel (`outcome-acceptance.test.ts:623`, the
   coordinator's CX-3 note) are reworded to name K1 mode. Each pinned behaviour gets an Effect-mode
   sibling.

## Suspect design

1. **Is the dispatcher its own concept?** Working answer: no. "Action dispatch" is the Kernel's
   admission-and-attempt step, which the host triggers as it fires timers, while the trusted adapter
   sends. Each rule it needs is already owned: the intent is an accepted record, admission records the
   attempt before the send, and the attempt is fenced apart from the writer epoch (concepts/actions,
   authority). In process, the attempt row is the dispatch-ownership claim. Ownership across processes or
   restarts is K3's. A new concept would be a third place for these rules (the duplication hazard).
   If the owner agrees, the OPEN marker is replaced by one sentence saying so. Otherwise it stays with
   this answer recorded in 002.
2. **EF-2's "a `complete` proposes no new Effect".** This was never EF-2's rule. Worksheet EF-2 is
   K1's envelope refusal, while the completion rule is CX-3 / [lifecycle § completion](../../../../mental-model/mechanisms/lifecycle.md#completion-is-an-accounting-check).
   The coordinator comment merged them because one blanket refusal implemented both. After K2.1, K1
   mode still refuses first through EF-1/EF-2, so its behaviour is unchanged. Effect mode enforces
   lifecycle's rule as the completion accounting check: no new Effects on `complete`, and,
   conservatively, no `complete` while any intent exists, until K2.3 defines known dispositions. The
   comment and test names are re-attributed to CX-3.
3. **Admission before K2.2.** Decision 1 settles it: the hook is the only path to an attempt, its only
   implementation is a branded test admission, and neither the public entry nor the SDK can reach it.
   K2.2 replaces `declareTestAdmission` with real admission and adds the admission receipt. No K2.1
   path sends without passing the hook.

## Questions

- **Q-A.** Accept the working answer to suspect design 1, with the OPEN marker replaced, or keep the
  marker?
- **Q-B.** In Effect mode, `complete` is refused while any intent exists until K2.3. An Execution that
  proposed an Effect can then end only by `fail`, cancellation or deadline. Confirm?
- **Q-C.** No admission after any terminal state. Lifecycle already fences admission at cancellation;
  K2.1 extends that to COMPLETED and FAILED as a working answer. Consequently `fail` with new Effects
  is refused instead of creating intents nothing may admit. Confirm, or accept such intents as
  never-admitted?
- **Q-D.** Binding target: `correlation = Effect ID`, following concepts/core.md's sketch
  (`{ correlation: "publish-P" }` for "the publication result for intent P"). This commits K2.3's result
  Event for an Effect to carry its Effect ID as correlation. If the owner reads that as a K2.3 decision
  not to take now, the alternative is a fourth accepted selector field `effectId`, which changes
  `waits.md`'s grammar. The K2.1 criteria close either way.
- **Q-E.** Attempt rows carry no receipt and no acceptance position until K2.2's admission decision.
  Confirm?
- **Q-F.** Confirm K21-8's declared grep scope, which excludes the E1-pinned K0 suites and fixture.
