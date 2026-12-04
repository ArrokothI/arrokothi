# Design 02 — K2.1

Written 2026-12-02 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.1` at
`a7b72241`; base B unchanged, `4c66af477f4380cd33101ecdc1fbc441ef04728c`. It answers
[design check 01](https://github.com/ArrokothI/arrokothi/blob/c095cb95/docs/development/work/K2.1/design-check-01.md)
(NOT APPROVED of `e4064a42`) by applying [owner choice 01](owner-choice-01.md)'s ten decisions
without reopening them. No code exists yet.

**Kept from [design 01](design-01.md) by reference** unless replaced below: the proposal shape and
capture; the identities; the records (intents in the retained replay record, attempts in
`ExecutionRecord.actionAttempts`); the `action_attempt` and `action_report` plans and owner guards;
the adapter's reporting boundary; the completion refusals; the byte-for-byte K1-mode refusal path;
the corpus; and the answers to the brief's five questions. **Replaced:** the fault claim (§1), the
binding (§2), the wait limitation (§3), the public-class methods (§4), the dispatch steps (§5) and
Q-A to Q-F (§8).

## 1. Fault claim and sweep oracle (decision 1; D01-CHK-01)

**The claim** is K21-1 as owner choice 01 amends it. An accepted Outcome's intents are recorded in
the same in-process commit as its acknowledgment, progress, emissions and next state, and no
fault-free observer sees one without the others. Under the fault sweep, bounded by L-28, the table
below states what each observer may do after each prefix, and no attempt or send comes from an
Outcome whose commit did not complete. Writing intents with the replay insert is **not** called
whole-Outcome atomicity, and no transaction mechanism is added.

**Why the protection fits within L-28.** K2.1 adds no statement to `#applyOutcome`'s commit. Intents
and bindings (§2) live in the frozen `AcceptedOutcome` that the existing `acceptedOutcomes` step
inserts in one `mapSet`, and the wait travels in the existing `retired` and `wait` steps. The
oracle's model (`outcomeLadder`) holds that a fault lands only at a statement calling an intercepted
built-in ("plain writes call nothing"). Every such statement in `OUTCOME_APPLY` precedes the plain
writes `registrations`, `wait`, `readiness`, `activation` and `state`. So **no faulted apply ever
runs `activation`**, the write that resolves the Outcome's exchange.

The dispatcher's eligibility rule uses exactly that fact. An intent is *committed* when (1) its
Outcome is in the replay index, (2) its Execution is not terminal, and (3) the open exchange is not
that Outcome's exchange. Only the Outcome and cancellation arms clear an open exchange (`state.ts`).
A takeover keeps it, a dispatch needs none open, and a cancellation is terminal. So only a completed
commit satisfies (3) while (2) holds.

**Per-prefix behaviour.** Prefix classes use the oracle's step names. *Pre* means a fault at or
before `acceptedOutcomes`, including inside that `mapSet`. *Post* means a fault at `receipts`,
`history`, `timeout` or `retired`. No fault can land later, so every run is Pre, Post or complete.

| Observer | Pre | Post | Complete |
|---|---|---|---|
| `inspect` | The existing L-28 ladder | The existing ladder. `registrations`/`wait` are unwritten, so the generation a binding names is neither live nor retired | Reference |
| `inspectEffects` | Intents, bindings and attempts as before the call | Every intent and binding of the Outcome; attempts unchanged | Reference |
| Exact replay | No replay record, so the retry is fresh, as in K1 under L-28. Its intents get the same Effect IDs (a pure function), so if the owner admits the retry they commit once; otherwise the owner refuses (L-28) | Returns the retained decision. Its receipt evidences that record only, not a completed commit (L-28, as K1) | Replay |
| `pendingEffects` | Unchanged | Unchanged; the exchange is still open | Lists the intents |
| `attemptEffect` | `unknown_effect` | `not_committed` | Eligible |
| Later decisions | As the K1 ladder | A takeover keeps the exchange open. A different Outcome for that Activation is `duplicate_conflict`. `dispatch` is refused (still `RUNNING`). A cancellation makes it terminal, after which `execution_ended` applies permanently. The intents are retained and never attempted | Normal |

**The oracle.** After today's view and probes, the observation adds the facade's `inspectEffects`
(intents, bindings, attempts) and `pendingEffects`. Last comes an attempt probe: for each Effect ID
in the reference decision, `attemptEffect` through a counting admission that admits and a counting
adapter that hands off, recording the answer and both counts. Running last, it changes nothing the
earlier probes see. Expected values:
- Pre: Effect data and pending as in B; probe `unknown_effect`, 0/0.
- Post: B plus the reference's intents and bindings; pending as B; probe `not_committed`, 0/0.
- Complete: probe attempted, 1/1.
- Admission and adapter calls during the target call: 0 everywhere, since acceptance never calls them.

`CHECKS.applyModel` derives intents and bindings from the `acceptedOutcomes` element. The new checks
`effectsView`, `pendingSet`, `attemptProbe` and `noSendDuringCall` join `CHECKS`, so the oracle-mutant
runner disables each in turn. Negative controls in `fault-oracle.test.ts`: an intent in a Pre
observation; an attempted probe or an adapter count of 1 in a Post one. Removing eligibility clause
(3) from the source must make the sweep fail at every Post prefix of every Effect scenario.

**Scenarios** (Effect mode): continue with two Effects; await bound to an Effect, live and retired
at registration (a mixed wait with a queued eligible input); §7's refusals; §5's `attemptEffect` exits.

## 2. Provisional binding (decision 2; D01-CHK-05, Q-D)

**Declaration.** In Effect mode only, a dependency alternative may be exactly
`{ effect: <proposal key> }`. Adding `eventIdentity`, `kinds` or `correlation` is
`conflicting_selector`, and an unknown key is `unknown_effect_reference`. The reference counts as one
selector and joins the captured wait's content identity. Its type lives in the internal Effect
module; the exported `DependencyAlternative`, `WaitDeclaration` and `AcceptedAlternative` are
unchanged (§4).

**Accepted representation.** The alternative's slot in the accepted wait becomes the **inert form**
`{ eventIdentity: null, kinds: null, correlation: null }`. `matchesAlternative` already never
matches it, and trusted-category eligibility never reaches it (W-7). The declaration's length,
indices and non-emptiness, W-1's three-field accepted grammar and every K1 eligibility and selection
rule are kept. No correlation value is chosen. The binding itself is an isolated, frozen record
`EffectBinding { generation, dependencyIndex, proposalKey, effectId }`. It is retained in
`AcceptedOutcome.bindings` and committed by the same replay insert as the intents, so it is an
accepted fact whether the wait stays live or retires at registration. Only `inspectEffects` reads it.
One internal module builds it, and no eligibility, selection or successor code reads it.

**Provisional status** (002, 017, module header): K2.1's test-mode representation, not a
result-Event field or a W-1 selector. K2.3 may replace the slot and the record; nothing persists.

## 3. Waits (decision 3; D01-CHK-06)

The Effect dependency has no result ingress in K2.1. A wait whose only arms are Effect dependencies
ends only by its deadline or by cancellation (the Execution deadline is a cancellation). Input
subscriptions in a mixed wait keep waking it under W-7. Neither deadline settles an Effect or clears
its completion obligation.

Tests: a mixed wait with an eligible input already queued retires at registration (`woken`), with
its binding in `inspectEffects`; a mixed wait is woken while waiting by an arriving input; an
Effect-only wait ignores application input carrying any correlation or kind, including the Effect
ID's text, and expires by `fireTimer` at its deadline (`READY`, binding retained); an Execution
deadline cancels; after either deadline, `complete` is still refused (§8).

## 4. Internal facade and surface test (decision 4; D01-CHK-07)

`createTestEffectCoordinator(options, { admission, adapter, effectsPerOutcome })` lives in an
internal module that `index.ts` does not re-export. It returns a frozen `{ coordinator, effects }`,
where `effects` is the facade with `inspectEffects(caller, executionId)`, `pendingEffects()` and
`attemptEffect(key)`. The coordinator holds its Effect machinery only in `#private` members, which add no prototype or
static property. `coordinator.ts` publishes one internal installer, not re-exported by `index.ts`,
that accepts only an admission branded by `declareTestAdmission`. Design 01's public methods and
their refuse-by-name behaviour are withdrawn.

**Surface test (`effects-surface.test.ts`)**, each check deterministic against a value pinned from B:
1. the runtime export names of `@arrokothi/kernel`;
2. `Object.getOwnPropertyNames` of `ExecutionCoordinator.prototype` and of the class, and the
   constructor's `length`;
3. every exported symbol's full structural type text from `index.ts`, printed by a
   TypeScript-compiler-API script and compared with a JSON snapshot the same script generated at B
   (the reviewer regenerates it at B);
4. construction paths: getter spies show the public constructor reads only `driver`,
   `mailboxCapacity`, `emissionsPerOutcome` and `clock`. With working `admission`, `adapter` and
   `effects` members added, an Effect Outcome is still refused with the K1 message, and no spy runs;
5. the import graph: the factory module is imported only from `packages/kernel/tests/`, the installer
   only by that factory, and `packages/sdk/src` imports neither.

## 5. Re-entry guard and dispatch steps (decision 5; D01-CHK-02; K21-5 additions)

`attemptEffect({ executionId, effectId })` answers in this fixed order and records nothing for any
answer before step 6:
1. `unknown_effect`: the Execution is unknown, or no replay record of that Execution holds the ID.
2. `execution_ended`: the Execution is terminal (decision 8).
3. `not_committed`: §1 clause (3) fails.
4. `already_attempted`: a row exists.
5. `admission_in_progress`: the ID is in the coordinator's in-flight set. This is the finite guard.
6. The ID is added to the in-flight set. `decide(view)` runs, and the ID is removed in a `finally`
   on every exit. Anything other than exactly `"admit"`, including a throw, is `withheld`.
7. Steps 1–4 are re-checked after the callback (K1.2-DEC-19). The basis is bound, and the
   `action_attempt` plan is formed and applied.
8. The adapter is invoked as in design 01.

The in-flight set is a coordinator-private call guard, not accepted state: no intent, admission or
attempt, no ordinal consumed, never inspected. Re-entry is finite: a same-Effect inner call returns
at step 5 without calling the hook, and each Effect is in flight at most once. No row exists before
the hook admits.

Tests:
- same-Effect re-entry, once and 100 times: every inner call answers `admission_in_progress`, the
  hook runs once, and the outer call makes one row and one send;
- other-Effect re-entry: E2 is attempted inside E1's hook, and each ends with one row and one send;
- a hook that refuses or throws answers `withheld` with no row, and a later call runs the hook again,
  so the guard was cleared;
- a hook that cancels the Execution, or submits a `fail` Outcome for its open exchange, leads to
  `execution_ended`, zero rows and zero adapter calls;
- re-entry inside `invoke` answers `already_attempted`.

K21-5's added direct calls (the Effect ID a *refused* proposal would have had; a real Effect ID with
another Execution) both answer `unknown_effect` with zero hook and adapter calls.

## 6. Report isolation and the unknown external result (decision 5; D01-CHK-03)

Each `ActionReport` closes over the immutable `{ executionId, effectId, attemptId }`. The
`action_report` arm resolves the row by `attemptId`, checks its `effectId` and refuses unless that
exact row is pending; nothing reads a current-attempt pointer, a shared ordinal or the latest row.

**Trace.** The adapter retains both capabilities without reporting: (1) attempt E1, leaving R1
pending; (2) attempt E2, leaving R2 pending; (3) `R1.failed("late")` while E2 is pending; (4)
`R2.handedOff()`. After each step the whole other row, both intents, both bindings,
`pendingEffects` and the attempt count are unchanged. The trace is repeated in reverse order, and
across two Executions that reuse one proposal key (both attempts ordinal 1). It also covers
duplicate reports, which are inert, and a late report after `cancelExecution`, which updates only
its row. No report re-opens eligibility or allocates an attempt
([SPARK-6614](https://issues.apache.org/jira/browse/SPARK-6614)'s shape).

**The unknown external result.** `ActionAttemptView` gains `evidence: "none"`, constant in K2.1: no
evidence of the external result has been accepted, so it is unknown. `handoff` stays operational;
`failed` reports the adapter call, establishes no external failure and authorizes no retry.
Responsibility shows as `complete` refused while the intent exists (§8). K2.3 replaces `evidence`
with settlement; it is a view field, not a certainty dimension.

**SPARK-39195 fixture** ([primary description](https://github.com/apache/spark/pull/36564)). The
adapter records an external commit and then reports `failed`. The row is `failed` with
`evidence: "none"`; the commit and adapter-invocation counts are both 1; `attemptEffect` answers
`already_attempted`; `pendingEffects` excludes the Effect; and `complete` is refused.

## 7. Refusal confidentiality (decision 5; D01-CHK-04)

Every case runs in Effect mode. Each *content fault* (Effect 2 malformed; a duplicate proposal key;
an unknown reference; `effectsPerOutcome + 1` Effects) is combined with each early refusal:
- current coordinates with no grant, and with a retired grant: `unauthorized_submission`;
- a superseded epoch, a wrong base and a wrong Activation: `stale_exchange`;
- a cancelled Execution: `cancellation_terminal_conflict`.

Neither the returned reason nor the retained refusal may contain a content code (`duplicate_key`,
`unknown_effect_reference`, `effect_family_unsupported`, `conflicting_selector`,
`capacity_exhausted`) or the operation, key or input text. A malformed cancelled proposal is not
indexed, and a well-formed losing record exposes only coordinates and the fixed reason
(`LosingOutcomeView`), so it is no route for content. The fresh equivalent case, with current
coordinates and grant, then shows the content code. `submitOutcome` and the facade's
`inspectEffects` both answer a hidden Execution with `unknown_destination` before reading content.
Exact replay stays the documented exception to needing the grant (§9).

## 8. Owner decisions 6–10

- **Q-A, decision 6.** The `OPEN(unassigned)` marker stays; 002 records the working answer (a
  host-pumped facade method plus exact attempt ownership; dispatch-epoch ordering K2.2's, persistence K3's).
- **Q-B, decision 7.** In Effect mode, `complete` is refused while any intent exists
  (`completion_obligations_outstanding`), and always when it proposes Effects; temporary until K2.3.
  Tested with intents undispatched, withheld, pending, handed off and failed, and after a wait
  deadline. Intents survive `fail` and cancellation.
- **Q-C, decision 8.** No attempt after COMPLETED, FAILED or CANCELLED, checked at steps 2 and 7.
  Tests: terminal before the attempt (no hook call), during the hook (§5), and after it (the late
  report still lands on its row; no new attempt). `fail` with new Effects is refused by this owner
  decision (`terminal_step_proposes_effects`); `fail` with earlier intents is accepted and keeps them.
- **Q-E, decision 9.** Rows carry no receipt or acceptance position; `admittedBy` names the declared
  test admission. Attempting and reporting leave `receipts` and the next input's acceptance position
  unchanged, and `complete` stays refused. The gap goes into 002 and 017.
- **Q-F, decision 10.** The build commits `docs/development/work/K2.1/claims-inventory.md`. It holds
  the exact grep (design 01, K21-8) and its three exclusions: the sealed K0 suites and fixture
  (`tests/conformance/k0`, `tests/conformance/k0-candidate`, `tests/fixtures/k0`), the archive, and
  007's K0/K1 scope rows. It has one row per remaining hit with its disposition (changed / accurate
  for K1 mode / historical record), and the reviewer reruns the grep and compares the hit set.
  Mechanism pages keep their **Status** and introduced-by lines. L-41 stays, rewritten: the public
  assembly still reports a constant `[]`, which cannot show the absence of an intent, and Effect-mode
  inspection is tested only privately.

## 9. Other check-01 additions

K21-2's refusal cases also inspect attempts, bindings and wait state, all unchanged. K21-4's replay
is repeated after a later `cancelExecution`, by a scoped caller without the grant, and returns the
original receipt with nothing changed. The build records an empty B-to-C changed-path list for
`tests/conformance/k0`, `tests/conformance/k0-candidate` and `tests/fixtures/k0`, plus their runs.

## Findings closed

| Finding | What changed | Closing check |
|---|---|---|
| D01-CHK-01 | K21-1 amended; per-prefix table; eligibility clause (3); oracle observation, probe and four checks | Extended fault sweep with negative controls, oracle mutants and the clause-(3) ablation (§1) |
| D01-CHK-02 | In-flight guard; answer order; re-check after the callback | `effects-dispatch` re-entry tests (§5) |
| D01-CHK-03 | Capabilities bound to exact rows; `evidence: "none"` | Two-pending trace, both orders, across Executions; SPARK-39195 fixture (§6) |
| D01-CHK-04 | None to the mechanism; the test matrix is new | Combined confidentiality matrix (§7) |
| D01-CHK-05 | Inert slot plus isolated `EffectBinding`; no correlation chosen | `effects-binding` tests: live and retired-at-registration (§2, §3) |
| D01-CHK-06 | Wait wording scoped to Effect dependencies | Mixed and Effect-only wait tests (§3) |
| D01-CHK-07 | Facade replaces public methods | `effects-surface.test.ts` checks 1–5 (§4) |

**Scope check.** Every decision is met within K2.1 and L-28 with no transaction, admission policy,
settlement, result ingress or pinned-suite change, so no stop condition fires.
