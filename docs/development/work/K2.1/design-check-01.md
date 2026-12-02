# K2.1 — design check 01

**Verdict: NOT APPROVED.** The proposed normal acceptance path has the right ownership: the
Outcome commits immutable intents, and a separate host-driven path records an attempt before
invoking an adapter. However, the fault oracle does not close the released K21-1 criterion,
the admission-reentry test contradicts the proposed call order, and the binding proposal makes an
unreleased K2.3 choice. The findings below also identify missing distinguishing tests and two
scope/contract inconsistencies. Resolve these in the design and record the necessary owner
decisions before building; this verdict does not require implementing K2.2, K2.3 or K3 now.

## Identity, authority and access

- Date: 2026-12-02, America/New_York.
- Reviewer: the owner's delegated Codex desktop design-check session, GPT-6 per session
  instructions; exact serving variant unavailable. This session did not write design 01.
- Reviewed revision: `e4064a427dda31def83b5dbe0a2d838f5fc72ca1`, verified against fetched
  `origin/claude/k2.1`. Design 01 names integrated base
  `4c66af477f4380cd33101ecdc1fbc441ef04728c`.
- Review branch: `codex/k2.1-design-check-01`, created from the reviewed revision.
- Authority: the owner's current instruction requests this text review, this record, and its
  commit/push. [Brief 01](brief-01.md#owner-decisions) records “Accept all”; [release
  01](release-01.md) releases K2.1 only. Recommendations below are not substituted owner answers.
- Access: repository records and Git metadata, plus the primary Spark issue/PR descriptions named
  below. No implementation or test source was read, no runtime tests were run, no code witness was
  used, and `~/.claude/projects` was not accessed. Claims about implementation structure in design
  01 remain proposals to verify during the build and independent implementation review.
- This is the pre-build check under [006 § Design check](../../006-development-process.md#packet-lifecycle),
  not an implementation ACCEPT, C/H review, ledger transition or successor release. The
  base-to-design changed-path list contains only `design-01.md`.

## Records and coverage

Read the requested process, brief/release, design, three Layer-3 owners, lifecycle, waits and Spark
research §1. Additional record-only context: the mental-model overview, Kernel and reference index;
core wait/Event vocabulary, identity/receipts and authority; the development front door, 002's
summary/Outcome/wait APIs, 007's K2 packet boundaries, the K2 roadmap, 008's design template and
017's rule/L-28/L-41; and the research reading map with the relevant fencing, waits, plan/apply and
evidence sections. All repository evidence is at the reviewed revision. Line numbers below refer
to that revision, not a later edit of design 01.

The independent coverage map was: acceptance versus proposal; atomic progress/intent/binding
publication; refusal ordering and disclosure; exact replay; dispatch origin and attempt identity;
callback reentry and row ownership; uncertainty versus operational reporting; wait eligibility and
completion; and the public/private and K2.1/K2.2/K2.3 boundaries.

### K21-1 through K21-8: closing checks

PASS below means the **proposed closing check is adequate for its stated design obligation**.
It is not a test result. FAIL identifies a design or test-plan gap that must close before build.
None of the eight released criteria is deferred by this review.

| Criterion | Design-check result | Deterministic discriminator and remaining work |
|---|---|---|
| K21-1 | **FAIL** | N = 0, 1, 3 before/after observations and capture-time inspection cover normal acceptance. The proposed fault oracle explicitly admits partial state, contradicting the brief's all-or-nothing sweep. Resolve D01-CHK-01; then cover intents, bindings, acknowledgment, progress, emissions, next state and receipt/replay together under the approved fault claim. |
| K21-2 | **PASS** | Design lines 137–142 name malformed Effect 2, duplicate key and unknown reference, unchanged logical state and zero admission/adapter calls. Retain both malformed cases and inspect attempts and binding/wait state as well as intents. These are envelope checks, not K2.2 operation-schema validation. |
| K21-3 | **FAIL** | Lines 144–150 enumerate the required refusal classes and zero-send checks. Valid Effect content under each class cannot distinguish an early content diagnostic leak. Add D01-CHK-04's malformed-content/authority combinations and retained-refusal assertions. |
| K21-4 | **PASS** | Lines 152–156 replay after accepting two intents and attempting one: original receipt, unchanged intents/attempts/pending set and spy counts; changed input conflicts. Exercise replay after later cancellation too, with scoped access but without the former submission grant, as the canonical replay rule permits. The fault-prefix case belongs to D01-CHK-01. |
| K21-5 | **FAIL** | The adapter-inspection test and committed-record/state-owner guards are the right normal-path mechanism. The admission callback runs before the attempt row that its reentry test expects to find (D01-CHK-02). Also call `attemptEffect` directly with an ID derived from a refused proposal, and with a real Effect ID paired with the wrong Execution; an empty pending-list pump alone never exercises these guards. |
| K21-6 | **FAIL** | Preserve the throw, explicit failure, report/throw order, terminal late-report and external-commit-then-failure cases. Add two simultaneously pending Effects with retained report capabilities; the currently concrete E1-already-handed-off case misses the late-report/current-row confusion (D01-CHK-03). Operational `failed` must leave external outcome unknown, preserve responsibility and authorize no retry. |
| K21-7 | **FAIL** | Key-to-ID inspection, distinct key/ID, duplicate/unknown-key refusal and conflicting selectors are concrete. Resolve the future Event commitment and mixed-wait contradiction (D01-CHK-05/06). Test both a live bound wait and a bound wait retired during acceptance; bindings must be accepted facts in either case. |
| K21-8 | **FAIL** | The named maintenance inventory is useful, but its claims depend on resolving the findings, especially atomicity, waits and the exported class surface. K21-8 is explicitly a **bounded text review**, not a runtime theorem: make its inventory/hit dispositions deterministic and review their meaning. Do not claim that grep alone proves prose true. Q-F gives the approved-scope recommendation. |

### Packet bounds

- **K2.2 admission/schema:** the named test hook is owner-authorized. Capturing the Effect envelope,
  checking canonical input bytes and refusing unsupported families do not select an operation
  schema or validator. Keep policy, consent, operation lookup/normalization and ordered production
  admission absent. The test hook must never become an allow-all public fallback.
- **K2.3 settlement:** the reporting capability can describe adapter handoff only. Its first-report
  rule must not become settlement's evidence rule: [actions § Settlement](../../../../mental-model/mechanisms/actions.md#settlement-and-refinement)
  requires retaining contradictory trusted evidence, not discarding it. No result Event ingress,
  reconciliation, success inference or retry is authorized here. Q-D currently crosses this bound.
- **Pinned suites:** the plan keeps `tests/conformance/k0` and `k0-candidate` unchanged. That is
  plausible because they use the refusing public assembly, but this text review cannot certify
  their source dependencies or future green runs. At the build, require an empty base-to-candidate
  changed-path list for both directories and their ordinary runs; do not patch a pinned assertion
  to make the new mode fit. E1 remains evidence about its original pin.
- **Public entry/SDK:** the constructor's Effect refusal remains unchanged in the plan, but new
  public methods on that exported class are still an API change (D01-CHK-07).
- **Ownership:** this work belongs to Kernel acceptance and action-attempt bookkeeping. The fake
  adapter is a test boundary, not a real Driver integration, isolation claim or durable substrate.

## Findings and required changes

### D01-CHK-01 — K21-1's fault promise and the proposed oracle disagree (P1)

**Evidence.** [Brief 01](brief-01.md#criteria-finishable), line 47, requires the extended fault sweep
to show all or nothing. [Design 01](design-01.md#why-each-criterion-closes), lines 124–135, instead
permits acknowledgment or progress without the replay record/intents, and permits intents as soon
as the replay-index insert occurs. This is not equivalent to
[Outcome acceptance](../../../../mental-model/mechanisms/execution-cycle.md#outcome-acceptance),
lines 89–103, committing all its facts together. [017 L-28](../../017-known-limitations.md#current)
already records the underlying non-rollback commit limitation; the mismatch is in the new brief's
stronger promise, not newly discovered proof that accepted K1 behavior was transactional under faults.

**Counterexample/impact.** Interrupt a declared apply prefix after progress/acknowledgment but
before replay-index insertion. The design calls this permitted; the brief calls it a failure.
Conversely, for any prefix containing the replay record but not exchange resolution, inspect the
intent/binding and retry the same Outcome. The normal replay rule returns from that retained record;
the design does not specify what that receipt proves about an incomplete commit. Empty
`pendingEffects` alone proves neither whole acceptance nor absence of a binding without it.

**Required change.** Obtain an explicit owner resolution: either amend K21-1 to the existing
in-process/no-host-fault atomicity claim plus a precisely bounded L-28 prefix claim, or select an
atomic publication mechanism that satisfies its literal sweep requirement. Recommend the scoped
amendment, not an unplanned K3 transaction. Record exactly what each affected inspection, replay,
direct attempt call and later decision may do after every declared prefix, including the binding
writes. The sweep must compare the whole approved observation and detect attempts/sends from an
incomplete Outcome. Do not relabel intent-iff-replay-insert as whole-Outcome atomicity. If the
required protection cannot be provided within the accepted fault limit and packet scope, return
that conflict to the owner rather than expanding K2.1 silently.

### D01-CHK-02 — The admission-reentry test cannot follow the stated algorithm (P2)

**Evidence.** Design lines 89–100 call `decide` in step 3 and append the attempt only in step 4.
Lines 179–180 say an admission callback reentering the same Effect gets `already_attempted`.
At that point there is no row. Repeating the same callback can recurse; a callback that reenters
only once can let the inner call admit/send, after which the *outer* call sees `already_attempted`.
The post-callback recheck protects against a second send but cannot produce the asserted inner answer.

**Required change.** Specify a finite reentry policy and its oracle. For example, use a per-Effect
in-flight callback guard with a distinct temporary refusal, cleared on every exit, or explicitly
allow the bounded inner-wins trace and revise the test. A temporary guard is not an intent,
admission or physical attempt and must not consume an attempt identity. Never fix this by creating
an attempt before the hook admits. Test same-Effect reentry, other-Effect reentry, hook refusal/throw,
and cancellation or failure during the hook; after revalidation there must be at most one row/send,
and terminalization before row creation must yield zero adapter invocations.

### D01-CHK-03 — Specify a distinguishing test for cross-Effect report isolation (P2)

**Evidence.** Design lines 103–107 and 169–180 correctly promise that reports affect only their own
row. The concrete two-Effect test settles E1's handoff before E2 throws; the late-report test does
not specify another pending row. Those schedules need not expose a report capability accidentally
using a mutable current-attempt pointer or an ordinal shared by unrelated Effects.
[SPARK-6614](https://issues.apache.org/jira/browse/SPARK-6614) is primary evidence of the related
failure-attribution mistake: one attempt's failure affected another attempt's commit ownership.
This is a test-plan gap, not a claim that uninspected code contains that bug.

**Required change.** State that each capability closes over the immutable owning Execution,
Effect and attempt identity and that the state owner verifies that exact pending row. Add a
deterministic trace: retain E1's pending report; create E2's pending report; report E1 late while E2
is current; then report E2. Assert the entire other row, both intents and both bindings unchanged
after each report. Repeat in reverse order and across two Executions reusing a proposal key/ordinal;
include duplicate reports and late reports after terminalization. No report may reset dispatch
eligibility or allocate an attempt.

Keep the [SPARK-39195 primary problem description](https://github.com/apache/spark/pull/36564):
external work commits, the attempt subsequently fails, and retry can duplicate the work. Its
fixture must assert no second invocation and no inference of external failure or discharged
obligation. An inspected `handoff: failed` is acceptable only as operational evidence; state
explicitly how inspection communicates that the external result is still unknown. This does not
require implementing K2.3's settlement dimensions or evidence ingress.

### D01-CHK-04 — Zero sends does not test refusal confidentiality (P2)

**Evidence.** Design lines 44–46 preserve the correct refusal order, but lines 144–150 only require
one zero-send case per refusal class. [Execution-cycle](../../../../mental-model/mechanisms/execution-cycle.md#outcome-acceptance),
line 99, forbids content diagnostics from deciding, being returned by, or being retained in a
refusal reached before submission authority succeeds. A refusal can leak an operation/key/input
diagnostic and still pass every zero-send assertion described there.

**Required change.** Add named combined cases: current coordinates with missing/wrong authority
and malformed Effect 2, duplicate key, unknown reference or excessive Effect count; stale and
cancelled coordinates with the same content faults. Assert the expected exchange/authority
classification and inspect both the returned reason and retained refusal diagnostics for absence
of content detail. Then supply current authority to a fresh equivalent case and show the content
issue becomes visible. Also retain the pre-capture authentication/scope rule and hidden-Execution
inspection behavior. Canonical cancellation-loser retention must not become a route for retaining
content diagnostics that the earlier refusal is forbidden to disclose. Accepted replay remains
the documented exception to requiring fresh submission authority.

### D01-CHK-05 — Q-D freezes a result-Event choice outside K2.1 (P1)

**Evidence.** Design lines 299–303 expressly say `correlation = Effect ID` commits K2.3's result
Event correlation. [Core's wait example](../../../../mental-model/concepts/core.md#wait-subscription-and-generation)
calls itself a sketch, not a wire schema; `publish-P` proves no identity equality between a
correlation and an Effect ID. The brief releases key-to-ID binding and explicitly withholds result
Event ingress/settlement. The proposed alternative, a fourth general accepted selector field,
would instead change [W-1's three-field grammar](../../../../mental-model/mechanisms/waits.md#declare-what-can-wake-the-execution).

**Required change.** Select a concrete K2.1 representation that preserves the accepted
proposal-key-to-Effect-ID relation without making K2.3's Event format a new contract. An internal
lowering to the correlation slot can be a provisional test-mode representation if its mapping is
explicitly isolated and K2.3 remains free to replace it; it must not be documented as a mandatory
future Event field. Otherwise propose the smallest scoped binding representation for owner
approval and maintain its actual Layer-3 owner. Do not silently take either permanent choice.
Tests must prove binding, identity separation and refusal/acceptance behavior without inventing a
settlement Event producer. Q-D must be resolved before code, not left to a future reviewer.

### D01-CHK-06 — The wait limitation needs an Effect-only qualification (P2)

**Evidence.** Brief lines 89–91 and decision 3, repeated by design lines 182–193, say a wait on an
Effect ends only by deadline or cancellation. Yet design lines 32–36/54–56 preserve existing wait
grammar and eligibility. [Waits](../../../../mental-model/mechanisms/waits.md), lines 13–37 and
43–54, allow a wait containing both an Effect dependency and an input subscription; an eligible
input retires the entire registration. Core's report example explicitly combines those two arms.

**Counterexample.** Accept an Effect-bound wait with an `editor-correction` subscription. An
ordinary input in that class wakes it, even before K2.3. Suppressing this wake to satisfy the
unqualified sentence would change W-7 and existing K1 behavior.

**Required change.** Ask the owner to clarify the accepted brief wording: the **Effect dependency**
has no result ingress in K2.1; a wait with only such dependencies and no other eligible arm can
end only through deadline/cancellation. Preserve input-subscription wakes for mixed waits. Test
both an already-queued matching input at registration and one arriving while waiting, plus an
Effect-only wait where correlation-spoofed application input does not wake it. Inspection must
retain the binding in the immediately retired wait too. Distinguish a wait deadline, which makes
the Execution READY, from an Execution deadline, which follows cancellation; neither settles the
Effect or clears its completion obligation.

### D01-CHK-07 — Keeping the constructor unchanged does not keep the public entry unchanged (P2)

**Evidence.** Design lines 10–19 put two modes on one `ExecutionCoordinator` class and describe
`inspectEffects`, `pendingEffects` and `attemptEffect` on its public-mode instances. Lines 109–113
infer an unchanged SDK surface from four unchanged types, omitting the exported class itself.
Hiding `test-admission.ts` from exports does not hide public methods added to an exported class.
This conflicts with the owner's current “public entry unchanged” bound even if those methods
return empty data or refuse dispatch.

**Required change.** Keep the Effect control/inspection surface on the internal test assembly or
an internal facade returned by its factory, leaving the exported coordinator/SDK API unchanged.
Alternatively obtain an explicit owner amendment for the additive API; this review recommends
the internal facade. The surface test must compare exported declarations/methods and construction
paths, not just imports or four types, and prove that ordinary construction cannot activate the
test admission/adapter path. Preserve existing public Effect-refusal behavior and pinned suites.

## Owner-question recommendations

### Q-A — Keep the marker; record the working implementation answer

Do not introduce a new dispatcher concept for this packet. A host-pumped method plus exact
attempt ownership suffices for the proposed in-process tests. Keep the `OPEN(unassigned)` marker
and put that working answer in 002: [007's K2.2 scope](../../007-work-packets.md#k22--concrete-schema-and-admission)
still owns dispatch-epoch ordering, and K3 owns persistence. This small assembly is insufficient
evidence to close the general vocabulary/ownership question permanently. Existing intent,
admission and attempt owners remain authoritative.

### Q-B — Confirm the conservative refusal, with precise limits and tests

Recommend refusing `complete` while any retained K2.1 intent exists, and always refusing new
Effects on `complete`. [Lifecycle § Completion](../../../../mental-model/mechanisms/lifecycle.md#completion-is-an-accounting-check)
already requires no new Effects and accounted-for dispositions; K2.1 has no means to establish
those dispositions or transfer responsibility. This is a temporary test-mode limitation;
K2.3 must replace the blanket check with its disposition/accounting check. Test undispatched,
withheld, pending, handed-off and failed-handoff intents; none permits completion. Existing
Effects survive `fail`/cancellation. In Q-B's wording, only an **Execution** deadline ends the
Execution; a wait deadline merely resumes it, as D01-CHK-06 explains.

### Q-C — Approve a test-mode terminal admission fence; explicitly decide `fail` plus Effects

Recommend no new attempt after COMPLETED, FAILED or CANCELLED, rechecked after the admission
callback. Continue accepting late operational reports on their exact original rows. For K2.1,
recommend refusing `fail` with new Effects rather than minting work the only available dispatcher
can never admit. This additional refusal is **not derived from** the canonical rule that
`complete` proposes no Effects; it needs the owner's explicit decision and scoped documentation.
It must not reject `fail` merely because earlier intents exist, erase those intents, imply their
external failure, or silently abandon the originating application's reconciliation responsibility.
Test terminal-before-attempt, terminal-during-hook and terminal-after-attempt schedules separately.

### Q-D — Do not freeze K2.3's correlation; revise the binding design

Recommend D01-CHK-05's isolated K2.1 binding representation, retaining the immutable Effect ID and
its originating proposal key. Neither the illustrative `publish-P` nor a desire to keep three
stored selector fields authorizes a permanent K2.3 choice. Do not add a general fourth W-1 selector
as an incidental workaround. Record the concrete representation and its provisional status before
build; the result-Event contract stays with K2.3.

### Q-E — Yes for the named test hook only

The owner already deferred production admission to K2.2. Test attempt rows can therefore consume
no admission receipt/acceptance position, provided their `admittedBy` identifies the named test
admission and they make no production-admission claim. Do not reuse the Outcome receipt as proof
of attempt authorization. [Identity's receipt boundaries](../../../../mental-model/concepts/identity.md#acceptance-boundary-and-receipt)
and [authority's final ordered decision](../../../../mental-model/mechanisms/authority.md#order-revocation-against-admission)
remain unchanged targets. K2.2 must introduce the real atomic admission record and receipt before
public sending. Test that attempt creation/reporting changes no Outcome receipt or acceptance
position and cannot discharge completion; record this test-only gap in 002/017.

### Q-F — Accept scoped exclusions, with a reviewed disposition inventory

Recommend preserving the sealed K0 suites/fixture, archive and historical K0/K1 scope rows; do not
edit historical evidence to make a text search empty. Record each exclusion and every remaining
hit's disposition, while reviewing all named current owners and maintained descriptions. Keep
the mechanism pages' target-contract **Status**/introduced-by convention; “no status” means no
copied implementation/acceptance status, not deleting that convention.

L-41 cannot simply disappear: the unchanged `kernelCandidate` still reports constant `[]`, and
that does not prove absence of hidden intents. Distinguish the public K1 assembly's unchanged
evidence limit from the new private Effect-mode inspection/tests. Verify the unchanged-directory
diff mechanically at build and preserve E1's original attribution. These exclusions need the
owner's recorded agreement because K21-8's brief describes a broader search outside `work/`.

## Validation and handoff limits

This review derives counterexamples from the pinned records and specifies tests for the build;
none is represented as an executed regression. It found no additional normal-path proposal-to-send
bypass in the written mechanism: intents come from accepted replay records, attempts require that
record and resolved originating exchange, and reports are specified to target their original row.
The findings identify where that argument needs a corrected scope or a distinguishing test.

The Spark research was used as background. The primary SPARK-6614 issue description and
SPARK-39195 PR description were read without their source/diffs; they support the failure shapes,
not an ArrokothI acceptance verdict or a claim about current Spark implementation. No third-party
source, tests, assets or dependencies were copied, adapted or introduced.

Review payload: this file only. Validation passed for 16 local Markdown links/anchors, seven
consecutive findings with evidence and required changes, all eight criteria and all six questions,
and the staged `git diff --check`. Runtime suites and source structure checks belong to the later
implementation review. The handoff supplies the pushed commit and verifies its advertised remote
SHA; owner decisions, build authorization and packet status changes remain with their recorded
process.
