# Reviewable work packets and status ledger

This is the single current packet-status owner. [006](006-development-process.md) owns process;
[001](001-current-status-and-roadmap.md) owns milestone obligations.

K0 is closed. K1.0 and K1.1, including their cumulative corrections and reference supplement,
are accepted, integrated and owner-closed. K1 is owner-closed after K1.4-gate integration; the gate row records independent acceptance and the bounded benchmark E1 result. K1.2 was
separately released by the owner on 2026-09-16. Its H14 ACCEPT was later invalidated; its
cumulative correction, K1.2-correction-01, was independently accepted and integrated on 2026-09-30,
integrating K1.2 with it (status table below). K1 closure is recorded in the integration receipt below. The owner released K1.3 on
2026-10-25 ([release 01](work/K1.3/release-01.md)).
The 2026-09-22 owner instruction releases DOCS-CLEANUP-01 as bounded repository maintenance,
without advancing any Kernel gate.

**Owner hold on starting K1.2, 2026-09-23.** K1.2 stays released, but its implementation starts
only after (1) independent review of K1.1-correction-02, DOCS-CLEANUP-01 and PLAN-01, (2) the
owner's rewrite of `mental-model/mechanisms/creation.md`, and (3) an owner final check. A launcher
must not start K1.2 before the owner records that these are done. Condition (1) was met on 2026-09-24, when the three packets were accepted and integrated (see their receipts). Conditions (2) and (3) were met on 2026-09-24. The owner promoted the rewritten `mechanisms/creation.md` to main (`f6fc1e5`, `5381ea6`), which includes the owner decision that the progress codec version is creation's sixth bound fact. The owner then recorded the final check and the start of K1.2 in an explicit message. **The hold is lifted: K1.2 may start**, under the B-5 scope amendment recorded in its seed below.

Historical review rounds, invalidations and superseded holds remain in the [archive](archive.md);
this page keeps current dispositions and pinned evidence locators.

## How to read a packet

Each row is a bounded implementation contract seed, without a promised review-round count. Several
sessions may correct one packet; never claim a fixed time estimate. The packet inherits its parent
roadmap section in full **for the responsibility assigned here**, the design/touchpoint row below,
and applicable [process obligations](006-development-process.md). Its final gate packet checks
the entire parent without gaps.
If inspection shows even a packet is too large, propose a split preserving criterion IDs/dependencies
and obtain owner adoption before broad implementation. Split by observable boundary, not files or
an arbitrary line budget. K3/K5 experimental packets may take multiple sessions with one fixed contract.

Entry requires all listed dependencies independently ACCEPTED and integrated, owner release, available
required evidence inputs and a clean review base. Display order breaks ties; corrections take priority.
R1.1 can run before K2; K2 is required for its mediated paths. R2 and S1.1 can begin after K2 without
blocking K3. R1.3 is deliberately later than the initial structural probe. External E fixtures precede
candidate implementation, including a milestone's first structural or preparatory packet; results
close the relevant gate packet. Prepared fixtures are an entry prerequisite, never a passed gate,
and structural work earns no evidence credit. A missing benchmark artifact blocks
the gate, not a wholly independent packet. The owner must explicitly release that alternative.

Apply 006's repository, evidence and acceptance obligations, selecting proof methods under
[012](012-review-methods.md) for this packet's actual claims. Non-goals remain other packet
responsibilities, provider internals in Kernel types, speculative future-plan extensions and
unsupported durability/isolation claims. Scaffolding must explicitly refuse unsupported APIs.

**Corpus area report.** Every packet's `verify` runs TOOLS-01's advisory area gate
(`area-gate`; [owner choice 07](work/TOOLS-01/owner-choice-07.md)). The packet's report
quotes the gate's counts: open origins and `prose_pending` records per touched area, and the
`ungated` count. The gate blocks nothing and requires no triage; a reviewer may cite a listed
origin as a lead. TOOLS-02 is accepted and integrated before K1.4 is accepted.

At release the planner writes `work/<id>/brief-01.md` (006 lifecycle; 008 template). Every
criterion must be finishable: a deterministic check, a structural mechanism, or a declared bounded
search. A criterion that cannot be stated this way goes back to the owner before any code is
written. The coding agent then writes a design note and waits for the design check that 006
requires. Accepted earlier packets are evidence, not constraints on finding a better design.
At start create `work/<id>/contract.md` with stable criterion IDs, inherited requirement mapping,
exact sources/touchpoints found in the current tree, selected proof methods, interacting boundaries,
command plan, evidence owners and any limits. Map criteria to observable behavior and distinguishing
counterexamples, not only required sections. Assign one normative home per rule and cross-packet
interaction obligations. Keep historical findings in linked attempts rather than the live contract.
Routine coding choices may be resolved by the agent within the settled contract. This elaboration
cannot change semantic requirements or invent success thresholds. Owner decisions are needed for
semantic amendments, demand/claims, experimental margins/budgets and substrate/value adoption.
A reviewer verifies the contract diff as well as the code.

## Design and likely code/test locations

Paths are navigation hints, not required package layout. Resolve moved paths from the current tree.
All packets start at [the mental model](../../mental-model/README.md) and follow its owning
concept/mechanism. The [per-packet maintenance map](../../mental-model/roadmap.md) supplies precise
Layer-3 links; source hints below remain relative to repository root.

| Parent | Canonical/detail sources | Likely touchpoints; retained test families | Explicit exclusions |
|---|---|---|---|
| K0/K1 | [execution-cycle](../../mental-model/mechanisms/execution-cycle.md), [waits](../../mental-model/mechanisms/waits.md), [lifecycle](../../mental-model/mechanisms/lifecycle.md), [evidence](../../mental-model/mechanisms/evidence.md) | core runtime/harness, execution/context, ports/controller/runtime-store/scheduler, reference store; conformance execution/contracts, SDK host | No database, production native recovery, cognition rewrite; K1 initially refuses Effects until K2 |
| K2 | [authority](../../mental-model/mechanisms/authority.md), [actions](../../mental-model/mechanisms/actions.md), [communication](../../mental-model/mechanisms/communication.md), [external protocols](../../mental-model/mechanisms/external-protocols.md) | core runtime/effect-processor, schema/catalog/policy ports; effects, confirmation, reauthorization and MCP tests | No durable restart claim, remote instantaneous policy, action rollback or universal pending hierarchy |
| R1 | [integration](../../mental-model/mechanisms/integration.md), [recovery](../../mental-model/mechanisms/recovery.md), [resources](../../mental-model/mechanisms/resources.md), [context](../../mental-model/mechanisms/context.md) | new narrow Driver boundary outside core semantics; provider package tests and native paired fixtures | No four maintained Drivers, graph importer, forced durable live callback or untested fidelity |
| K3 | [recovery](../../mental-model/mechanisms/recovery.md), [resources](../../mental-model/mechanisms/resources.md), [actions](../../mental-model/mechanisms/actions.md) | runtime-store/scheduler/reference and chosen storage/host adapter; actual process fault runner and independent ledger | No two production backends, disk disaster, multi-region, arbitrary native retry or new host fleet |
| K4 | [communication](../../mental-model/mechanisms/communication.md), [authority](../../mental-model/mechanisms/authority.md), [output](../../mental-model/mechanisms/output.md), [waits](../../mental-model/mechanisms/waits.md) | child-link, structural-budget, event-router, input requests, output read boundary; composition/interaction plus process faults | No pub/sub actors, automatic forwarding, arbitrary detach, Kernel graph joins or universal sessions |
| R2 | [composition](../../mental-model/mechanisms/composition.md), [state](../../mental-model/mechanisms/state.md), [context](../../mental-model/mechanisms/context.md) | stock controllers, workflow adapters/control, SDK exports, application examples; Agent evals/Workflow tests | No new model loop or graph engine required, universal memory or foreign parity |
| K5 | [resources](../../mental-model/mechanisms/resources.md), [evidence](../../mental-model/mechanisms/evidence.md), [recovery](../../mental-model/mechanisms/recovery.md), [output](../../mental-model/mechanisms/output.md) | storage/admission/output/inspection and native resource adapters; operations and application comparison fixtures | No production SLA without measurement, infinite retention, Kernel token ledger or inspector product |
| D1 | [resources](../../mental-model/mechanisms/resources.md), [evidence](../../mental-model/mechanisms/evidence.md) | selected external sandbox adapter and physical adversarial fixtures | No custom sandbox; no claim derived from benchmark construction isolation |
| S1 | [external protocols](../../mental-model/mechanisms/external-protocols.md), [integration](../../mental-model/mechanisms/integration.md), [recovery](../../mental-model/mechanisms/recovery.md), [evidence](../../mental-model/mechanisms/evidence.md) | package manifests/build/exports, SDK, guides, skills, clean consumers and benchmark E6 | No broad protocol parity, all P0X campaign, leaderboard or architecture-completeness release gate |

## Packet contracts

### K0.1 — Protocol decisions and legacy disposition

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k01); also inspect affected dependencies.

**Dependencies:** —. **Scope:** Produce a versioned contract worksheet: equality/limits, scoped receipts, batches, three clocks, cancellation/terminal obligations, progress compatibility, locally ordered policy. Map every 001 K0 boundary to an assertion; classify legacy data as migratable, legacy-only or refused.

**Acceptance:** Every boundary has one owner and an unambiguous observable outcome; contradictory semantics are blocked, storage/wire choices justified without new Kernel concepts.

### K0.2 — Public controls and K0/E0 gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k02); also inspect affected dependencies.

**Dependencies:** K0.1. **Scope:** Build the smallest public delayed-Runtime/typed-output/input-wait fixture, independent sink and direct baseline specification. Include both public application shapes and unsafe/state-loss control specifications; obtain pinned E0 evidence.

**Acceptance:** All K0 exit requirements and E0 ownership observations covered; fixture preparation is explicitly distinguished from later K1 candidate success.
### K1.0 — Target boundary and legacy quarantine

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k10); also inspect affected dependencies.

**Dependencies:** K0.2, and the benchmark-owned E1 fixture preparation required before K1
implementation. K1.0 is K1 implementation, so it cannot start on K0.2 acceptance alone; the required
E1 fixtures must already be built. See the
[structure assessment](013-structure-and-evidence-sequencing.md#benchmark-interlock-and-planning-concerns).
**Scope:** Establish an enforced landing zone for target Kernel work and an
explicit quarantine for the current 0.8.x implementation. Inventory source/export ownership and
cross-boundary dependencies; record concrete paths and allowed imports. Add meaningful transitive
import guards with forbidden-edge controls, preserve existing public imports/behavior and useful
regressions, and identify later extraction/bridge owners. See the
[structure assessment](013-structure-and-evidence-sequencing.md) for the bounded approach.

**Acceptance:** New Kernel work cannot depend on legacy/native Runtime internals through direct,
type-only or barrel imports. Guards demonstrate rejection on representative forbidden edges rather
than passing only an empty graph. Current SDK/examples/consumer behavior and existing tests remain
working and explicitly legacy; every deferred extraction is assigned. No new protocol implementation,
no-op target API, wholesale native Runtime rewrite, E1 pass or package-release claim. Its entry
record names the prepared E1 fixture identities it relied on; their existence and this packet's
structural pass close no E1 criterion. K1.4 rechecks
these structural obligations with actual behavior. The original planning seed did not release this
packet. Its later owner release, historical acceptance/invalidation, correction records and cumulative integration are
recorded in the status ledger below, [cleanup-01](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0/cleanup-01.md) and [integration-01](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0/integration-01.md).

### K1.0-correction-01 — Whole-cell inventory fidelity

Closed historical packet; current cumulative disposition is in the status table.
The [sealed contract](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-01/contract.md)
preserves its exact criteria and authority. Continuing rules live in the canonical
reference and [structural evidence rules](015-structural-evidence-rules.md).

### K1.0-correction-02 — Collection identity in inventory comparison

Closed historical packet; current cumulative disposition is in the status table.
The [sealed contract](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-02/contract.md)
preserves its exact criteria and authority. Continuing rules live in the canonical
reference and [structural evidence rules](015-structural-evidence-rules.md).

### K1.1 — Create, reserve and asynchronous dispatch

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k11); also inspect affected dependencies.

**Dependencies:** K1.0 as integrated, including corrections 01–02. **Scope:** Implement atomic create/initial input, scoped identity, opaque pinned progress, reservation and Driver dispatch; expose minimum inspection. Own post-creation input ingress under the Input ID triple as [creation](../../mental-model/mechanisms/creation.md) states it: exact replay returns the retained disposition, conflicting content under an existing key is recorded and refused, the same key text from different producers never collides, and input to a terminal or unknown destination is refused with an inspectable reason. Refuse unsupported next forms until their packet lands.

**Acceptance:** Delayed fake A does not prevent B dispatch on the same coordinator; retries preserve identity/batch, reservation does not acknowledge input, no Agent/Workflow discriminator in the new boundary. Ingress replay, conflict, cross-producer and terminal-destination cases behave as scoped above whether or not any wait exists; wait matching itself remains K1.3.

### K1.1-correction-01 — Accepted-work correction for K1.1 review findings

Closed historical packet; current cumulative disposition is in the status table.
The [sealed contract](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-correction-01/contract.md)
preserves its exact criteria and authority. Continuing rules live in the canonical
reference and [structural evidence rules](015-structural-evidence-rules.md).

### K1.1-reference-01 — Faithful reference maintenance

Closed historical packet; current cumulative disposition is in the status table.
The [sealed contract](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-reference-01/contract.md)
preserves its exact criteria and authority. Continuing rules live in the canonical
reference and [structural evidence rules](015-structural-evidence-rules.md).

### K1.1-correction-02 — Bounded refusal cost in value capture

**Owner release:** explicit owner instruction, 2026-09-23. **Dependencies:** K1.1 as integrated.
**Scope:** [contract](work/K1.1-correction-02/contract.md). Make reviewable the capture change that
keeps a running canonical byte count and stops past the per-root limit, integrated in `66e9e84`
before review, and record the three value obligations the values rewrite adopted
([decision 01](work/K1.1-correction-02/decision-01.md)). The original K1.1 ACCEPT is unchanged.

**Acceptance:** Refusing a shared-reference value stops after about the limit's worth of reading;
the running count is exact, so no value the finished-bytes check accepts is refused; every prior
K1.1 test passes unchanged; the decisions state their relation to accepted material.

### K1.2 — Outcome acceptance and receipts

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k12); also inspect affected dependencies.

**Dependencies:** K1.1. **Scope:** Implement whole-envelope validation, receipt replay/conflict, epoch/revision checks, whole-batch acknowledgment, progress recording, continue/complete/fail. Own authorized takeover as [identity](../../mental-model/concepts/identity.md) and the [retry-versus-takeover table](../../mental-model/mechanisms/execution-cycle.md) state it: the same Activation ID advances its writer epoch only through an authenticated control, the older attempt is fenced with no staleness window, and an ordinary retry never advances the epoch. Own the recovery hold for unavailable pinned progress code: the Execution stays RUNNING under an inspectable protocol-failure/recovery reason with progress and revision intact, and the hold clears when compatible code is available; this is [execution-cycle](../../mental-model/mechanisms/execution-cycle.md) exchange handling, not K3 process-fault recovery, and claims no persistence. Record Emission identities and the typed terminal result at acceptance; output observation, replay and cursors stay K4.4. Refuse Effects as [execution-cycle](../../mental-model/mechanisms/execution-cycle.md) fixes for K1: the whole envelope is rejected, no Effect ID, denied-action or admission record is created, and the Activation stays open. Refuse `complete` proposing any obligation whole, since every obligation kind is unsupported before K2.3; refuse not-yet-supported waits until K1.3. Own the late-report cases the [delivery reporting boundary](../../mental-model/mechanisms/execution-cycle.md#delivery-reporting-boundary) assigns to K1.2: after the exchange resolves or is taken over, a late delivery report updates only its original retained operational record. After an accepted `continue`, the next dispatch is a new exchange, as the [retry-versus-takeover table](../../mental-model/mechanisms/execution-cycle.md#retry-versus-takeover) states: new Activation ID, newly selected batch, and a starting epoch per the implementation's recorded choice. No submission path resolves "the current Activation" or the current epoch on the caller's behalf; an Outcome names the exchange and attempt it answers (owner amendment PLAN-01). Own [B-5](../../tests/fixtures/k0/protocol-worksheet.md) terminal disposition for the terminal states this packet makes reachable. When an accepted `complete` or `fail` ends the Execution, every Event still unacknowledged at that moment receives an explicit recorded terminal disposition in the same accepted decision, never an acknowledgment, deletion or silent drop. Exercise live the K1.1 terminal-ingress rule: new ordinary input to a `COMPLETED`/`FAILED` destination is refused and not queued, while an exact retry of input accepted before the end still replays and a changed one still conflicts. The cancellation and Execution-deadline paths to `CANCELLED` stay K1.3's (owner amendment, 2026-09-24).

**Acceptance:** Stale/conflicting/malformed proposals change no accepted state; exact duplicate returns original receipt; one progress writer and typed terminal/output semantics. A stale-epoch proposal after takeover is refused while the new epoch commits; a retry-only sequence shows no epoch change. A missing-code hold is distinguishable by inspection from a failed or waiting Execution and reverts to ordinary progress without a new revision. An Effect-bearing envelope leaves no K2-style record that E2 attribution could mistake for a denial. A late Outcome for an already resolved Activation returns its original receipt when it is an exact duplicate and is otherwise refused with no state change, including after the next exchange has started; it never commits into the new exchange. A late delivery report after resolution or takeover changes no receipt, epoch, reservation, acknowledgment or lifecycle. An Event queued when `complete` or `fail` is accepted is inspectable with a terminal disposition, not an acknowledgment, and new input after the end is refused without queueing.

### K1.2-correction-01 — Kernel-minted Activation identity is answerable

**Owner release:** explicit owner instruction, 2026-09-26. **Dependencies:** K1.2 H14
`c36cbe04f7c97f198794bfede972d4861247cca0` (accepted by review-13, invalidated and held by
[invalidation-01](work/K1.2/invalidation-01.md)); governing base `a20d278185eaffc7f8b7489345a3624231ff6e6d`.
**Scope:** close [review 14](work/K1.2/review-14.md)'s `K12-R14-ID-01` and `K12-R14-EVID-01`. No
accepted Execution may reach an unresolved exchange whose Kernel-minted Activation ID is refused by
`submitOutcome`, `requestTakeover`, `recoverExecution` or `reportProtocolFailure`; the binding's rule
for a well-formed Activation identity is recorded in the contract and BASELINE and pinned by
distinguishing tests and ablations. Reconstruct Activation-identity classification from its producers
to every consumer (006). A change to integrated K1.1 creation or Execution-ID behavior needs an
owner-approved amendment first. Records live under `work/K1.2-correction-01/`. The historical K1.2
ACCEPT is unchanged; decisions 01 and 02 stand.
**Owner amendment 2026-09-27 ([invalidation-02](work/K1.2/invalidation-02.md)):** also close
[review 04](work/K1.2-correction-01/review-04.md)'s `K12C1-R4-VALUE-COST-01` and `K12C1-R4-EVID-01`. Contract revision 4
brings the refusal cost of integrated K1.1 value capture (`values.ts`, `values.md` V-D1) into this packet; other accepted
value-capture guarantees stay binding.

**Acceptance:** review-14's counterexamples (at-limit creation key; nine accepted exchanges then a
tenth) are accepted, taken over, held and cleared on every surface with whole-result assertions; the
text-malformed identity class is pinned; every K1.2 criterion C1–C15 still passes on the cumulative
candidate; after the 2026-09-27 amendment, both review-04 findings are closed with distinguishing
evidence and K1.1-correction-02's guarantees hold on the corrected tree; no successor is released.

**Owner amendment 2026-09-28 ([amendment 01](work/K1.2-correction-01/amendment-01.md), under
[decision-05](work/K1.2/decision-05.md)):** the value refusal-cost scope added on 2026-09-27 moves to
K1.1-correction-03. Contract revision 6 keeps the identity, diagnostic and exact-coordinate scope,
with no production-code change. It also corrects BASELINE's V-D1 claim to "held". Under revision 6,
acceptance means:
- `K12C1-R4-EVID-01` closed and `K12C1-R4-VALUE-COST-01` transferred;
- the K1.1-correction-02 read bounds and accepted values unchanged, and the V-D1 claim held;
- every other criterion above.

**Owner amendment 2026-09-28 ([amendment 02](work/K1.2-correction-01/amendment-02.md)):** production
changes are allowed to close review 09's `K12C1-R9-HISTORY-01` and `K12C1-R9-CLAIM-01`, and other
defects of the same mechanism that the reconstruction finds. Requirements are unchanged.

**Owner amendment 2026-09-29 ([amendment 03](work/K1.2-correction-01/amendment-03.md)):**
- DEC-8 and DEC-9 stay binding coding rules, but their acceptance evidence is now two runtime
  sweeps over the maintained scenarios: a poisoned-prototype sweep, and a fault-injection sweep that
  checks the whole view and the next receipt position.
- The static analyzer is a regression guard with stated gaps, not a soundness proof.
- Enforcement by construction waits for DESIGN-AUDIT-01.
- The next candidate carries contract revision 9.

### K1.1-correction-03 — Metered value refusal cost

**Owner release:** 2026-10-08, [release 01](work/K1.1-correction-03/release-01.md), from main
`b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b` on `claude/k1.1-correction-03`. Brief: [brief 01](work/K1.1-correction-03/brief-01.md).

**Dependencies:**
- [Decision-05](work/K1.2/decision-05.md);
- DESIGN-AUDIT-01's in-process threat-model outcome, settled by [owner decision-01](work/DESIGN-AUDIT-01/decision-01.md) (CORE adopted, 2026-10-02);
- K1.2-correction-01 accepted and integrated. Revision 10 was accepted at H `b7191db` and
  integrated at `ed509e1`. It changed production code under amendments 02 and 03, so the base for
  this packet is integrated `main`, not the revision-6 source.
- TOOLS-01 accepted and integrated, so that its registry and area report are available
  ([owner choice 04](work/TOOLS-01/owner-choice-04.md)).

**Scope:**
- Implement decision-05's per-root work meter, the budget `B` derived from the four limits, and
  structural enforcement, across `values.ts` and every root consumer: creation, ingress, recovery
  lists and eager Outcome roots.
- Close `K12C1-R8-VALUE-DEPTH-01`, `K12C1-R8-EVID-01` and the transferred time dimension of
  `K12C1-R4-VALUE-COST-01`.
- Convert every recorded refusal-cost counterexample into a maintained corpus test: reviews 04, 06
  and 08, and blockers 01 and 02.
- Start with a design note. It re-examines the capture architecture rather than assuming the
  accepted K1.1 design.
- **Owner amendment 2026-10-02 ([owner decision-01](work/DESIGN-AUDIT-01/decision-01.md) item 3).** Before any own-key listing, the current
  traversal refuses:
  - re-prototyped built-ins, by internal-slot type checks rather than prototype or `Symbol.toStringTag`.
    This covers O-R8-3 and O-R8-4, as [owner-decisions-02](work/DESIGN-AUDIT-01/owner-decisions-02.md)
    extra check b decided. The packet's [design check](work/K1.1-correction-03/design-01-check.md) Q6
    narrows this to the kinds a side-effect-free engine test detects; the rest are a declared limit;
  - every Proxy, at every depth, under decision-01 item 2.

  The packet updates values.md, BASELINE and the superseded decision-03/04 item 5 references as payload.
- Preserve accepted values, single observation, limits and DEC-7 weights unless the owner changes them.
  Coherent-Proxy acceptance is replaced by the refusal above.

**Acceptance:**
- The metered bound is argued structurally and asserted on the corpus.
- `values.md`, BASELINE and the `OPEN(implementation)` marker record the binding's unit table and
  budget.
- Invalidation-02's V-D1 claim hold is released.
- Every root refuses Proxies, and the re-prototyped built-ins of every detectable kind (design check Q6),
  before listing, with no accepted-state or receipt change. The O-R8-3/O-R8-4 witnesses and review 02's Proxy witnesses are maintained cases. On acceptance,
  [invalidation-01](work/DESIGN-AUDIT-01/invalidation-01.md)'s classification hold is released.

**Out of scope:** the V-ENV claims held by [invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md),
which stay with the binding packet. O-R8-4, previously out of scope pending owner triage, is in scope under
the 2026-10-02 amendment.

### BINDING-01 — Canonical-bytes core, transport adapter and SDK wrapper

**Owner release:** 2026-10-20, [release 01](work/BINDING-01/release-01.md), from main `af9e3b0e` on `claude/binding-01`. Brief: [brief 01](work/BINDING-01/brief-01.md).

**Owner direction:** 2026-10-02, owner [decision-01](work/DESIGN-AUDIT-01/decision-01.md) (CORE adopted, every Proxy refused, 8 MiB transport cap)
and [decision-02](work/DESIGN-AUDIT-01/decision-02.md) (wrapper owned by the SDK, staged).

**Dependencies:** TOOLS-01 and K1.1-correction-03, both accepted and integrated.

**Scope:**
- Give the Kernel core a bytes-only API with its own strict canonical validator.
  [CORE](work/DESIGN-AUDIT-01/decision-drafts/CORE.md) and decision-01 item 1 give the requirements.
- Add a transport adapter with a default cap of 8 MiB per root.
- Move the capture module, with its refusals and meter, into `packages/sdk` as an internal, unexported
  module (decision-02 stage 2).
- Make the canonical-owner and decision amendments in CORE's table as reviewed payload. Its brief maps the
  Layer-3 owners, maintained in the [roadmap mapping](../../mental-model/roadmap.md#binding-01).

**Acceptance:** set by its brief and approved design. Independent acceptance makes the narrowed core claim eligible for owner release of
[invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md)'s V-ENV hold. The supported SDK surface is unchanged
until K1.4.

### COORD-REFACTOR-01 — Coordinator plan/apply refactor

**Owner direction:** [owner-decisions-02](work/DESIGN-AUDIT-01/owner-decisions-02.md) extra check d, and
[decision-02](work/DESIGN-AUDIT-01/decision-02.md) for the row.

**Dependencies:** BINDING-01 accepted and integrated.

**Scope:** a behaviour-preserving refactor of `coordinator.ts`:
- an immutable plan union;
- one state-owner apply;
- read-only views;
- a module dependency check.

It decides no waits, Effects or persistence semantics.

**Acceptance:**
- Every existing complete-decision scenario is unchanged.
- The dependency check denies raw state access outside the owner. It fails when no rule matches.
- Bypass mutants fail.

### DESIGN-AUDIT-01 — Root-cause audit of accepted design

**Owner direction:** 2026-09-28. The owner chose to settle the in-process capture threat model
through this audit before K1.1-correction-03 writes code. Explicit owner release starts it.

**Scope:** a read-and-probe audit, with no production change, of the designs accepted in K0.1–K1.2.
Accepted status is evidence of what was checked, not proof that a design is sound. It identifies
design choices that keep producing defect families or complexity. Findings are backed by evidence
from the review record and from probes. Starting points:
- the in-process capture threat model: hostile same-process JavaScript, versus a cooperative caller,
  versus a bytes intake;
- the own-array and serializer-sandbox discipline;
- value classification of exotic objects (O-R8-4);
- the size and structure of `coordinator.ts`.
For each item it gives options, costs, affected accepted claims, and a recommended owner decision.

**Acceptance:** a design-debt register and draft owner decisions that the owner can adopt or reject.
The audit changes no code and no claim itself.

### TOOLS-01 — Maintained evidence tooling

**Owner release:** 2026-10-02, [release 01](work/TOOLS-01/release-01.md), from main
`b759d0abc01915ea5abc94b4607c6f9101bbbcc7` on `codex/tools-01`.
**Dependencies:** DESIGN-AUDIT-01 accepted, integrated and owner-closed; prerequisite met.
**Scope:** [brief](work/TOOLS-01/brief-01.md), [contract](work/TOOLS-01/contract.md) and
[design](work/TOOLS-01/design-01.md). Start the research-independent candidate verifier,
provenance inventory and isolated mutation runner. Under [owner choice 04](work/TOOLS-01/owner-choice-04.md),
it revalidates the 154 earlier mappings, builds the held-claim witnesses and the area gate over
every unclosed origin, and leaves the remaining corpus extraction to TOOLS-02. No held Kernel claim
is changed.
**Layer-3 maintenance:** none for this foundation; evidence tooling changes no protocol semantics.
**Acceptance:** all contract criteria, clean-C verification and independent exact-candidate review.
No successor is released.

### TOOLS-02 — Remaining corpus extraction

**Owner direction:** 2026-10-05, [owner choice 04](work/TOOLS-01/owner-choice-04.md).
**Dependencies:** TOOLS-01 accepted and integrated. **Scope:** the origins TOOLS-01 leaves open,
closed under its contract's P1 rules with its tooling: the 1,395 `pending` origins, including the
26 families, mention triage and sealed-log extraction, the four origins limited by owner
choice 04, and the 40 revalidation origins transferred by [owner choice 05](work/TOOLS-01/owner-choice-05.md). It also takes the three origins
transferred by [owner choice 11](work/TOOLS-01/owner-choice-11.md), whose only closing targets sit at
rule-1 held leaves. It binds `kernel-landing-zone.test.ts:1200:9@deedd7950724`, which owner choice 11
lists among the limited members, normally, or designs multi-leaf target admission if more such
members exist by then. It also takes the 15 origins that K1.1-correction-03 reopened and transferred under
its [owner choice 01](work/K1.1-correction-03/owner-choice-01.md), and binds the 24 members that choice
lists under `limited.added` in two of owner choice 04's limited origins, in the same way. It also takes the 46 newly reopened origins in K1.1-correction-03 [owner choice 02’s transfer list](work/K1.1-correction-03/owner-choice-02/transferred-origins.json). The [helper transfer](work/K1.1-correction-03/owner-choice-02/helper-transfer-04.json) and [fresh census transfer](work/K1.1-correction-03/owner-choice-02/census-transfer-04.json) preserve invalidated harness reviews, dependent witnesses and earlier closures. Ten further refused members of the already-transferred dispatch origin are [pinned](work/K1.1-correction-03/owner-choice-02/limited-members.json) through the existing `limited.added` mechanism; they earn no adoption credit. Under K1.1-correction-03 [owner choice 03](work/K1.1-correction-03/owner-choice-03.md) item 2 it also takes that packet's uncredited value-cost evidence: the eleven registrations in [uncredited-04.json](work/K1.1-correction-03/uncredited-04.json), whose assertions run while a test's own intrinsic replacement is live, and the five C1 mutant meanings that [implementation 04](work/K1.1-correction-03/implementation-04.md) lists without a qualifying kill. It also takes the P3 evidence-tooling findings of that packet's next review. It also designs the evidence that a
target-set mutation's qualifying assertion executed and failed, which P1-M's kills need; until then
target-set mutations earn no kill ([owner choice 09](work/TOOLS-01/owner-choice-09.md)). Origins already closed by packets that touched their areas are not reopened, with one exception, the
standing rule of K1.1-correction-03 owner choice 01: a packet that changes a witnessed test reopens the affected
origins, transfers them here mechanically and lists them in its report.
**Acceptance:** P1/P2 for that scope, clean-C verification and independent exact-candidate review.
Not a dependency of K1.3, K1.1-correction-03 or BINDING-01. Their `verify` summaries list the
open origins in the areas they touch, as an advisory report
([owner choice 07](work/TOOLS-01/owner-choice-07.md)). TOOLS-02 must be accepted and integrated
before K1.4 is accepted ([owner choice 06](work/TOOLS-01/owner-choice-06.md)). It also takes K1.1-correction-03 [review 03](work/K1.1-correction-03/review-03.md)'s P3 observations (KC3-R3-CENSUS-01 first: the composed verify must be reproducible), transferred under that packet's [owner choice 03](work/K1.1-correction-03/owner-choice-03.md), and the revalidation of hold-register entries held under the claims released by its [hold release 01](work/K1.1-correction-03/hold-release-01.md). From BINDING-01 ([brief 01](work/BINDING-01/brief-01.md), [cleanup 01](work/BINDING-01/cleanup-01.md)) it takes the 853 rule-1 V-ENV hold-register entries and the reopened origins, without new credit, and three P3 evidence-tooling items. From COORD-REFACTOR-01 ([cleanup 01](work/COORD-REFACTOR-01/cleanup-01.md)) it takes the fault-oracle origin reopened under design 01, without new credit, and three P3 evidence-tooling items.


### TOOLS-02A — Reproducible adoption census

**Owner release:** 2026-10-19, [release 01](work/TOOLS-02A/release-01.md) (release, brief and design in one
record), from main `e391ceba26164d2b461dc4c374db65058903b23e` on `claude/tools-02a-census`.
**Scope:** carved out of TOOLS-02. It closes K1.1-correction-03 review 03's KC3-R3-CENSUS-01. Verify and the
census refuse a checkout holding entries not tracked at C (only `node_modules` and `.DS_Store` are allowed),
and the 21 preserved-table read digests recorded in a dirty checkout are recomputed clean.
**Acceptance:** criteria T2A-1 to T2A-3, a `checks_passed` Packet verify CI run at clean C, and an independent
review. The rest of TOOLS-02 is not released.
### K1.3 — Wait and cancellation races

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k13); also inspect affected dependencies.

**Dependencies:** K1.2. **Scope:** Implement finite any-of, input subscriptions, eligible unmatched accounting, wait generation/deadlines, out-of-band cancellation and terminal disposition. Of the three clocks in [operations](../../mental-model/concepts/operations.md), this packet implements wait deadlines and routes Execution-deadline expiry through the same cancellation path; scheduler leases remain K3. Matching consumes input already admitted by K1.1 ingress; this packet adds no second ingress rule. Terminal disposition here covers the cancellation and Execution-deadline paths; K1.2 already owns it for `complete`/`fail`, and this packet reuses that disposition shape.

**Acceptance:** Before/during/after wait arrivals, stale timers, unmatched backlog and cancel/complete schedules lose no accepted input or wake and never reopen a terminal execution. A stale timer from a superseded wait generation is discarded with an inspectable reason and no state change; Execution-deadline expiry and explicit cancellation produce the same terminal disposition shape. The five [small distinguishing examples](../../mental-model/mechanisms/waits.md#small-distinguishing-examples) pass as separate cases, since one example cannot tell the plausible wrong selection rules apart. A late delivery report after cancellation changes no logical state.

### K1.4 — Legacy bridge and K1/E1 gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k14); also inspect affected dependencies.

**Dependencies:** K1.3, and TOOLS-02 accepted and integrated
([owner choice 06](work/TOOLS-01/owner-choice-06.md)). **Scope:** Integrate the new boundary with SDK host driving; bridge viable existing controllers as private Runtime machinery. Port useful conformance and document unsupported legacy features.

**Acceptance:** Full K1/E1 matrix and K1.0 structural obligations pass, including actual accepted asynchronous exchange through the supported entry; legacy resumptions do not drive new Kernel types/stores. Existing supported behavior is preserved or explicitly migrated/refused.

**Entry checks (owner amendment PLAN-01).** Before K1.3 closes, confirm with the benchmark owner that the E1 fixtures drive the new supported entry: K2.1 and R1.1 wait on this gate, and an unavailable fixture makes K1.4 BLOCKED_EXTERNAL rather than a reason to weaken E1. The K1.4 contract first assesses its own size; if the bridge/port and the gate cannot be reviewed coherently together, it proposes a split under the rule above, keeping `K1.4` as the bridge identity that sealed records and code comments already cite. Legacy names the bridge meets are routed through the [reference index's legacy rows](../../mental-model/reference.md#common-search-terms).

**Split (owner, 2026-11-03, [K1.4 brief 01](work/K1.4/brief-01.md) decision 1).** K1.4 keeps the bridge: SDK host
driving, the legacy controllers behind an `ExecutionDriver`, the K1.0 structural recheck, the feature inventory,
the public wrapper with L-01's startup check, and the conformance port. The full K1/E1 matrix moves to K1.4-gate.

### K1.4-candidate — Real-Kernel K0 candidate

**Layer-3 maintenance:** [evidence § Attribution and gates](../../mental-model/mechanisms/evidence.md#attribution-and-gates), under [the roadmap's K1.4 entry](../../mental-model/roadmap.md#k14).

**Dependencies:** K1.4 accepted and integrated. **Scope:** Implement the K0 public fixture's `K0Candidate` port
against the Kernel's public entry (`ExecutionCoordinator` at the package root) with a deterministic fake Driver,
at a pinnable locator, so the benchmark's E1 can capture a real candidate ([brief 01](work/K1.4-candidate/brief-01.md)).

**Acceptance:** KC-1 to KC-6 of brief 01, with KC-3 as [owner choice 02](work/K1.4-candidate/owner-choice-02.md)
amends it: through the unmodified runner and independent ledger, the 12 schedules the K1 Kernel has a surface for
PASS and the 3 dependency-alternative schedules are REFUSED by command capability, pinned exactly. The candidate
never reads expectations, the oracle controls keep their verdicts, and current claims are true. This repository's
run is the candidate's own report; the K1/E1 gate stays K1.4-gate's.

### K1.4-gate — K1/E1 gate

**Layer-3 maintenance:** [evidence § Attribution and gates](../../mental-model/mechanisms/evidence.md#attribution-and-gates), under [the roadmap's K1.4 entry](../../mental-model/roadmap.md#k14).

**Dependencies:** K1.4-candidate accepted and integrated, and the benchmark owner's E1 release that pins it
(owner, 2026-11-14, [K1.4-candidate brief 01](work/K1.4-candidate/brief-01.md) decision 1). **Scope:** Run the
benchmark's E1 fixtures against the Kernel's public entry through K1.4-candidate, observed independently.

**Acceptance:** E1's predeclared K1 matrix passes with zero invariant violations (K1.4 brief 01's K14-G, as
[K1.4-candidate owner choice 02](work/K1.4-candidate/owner-choice-02.md) scopes it). The matrix is the 12 fixture
schedules the K1 Kernel has a surface for. The benchmark's E1 predeclares, before it captures, that the 3
dependency-alternative schedules (`control-stale-timer-and-lost-wake`, `wait-structure-not-satisfiability`,
`cited-decision-edges`) are excluded because K1 has no trusted non-timeout Event source
([017](017-known-limitations.md) L-21); their refusals stay visible in the result and are never counted as
passes. Those schedules, and the fixture's acknowledgment-order convention
([design check 01](https://github.com/ArrokothI/arrokothi/blob/e06984a9573efd1524692ab74332eb7744941bcf/docs/development/work/K1.4-candidate/design-check-01.md)
D01-CHK-04), belong to K2.4's K2/E2 gate. An unavailable fixture makes this packet BLOCKED_EXTERNAL rather than a
reason to weaken E1.

### K2.1 — Atomic Effect intents

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k21); also inspect affected dependencies.

**Dependencies:** K1.4-gate. **Scope:** Commit all intents with progress/input/output/next state, bind same-Outcome keys and dispatch only from accepted records. Record attempts separately.

**Acceptance:** Malformed Effect 2 rejects the envelope with zero dispatch; failure attempting Effect 2 preserves Effect 1 evidence and Effect 2 intent; invalid/stale Outcome dispatches nothing.

### K2.2 — Concrete schema and admission

**Split 2026-12-03** by the owner ([K2.2 brief 01](work/K2.2/brief-01.md) decision 1) into K2.2a and then K2.2b. The text below is K2.2's scope and acceptance as written before the split. Both halves inherit it, and together they must meet all of it.


**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k22); also inspect affected dependencies.

**Dependencies:** K2.1. **Scope:** Select/license-review a mature validator and narrow schema subset; validate custom/stock/MCP paths. Bind final operation/input; define unknown operation and overlapping grants; order consent, withdrawal/revocation and dispatch epoch. Close the `OPEN(K2.2)` marker in [operation](../../mental-model/concepts/actions.md#operation) by stating the selected validator and enforced subset. Ordering the dispatch epoch meets the open question of whether an action dispatcher is its own concept (`OPEN(unassigned)` in [admission](../../mental-model/concepts/actions.md#admission-and-physical-action-attempt)); settle it with the owner or leave it explicitly open. For MCP paths, pin the MCP version and use items 8–9 of the [MCP mapping backlog](../research/mcp-arrokothi-semantic-mapping.md#9-research-and-experiment-backlog) as counterexamples: refuse rather than silently weaken an unsupported schema feature, and keep outcome certainty through protocol and tool errors.

**Acceptance:** Zero executor calls for malformed/refused requests; stale ownership, payload/version/account change, duplicate approval, grant overlap and correction/admission races cannot bypass exact admission.

#### K2.2a — Operation contract

**Layer-3 maintenance:** K2.2's [expected owners](../../mental-model/roadmap.md#k22), mainly [actions](../../mental-model/concepts/actions.md#operation) and [external protocols](../../mental-model/mechanisms/external-protocols.md).

**Dependencies:** K2.1. **Scope:** the validator and enforced schema subset, behind a port outside the dependency-free Kernel package, with its license review; the operation catalog, pinned revisions, and unknown operations and revisions; exact binding of operation and input from intent to attempt; custom, stock and MCP paths through one subset, with MCP mapping-backlog items 8–9 as refusals. Closes `OPEN(K2.2)`. Policy and consent stay on a test hook.

**Acceptance:** criteria K22a-1 to K22a-5 of [brief 01](work/K2.2/brief-01.md): zero executor calls for an invalid request; every out-of-subset keyword refused, none silently weakened; one subset on all three paths.

#### K2.2b — Authority and admission

**Layer-3 maintenance:** K2.2's [expected owners](../../mental-model/roadmap.md#k22), mainly [authority](../../mental-model/mechanisms/authority.md).

**Dependencies:** K2.2a. **Scope:** grants and overlapping rules; exact consent; withdrawal and revocation ordered against admission; dispatch ownership and epoch; the admission record and receipt. Real admission replaces K2.1's `declareTestAdmission`. Decides or keeps open `OPEN(unassigned)`, the action-dispatcher concept.

**Acceptance:** criteria K22b-1 to K22b-6 of [brief 01](work/K2.2/brief-01.md), including K2.2's original acceptance above for stale ownership, changed payload, version or account, duplicate approval, grant overlap and correction or admission races.

### K2.3 — Settlement, uncertainty and completion

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k23); also inspect affected dependencies.

**Dependencies:** K2.2b. **Scope:** Implement trusted attempt evidence, duplicate/conflict and immutable refinements, result validity versus certainty, safe retry/refusal and required-work accounting.

**Acceptance:** Malformed response after possible success cannot fabricate failure; acknowledging unknown cannot permit completion; late authenticated evidence survives cancellation; unresolved non-idempotent work is never blindly retried.

### K2.4 — Input requests and K2/E2 gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k24); also inspect affected dependencies.

**Dependencies:** K2.3. **Scope:** Implement immutable human request/schema/eligible responder intent and authorized admission/disclosure with correlated denial; same-Outcome wait. Run all K2 and native-attribution controls. Give MCP's input-required/elicitation pattern an explicit disposition, mapped to human input requests or refused.

**Acceptance:** Display settles nothing and is not consent; safe/unsafe/state-losing subjects get distinct attributed verdicts despite laboratory protection; complete K2/E2 gate passes. The gate includes the 3 K0 fixture schedules that need a trusted non-timeout Event source and the fixture's acknowledgment-order convention, both moved here from the K1 gate ([K1.4-candidate owner choice 02](work/K1.4-candidate/owner-choice-02.md)).

### R1.1 — First real native boundary

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r11); also inspect affected dependencies.

**Dependencies:** K1.4-gate. **Scope:** Probe Hermes unless the owner-selected application requires another Runtime; preserve native context/tools and declare identity, pause/output/cancel, resources and lost-submit behavior. Mediated paths additionally require K2.4. In the support record, map which layer retries which operation (transport, substrate, Driver submission, native Runtime, provider SDK), whether identity survives recovery and which counters reset, and record each native feature as preserved, replaced, disabled or unsupported ([research P4/P7](../research/temporal-04-other-candidates.md#proposed-changes-to-mental-model-for-later-review)).

**Acceptance:** Real native-only versus thin-Driver observations with fake model/services where feasible; every unsupported recovery/mediation capability refused or declared. Same-process-only is a valid bounded probe.

### R1.2 — Second boundary and R1/E3 initial gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r12); also inspect affected dependencies.

**Dependencies:** R1.1, K2.4. **Scope:** Probe one bounded CrewAI or published Dify application before freezing a shared extension. Compare submit/pause/result mapping and produce K3 constraints.

**Acceptance:** Two independent Runtime designs inform the boundary; E3 initial structural evidence covers the claimed profile and known gaps. No live quality or production durability claim inherited.

### K3.1 — Fault harness and substrate experiment contract

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k31); also inspect affected dependencies.

**Dependencies:** K2.4, R1.2. **Scope:** Build real worker/host kill control with surviving store/sink ledger. Pin the full 001 K3 crash matrix and measurement protocol. Select one mature comparator after API/operating/license review. Use the [substrate prototype questions and rejection-capable comparison](../research/temporal-03-integration-and-experiments.md#what-a-substrate-prototype-must-establish) as input to the criteria the owner approves, including how a long history is bounded without losing Execution identity, deduplication windows, action obligations, input accounting or cursors.

**Acceptance:** Fault triggers demonstrably kill processes; oracle survives independently; every K3 window, repeat plan, correctness and cost measurement is assigned before prototypes. Owner approves comparison criteria.

### K3.2 — Narrow transactional persistent candidate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k32); also inspect affected dependencies.

**Dependencies:** K3.1. **Scope:** Implement persistent accepted truth, intents/receipts, readiness reconstruction and phase-specific recovery on one transactional path. Keep effects externally observable.

**Acceptance:** Actual process kills at input/dispatch/Outcome/action/settlement/terminal boundaries preserve records or truthful unknown/refusal; no empty-store fallback. Record remaining native-specific windows for K3.3.

### K3.3 — Native recovery and resource windows

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k33); also inspect affected dependencies.

**Dependencies:** K3.2. **Scope:** Implement/test safe reattach/replay/refusal, stale-host exclusion, checkpoint pin/delete, allocation-before-handle, revoked replay disclosure and unavailable code/checkpoint/resource behavior.

**Acceptance:** Real old-host-alive and two-store crashes show native exclusion or refusal; no fabricated restoration, blind submit or accepted deleted checkpoint; inspection/reconciliation owner explicit.

### K3.4 — Comparator and K3/E4 decision gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k34); also inspect affected dependencies.

**Dependencies:** K3.3. **Scope:** Run the same full core matrix against one mature substrate facade; collect raw traces/repeats/latency/transition and repeated native cost. Owner chooses simpler adequate substrate, retire losing production mechanism.

**Acceptance:** Complete E4 core matrix has zero specified invariant violations and comparable observations; owner records choose/reuse/narrow/stop. Neither serialization nor one passing prototype closes K3.

### K4.1 — Durable children and delegation

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k41); also inspect affected dependencies.

**Dependencies:** K3.4. **Scope:** Implement idempotent child/link/root budget reservation, required result accounting, terminal routing, cancellation/late result policy and transitive grant constraints.

**Acceptance:** Real crash at spawn/link/result route; no orphan or duplicate credit/active-slot mutation, no renewed total credits, no unauthorized descendant admission after revocation.

### K4.2 — Addressed messages and replies

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k42); also inspect affected dependencies.

**Dependencies:** K4.1. **Scope:** Implement mediated destination acceptance and recoverable sender settlement, scoped reply records where selected applications need them; support parent clarification subscriptions.

**Acceptance:** Lost receipt repeats one mailbox identity; notify is distinct from processing/reply; wrong/late/conflicting reply refused, closure and wake survive process death, no second parent writer.

### K4.3 — Durable human response lifecycle

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k43); also inspect affected dependencies.

**Dependencies:** K4.2. **Scope:** Complete K2 request path with authenticated/schema-valid response, atomic closure/receipt/Event/readiness, request expiry versus wait timeout and restart.

**Acceptance:** Execute the entire Q1/R1 fixture in 001 including early reply, duplicate/conflict, wrong responder, replaced wait and cancellation races with actual process death.

### K4.4 — Authorized retained output

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k44); also inspect affected dependencies.

**Dependencies:** K4.3. **Scope:** Implement bounded authorized output reads/cursors/reconnect through completion, independently from explicit message/parent result routing. Declare finite retention.

**Acceptance:** Execute entire P/C/E1/E2/M1 fixture in 001 under process death: no replay/live gap or duplicate accepted IDs, no observation-induced parent input/Activation, denied reads disclose nothing.

### K4.5 — K4/E4 composition gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k45); also inspect affected dependencies.

**Dependencies:** K4.4. **Scope:** Run combined composition matrix and compare direct composition using same public policy/services; ensure ownership survives crossed human/child/message/output/cancel races.

**Acceptance:** Every 001 K4 fixture and E4 composition requirement passes on integrated candidate; remove unnecessary peer sugar rather than add a conversation engine.

### R2.1 — Selected stock Runtime migration

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r21); also inspect affected dependencies.

**Dependencies:** K2.4. **Scope:** Port needed Agent/Workflow behavior behind accepted boundary with fixed Kernel; update public surface/migration matrix and independent behavior tests.

**Acceptance:** No new Kernel cognition/graph/memory types; supported legacy semantics and refusal paths accounted for. Native quality not inferred from kernel conformance.

### R2.2 — Typed local composition

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r22); also inspect affected dependencies.

**Dependencies:** R2.1. **Scope:** Implement direct local values/computed result and required barriers; test branch-local scratch, stale callbacks/conflicts, selected state/artifact binding.

**Acceptance:** Extraction/validation/branch/join requires no JSON-as-text or memory transport; authored order/barriers and explicit conflict semantics hold with fixed Kernel.

### R2.3 — Public child/join and R2 gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r23); also inspect affected dependencies.

**Dependencies:** R2.2, K4.5. **Scope:** Exercise selected application via public imports using extraction → validation → child → join → computed terminal result. Document every unsupported authoring form.

**Acceptance:** R2 exit passes with independent Agent/Workflow tests; omitted native facilities remain outside supported claims. Required only if these surfaces ship.

### K5.1 — Bounded queues, retention and output

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k51); also inspect affected dependencies.

**Dependencies:** K4.5. **Scope:** Implement measured mailbox/history/output/deduplication and host admission limits; expiration, replay/live, slow/disconnected readers, revoked access and capacity refusal, including an output adapter over a native stream that silently skips expired data, which must still surface the explicit gap.

**Acceptance:** Reject before acceptance on exhaustion; explicit expired/view-mismatched cursor gaps, retained terminal drain and separately pinned routing obligations; no subscriber blocking/unbounded retention.

### K5.2 — Operations, upgrade and deletion

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k52); also inspect affected dependencies.

**Dependencies:** K5.1. **Scope:** Expose wait/unknown/recovery holds and authenticated reconcile; test principal/resource/secret changes, fenced migration/refusal, cleanup debt, privacy deletion and uncertain usage.

**Acceptance:** E4 operating faults and compatibility matrix reproducible; deleted data explicitly disables affected recovery, terminal cancellation retains unknown owner and cleanup evidence.

### R1.3 — Supported Driver evidence

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#r13); also inspect affected dependencies.

**Dependencies:** R1.2, K3.4. **Scope:** For each proposed supported Driver, run representative live paired fidelity, cancellation/restart and one upstream-version upgrade with predeclared quality/cost margins.

**Acceptance:** Actual E3 supported-profile evidence passes; unavailable live access blocks this packet, not initial R1 probe. Pin versions/config and disclose unsupported native behavior.

### K5.3 — Applications and comparison preparation

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k53); also inspect affected dependencies.

**Dependencies:** K5.2, R1.3. **Scope:** Complete both 001 public application shapes and competent direct plus mature comparator arms; include R2.3 only for stock facilities used. Freeze margins/repeats/evidence and owner budget before confirmatory runs.

**Acceptance:** Runnable equal-policy/service applications, calibrated independent observations and approved comparison protocol; prepared fixtures alone are not application-value success.

### K5.4 — K5/E5 operating and value gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#k54); also inspect affected dependencies.

**Dependencies:** K5.3. **Scope:** Execute repeat plan and publish attributable verified outcomes, repairs, quality, total cost, operating burden and strongest counterexample; obtain owner continue/narrow/stop decision.

**Acceptance:** All operating obligations pass and both application shapes demonstrate recurring benefit within predeclared margins. Inconclusive/negative value is not a pass; narrow/stop requires explicit plan/release revision.

### D1.1 — One isolation profile

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#d11); also inspect affected dependencies.

**Dependencies:** K3.4 + owner demand. **Scope:** Select/license-review existing backend; declare credentials, network/filesystem/process/quota/resource/cleanup threat model and implement bounded adapter.

**Acceptance:** Supported work succeeds and actual advertised host tests declared bypass paths; mocks/lab container earn no subject containment credit.

### D1.2 — D1 physical gate

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#d12); also inspect affected dependencies.

**Dependencies:** D1.1. **Scope:** Exercise restart, stale/native powers, process-tree/resource cleanup and limits on the advertised profile; capture independent sink/host observations.

**Acceptance:** Entire D1 physical claim passes with measured limits, or remain trusted-only with isolation unsupported. Final claim also rechecked against release candidate.

### S1.1 — Packed-consumer prototype

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#s11); also inspect affected dependencies.

**Dependencies:** K2.4. **Scope:** Prototype compiled JS/types and clean packed install outside workspace links/loaders; retain current consumers and document experimental exports.

**Acceptance:** Fresh offline deterministic public example imports packed packages with supported Node; prototype does not establish stable exports, registry publication or release acceptance.

### S1.2 — Release candidate freeze

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#s12); also inspect affected dependencies.

**Dependencies:** K5.4, R1.3, S1.1. **Scope:** Finalize supported exports/names, guides/skills, persistent deployment and compatibility/refusal matrix. Require R2.3/D1.2 only if corresponding claims ship. Complete actual dependency/terms inventory.

**Acceptance:** Clean installs and examples pass; exact final source/build/provider/profile identity frozen, no unsupported claim or unresolved license adoption; prepare E6 independent construction handoff.

### S1.3 — S1/E6 final acceptance

**Layer-3 maintenance:** [expected owners](../../mental-model/roadmap.md#s13); also inspect affected dependencies.

**Dependencies:** S1.2. **Scope:** Run fresh final-surface public construction canary and independently re-evaluate immutable recovery/value/support evidence; publish reproducibility artifacts and limits.

**Acceptance:** E6 and full S1 release contract pass on frozen candidate, not historical core-only v3; supported Driver live/upgrade and claimed isolation evidence match candidate. Release publishing requires explicit owner action.

### DOCS-CLEANUP-01 — Archive closed evidence and simplify current navigation

**Owner release:** explicit cleanup instruction, 2026-09-22. **Scope:** [contract](work/DOCS-CLEANUP-01/contract.md).
Preserve sealed history in a verified root upload artifact; relocate active fixtures/inventory;
remove obsolete working-tree copies; retain exact acceptance identities; decouple historical-log
checks from ordinary conformance; ignore concurrent owner rewrite drafts. No runtime migration,
dependency removal, semantic change or milestone closure. Future dependency/legacy-code retirement
remains assigned to its owning migration/release packet.

### PLAN-01 — Pre-K1.2 planning and process amendments

**Owner release:** explicit owner instruction, 2026-09-23. **Scope:** [contract](work/PLAN-01/contract.md).
Record the owner's product sequence in 001; remove status prose from 001; align 001's K2 wording
with the Effect vocabulary; amend K1.2–K1.4 and later packet seeds with the obligations found in
review and research; place Layer-3 maintenance in the candidate, with delegated cleanup verifying
it; update the role launchers accordingly; add legacy-name routing to the reference index; and
confirm `mental-model/rewrite-index.md` as the maintained owner of open choices and editorial
conventions. No Kernel semantics, gate, acceptance or release changes.

## Authoritative status

A dash means no evidence/acceptance exists. On change, replace the evidence cell with the relative
work/report/review path and exact candidate H; acceptance must name the independent review. Keep
integration SHA and owner discussion/release in a separate integration receipt linked here; preserve
the review as acceptance of its historical candidate. Never infer acceptance
from this table's prose or a test count. Milestone status is derived from its final gate below;
there is no second editable “done” checkbox in 001.

| Packet | Status | Report / review / candidate |
|---|---|---|
| DOCS-CLEANUP-01 | ACCEPTED | H `0c82b2ffdf65b733c4e67b089e45b2529499b74f`; [independent review](work/DOCS-CLEANUP-01/review-01.md) (Codex, GPT-6, 2026-09-23), covering payload `99e75608434499e2cf5e9d3a6ae8b43bbe1103e7` plus `12c664bd3cc0b59c2b5669890aae53bb651c8c9e` with the owner-draft exclusions. [Contract](work/DOCS-CLEANUP-01/contract.md), [round 1](work/DOCS-CLEANUP-01/implementation-01.md), [round 2](work/DOCS-CLEANUP-01/implementation-02.md). Integration of the correction commit pending owner merge; cloud upload of the archive remains owner action. [Cleanup complete](work/DOCS-CLEANUP-01/cleanup-01.md); integration pending owner manual merge; `next_release: none`. Integrated `954d31b00eb7` (PR #36); [receipt](work/DOCS-CLEANUP-01/integration-01.md). Owner-closed. **2026-10-02:** the owner chose local-only retention of the archive; there is no cloud copy. It was re-verified, and [archive](archive.md) records it. |
| K0.1-process-review | ACCEPTED | H `3736e580f435e0b9eb91ff49ebb75f6d7750dcaa`; [review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.1-process-review/review-04.md). Integrated `2833c222df7d587eb6b79275430b2653cd10019b`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.1-process-review/integration-01.md). Owner-closed. |
| K0.1 | ACCEPTED | H `bab7bf6635781e6d2f9b0e8e333f58440ae0b047`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.1/review-12.md). Integrated `42731300266eea00a9a24d867d5e82d9887c280d`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.1/integration-01.md). Owner-closed. |
| K0.2 | ACCEPTED | H `90a6f37eaeb61009025449a1abc7e6d31dc1dbb2`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.2/review-17.md). Integrated `0535160e677231da41b06d9f822e62e2f0364dd1`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K0.2/integration-01.md). Owner-closed; K0/E0 closed. |
| K1.0 | ACCEPTED | H `def91fb9f34ade40a65cbde999c0ffe192d18239`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-02/review-01.md). Integrated `9baff3a03662720af6eefe1ecfabc41fde99298f`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0/integration-01.md). Cumulative correction-02 supersedes earlier invalidated claims; no E1 result. |
| K1.0-correction-01 | ACCEPTED | Historical H `1295c68b03ae5d8eb0bbb86e974353402ff9a518` was later invalidated; [invalidation](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-01/cleanup-01.md). Current cumulative acceptance/integration is correction-02 above, which closes K10-CORR1-CLEANUP-01; this row grants no standalone restored claim. |
| K1.0-correction-02 | ACCEPTED | H `def91fb9f34ade40a65cbde999c0ffe192d18239`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-02/review-01.md). Integrated `9baff3a03662720af6eefe1ecfabc41fde99298f`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.0-correction-02/integration-01.md). Cleanup complete; cumulative C1–C9 restored. |
| K1.1 | ACCEPTED | H `52b1600f3b42e3a360fdc3395178f1d147edf304`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-correction-01/review-08.md). Integrated `b53ccb48a8fd4b9d0b0028fc11e925d563e284fa`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1/integration-01.md). Includes accepted reference H9 below; cleanup complete, owner-closed. No E1/K1 closure. **2026-10-01:** the re-prototyped-exotic classification claim is held by owner-adopted [DESIGN-AUDIT-01 invalidation-01](work/DESIGN-AUDIT-01/invalidation-01.md); historical acceptance and integration are retained. **2026-10-02:** the V-ENV claims (canonical bytes the environment cannot steer, one snapshot, creation replay/conflict) are held by owner-adopted [DESIGN-AUDIT-01 invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md); historical acceptance and integration are retained. **2026-10-19:** the invalidation-01 classification hold is released for the detectable kinds by K1.1-correction-03's [hold release 01](work/K1.1-correction-03/hold-release-01.md). |
| K1.1-correction-01 | ACCEPTED | H `52b1600f3b42e3a360fdc3395178f1d147edf304`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-correction-01/review-08.md). Integrated `b53ccb48a8fd4b9d0b0028fc11e925d563e284fa`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-correction-01/integration-01.md). All packet findings closed; reference cleanup closed KC1-CLEANUP-REF-01. Historical Node 22 test-cancellation limitation retained. |
| K1.1-reference-01 | ACCEPTED | H `644dfffc7904176ee3a4f9943310cf926408a113`; [independent review](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-reference-01/review-08.md). Integrated `b53ccb48a8fd4b9d0b0028fc11e925d563e284fa`; [receipt](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1-reference-01/integration-01.md). Cleanup complete; five non-blocking P3 observations and authentication limit remain in the review. |
| K1.1-correction-02 | ACCEPTED | H `719abbf9e55e7489b6255a08cbb9e97a1e960a5e`; [independent review 03](work/K1.1-correction-02/review-03.md) (Codex, GPT-6, 2026-09-23), over C `1d5a3e11f3629a8fdc5070088255db8b0936f5ac`; KC2-R1-01 and KC2-R2-PROC-01 closed. Verified cumulative code base `227cd053244e0be52aca58ac26aac9519a8dd374` supersedes the erroneous full base string in earlier records. [Contract](work/K1.1-correction-02/contract.md), [round 3](work/K1.1-correction-02/implementation-03.md), [decision 01](work/K1.1-correction-02/decision-01.md); earlier reviews remain historical. Initial payload `66e9e84` integrated through PR #35 before review (disclosed departure); integration of accepted H remains pending owner merge. [Cleanup complete](work/K1.1-correction-02/cleanup-01.md); integration pending owner manual merge; `next_release: none`. Integrated `954d31b00eb7` (PR #36); [receipt](work/K1.1-correction-02/integration-01.md). Owner-closed. **Hold notice 2026-09-27:** the V-D1 claim is held for uncharged per-issue allocation ([K1.2 invalidation-02](work/K1.2/invalidation-02.md)); historical ACCEPT and integration unchanged; correction proceeds in K1.2-correction-01 revision 4. **2026-09-28:** that correction moves to K1.1-correction-03 under [decision-05](work/K1.2/decision-05.md); the hold stays. **2026-10-19:** the invalidation-02 V-D1 hold is released in its metered meaning by K1.1-correction-03's [hold release 01](work/K1.1-correction-03/hold-release-01.md). |
| PLAN-01 | ACCEPTED | H `eedd8aa50ab4ae71c9461136db543aa64f3e7916`; [independent review 02](work/PLAN-01/review-02.md) (Codex, GPT-6, 2026-09-23), covering the cumulative payload `7719424` plus `fabc641` and excluding the intervening K1.1-correction-02 commits; PLAN-R1-01 closed. Earlier [review 01](work/PLAN-01/review-01.md). [Contract](work/PLAN-01/contract.md), [round 1](work/PLAN-01/implementation-01.md), [round 2](work/PLAN-01/implementation-02.md). Integration pending owner merge. [Cleanup complete](work/PLAN-01/cleanup-01.md); integration pending owner manual merge; `next_release: none`. Integrated `954d31b00eb7` (PR #36); [receipt](work/PLAN-01/integration-01.md). Owner-closed. |
| K1.2 | ACCEPTED | H14 `c36cbe04f7c97f198794bfede972d4861247cca0` over C12 `2f4e64b1f51c679e2b381f9fb9800f2e290ddd30` / base `a20d278185eaffc7f8b7489345a3624231ff6e6d`; [independent review 13](work/K1.2/review-13.md) (ChatGPT, GPT-5.6 Sol, 2026-09-26) ACCEPT. Owner [decision-02](work/K1.2/decision-02.md) closes `K12-R13-ARCH-01`; `K12-R13-DOC-01` and `K12-R13-REC-01` closed; `K12-R11-ORDER-01` remains closed with the unchanged probe 8/8. Two P3 editorial observations remain for integration cleanup. Acceptance is exact-H14 only; integration pending; no K1.3 release. **Invalidation notice 2026-09-26:** owner-requested [independent review 14](work/K1.2/review-14.md) (Claude Code, `claude-opus-5-5`) of the same H14 is CHANGES REQUIRED (`K12-R14-ID-01`, `K12-R14-EVID-01`; C3/C8/C9/C10 FAIL). Review-13's ACCEPT is retained as historical; integration of H14 is **on hold** ([invalidation-01](work/K1.2/invalidation-01.md)); correction proceeds as K1.2-correction-01. **2026-09-30:** that cumulative correction is independently accepted (row below). Integrated with it at `ed509e11dc39` (PR #38); the owner lifted and superseded the invalidation-01 hold ([receipt](work/K1.2-correction-01/integration-01.md)). Owner-closed. |
| K1.2-correction-01 | ACCEPTED | H `b7191dbf630defeff7756122a6798e15d0b73dd3` over C `e19d8e7f14bfe3fd661c22b3796a1eca365c3ec0` / base `a20d278185eaffc7f8b7489345a3624231ff6e6d`, contract revision 10; [independent revision-10 review](work/K1.2-correction-01/review-revision-10-independent-2026-09-30/review.md) (Codex desktop session, GPT-6 per its session instructions, serving variant not exposed; 2026-09-30) ACCEPT, with its [delivery note](work/K1.2-correction-01/review-revision-10-independent-2026-09-30/README.md) and sealed evidence bundle (SHA-256 `53ec15544d923eb4548187266101c5ecfdca4b2cd6246a37e10b2924867ba634`). It closes `K12C1-R12-ORACLE-01`, `K12C1-R12-SCOPE-01`, `K12C1-R9I-ORACLE-01` and `K12C1-R9I-SCOPE-01`; K1.2 C1–C15 and correction DEC-1–9 PASS; V-D1 and the transferred cost/evidence work are DEFERRED to K1.1-correction-03. [Implementation 09](work/K1.2-correction-01/implementation-09.md) (Claude Code, `claude-opus-5-5`, 2026-09-29) is the accepted report. Earlier reports and reviews remain historical, including [review 12](work/K1.2-correction-01/review-12.md) (recorded by the implementer session on the owner's instruction at `354caa7225446e219387afba1f67737766b38bd5`) and the [independent revision-9 review](work/K1.2-correction-01/review-revision-09-independent-2026-09-30/README.md) of H `4a917f8caac04e7d9861e0ec3638662d52f9d3ae` (CHANGES REQUIRED). Acceptance is exact-H only. It does not certify any recording commit, release the [invalidation-02](work/K1.2/invalidation-02.md) V-D1 claim hold, or itself lift the [invalidation-01](work/K1.2/invalidation-01.md) integration hold. Integration pending owner merge; no K1.3 release. [Cleanup complete](work/K1.2-correction-01/cleanup-01.md); integration pending owner manual merge; `next_release: none`. Integrated `ed509e11dc39` (PR #38); [receipt](work/K1.2-correction-01/integration-01.md). Owner-closed; invalidation-02's V-D1 claim hold unchanged. **2026-10-02:** BASELINE's "ambient safety" claim, with the other V-ENV claims, is held by owner-adopted [DESIGN-AUDIT-01 invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md); historical acceptance and integration are retained. **2026-10-19:** invalidation-02's V-D1 hold is released by K1.1-correction-03's [hold release 01](work/K1.1-correction-03/hold-release-01.md); the V-ENV hold of invalidation-03 stays. |
| K1.1-correction-03 | ACCEPTED | **2026-10-08, coding agent:** IN_PROGRESS on `claude/k1.1-correction-03` from base B `b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b` (release commit `0b340b6f3e73942edc39c76a79063d490d6e2992`), Claude Code cloud session (`claude-opus-5-5`), Node v26.10.0. B baseline: `npm run typecheck` exit 0; `npm test` 3,774/3,774. [Design 01](work/K1.1-correction-03/design-01.md) awaited its design check before any production code. **2026-10-09:** the owner's [design check](work/K1.1-correction-03/design-01-check.md) approves design 01 with conditions C1–C2 and answers its questions; the build proceeds. Seeded by [amendment 01](work/K1.2-correction-01/amendment-01.md) under [decision-05](work/K1.2/decision-05.md); depends on DESIGN-AUDIT-01's threat-model outcome; its K1.2-correction-01 prerequisite is met (revision 10 accepted, integrated at `ed509e1`). Carries the [invalidation-02](work/K1.2/invalidation-02.md) V-D1 claim hold. Not released at seeding. **2026-10-02:** its threat-model dependency is settled, and its scope is amended to refuse re-prototyped built-ins and every Proxy at capture ([owner decision-01](work/DESIGN-AUDIT-01/decision-01.md)). On acceptance it releases the invalidation-01 classification hold. **Owner release 2026-10-08:** [release 01](work/K1.1-correction-03/release-01.md), from main `b9c1e549c81f` on `claude/k1.1-correction-03`; [brief 01](work/K1.1-correction-03/brief-01.md). First implementer: a Claude Code cloud session (`claude-opus-5-5`). The coding agent records IN_PROGRESS. No hold is lifted and no other packet is released. **2026-10-12, coding agent:** candidate built, not marked ready for review. Payload C is `ed461d20edb4bb06868302a76e1a786dfa278d29`, on B `b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b`. The report is [implementation 01](work/K1.1-correction-03/implementation-01.md), with the [C1 ablation](work/K1.1-correction-03/c1-ablation-01.md). Verify on clean C is `invalid` at its `adoption` step: TOOLS-01 witnesses and complete origins still cover tests that the owner-authorized conversions changed. Its other checks pass when run on their own. Two owner questions are open: residual R4 (hidden own entries; a brief stop condition) and the adoption corpus. Status stays IN_PROGRESS. No hold is lifted and no other packet is released. **2026-10-12, coding agent, round 2:** ready for independent review. The owner answered implementation 01's questions in [owner choice 01](work/K1.1-correction-03/owner-choice-01.md): R4 is the fourth residual, and the adoption corpus reopens and transfers to TOOLS-02 the 15 origins whose tests or witnesses this packet changed (a standing rule). A follow-up choice adds an additive C2-LIMIT extension to `scripts/packet_tools.py`. Payload C is `ed23733e58bcb53a2f9a0aa5264f61f8334a7bfb`, on B `b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b`. Verify on clean C returns `checks_passed`. The report is [implementation 02](work/K1.1-correction-03/implementation-02.md). On acceptance the packet requests release of the invalidation-02 V-D1 hold, under the metered meaning with residuals R1–R4, and of the invalidation-01 classification hold, against the narrowed claim. Neither hold is lifted here. **2026-10-13, independent review 01** (Codex desktop session, `gpt-6-astra`), recorded by the owner's Claude Code session (`claude-opus-5-5`) from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "K1.1-correction-03 — CHANGES_REQUESTED; reviewed H `5f586b176089987fa3667e4c03f26b3dac0a5bfb`; open findings KC3-R1-STOP-01 (P1), KC3-R1-EVID-02 (P2), KC3-R1-DOC-03 (P2); review `review-01.md`; next brief `review-01/brief-02.md`." [Review 01](work/K1.1-correction-03/review-01.md); [brief 02](work/K1.1-correction-03/review-01/brief-02.md). Correction resumes in this packet. No hold is lifted and no other packet is released. **2026-10-13, coding agent, round 3:** ready for independent review. Corrections under brief 02 and the owner's round-2 direction (no design check required; no owner question arose): [design 02](work/K1.1-correction-03/design-02.md) makes the stop a reported result that every caller returns on (KC3-R1-STOP-01), gives the value-cost probe an import-site assertion-witness evidence contract and requalifies its registry and C1 at B and C (KC3-R1-EVID-02), and brings the roadmap and other current summaries within design check Q6 (KC3-R1-DOC-03). Payload C is `ad9bc8640d261ace8af5e75c47aad1bad3ca84d7`, on B `b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b`. Verify on clean C returns `checks_passed`. The report is [implementation 03](work/K1.1-correction-03/implementation-03.md). On acceptance the packet requests release of the invalidation-02 V-D1 hold (metered meaning, R1–R4) and of the invalidation-01 classification hold (detectable kinds). Neither hold is lifted here, and no other packet is released. **2026-10-15, independent review 02** (Codex desktop session, `gpt-6-astra`), recorded by the owner's Claude Code session (`claude-opus-5-5`) from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "K1.1-correction-03 — CHANGES_REQUESTED; exact reviewed H `41628b8bcfd11c899c2fcf60ef4fb73c0858e298`; open findings KC3-R2-EVID-01 (P2), KC3-R2-STOP-02 (P2), KC3-R2-C1-03 (P2); review `review-02.md`; 006 stop-and-redesign active, owner choice required before another patch round." [Review 02](work/K1.1-correction-03/review-02.md); [owner decision brief 03](work/K1.1-correction-03/review-02/brief-03.md). No hold is lifted and no other packet is released. **2026-10-15, owner choice:** [owner choice 02](work/K1.1-correction-03/owner-choice-02.md) selects the stop-and-redesign route: a refined finishable claim for kill qualification and the C1 unit, and a narrow redesign of the stop representation. A fresh Codex GPT-6 session implements, with design 03 checked by a Claude Code (`claude-opus-5-5`) session; acceptance needs a full GPT-6 review and a targeted Opus review of the same H. **2026-10-16–17, build round 4:** the owner-relayed [design 03 check](work/K1.1-correction-03/design-03-check.md) approves the build with the match/doesNotMatch amendment and conditions D1–D2. A fresh Codex session (`gpt-6-astra`) is building design 03 and requalifying B/C evidence; no new review candidate is claimed. **2026-10-17–18, owner choice 03 and round 4:** the GPT-6 build session's quota ran out at `1e4ddaa3`. [Owner choice 03](work/K1.1-correction-03/owner-choice-03.md) freezes scope: no new mechanisms; evidence without a qualifying kill is listed as uncredited and transferred to TOOLS-02; the next review blocks only on a Kernel production defect or a false current claim; one independent review replaces owner choice 02's two. A Claude Code desktop session (`claude-opus-5-5`) finished the build: ready for independent review. Payload C is `2bf220e9e426c810f2505fa2d74d70197807e584`, on B `b9c1e549c81fa4fe4f18fa1a36986f1a5581fc9b`. Verify on clean C returns `checks_passed`. The report is [implementation 04](work/K1.1-correction-03/implementation-04.md). On acceptance the packet requests release of the invalidation-02 V-D1 hold (metered meaning, R1–R4) and of the invalidation-01 classification hold (detectable kinds). Neither hold is lifted here, and no other packet is released. **2026-10-19, independent review 03 ACCEPT** (Codex desktop session, `gpt-6-astra`, under owner choice 03's gate), recorded by the reviewer at `06ec8f25` and transcribed here by the owner's Claude Code session (`claude-opus-5-5`); all 76 manifest entries verified. Verbatim transcription: "K1.1-correction-03 — ACCEPTED; exact reviewed H `4b121d7ba665182b22857f049c05f019f25d0c65`; review `review-03.md`; no P0–P2 findings; P3 KC3-R3-CENSUS-01, KC3-R3-RAW-02 and KC3-R3-CREDIT-03 assigned to TOOLS-02." [Review 03](work/K1.1-correction-03/review-03.md). Acceptance is exact-H only. KC3-11's literal clean-C verify failed at the reviewer's adoption step (21-member census difference), which owner choice 03 classes as non-blocking evidence bookkeeping (P3, TOOLS-02). The hold releases requested in implementation-04 (invalidation-02 V-D1 under the metered meaning with R1–R4; invalidation-01 for detectable kinds) and integration remain owner actions. No successor is released. **2026-10-19, owner-delegated cleanup** ([cleanup 01](work/K1.1-correction-03/cleanup-01.md)): main `7af0cd11` merged into the branch (docs only, no payload change); the owner released the invalidation-02 V-D1 hold (metered meaning, R1–R4) and the invalidation-01 classification hold (detectable kinds) by [hold release 01](work/K1.1-correction-03/hold-release-01.md); 017 entries L-04–L-13 made current; 002 and 014 updated. Cleanup complete; integration pending owner manual merge; `next_release: none`. Integrated `b976f3a3761e` (PR #48); [receipt](work/K1.1-correction-03/integration-01.md); `next_release: none`. |
| BINDING-01 | ACCEPTED | Owner [decision-01](work/DESIGN-AUDIT-01/decision-01.md) and [decision-02](work/DESIGN-AUDIT-01/decision-02.md), 2026-10-02. Carries the [invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md) V-ENV hold. **Owner release 2026-10-20:** [release 01](work/BINDING-01/release-01.md); [brief 01](work/BINDING-01/brief-01.md); input as `Uint8Array`; implementer a Codex GPT-6 session. Design by Codex desktop / GPT-6 on 2026-10-19 (America/New_York): [design 01](work/BINDING-01/design-01.md), [verification plan](work/BINDING-01/verification.json), [progress](work/BINDING-01/progress.md). **2026-10-20:** owner-relayed [independent design check](work/BINDING-01/design-01-check.md) APPROVED WITH ONE REQUIRED CHANGE at `43f03d9a`: identity text stays primitive strings (D01-CHK-01); L-09 qualification accepted. Build authorized; no hold change. Owner approved the [wrapper-only refusal corpus split](work/BINDING-01/migration-question-01.md) after the N1 stop; build resumed with the generic whole-state oracle unchanged. **2026-10-22:** owner switched the implementer to Claude Code desktop / Claude Opus 5.5 (Codex quota). Payload C `da945d3f8ba42f6d1ec6d5e3bcd74ae6a604502f` over B `af9e3b0ece4786ec41940f1dfa5f0468d83ddd08`; [Packet verify CI run `39868378094`](https://github.com/ArrokothI/arrokothi/actions/runs/39868378094) `checks_passed` 18/18. H is the commit containing [implementation-01](work/BINDING-01/implementation-01.md). **2026-10-22, independent review 01 ACCEPT** (Codex desktop session, GPT-6 per its session instructions, not the implementer), recorded unchanged by the owner's Claude Code session (`claude-opus-5-5`), with the CI artifact preserved byte-identical. Verbatim: "**Verdict: ACCEPT** of exact H `b7a24c79d547958c419b01e615e859f94ca3132b`." No finding under brief 01's gate (owner choice 03); evidence-tooling limits DEFERRED (P3) to TOOLS-02. [Review 01](work/BINDING-01/review-01.md) and its [evidence](work/BINDING-01/review-01/README.md). Acceptance makes the narrowed V-ENV core claim eligible for owner release; the invalidation-03 hold is not lifted. Integration pending owner merge; `next_release: none`. [Cleanup 01](work/BINDING-01/cleanup-01.md) complete. Integrated `cd8d9250` (PR #53); [receipt](work/BINDING-01/integration-01.md). **2026-10-22:** owner [hold release 01](work/BINDING-01/hold-release-01.md) releases invalidation-03's V-ENV hold for the canonical-bytes core. The SDK wrapper makes no V-ENV claim (017 L-01); K1.4 adds the startup check or states L-01 in the public bridge contract. |
| COORD-REFACTOR-01 | ACCEPTED | **2026-10-23, independent review 02 ACCEPT** (Codex GPT-6, not the implementer), recorded at `a4e40d22` on `claude/coord-refactor-01-review-02` and fast-forwarded onto the packet branch; transcribed unchanged by the owner's Claude Code session (`claude-opus-5-5`), with the CI artifact preserved byte-identical. Verbatim: "**Verdict: ACCEPT** on exact H `23c8919f949b932b67567a6ee3f54d8b77b76449`". CR1-R1-CREATION-01 closed; no new blocking finding under brief 01's gate (owner choice 03). CR1-R1-TOOLS-01 and the `design-01.md:488` wording are P3, DEFERRED to TOOLS-02. [Review 02](work/COORD-REFACTOR-01/review-02.md) and its [evidence](work/COORD-REFACTOR-01/review-02/README.md). [Owner choice 01](work/COORD-REFACTOR-01/owner-choice-01.md)'s bounded engine-fault exception stands as BASELINE states it. Acceptance is exact-H only. Integration pending owner merge; `next_release: none`. [Cleanup 01](work/COORD-REFACTOR-01/cleanup-01.md) complete. Integrated `d17ea6d1` (PR #56); [receipt](work/COORD-REFACTOR-01/integration-01.md); `next_release: none`. **2026-10-23, coding agent, round 2:** WAITING_FOR_REVIEW. Payload C `9f1412d1b3f6f41120609a4886a51b4c32c69880` over B `7626a623dad8acfc73584e08212c126b5b6daefc`; H is the commit containing [implementation report 02](work/COORD-REFACTOR-01/implementation-02.md). CR1-R1-CREATION-01 fixed preserving B's behaviour (the Execution map is the listing again; `creation-faults.test.ts` pins B's outcome); CR1-R1-TOOLS-01 listed for TOOLS-02. Packet verify CI run `39996755805` at C succeeded. Independent review by Codex GPT-6. No self-acceptance. **2026-10-23, independent review 01** (Codex GPT-6), recorded at `7f9b89d1` on `claude/coord-refactor-01-review-01` and fast-forwarded onto the packet branch: CHANGES REQUIRED of exact H `276cbea492385a4d773369bba679564ba7da052e` over C `71e2ddfe3fb246bdc7c0a3c74d6178598e1dc846`. CR1-1, CR1-2 and CR1-4 PASS; CR1-3 FAIL on CR1-R1-CREATION-01 (P2: a fault in the creation-key publication leaves an inspectable Execution unlisted). CR1-R1-TOOLS-01 (P3) goes to TOOLS-02. [Review 01](work/COORD-REFACTOR-01/review-01.md). Owner direction: fix CREATION-01 preserving B's behaviour, no new exception; correction resumes in this packet. **2026-10-23, coding agent:** WAITING_FOR_REVIEW. Payload C `71e2ddfe3fb246bdc7c0a3c74d6178598e1dc846` over B `7626a623dad8acfc73584e08212c126b5b6daefc`; H is the commit containing [implementation report 01](work/COORD-REFACTOR-01/implementation-01.md). Packet verify CI run `39932022363` at C succeeded. [Design 01](work/COORD-REFACTOR-01/design-01.md) with revision 1; GPT-6 [design check](work/COORD-REFACTOR-01/design-01-check.md) APPROVED WITH REQUIRED CHANGES; [owner choice 01](work/COORD-REFACTOR-01/owner-choice-01.md) (bounded engine-fault exception to CR1-3). Independent review by Codex GPT-6. No self-acceptance. **2026-10-22, coding agent:** IN_PROGRESS on `claude/coord-refactor-01` from base B `7626a623dad8acfc73584e08212c126b5b6daefc` (release merged in PR #55), Claude Code desktop session (`claude-opus-5-5`), Node v26.10.0. Resume point: [progress](work/COORD-REFACTOR-01/progress.md). [Owner-decisions-02](work/DESIGN-AUDIT-01/owner-decisions-02.md) extra check d; row per [decision-02](work/DESIGN-AUDIT-01/decision-02.md). **Owner release 2026-10-22:** [release 01](work/COORD-REFACTOR-01/release-01.md); [brief 01](work/COORD-REFACTOR-01/brief-01.md); implementer a fresh Claude Opus 5.5 session; design check and review by Codex GPT-6. The coding agent records IN_PROGRESS. |
| DESIGN-AUDIT-01 | ACCEPTED | **Review 03 ACCEPT, verbatim transcription:** Independent review 03 (Claude Code, `claude-opus-5-5`, 2026-10-02) of H `ce0b5a7098a9f65cf16dc55ce6eb013946564508` over C `c3e9c521c5ddbe93cc09ae880063a13f4e563d83` / B `66bc041175e6fc191c2e7cf88de198111e7d97c9`: ACCEPT. R3-CORPUS, R3-REALM, R3-PROXY, R3-KEEP and DA-1, DA-2/DA-4 (amended), DA-3, DA-3a, DA-ARCH, DA-3 owner extras, DA-5, DA-6 and DA-7 PASS. Closes `DA01-R2-REALM-01` (P2) and P3 `DA01-R2-DEP-01`, `-CONSIST-01`, `-PROXY-01` (owner question drafted, unanswered) and `-DEPENDENTS-01`; `-GUARD-01` addressed. New non-blocking P3: `DA01-R3-HOP-01`, `-GUARD-01`, `-PROXY-02`, `-LEDGER-01`. The review records new evidence against accepted integrated work (V-ENV global declarative-record hop) for owner decision. Acceptance is exact-H only. It adopts no draft, answers no owner question, lifts neither hold (invalidation-01, invalidation-02) and releases no successor. [Review 03](work/DESIGN-AUDIT-01/review-03.md) and its [evidence](work/DESIGN-AUDIT-01/review-03/README.md); accepted report [implementation-03](work/DESIGN-AUDIT-01/implementation-03.md). Integration pending owner merge. **Earlier record:** Recorder: Codex desktop/GPT-6 per session instructions, exact serving variant unavailable; local repository/history access, sandboxed writes and restricted network with reviewed Git escalation; no original owner–Claude conversation or independent acceptance authority. Owner release (verbatim): "On 2026-09-30 the owner releases DESIGN-AUDIT-01 for implementation, based on main at 66bc041, under the process reset in 006 (working principles, packet lifecycle, stop-and-redesign). The audit's brief is docs/development/work/DESIGN-AUDIT-01/brief-01.md. Independent review will be by a Claude Code (Opus 5.5) session. No other packet is released." Branch `codex/design-audit-01`; B `66bc041175e6fc191c2e7cf88de198111e7d97c9`. Prerequisite K1.2-correction-01 accepted H `b7191dbf630defeff7756122a6798e15d0b73dd3`, integrated `ed509e11dc39ff24e10c1ace68189776c4270919`. [Review 01](work/DESIGN-AUDIT-01/review-01.md) of H `7ebf80d461c439459d0c8010c04c9fb197281a59`: CHANGES REQUIRED; historical result retained. Round 2: [correction brief](work/DESIGN-AUDIT-01/review-01/brief-02.md), [owner directions/checks](work/DESIGN-AUDIT-01/owner-decisions-02.md), [design 02](work/DESIGN-AUDIT-01/design-02.md); earlier design-check preapproval is sourced to the forwarded prompt, not a verbatim owner approval; [provenance correction](work/DESIGN-AUDIT-01/owner-checks-02.md). **Round 3 recorder:** Codex coding-agent session, GPT-6 (exact serving variant unavailable); local repository/history and shell access, sandboxed writes, restricted network with approved Git escalation; no private owner transcripts or independent acceptance authority. **On the owner's current instruction, verbatim review-02 transcription:** Independent review 02 (Claude Code, `claude-opus-5-5`, 2026-10-01) of H `4c1b11e115ad61fbcfeebf83f50bb6a35478ea8e` over C `0ef728f0b93b7211d7c05795aa9f2cb5e7ce818e` / B `66bc041175e6fc191c2e7cf88de198111e7d97c9`: CHANGES REQUIRED. DA-1, DA-3a, DA-ARCH, DA-3 owner extras, DA-5, DA-6 and DA-7 PASS; DA-2/DA-4 (amended) and DA-3 FAIL on `DA01-R2-REALM-01` (P2). P3: `DA01-R2-DEP-01`, `-CONSIST-01`, `-GUARD-01`, `-PROXY-01`, `-DEPENDENTS-01`. 006 stop-and-redesign fires (second CHANGES REQUIRED in a corrected subsystem); the root-cause note and owner options are in the review. No correction round starts before the owner's choice. Both claim holds are unchanged; no successor is released. **Owner choice now recorded:** stop-and-redesign option (a), refined finishable claim, per [owner-choice](work/DESIGN-AUDIT-01/review-02/owner-choice.md); [brief-03](work/DESIGN-AUDIT-01/review-02/brief-03.md). Correction round 3 resumed under owner-approved continuation past design-03 unless a stop condition fired; none did. **Round 3 handoff:** [design-03](work/DESIGN-AUDIT-01/design-03.md), [implementation-03](work/DESIGN-AUDIT-01/implementation-03.md); payload C `c3e9c521c5ddbe93cc09ae880063a13f4e563d83`. Clean-C verifier PASS; R3-CORPUS/REALM/PROXY/KEEP and cumulative criteria assessed by implementer and submitted for independent review. H is the commit containing report 03, `ce0b5a7098a9f65cf16dc55ce6eb013946564508`. No PROXY-01 answer selected. [Review 02](work/DESIGN-AUDIT-01/review-02.md); [report 02](work/DESIGN-AUDIT-01/implementation-02.md). Both [classification hold](work/DESIGN-AUDIT-01/invalidation-01.md) and [V-D1 hold](work/K1.2/invalidation-02.md) remain. **Owner hold 2026-10-02:** the V-ENV claims named in review 03 are held for the in-process binding by owner-adopted [invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md); historical ACCEPTs retained; correction routed to the binding packet, which is not yet planned or released. No self-acceptance, merge or successor release. [Cleanup complete](work/DESIGN-AUDIT-01/cleanup-01.md); integration pending owner manual merge; `next_release: none`. Integrated `c65894e7b907` (PR #40); [receipt](work/DESIGN-AUDIT-01/integration-01.md). Owner-closed 2026-10-02 ([discussion note](work/DESIGN-AUDIT-01/discussion-01.md)); `next_release: none`. **Owner decision-01, 2026-10-02:** CORE adopted as the target direction; PROXY-01 answered (refuse every Proxy at capture); transport cap 8 MiB ([owner decision-01](work/DESIGN-AUDIT-01/decision-01.md)). **Owner decision-02, 2026-10-02:** the wrapper is owned by the SDK, moved in stages; BINDING-01 and COORD-REFACTOR-01 rows added ([decision-02](work/DESIGN-AUDIT-01/decision-02.md)). **2026-10-19:** the invalidation-01 classification hold (detectable kinds) and invalidation-02's V-D1 hold are released by K1.1-correction-03's [hold release 01](work/K1.1-correction-03/hold-release-01.md); the V-ENV hold of invalidation-03 stays with BINDING-01. **2026-10-22:** BINDING-01's [hold release 01](work/BINDING-01/hold-release-01.md) releases the V-ENV hold for the canonical-bytes core; the SDK wrapper makes no V-ENV claim (017 L-01). |
| TOOLS-01 | ACCEPTED | H `a50c38867c93c63094f271d099cec71624382577` over C `83094969e591dba5c4f25d19c572522b78a7a396` / base `f62527e8d564a6e2f63b83cbb52e24053f333540`, contract [revision 11](work/TOOLS-01/contract.md) (owner choices 01–11); [independent review 06](work/TOOLS-01/review-06.md) (Codex, GPT-6 per its session instructions, 2026-10-07) ACCEPT, with a clean-C composed verify `checks_passed`. No P0–P2 finding; one optional P3, `TOOLS01-R6-PRECISION-01`. [Implementation 04](work/TOOLS-01/implementation-04.md) is the accepted report. 107 of 154 revalidation origins closed; 47 transferred and 1,395 pending origins left to TOOLS-02; every member whose run set references an intrinsic value held under V-ENV (owner choices 08 and 10); target-set mutations earn no kill (owner choice 09); advisory area gate in every `verify`. Earlier reviews 01–04 and design checks remain historical. Acceptance is exact-H only; it releases no hold and no successor. [Cleanup 01](work/TOOLS-01/cleanup-01.md) complete; optional P3 labels clarified there without editing the historical report. Integration pending owner manual merge; `next_release: none`. Integrated `8f82900337e3` (PR #45); [receipt](work/TOOLS-01/integration-01.md). |
| TOOLS-02 | ACCEPTED | **2026-10-28, coding agent handover:** IN_PROGRESS; implementer a Codex GPT-6 session ([owner choice 06](work/TOOLS-02/owner-choice-06.md)); ranges 2–3 built, range 4 triage in progress. Resume point: [progress](work/TOOLS-02/progress.md). [Owner choice 04](work/TOOLS-01/owner-choice-04.md), 2026-10-05. **Owner release 2026-10-23:** [release 01](work/TOOLS-02/release-01.md); [brief 01](work/TOOLS-02/brief-01.md), scope B (tooling criteria T2-1 to T2-4 blocking; origin triage with a sampled audit); implementer a fresh Claude Opus 5.5 session; design check and review by Codex GPT-6. The coding agent records IN_PROGRESS. **2026-10-23, coding agent:** IN_PROGRESS on `claude/tools-02` from base B `b5daf35aeee37305c1ee41bb626c97d26db94ab2` (PR #58 merged the release), Claude Code desktop session (`claude-opus-5-5`), Node v26.10.0. B baseline in a fresh clone: `npm run typecheck` exit 0; `npm test` 4,412/4,412. [Design 01](work/TOOLS-02/design-01.md) declares T2-5's triage rule, classes, sample, seed and bound before any triage, and awaits the Codex GPT-6 design check; no code before it. Resume point: [progress](work/TOOLS-02/progress.md). **2026-10-23:** Codex GPT-6 [design check 01](work/TOOLS-02/design-check-01.md) (`9ca58fbe`): REDESIGN of design 01, with findings D01-CHK-01 to D01-CHK-06. [Owner choice 01](work/TOOLS-02/owner-choice-01.md) settles D01-CHK-01 by amending T2-1 (option A). It also adopts `recorded_limit` and 017 L-16, and gives range 1 (T2-1 and T2-2) its own narrow review and early integration. [Design 02](work/TOOLS-02/design-02.md) addresses D01-CHK-02 to D01-CHK-06 and awaits design check 02; no code before it. **2026-10-23–24, coding agent:** Codex GPT-6 [design check 02](work/TOOLS-02/design-check-02.md) (`6e96639a`) closes D01-CHK-02, -03, -04 and -06 and requires the D02-CHK-01 completion; owner choice 02 settles D02-CHK-05 for T2-4 with a refined finishable claim (`unread` entries), designed in design 03 on branch `claude/tools-02-design-03`. **Range 1 (T2-1, T2-2) ready for its narrow independent review.** Payload C is `a6ce515018c2bd59a930b20c762a339089bb0973`, on B `b5daf35aeee37305c1ee41bb626c97d26db94ab2`. Packet verify CI run `40064371529` at C passed. The report is [implementation 01](work/TOOLS-02/implementation-01.md). The packet stays IN_PROGRESS for ranges 2–4. No hold is lifted and no other packet is released. **2026-10-24, independent review 01 of range 1** (Codex desktop session, GPT-6), recorded by the implementer's Claude Code session (`claude-opus-5-5`) from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "CHANGES REQUIRED — H `f2184fc60e0b766b36877784b56e66af5a9cfbb5` — TOOLS-02 range 1 (T2-1, T2-2)." Open finding T2-R1-READ-01 (P2: recursive fixture listings keep a stale identity); T2-1 FAIL, T2-2 PASS. [Review 01](work/TOOLS-02/review-01.md); [brief 02](work/TOOLS-02/review-01/brief-02.md). Range 1's correction resumes in this packet. No hold is lifted and no other packet is released. **2026-10-24, coding agent, range 1 round 2:** ready for review 02. [Design 04](work/TOOLS-02/design-04.md) corrects T2-R1-READ-01 (recursive listings traced and expanded, glob and cp reads refused, typed listing entries); the owner directed the build without a design check. [Owner choice 03](work/TOOLS-02/owner-choice-03.md) reopens the two `mcp-boundaries` origins whose seven formerly preserved members the correction refuses, as `pending_revalidation` transferred to range 4. Payload C is `5ab098bd893e3d39f58851276926abea81e5a5d8`, on B `b5daf35aeee37305c1ee41bb626c97d26db94ab2`. Packet verify CI run `40132829525` at C passed. The report is [implementation 02](work/TOOLS-02/implementation-02.md). The packet stays IN_PROGRESS for ranges 2–4. No hold is lifted and no other packet is released. **2026-10-24, independent review 02 of range 1** (Codex desktop session, GPT-6), recorded by the implementer's Claude Code session (`claude-opus-5-5`) from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "CHANGES REQUIRED — H `7791cda6b0b28324e608ca5483e97059b7398b55` — TOOLS-02 range 1 (T2-1, T2-2)." Open findings T2-R2-READ-01 (P2: recursive readdir through a symlinked directory keeps a stale identity) and T2-R2-PATTERN-01 (P2: an array glob argument escapes the pattern refusal); T2-1 FAIL, T2-2 PASS. 006 stop-and-redesign fires (second CHANGES REQUIRED in the read-identity subsystem); no patch round before the owner's choice. [Review 02](work/TOOLS-02/review-02.md); [brief 03](work/TOOLS-02/review-02/brief-03.md). No hold is lifted and no other packet is released. **2026-10-24–25, owner and coding agent, range 1 round 3:** [owner choice 04](work/TOOLS-02/owner-choice-04.md) picks 006's refined finishable claim (an explicit supported read matrix; any traced call outside it, or a recursive listing that crosses a symlink, refuses preservation). [Design 05](work/TOOLS-02/design-05.md), checked by Codex GPT-6's [design check 05](work/TOOLS-02/design-check-05.md): APPROVED WITH REQUIRED CHANGES (D05-CHK-1 to -3), completed in design 05 §7. Ready for review 03. Payload C is `311c30a35a4ca13ca6497bef316aab81a3de3a8e`, on B `b5daf35aeee37305c1ee41bb626c97d26db94ab2`. Packet verify CI run `40162436361` at C passed. The report is [implementation 03](work/TOOLS-02/implementation-03.md). The packet stays IN_PROGRESS for ranges 2–4. No hold is lifted and no other packet is released. **2026-10-25, independent review 03 of range 1** (Codex desktop session, GPT-6), recorded by the implementer's Claude Code session from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "CHANGES REQUIRED — H `23d65ac332fdbd267b00d12d5b02e3b77ad8923e` — TOOLS-02 range 1 (T2-1, T2-2)." Open findings T2-R3-PATH-01 and T2-R3-OPTIONS-01 (P2), T2-R3-ADMIN-01 (P3); 006 stop-and-redesign fired. [Review 03](work/TOOLS-02/review-03.md). **Owner and coding agent, range 1 round 4:** [owner choice 05](work/TOOLS-02/owner-choice-05.md) adopts the cooperative threat model (017 L-18), rules P and O, a candidate-check accommodation and a bounded review 04 with no new design check (design 05 §8). Ready for review 04. Payload C is `5d0f1cc49eb9cb534ad2818a8f8d38253438418d`, on B `b5daf35aeee37305c1ee41bb626c97d26db94ab2`. Packet verify CI run `40181329943` at C passed. The report is [implementation 04](work/TOOLS-02/implementation-04.md). The packet stays IN_PROGRESS for ranges 2–4. No hold is lifted and no other packet is released. **2026-10-25, independent review 04 of range 1: ACCEPT** (Codex desktop session, GPT-6), recorded by the implementer's Claude Code session from the reviewer's delivered files, byte-identical to its SHA-256 manifest. Verbatim transcription: "ACCEPT — H `34ab91a5de23beb4997cdd2ae209a3b67aac50a0` — TOOLS-02 range 1 (T2-1, T2-2)." No new findings; T2-R3-PATH-01, T2-R3-OPTIONS-01 and T2-R3-ADMIN-01 closed. [Review 04](work/TOOLS-02/review-04.md). Acceptance is exact-H only and covers range 1; range 1's owner cleanup and integration on main are next (owner choice 01). TOOLS-02 stays IN_PROGRESS for ranges 2–4. No hold is lifted and no other packet is released. **2026-10-25, owner-delegated cleanup of range 1** ([cleanup 01](work/TOOLS-02/cleanup-01.md)), by a fresh Claude Code desktop session (`claude-opus-5-5`) on `claude/tools-02-range1` from A `3634d945ce0de5322d1cf5b81462d5ec9b2fc819`: range 1 (T2-1, T2-2) is independently accepted at exact H `34ab91a5de23beb4997cdd2ae209a3b67aac50a0`; cleanup complete; integration pending the owner's merge; `next_release: none`. TOOLS-02 stays IN_PROGRESS for ranges 2–4 (T2-3 to T2-5); design 03 on `claude/tools-02-design-03` is not part of this integration. Range 1 integrated `4015599e` (PR #59); [receipt](work/TOOLS-02/integration-01.md); `next_release: none`.  **2026-10-29:** [Owner choice 07](work/TOOLS-02/owner-choice-07.md) answers projection 05 and resumes grouped extraction: the stop now applies when the projected total of distinct P1-G groups exceeds 12; re-estimate after origin 600. Other stops and audit parameters unchanged. Four planned groups at origin 300; confirm each is live and uncovered before building. Resume [progress](work/TOOLS-02/progress.md). **2026-10-29:** owner-choice-07 group cap triggered at origin 431: at least 14 distinct groups (>12); [projection 06](work/TOOLS-02/projection-06.md), [group reading](work/TOOLS-02/group-review-06.md). IN_PROGRESS, stopped pending owner disposition; origin-600 checkpoint still outstanding. Resume in progress.md. **2026-10-29:** [owner choice 08](work/TOOLS-02/owner-choice-08.md) resumes work with separate projected caps: 12 new-test groups and 60 mutation adoptions; current counts 3 and 11. Next checkpoint origin 731, projection 07; IN_PROGRESS, implementer Codex GPT-6 under owner choice 06. **2026-10-29:** owner-choice-08 observed adoption cap triggered within origin 696: five test groups and at least 61 mutation adoptions (>60); [projection 07](work/TOOLS-02/projection-07.md), [group reading 11](work/TOOLS-02/group-review-11.md). Origin-731 checkpoint is not complete. IN_PROGRESS, stopped pending owner disposition; resume in progress.md. **2026-10-29:** [owner choice 09](work/TOOLS-02/owner-choice-09.md) answers projection 07 at `8e9a8b8f`: resume within origin 696 and continue past 731; projected adoption cap 250, measured added registry runtime cap 10 minutes, test-group cap 12. Next scheduled checkpoint 1,031, projection 08. IN_PROGRESS; implementer Codex GPT-6 under owner choice 06. **2026-10-29:** owner-choice-09 projected adoption cap triggered within origin 697: five test groups / at least 70 adoptions; cumulative/recent projections 153/253, recent above 250. Measured added runtime across every adoption run: 250.717 seconds (<600). [Projection 08](work/TOOLS-02/projection-08.md), [group review 13](work/TOOLS-02/group-review-13.md). Origin-1,031 checkpoint remains incomplete. IN_PROGRESS, stopped for owner disposition; resume in progress.md. **2026-10-30:** [owner choice 10](work/TOOLS-02/owner-choice-10.md) explicitly authorizes continuing through origin 1,031 despite the 253-adoption projection, retaining the 12-test-group and 10-minute measured-runtime stops; re-estimate both at that checkpoint. IN_PROGRESS; resume in progress.md. **2026-10-30:** origin-1,031 checkpoint completed within caps ([projection 09](work/TOOLS-02/projection-09.md)); continued under owner choice 09. Within origin 1,171 the test-group cap fires: at least 13 tests / 135 adoptions, cumulative projections 17/176 and latest-300 23/141; measured adoption runtime 250.717 seconds unchanged. [Projection 10](work/TOOLS-02/projection-10.md), [group review 20](work/TOOLS-02/group-review-20.md). IN_PROGRESS, stopped for owner disposition; partial origin and exact resume in progress.md. **2026-10-30:** [owner choice 11](work/TOOLS-02/owner-choice-11.md) answers projection 10 at `17e77cc8`: new-test cap 25, finish triage through 1,518 without a 1,331 checkpoint; projected adoption cap 250 unchanged. Runtime cap is 600 seconds per complete pass of all built adopted cases (controls plus mutants), retaining the per-attempt ledger. Projection 11 at triage end gives final counts and a fresh-clone full-pass runtime. Other stops unchanged; IN_PROGRESS, resumed from progress.md. **2026-10-31:** [owner choice 12](work/TOOLS-02/owner-choice-12.md): GPT-6 ran out of quota at `9f6321b4`; the implementer is now a Claude Opus session, and review 05 is a separate fresh Claude Opus session. Earlier records keep their roles; GPT-6 does not resume on this branch. Caps and stops unchanged; IN_PROGRESS. **2026-10-31:** runtime cap triggered: one complete fresh-clone pass of all 152 adoption cases took 787.129 seconds (>600); 173/179 mutants killed, six non-kills traced to registry fixture defects, no product defect. Family-route gap: 218 of 396 members in the 19 pending family origins have no fitting P1-M route kind. [Projection 12](work/TOOLS-02/projection-12.md). IN_PROGRESS, stopped for owner disposition. **2026-10-31:** [owner choice 13](work/TOOLS-02/owner-choice-13.md) answers projection 12 with option A twice: the complete-pass cap rises to 1,200 seconds, and a design 06 addendum adds a reuse-aware `mutation` route and a counted, never-a-kill `covered` route, checked in review 05 without a separate design check. Other caps and stops unchanged; IN_PROGRESS. **2026-10-31:** [owner choice 14](work/TOOLS-02/owner-choice-14.md): widen the context reference language, reason references absent at their revision or leaving the repository, and make closure context one hop ([design 06](work/TOOLS-02/design-06.md) §5–§6). **2026-11-01, coding agent (Claude Code desktop, `claude-opus-5-5`): ranges 2–4 (T2-3, T2-4, T2-5 and the P3 items) ready for review 05.** Payload C is `302fee9de7dc857ce58cf1e86d7fbb223af7c5fb`, on B `335ae7e6b6ddf7fa3c32a8605559268ed8a4e39b`. Packet verify CI run `41286444190` at C passed. Adoption `mappings_complete`: 269 origins closed, 1,280 retired; self-audit 0 unsafe errors. The report is [implementation 05](work/TOOLS-02/implementation-05.md). Review 05 is a separate fresh Claude Opus session (owner choice 12). No hold is lifted and no other packet is released. **2026-11-01, independent review 05** (separate Claude Opus session, on `claude/tools-02-review-05` at `e20a0904`, not merged into the packet branch): "CHANGES REQUIRED — H `19c1f43f2989acc1a501c96ca0f0f08dbba339b9` — TOOLS-02 ranges 2–4 (T2-3, T2-4, T2-5)." Open finding T2-R5-CLAIM-01 (P2: 002 and 017 L-17 state a stale unread count); P3 observations for the owner. The owner chose "Refined claim" and "Bounded delta review". **2026-11-02, coding agent: correction ready for the bounded delta review.** Payload C2 is `272489a0c3a6e853d17f3ba89f719a627f859847`, a child of H. Packet verify CI run `41358816946` at C2 passed. The report is [implementation 06](work/TOOLS-02/implementation-06.md). No hold is lifted and no other packet is released. **2026-11-02, owner-delegated transcription of independent review 06** (Prompt C cleanup session, Claude Code desktop, `claude-opus-5-5`): ACCEPT at H2 `0c2573eb61b399508df49d9dad16c732d7e1fd3b` over C2 `272489a0c3a6e853d17f3ba89f719a627f859847`, base B `335ae7e6b6ddf7fa3c32a8605559268ed8a4e39b`. Verbatim transcription: "ACCEPT — H `0c2573eb61b399508df49d9dad16c732d7e1fd3b` — TOOLS-02 ranges 2–4 (T2-3, T2-4, T2-5)." [Review 06](work/TOOLS-02/review-06.md) is the owner-chosen bounded delta review over [review 05](work/TOOLS-02/review-05.md), by the same separate Claude Opus session; both are recorded on `claude/tools-02-review-05` at `6f3dffb6b7f4da338d0362e3ffee44332f5db0d0`. It closes T2-R5-CLAIM-01. Review 05's P3 observations (T2-R5-WITNESS-01, T2-R5-TRIAGE-01, T2-R5-RELEVANCE-01 and its design 06 §5 note) stay open and non-blocking. With range 1 (review 04, integrated `4015599e`), T2-1 to T2-5 are each independently accepted. Acceptance is exact-H only. No hold is lifted and no other packet is released. **2026-11-02, owner-delegated cleanup 02** ([cleanup 02](work/TOOLS-02/cleanup-02.md)), by a fresh Claude Code desktop session (`claude-opus-5-5`) on `claude/tools-02-cleanup-02` from H2 with the review records merged: cleanup complete; integration of ranges 2–4 pending the owner's merge; `next_release: none`. Review 05's P3 observations are listed there as non-blocking follow-ups. **2026-11-02:** ranges 2–4 integrated at `3475d5d6922b38af6e7637193afb646567d796f9` (PR #64); [receipt 02](work/TOOLS-02/integration-02.md). TOOLS-02 is accepted and integrated; `next_release: none`. |
| TOOLS-02A | ACCEPTED | **2026-10-19:** released by owner, [release 01](work/TOOLS-02A/release-01.md); implementer Claude Code desktop session (`claude-opus-5-5`) on `claude/tools-02a-census` from B `e391ceba26164d2b461dc4c374db65058903b23e`. **2026-10-20:** C `504fa5fb23b681e2715fcba97b98bcb456e778ee`; Packet verify CI run `39349102418` returned `checks_passed`; [implementation 01](work/TOOLS-02A/implementation-01.md). Ready for independent review. **2026-10-20, independent review 01 ACCEPT** (Codex desktop session, GPT-6 per its session instructions), recorded unchanged by the owner's Claude Code session (`claude-opus-5-5`); all 18 manifest entries verified. Verbatim: "**Verdict: ACCEPT**, bound only to H `6e0a9b3d901d46b921e5c6243c65df3bbac386e4`. No P0–P2 finding under the owner's specified gate; no additional P3 finding is raised." [Review 01](work/TOOLS-02A/review-01.md). KC3-R3-CENSUS-01 is closed; the rest of TOOLS-02 stays unreleased. Integration pending owner merge; `next_release: none`. [Cleanup 01](work/TOOLS-02A/cleanup-01.md) complete. Integrated `af9e3b0e` (PR #51); [receipt](work/TOOLS-02A/integration-01.md); `next_release: none`. |
| K1.3 | ACCEPTED | **Owner release 2026-10-25:** [release 01](work/K1.3/release-01.md); [brief 01](work/K1.3/brief-01.md) with the owner's answers (Execution deadline as an optional, immutable creation-request field in canonical content; one packet in two ranges; a Prompt E adversary before the build); implementer a fresh Claude Opus 5.5 session; design check and review by Codex GPT-6. The coding agent records IN_PROGRESS. **2026-10-25, coding agent:** IN_PROGRESS on `claude/k1.3` from base B `22c8c1db9958049eb8693dd5aa4d7005f2d565db` (PR #61 merged the release), Claude Code desktop session (`claude-opus-5-5`), Node v26.10.0. B baseline in a fresh worktree: `npm run typecheck` exit 0; `npm test` 4,412/4,412. [Design 01](work/K1.3/design-01.md) covers both ranges; a Prompt E adversary attacks it, then the Codex GPT-6 design check; no code before the check. Resume point: [progress](work/K1.3/progress.md). **2026-10-26, coding agent:** WAITING_FOR_REVIEW. Payload C `db0d0fee95466edc7a527ef234a2170fb6fedebb` over B; [implementation report 01](work/K1.3/implementation-01.md) is H. [Owner choice 01](work/K1.3/owner-choice-01.md) (D01-CHK-06/-07) and [owner choice 02](work/K1.3/owner-choice-02.md) (race search outside the poison sweep). Packet verify CI run `40387031804` at C: `checks_passed`, 19/19. No self-acceptance; review by Codex GPT-6. **2026-10-27:** [review 01](work/K1.3/review-01.md) (Codex GPT-6) CHANGES REQUIRED of H `d05af347`: K13-R01-S2-01, K13-R01-S4-02, K13-R01-CLOCK-03; [brief 02](work/K1.3/brief-02.md). [Owner choice 03](work/K1.3/owner-choice-03.md) waives the separate design check; review 02 checks [design 02](work/K1.3/design-02.md). **Coding agent:** WAITING_FOR_REVIEW again. Correction C `2454e8b702ea1bb2b12d9e0fe0f8b83f0f5e0d7c`; [implementation report 02](work/K1.3/implementation-02.md) is H. Packet verify CI run `40456276499` at C: `checks_passed`, 19/19. **2026-10-27:** [review 02](work/K1.3/review-02.md) CHANGES REQUIRED of H `87db3c40` (K13-R02-S2-01, -S2-02), stop-and-redesign; [owner choice 04](work/K1.3/owner-choice-04.md); [design 03](work/K1.3/design-03.md) and [design check 03](work/K1.3/design-check-03.md) (APPROVED WITH REQUIRED CHANGES); owner choices [05](work/K1.3/owner-choice-05.md) and [06](work/K1.3/owner-choice-06.md). **Coding agent:** WAITING_FOR_REVIEW again. Correction C `c7abff65ceca3e3b21fd64ffee12ea2f636f5cbc`; [implementation report 03](work/K1.3/implementation-03.md) is H. Packet verify CI run `40605040929` at C: `checks_passed`, 19/19. **2026-10-28, owner-delegated transcription of independent review 03:** ACCEPT at H `47c0b7f1c089260991649a6d814ad7db22b54a2f` over C `c7abff65ceca3e3b21fd64ffee12ea2f636f5cbc`, base B `22c8c1db9958049eb8693dd5aa4d7005f2d565db`. [Review 03](work/K1.3/review-03.md), recorded at `3ad961d354ac551a3629b5f24e2e89085a6e5701`, closes the remaining findings; [acceptance transcription 01](work/K1.3/acceptance-01.md) records the authentic identity and limits. [Cleanup 01](work/K1.3/cleanup-01.md) and the [Layer-3 check](work/K1.3/reference-check-01.md) complete the pre-merge obligations. Integration remains pending owner manual merge; no owner closure or K1/E1 result is claimed. Benchmark E1 remains BLOCKED_EXTERNAL at the inspected benchmark revision; the supported-entry fixture confirmation remains an owner dependency before K1.3 owner closure. `next_release: none`. **2026-10-28:** integrated at `71f9b0485f9bf2d71c978f3d822c72f328353b43` (PR #62); [integration receipt 01](work/K1.3/integration-01.md). Owner closure and benchmark fixture confirmation remain pending; `next_release: none`. |
| K1.4 | ACCEPTED | **Owner release 2026-11-03:** [release 01](work/K1.4/release-01.md); [brief 01](work/K1.4/brief-01.md) with the owner's answers (split: the bridge K14-1 to K14-6 here, K14-G in K1.4-gate; legacy tools, children, user input and memory run natively in the Driver as unmediated Trusted Execution; `Application.harness` kept deprecated for one release; L-01 by a startup check). Implementer a fresh Claude Opus 5.5 session; Prompt E, design check and review by Codex GPT-6. The coding agent records IN_PROGRESS. **2026-11-05, coding agent:** IN_PROGRESS on `claude/k1.4` from base B `608f9ece44dbe42b78974bdac9e7ddcd33697705` (PR #66 merged the release), Claude Code desktop session (`claude-opus-5-5`), Node v26.10.0. B baseline in a fresh clone: `npm run typecheck` exit 0; `npm test` 4,766/4,766. [Design 01](work/K1.4/design-01.md) answers brief 01's questions, with the feature inventory, the conformance mapping, a size assessment (one packet, two ranges) and owner questions Q1–Q8. A Codex GPT-6 Prompt E attack, then the Codex GPT-6 design check; no code before the check. Resume point: [progress](work/K1.4/progress.md). **2026-11-07, coding agent:** WAITING_FOR_REVIEW. [Owner choices 01](work/K1.4/owner-choices-01.md) and [owner choices 02](work/K1.4/owner-choices-02.md) answer the design questions and the design check; [design 02](work/K1.4/design-02.md) is the built design, in two ranges. [Owner choice 03](work/K1.4/owner-choice-03.md) ("Approve") authorizes the six limited-origin extras as a consequence of owner choices 02 D, with no adoption credit; the C..H allowlist was extended in C to admit it, superseding H `81e625a513b4d1ace2c6f7ebddd0f74ebbf95a5d` before review; the same C repairs two self-found candidate-check defects (an exact preserve pair, a trailing blank line). Payload C `0d05d32971dfeda89dc874450e38f440af2c4a1d` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`; [implementation report 01](work/K1.4/implementation-01.md) is H. Packet verify CI run [`42405868481`](https://github.com/ArrokothI/arrokothi/actions/runs/42405868481) at C: `checks_passed`, 19/19 (repository tests 4,897/4,897). No self-acceptance; review by Codex GPT-6. K14-G stays K1.4-gate's. **2026-11-08, coding agent:** [review 01](https://github.com/ArrokothI/arrokothi/blob/0f415d6e016824ea9bddac0ca7aca3fd2d3accb5/docs/development/work/K1.4/review-01.md) (Codex GPT-6, `codex/k1.4-review-01` at `0f415d6e`) was CHANGES REQUIRED of H `072f9627791f43e4d990a6f47c3e32510cbbc011`: K14-R1-01..05, governed by its brief 02. [Design 03](work/K1.4/design-03.md) answers the brief; [design check 03](https://github.com/ArrokothI/arrokothi/blob/3e55960e0493854490ac83a420ee12295c003e82/docs/development/work/K1.4/design-check-03.md) (`3e55960e`) is APPROVED WITH REQUIRED CHANGES D03-CHK-01..03, which design 03 §8 disposes; [owner choice 04](work/K1.4/owner-choice-04.md) ("Amend L-29") lets the ingress accounting report `unknown`. Round 2 is WAITING_FOR_REVIEW. Payload C is `3e4c59faa7b6138693bb9094144cafff7a33158e` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`, and [implementation report 02](work/K1.4/implementation-02.md) is H. Packet verify CI run `42451451228` at C: `checks_passed`, 19/19. A cumulative independent re-review is required; no self-acceptance. **2026-11-08, coding agent (round 3):** [review 02](https://github.com/ArrokothI/arrokothi/blob/b655733b9b90810eca747c61b8f2095f5f201341/docs/development/work/K1.4/review-02.md) (Codex GPT-6, `codex/k1.4-review-02` at `b655733b`) was CHANGES REQUIRED of H `96214874577f2108a7578d1d6fcebc4af0f7173c`: K14-R2-01 and K14-R2-02, governed by its brief 03; stop-and-redesign fired. [Owner choice 05](work/K1.4/owner-choice-05.md) is "(a) Narrow redesign" (only R2-01 and R2-02; route (d), a recorded limit, if review 03 finds a third CHANGES REQUIRED in this subsystem). [Design 04](work/K1.4/design-04.md) answers brief 03; [design check 04](https://github.com/ArrokothI/arrokothi/blob/dc21f8e989b0828a236d65d3988eb9ade5391af3/docs/development/work/K1.4/design-check-04.md) (`dc21f8e9`) is APPROVED WITH REQUIRED CHANGES D04-CHK-01..03, which design 04 §6 disposes. Round 3 is WAITING_FOR_REVIEW. Payload C is `3e8b4bac60266fda3e277ae0dd381c4936e15ff3` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`, and [implementation report 03](work/K1.4/implementation-03.md) is H. Packet verify CI run [`42528215484`](https://github.com/ArrokothI/arrokothi/actions/runs/42528215484) at C: `checks_passed`, 19/19. A cumulative independent re-review is required; no self-acceptance. **2026-11-11, coding agent (round 4):** [review 03](https://github.com/ArrokothI/arrokothi/blob/5e36d514fb10347a182bbeaa36879ce9074fe72a/docs/development/work/K1.4/review-03.md) (Codex GPT-6, `codex/k1.4-review-03` at `5e36d514`) was CHANGES REQUIRED of H `b1769c0fcdb73bfc6297551b87f80e74bc6cb588`: K14-R3-01..03, the third in this subsystem, so owner choice 05's route (d) applies. [Owner choice 06](work/K1.4/owner-choice-06.md) records the limits: R3-01 is [017](017-known-limitations.md) L-36, R3-02 is promoted as maintained kill rows, and R3-03 is 017 L-37. No production change. Round 4 is WAITING_FOR_REVIEW. Payload C is `697922e251a572d0c96f7a02c1b646b607c351fc` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`, and [implementation report 04](work/K1.4/implementation-04.md) is H. Packet verify CI run [`43088962951`](https://github.com/ArrokothI/arrokothi/actions/runs/43088962951) at C: `checks_passed`, 19/19. A bounded review 04 against brief 04 follows; no self-acceptance. **2026-11-11, coding agent (round 5):** [review 04](https://github.com/ArrokothI/arrokothi/blob/8ca7288b041d376dad7a8c12f083e43427bbb101/docs/development/work/K1.4/review-04.md) (Codex GPT-6, `codex/k1.4-review-04` at `8ca7288b`) was CHANGES REQUIRED of H `1b98a76e625ef187ba179fdad2e823ac4dabd521`: one P2 prose finding, K14-R4-01, governed by its brief 05. Owner choices 05 and 06 and the owner's supplements stand (deviation 1 "Confirm both cases"; deviation 3 "Review as is", with a comment-only fix), and that fix is this round's payload: comments and documents only. Round 5 is WAITING_FOR_REVIEW. Payload C is `72d452bb39e0ae0f846d85e273441d06a9cd22fb` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`, and [implementation report 05](work/K1.4/implementation-05.md) is H. Packet verify CI run [`43131441604`](https://github.com/ArrokothI/arrokothi/actions/runs/43131441604) at C: `checks_passed`, 19/19. An independent review bounded by brief 05 follows; no self-acceptance. **2026-11-13, owner-delegated transcription of independent review 05:** ACCEPT at H `e307943d6b315e724e49107c3b26a1100ef4916c` over C `72d452bb39e0ae0f846d85e273441d06a9cd22fb`, base B `608f9ece44dbe42b78974bdac9e7ddcd33697705`. [Review 05](work/K1.4/review-05.md) (Codex GPT-6), recorded at `7bf80555c9549b980b47f60592fc049b9da7e175` on `codex/k1.4-review-05` and fast-forwarded onto `claude/k1.4`, states: "K1.4 `ACCEPTED` for K14-1..K14-6 at exact H below; K14-R4-01 closed; L-36/L-37 retained; integration and successor release remain owner-controlled; K14-G stays K1.4-gate's." [Acceptance transcription 01](work/K1.4/acceptance-01.md) records the authentic identity and limits. Cleanup and owner integration remain pending; `next_release: none`. **2026-11-14, owner-delegated cleanup:** [cleanup 01](work/K1.4/cleanup-01.md) imports the closed review, design-check and attack evidence byte for byte, retains review 05's CI artifact and records the [Layer-3 check](work/K1.4/reference-check-01.md). It finds CLEANUP-K14-01, the cleanup agent's own finding: `execution-cycle.md` says wait and Execution deadlines take effect only when the host fires them, which is wrong for a wait already due at registration. K1.4 stays ACCEPTED at H and the implementation is not invalidated. A scoped documentation correction ([brief 06](work/K1.4/cleanup-01/brief-06.md)) with new C/H and an independent review is required before the branch is merge-ready, unless the owner decides otherwise. Cleanup is BLOCKED on it; integration is pending. `next_release: none`; K1.4-gate stays PLANNED. **2026-11-14, coding agent (round 6, documentation correction):** [owner choice 07](work/K1.4/owner-choice-07.md) ("Prepare correction now") runs [brief 06](work/K1.4/cleanup-01/brief-06.md) before the manual merge, with O-2 and, by the owner's choice, the same omission in the quick start and two SDK doc comments. K1.4 stays ACCEPTED at H `e307943d6b315e724e49107c3b26a1100ef4916c`; this is not a reopening. Payload C is `5b81a1b0cd9e73d7591ea23fd29195e24536d50d` over B `608f9ece44dbe42b78974bdac9e7ddcd33697705`, on the cleanup head `b153ccac`, and [implementation report 06](work/K1.4/implementation-06.md) is H. Packet verify CI run [`43569826480`](https://github.com/ArrokothI/arrokothi/actions/runs/43569826480) at C: passed, 19 of 19 checks (`checks_passed`; repository tests 5,054/5,054). The correction waits for an independent review bounded by brief 06 as owner choice 07 amends it; no self-acceptance. Cleanup stays BLOCKED until that review accepts; `next_release: none`. **2026-11-14, owner-delegated transcription of independent review 06:** ACCEPT of the round 6 documentation correction at H `64c505bfee13cae340710942e69fe805723aaad9` over C `5b81a1b0cd9e73d7591ea23fd29195e24536d50d`, base B `608f9ece44dbe42b78974bdac9e7ddcd33697705`. [Review 06](work/K1.4/review-06.md) (Claude Fable 5.2, a Claude Code desktop session), recorded at `8eb918ab238c7253a7327138a1dbbb3ce8c2d075` on `codex/k1.4-review-06` and fast-forwarded onto `claude/k1.4`, states: "the round-6 documentation correction of K1.4 is accepted at exact H below. CLEANUP-K14-01 is closed and O-2 is taken. K1.4 remains `ACCEPTED` for K14-1 to K14-6 under review 05, with L-36 and L-37 retained. Cleanup may resume. Integration and any successor release remain owner-controlled, and K14-G stays K1.4-gate's." [Owner choice 08](work/K1.4/owner-choice-08.md) records the owner's selection of this reviewer instead of Codex GPT-6 and the owner's judgment of its disclosed independence caveat, verbatim. K1.4 stays ACCEPTED at H `e307943d6b315e724e49107c3b26a1100ef4916c`. Review 06's observations R6-OBS-01..04 are P3 and non-blocking. Cleanup resumes; integration is pending; `next_release: none`. **2026-11-14, owner-delegated cleanup 02:** [cleanup 02](work/K1.4/cleanup-02.md) is complete and the branch is merge-ready. It fast-forwards review 06 unchanged, retains review 06's CI artifact in the tree under the retention policy, refreshes 014 (R6-OBS-04) and carries R6-OBS-01..03 forward as P3 (R6-OBS-02 and R6-OBS-03 are L-22 wording items); no payload is edited. K1.4 stays ACCEPTED at H `e307943d6b315e724e49107c3b26a1100ef4916c`, and the round 6 correction is accepted at H `64c505bfee13cae340710942e69fe805723aaad9`. Integration is pending the owner's manual merge, and the receipt follows it. `next_release: none`; K1.4-gate stays PLANNED. **2026-11-14:** integrated at `eb8472e59f22cab9eefaa559b8b67b745dac4013` (PR #67), whose tree equals the cleanup head `29e5b3970df44fb6f09904cefefc4a2cc55b72f1`; [integration receipt 01](work/K1.4/integration-01.md). K1.4 is accepted and integrated. Owner closure is not recorded; O-3, R6-OBS-01..03 and the supported-entry fixture confirmation stay open. `next_release: none`; K1.4-gate stays PLANNED, with its K1.4-integration dependency now met. |
| K1.4-candidate | ACCEPTED | **Owner release 2026-11-14:** [release 01](work/K1.4-candidate/release-01.md); [brief 01](work/K1.4-candidate/brief-01.md) with the owner's answers (a real-Kernel `K0Candidate` over the Kernel package root with a deterministic fake Driver, in `tests/conformance/k0-candidate/`; the fixture's stale "unimplemented" prose corrected in place at `FIXTURE_VERSION` /1). Implementer a fresh Claude Opus 5.5 session; design check and review by a session that has not worked on the packet (the owner's teammate's Codex GPT-6 or Claude Fable 5.2); no Prompt E. The coding agent records IN_PROGRESS. **2026-11-14, coding agent:** IN_PROGRESS on `claude/k1.4-candidate` from base B `c1951226338de6ccd3e4e6289259549551268f61` (PR #69 merged the release). The implementer is a Claude Code desktop session on Claude Fable 5.2 (`claude-fable-5-2`), which the owner assigned; release 01 names Claude Opus 5.5, so [design 01](work/K1.4-candidate/design-01.md) Q7 asks the owner to confirm the role. [Design 01](work/K1.4-candidate/design-01.md) answers brief 01's three suspect designs and four questions, and **stops for the owner** under the brief's stop conditions: three scenarios need a trusted non-timeout Event source the K1 Kernel does not have ([017](017-known-limitations.md) L-21), two expectations cannot be met by a candidate that does not read expectations, and one Observation field has no Kernel source. No candidate code exists. The design check and the owner's answers to Q1–Q7 come before any build. Resume point: [progress](work/K1.4-candidate/progress.md). **2026-11-14, coding agent:** [owner choice 01](work/K1.4-candidate/owner-choice-01.md) ("Confirm Q7") confirms this Claude Fable 5.2 session as implementer and sends the design check and the review to a Codex GPT-6 session, or a Claude Opus session if GPT-6 is out of quota. Q1–Q6 wait for design check 01; nothing is built yet. **2026-11-14, coding agent:** [design check 01](https://github.com/ArrokothI/arrokothi/blob/e06984a9573efd1524692ab74332eb7744941bcf/docs/development/work/K1.4-candidate/design-check-01.md) (Codex GPT-6, `codex/k1.4-candidate-design-check-01` at `e06984a9`) is APPROVED WITH REQUIRED CHANGES D01-CHK-01..09 of design 01 at `c237db58`. [Owner choice 02](work/K1.4-candidate/owner-choice-02.md) accepts the check's answers to Q1–Q6 ("Accept check's answers") and scopes the gate ("Predeclared K1 matrix"): KC-3 becomes 12 PASS and 3 REFUSED, pinned exactly, and the 3 dependency-alternative schedules with D01-CHK-04 move to K2's E2 gate. [Design 01 addendum 01](work/K1.4-candidate/design-01-addendum-01.md) disposes D01-CHK-01..09 and names the ablation plan. The build follows in this packet with no new design check. **2026-11-15, coding agent:** WAITING_FOR_REVIEW. `kernelCandidate` in `tests/conformance/k0-candidate/` drives `ExecutionCoordinator` through the Kernel package root with a deterministic fake Driver. Through the fixture's unmodified runner it gives 12 PASS and 3 REFUSED, pinned exactly; five Kernel ablations each turn a supported schedule to FAIL at the named step. Kernel source is unchanged, and [017](017-known-limitations.md) L-38 to L-44 record the limits. Payload C is `61ea8126507506b043ce5ba6515073f62c19c42f` over B `c1951226338de6ccd3e4e6289259549551268f61`, and [implementation report 01](work/K1.4-candidate/implementation-01.md) is H. Packet verify CI run [`43676796376`](https://github.com/ArrokothI/arrokothi/actions/runs/43676796376) at C: `checks_passed`, 19 of 19 checks, exit 0, on Node v26.10.0; repository tests 5,212 of 5,212 with no failure, skip or todo. The artifact `packet-verify-61ea8126507506b043ce5ba6515073f62c19c42f` records `revision` and `head` both equal to C in `run.txt`. This repository's run is the candidate's own report, not an E1 result. Review by a Codex GPT-6 session that has not worked on the packet; no self-acceptance. K1.4-gate stays PLANNED. **2026-11-15, review 01:** CHANGES_REQUIRED at H `484afd13d7652958f6496afc56d9aa9c098d58b1` ([review 01](https://github.com/ArrokothI/arrokothi/blob/7b8a63fa5f087f870663bc143257e5181d0d385c/docs/development/work/K1.4-candidate/review-01.md), Codex GPT-6, recorded at `7b8a63fa5f087f870663bc143257e5181d0d385c` on `codex/k1.4-candidate-review-01`, read by commit): K14C-R01-01, K14C-R01-02 and K14C-R01-03 remain open. KC-2/3/4/5 pass; KC-1/6 fail. D01-CHK-04 remains assigned to K2.4/E2. No gate or milestone acceptance. **2026-11-15, owner:** [owner choice 03](work/K1.4-candidate/owner-choice-03.md) ("Register them"): ABL-1 to ABL-5 become mutation-registry cases through the existing workflow and the maintained test stays; [brief 02](https://github.com/ArrokothI/arrokothi/blob/7b8a63fa5f087f870663bc143257e5181d0d385c/docs/development/work/K1.4-candidate/review-01/brief-02.md) governs the correction in this packet. **2026-11-15, coding agent:** IN_PROGRESS, round 2. [Design 02](work/K1.4-candidate/design-02.md) answers brief 02's three questions. Kernel source stays unchanged. **2026-11-15, coding agent:** WAITING_FOR_REVIEW, round 2. The candidate's timeout name table keeps each binding's source, so a conflicting name is an identity difference and only a timeout no command named takes the Q2 b label (K14C-R01-01). ABL-1 to ABL-5 are mutation-registry cases `k14-candidate.abl-1` to `-5`, recorded as mechanism witnesses with no semantic credit, and the maintained test stays (K14C-R01-02; [017](017-known-limitations.md) L-44). The gate sentence in `evidence.md` ties exclusions to the gate's owner-approved scope (K14C-R01-03). The verdicts stay 12 PASS and 3 REFUSED; Kernel source and the packet tools are unchanged. Payload C is `7392e4a640c07c9a2989464cd2a979938c37ee25` over B `c1951226338de6ccd3e4e6289259549551268f61`, and [implementation report 02](work/K1.4-candidate/implementation-02.md) is H. Packet verify CI run [`43704493967`](https://github.com/ArrokothI/arrokothi/actions/runs/43704493967) at C: `checks_passed`, 19 of 19 checks, exit 0, on Node v26.10.0; repository tests 5,225 of 5,225 with no failure, skip or todo. `registered-mutants` ran 308 cases and killed 344 mutants (303 and 339 in round 1): each of the five new cases passed its control and killed its mutant by its own row, with `semantic_credit: none`. `adoption` reports `mappings_complete` with 308 case entries, and `dimensions` counts five `k14-candidate-ablation` cases. The artifact `packet-verify-7392e4a640c07c9a2989464cd2a979938c37ee25` records `revision` and `head` both equal to C in `run.txt`. Review of the cumulative candidate by a Codex GPT-6 session; no self-acceptance. K1.4-gate stays PLANNED. **2026-11-15, review 02:** CHANGES_REQUESTED. Independent review 02 of H `14a7ef485282ab2c16d08702be5d61cfeb9997e7`: CHANGES REQUIRED ([review 02](https://github.com/ArrokothI/arrokothi/blob/2a95a49a6e7ff46242a137f9d9ca6835e70ed946/docs/development/work/K1.4-candidate/review-02.md), Codex GPT-6, recorded at `2a95a49a6e7ff46242a137f9d9ca6835e70ed946` on `codex/k1.4-candidate-review-02`, read by commit). K14C-R01-02 and K14C-R01-03 closed; K14C-R01-01 remains unresolved through K14C-R02-01 (P2: emitted fallback strings can hide distinct timeout, generation and Execution identities). No gate/milestone acceptance or successor release. 006 stop-and-redesign applies. **2026-11-15, owner:** "Redesign with a design check (recommended)" ([owner's route decision](https://github.com/ArrokothI/arrokothi/blob/2a95a49a6e7ff46242a137f9d9ca6835e70ed946/docs/development/work/K1.4-candidate/review-02/owner-choice.md), recorded by the reviewer); [brief 03](https://github.com/ArrokothI/arrokothi/blob/2a95a49a6e7ff46242a137f9d9ca6835e70ed946/docs/development/work/K1.4-candidate/review-02/brief-03.md) governs. **2026-11-15, coding agent:** IN_PROGRESS, round 3, design only. [Design 03](work/K1.4-candidate/design-03.md) answers brief 03's five questions and waits for its design check and the owner's disposition. No candidate code changes, no C and no H in this round. Kernel, fixture and packet tools stay unchanged. **2026-11-15, design check 03:** APPROVED WITH REQUIRED CHANGES D03-CHK-01..05 of design 03 at `3745cb4bcf12eb36af797b582d5132dc5c0a6ea1` ([design check 03](https://github.com/ArrokothI/arrokothi/blob/62092a70fec6e82ef4dcec17ce27195debf6b5ca/docs/development/work/K1.4-candidate/design-check-03.md), Codex GPT-6, recorded at `62092a70fec6e82ef4dcec17ce27195debf6b5ca` on `codex/k1.4-candidate-design-check-03`, read by commit). **2026-11-15, owner:** [owner choice 04](work/K1.4-candidate/owner-choice-04.md) ("Accept OQ-1, OQ-2 and OQ-3 as recommended."); the search stays small and the seven mechanism mutants are registry cases. **2026-11-15, coding agent:** [design 03 addendum 01](work/K1.4-candidate/design-03-addendum-01.md) disposes D03-CHK-01..05; the round-3 build follows in this packet. **2026-11-16, coding agent:** WAITING_FOR_REVIEW, round 3. Every translated identity position of an Observation now comes from one name ledger per scope, whose map from Kernel ID to string is injective and never changes during a run; a name attaches only at the Kernel answer that names its ID, a reference resolves through the same ledger, and an answer that contradicts the inspection after it throws (K14C-R02-01; design 03 with addendum 01; owner choice 04). A search of 4,126 runs, judged by an oracle that does not read the ledger, found no uncovered case. Seven mechanism mutants are registry cases `k14-candidate.identity-m1` to `-m7`, mechanism witnesses with no semantic credit ([017](017-known-limitations.md) L-44). The verdicts stay 12 PASS and 3 REFUSED; ABL-1 to ABL-5 and the latest-grant witness are unchanged; Kernel source, the fixture and the packet tools are unchanged. Payload C is `41bd3aaa5cf83c51e93d41da567558d34f943410` over B `c1951226338de6ccd3e4e6289259549551268f61`, and [implementation report 03](work/K1.4-candidate/implementation-03.md) is H. Packet verify CI run [`43798331633`](https://github.com/ArrokothI/arrokothi/actions/runs/43798331633) at C: `checks_passed`, 19 of 19; repository tests 5,296 of 5,296 with no skip; the registry 315 cases and 351 kills, each of the twelve candidate cases killed with `semantic_credit: none`; adoption `mappings_complete` (1,199 entries, 315 cases); `run.txt` records revision = head = C (Node v26.10.0, Linux x86_64, 2026-11-16 03:28 to 05:47 UTC). Review of the cumulative candidate by a Codex GPT-6 session; no self-acceptance. K1.4-gate stays PLANNED. **2026-11-16, review 03:** CHANGES_REQUESTED. Independent review 03 of H `ddc53bd132fde4f71bc989ccec7f4d0e430a45dc`: CHANGES REQUIRED ([review 03](https://github.com/ArrokothI/arrokothi/blob/3e86a8c0f7a310c53810f2ced0533165b1844b54/docs/development/work/K1.4-candidate/review-03.md), Codex GPT-6, recorded at `3e86a8c0f7a310c53810f2ced0533165b1844b54` on `codex/k1.4-candidate-review-03`, read by commit). K14C-R02-01 is closed: one injective name ledger per scope closes the collision mechanism; the registry and gate closures of reviews 01 and 02 stay closed. K14C-R03-01 (P2): the identity oracle does not join a command, its Kernel calls and the inspection its Observation was built from, so it accepts another Execution's inspection, a wrong method and an extra mutation, also before a declared contradiction. K14C-R03-02 (P3): 017 L-39's opening label sentence is too broad. Third CHANGES REQUIRED: 006 stop-and-redesign. No gate/milestone acceptance or successor release. **2026-11-16, owner:** owner choice 05, “Redesign the oracle’s command/call/inspection checks, with a new design check (recommended)” ([owner's route decision](https://github.com/ArrokothI/arrokothi/blob/3e86a8c0f7a310c53810f2ced0533165b1844b54/docs/development/work/K1.4-candidate/review-03/owner-choice.md), recorded by the reviewer); [brief 04](https://github.com/ArrokothI/arrokothi/blob/3e86a8c0f7a310c53810f2ced0533165b1844b54/docs/development/work/K1.4-candidate/review-03/brief-04.md) governs. **2026-11-20, coding agent:** IN_PROGRESS, round 4, design only. [Design 04](work/K1.4-candidate/design-04.md) answers brief 04's five questions and waits for its design check. No candidate code changes, no C and no H in this round. Kernel, fixture and packet tools stay unchanged. **2026-11-20, design check 04:** NOT APPROVED of design 04 at `06e60dd81921946094a6f2323ec8831d61308320` ([design check 04](https://github.com/ArrokothI/arrokothi/blob/99d411e00049ae87b781a7c1e1008161409ec983/docs/development/work/K1.4-candidate/design-check-04.md), Codex GPT-6, recorded at `99d411e00049ae87b781a7c1e1008161409ec983` on `codex/k1.4-candidate-design-check-04`, read by commit). D04-CHK-01 (P2): a swallowed fail-visible answer passes, because the exits were not decided from the recorded answers. D04-CHK-02 (P2): the Driver's settlement reports reach the Kernel outside the recorded coordinator methods, so “every call” was not true; the grant evidence was misattributed. D04-CHK-03 (P2): the matrix's domains and counts were not a reproducible declaration, and some predicates had no isolated control. No candidate or Kernel defect was demonstrated. **2026-11-20, owner:** owner choice 06, “Judge settlement callbacks too (recommended)” ([record](work/K1.4-candidate/owner-choice-06.md)); owner choice 07, “Yes, set stop rule” ([record](work/K1.4-candidate/owner-choice-07.md)): if design check 05 is not APPROVED or APPROVED WITH REQUIRED CHANGES, the packet takes 006's refined-finishable-claim route instead of another redesign. **2026-11-20, coding agent:** IN_PROGRESS, round 5, design only. [Design 05](work/K1.4-candidate/design-05.md) disposes D04-CHK-01..03 and waits for its design check. No candidate code changes, no C and no H in this round. Kernel, fixture and packet tools stay unchanged. **2026-11-20, design check 05:** APPROVED WITH REQUIRED CHANGES of design 05 at `228732be831e664d3fddf9dd6df9da7ab3465f29` ([design check 05](https://github.com/ArrokothI/arrokothi/blob/44d9091f6db6d1f382841cd822befcd80e374f7b/docs/development/work/K1.4-candidate/design-check-05.md), Codex GPT-6, recorded at `44d9091f6db6d1f382841cd822befcd80e374f7b` on `codex/k1.4-candidate-design-check-05`, read by commit). D05-CHK-01 (P2): controls that isolate missing answer values and report arity. D05-CHK-02 (P2): the existing search's count types belong in the build's file scope. Neither needs a different mechanism, a narrower claim or a production change. **2026-11-21, owner:** owner choice 07's stop rule does not fire; the ordinary route applies, with no new owner choice. **2026-11-21, coding agent:** WAITING_FOR_REVIEW, round 4. [Design 05 addendum 01](work/K1.4-candidate/design-05-addendum-01.md) disposes D05-CHK-01..02. The identity laboratory records every coordinator call, every delivery to the Driver and every settlement report at entry, in nested order, through the coordinator class it hands the candidate. Its oracle judges each command against a fixed call table, each recorded answer at its slot, one bare `delivered()` per delivery, the exit, five copied fields and the identity strings, and stops at a run's first failing record (K14C-R03-01; designs 04 and 05; owner choice 06). A declared matrix of 75 cases and 2,708 mutations gave every declared code and count on its first run. The named controls behave as declared: review 03's four probes, the swallowed refusal, the live settlement and J-1 controls, and the addendum's eleven missing-value controls and arity control. [017](017-known-limitations.md) L-39 is reworded (K14C-R03-02). The verdicts stay 12 PASS and 3 REFUSED. The adapter and its ledger, the fake Driver, the ablations, the identity mutants and the 4,126-run search are unchanged, and so are Kernel source, the fixture and the packet tools. Payload C is `848b1957ae9e598bb256712c07a3cc22c39fbaf7` over B `c1951226338de6ccd3e4e6289259549551268f61`, and [implementation report 04](work/K1.4-candidate/implementation-04.md) is H. Packet verify CI run [`44876502133`](https://github.com/ArrokothI/arrokothi/actions/runs/44876502133) at C: `checks_passed`, 19 of 19; repository tests 5,322 of 5,322 with no skip; the registry 315 cases and 351 kills, each of the twelve candidate cases killed with `semantic_credit: none`; adoption `mappings_complete`; `run.txt` records revision = head = C (Node v26.10.0, Linux x86_64, 2026-11-21 06:38 to 08:01 UTC). Review of the cumulative candidate by a Codex GPT-6 session; no self-acceptance. K1.4-gate stays PLANNED. **2026-11-21, independent review 04:** [ACCEPT](work/K1.4-candidate/review-04.md) of exact H `a734d03a9eb352bd29988bff1a68d9d6ca9bb2d3`, over B `c1951226338de6ccd3e4e6289259549551268f61` and C `848b1957ae9e598bb256712c07a3cc22c39fbaf7` (independent Codex GPT-6 session; fresh clone; prior records read by commit, nothing merged). K14C-R03-01 and K14C-R03-02 closed; cumulative KC/R02/R03/R04 and nondeferred D01/D03/D04/D05 criteria pass. Independently inspected CI REVISION = C and 19/19 checks; local candidate/fixture 1,078/1,078, repository 5,322/5,322, typecheck, all twelve registry control/kill pairs, four original probes, swallowed refusal, additional splices and separate D05 predicate-removal controls pass. The 75-case/2,708-mutation declaration and 4,126-run search are preserved; matrix remains exactly 12 PASS / 3 REFUSED. No new actionable finding. Acceptance is bound to H, not the recording commit. Integration and owner discussion pending; K1.4-gate stays PLANNED and E1 requires its own release/capture; D01-CHK-04 and the three excluded schedules remain K2/E2. **2026-11-21, owner-delegated cleanup 01:** [cleanup 01](work/K1.4-candidate/cleanup-01.md) is complete and the branch is merge-ready. It fast-forwards review 04 unchanged; that recording commit `30c5c0860707cf50afdf6389185f919321d40954` is A, so no transcription is missing. It imports the design-check 01/03/04/05 and review 01–03 records byte for byte from their branches, without their 007 edits, retains review 04's CI artifact in the tree under the retention policy, finds no Layer-3 gap and refreshes 014; no payload is edited. K1.4-candidate stays ACCEPTED at H `a734d03a9eb352bd29988bff1a68d9d6ca9bb2d3`. Integration is pending the owner's manual merge, and the receipt follows it. `next_release: none`; K1.4-gate stays PLANNED, and E1 needs its own release. **2026-11-21:** integrated at `e0064da4820579b89faca44316053171ab4ab63c` (PR #71), whose tree equals the cleanup head `33f8cf18a36ea253797158d3fd8a161432eb51af`; [integration receipt 01](work/K1.4-candidate/integration-01.md). K1.4-candidate is accepted and integrated. Owner closure is not recorded; O-3 and the supported-entry fixture confirmation stay open. `next_release: none`; K1.4-gate stays PLANNED, with its K1.4-candidate-integration dependency now met; it still needs the benchmark owner's E1 release and its own owner release. |
| K1.4-gate | ACCEPTED | **Owner release 2026-12-01:** [release 01](work/K1.4-gate/release-01.md); [brief 01](work/K1.4-gate/brief-01.md) with the owner's answers (cite and rerun the benchmark's accepted E1, criteria KG-1 to KG-5; no Kernel code; no design note; GPT-6 implements, a fresh Claude reviews). **Independent review 01, 2026-12-01:** [review 01](work/K1.4-gate/review-01.md) (commit `2f0111fa44a154d51725836334a6189cdad363a7`) ACCEPTs H `a82b0afea8be963bee95aeb25e703d6ccd9982c8` over B `19f6927977390c70b45058f02798531ef1e83e86` and C `e5e4cefc8f53a4780e7a76504f270b4e71e1af07`; KG-1 to KG-5 PASS, one optional P3. Cleanup, integration and K1 milestone closure remain the owner's. [Implementation report 01](work/K1.4-gate/implementation-01.md) records the clean-C checks and review handoff. **Build decision, 2026-12-01:** the predeclared K1 matrix reproduces with `ZERO_VIOLATIONS_IN_K1_SCOPE`: 12 in-scope PASS, no FAIL or in-scope REFUSED, and 3 declared exclusions REFUSED. The evidence supports closing K1/E1 in that scope; independent acceptance and K1 milestone closure remain pending. Benchmark E1 is ACCEPTED by [review 09](https://github.com/ArrokothI/benchmark/blob/7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed/docs/development/work/E1/review-09.md) at H `9f8a81a67cdbea48307ae02fcf839abaad3c927d` and integrated at benchmark main `7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed` (PRs #2 and #3; [integration-18](https://github.com/ArrokothI/benchmark/blob/7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed/docs/development/work/E1/integration-18.md)). [Identity validation](work/K1.4-gate/validation-01/kg1-identities.log) binds the pins and ancestry; the [pinned-path diff](work/K1.4-gate/validation-01/kg2-pinned-paths.log) from `e0064da4` to B `19f6927977390c70b45058f02798531ef1e83e86` is empty; the [fresh-clone rerun](work/K1.4-gate/validation-01/kg3-validate-e1.log) reproduces the result. The 3 exclusions (`control-stale-timer-and-lost-wake`, `wait-structure-not-satisfiability`, `cited-decision-edges`) and D01-CHK-04 remain with K2.4's K2/E2 gate. The benchmark calls that part E1's K2 extension. Limits are [017](017-known-limitations.md) L-45. [Owner release 01](work/K1.4-gate/release-01.md) and [brief 01](work/K1.4-gate/brief-01.md) govern KG-1 to KG-5; no design note, Kernel change, `evidence.md` rewrite or successor release. **2026-12-01, owner-delegated cleanup 01:** [cleanup 01](work/K1.4-gate/cleanup-01.md) records the verified H..A review/status-only scope and fresh-clone checks at A `dcec7a010ab6cf060dea1a8828a06e834f1e469b`. Cleanup is complete; acceptance remains bound to H above. Optional P3 K1.4-gate-R01-01 is applied; reviewed evidence is preserved. Integration is pending owner merge; K1 milestone closure remains the owner's after integration. `next_release: none`. **2026-12-02, owner:** integrated at `7a685b1a6841c33b19606266886f696d7b866834` (PR #74), tree-identical to cleanup head; [integration and closure 01](work/K1.4-gate/integration-01.md). K1.4-gate and K1 are owner-closed. K2.1 release is recorded separately on `claude/k2.1-brief`, effective when its release record merges. |
| K2.1 | ACCEPTED | **Owner release 2026-12-01:** [release 01](work/K2.1/release-01.md); [brief 01](work/K2.1/brief-01.md) with the owner's answers (atomic Effect intents, K21-1 to K21-8; dispatch behind an admission hook with only a named test admission, so the public entry keeps refusing Effects until K2.2; operation family only; a fresh Claude implements; GPT-6 does the design check, review of record and cleanup). Takes effect after K1.4-gate's integration. **2026-12-02, coding agent:** IN_PROGRESS on `claude/k2.1` from base B `4c66af477f4380cd33101ecdc1fbc441ef04728c` (PR #76 merged the release), Claude Code desktop session (`claude-opus-5-5`), Node v26.10.0. [Design 01](work/K2.1/design-01.md); design check 01 (Codex GPT-6, `codex/k2.1-design-check-01` at `c095cb95`) NOT APPROVED; [owner choice 01](work/K2.1/owner-choice-01.md) ("Accept all", decisions 1–10); [design 02](work/K2.1/design-02.md); design check 02 (`codex/k2.1-design-check-02` at `7c56e990`) approved with no findings. **2026-12-03, coding agent:** WAITING_FOR_REVIEW. Payload C `6c7b252f5670b8b2a2286db4c556ac9721983cc0` over B; [implementation report 01](work/K2.1/implementation-01.md) is H. Packet verify CI run [`47052238833`](https://github.com/ArrokothI/arrokothi/actions/runs/47052238833) at C: `checks_passed`, 20/20 (repository tests 5,469/5,469). Limits [017](017-known-limitations.md) L-46 to L-49. No self-acceptance; review of record by Codex GPT-6. **2026-12-03, independent reviewer (Codex GPT-6):** ACCEPTED at candidate H `67f4be7dff21b0b20ec57baccdd3f042c5d75fe4`, payload C `6c7b252f5670b8b2a2286db4c556ac9721983cc0`; [review 01](work/K2.1/review-01.md), recorded in `2b0613b9552c1c8ff0012d84b989755f4416c45f`. K21-1–K21-8: 8/8 PASS. Fresh-C checks with Node 26.10.0: `npm test` 5,469/5,469, `npm run typecheck`, Effect tests 81/81; Packet verify run 47052238833 inspected and reused. No blocking finding; optional P3 K21-R01-01 (ablation assertion coverage) and K21-R01-02 (verification narrative count). Final cleanup, owner discussion and integration pending; `next_release: none`. **2026-12-03, owner-delegated cleanup 01:** [cleanup 01](work/K2.1/cleanup-01.md) records the verified H..A review/status-only delta, fast-forward to A `ac18c65910a22e2b1c611f07d22c101c48b10311`, fresh-A checks and reused Packet verify run 47052238833. Cleanup complete; acceptance remains at H above; integration pending owner merge. K21-R01-01 and K21-R01-02 remain open P3 follow-ups; payload unchanged. `next_release: none`. **2026-12-03, owner-reported merge, verified by delegate:** integrated at `fc845a3ded89561e525141a291bc586822520762` (PR #77), tree-identical to cleanup head `9bac916ec2191bf9cc3f23f3f77306963c61ab8c`; [integration receipt 01](work/K2.1/integration-01.md). Owner closure/discussion not recorded; both P3s remain open. `next_release: none`. |
| K2.2a | PLANNED | **Owner release 2026-12-03:** [release 01](work/K2.2/release-01.md); [brief 01](work/K2.2/brief-01.md) with the owner's answers (K2.2 split; operation contract, K22a-1 to K22a-5; the Kernel stays dependency-free, with the validator behind a port; the public entry refuses Effects until K2.3; a fresh Claude implements; GPT-6 does the design check, the review and the cleanup). |
| K2.2b | PLANNED | Split from K2.2 by the owner, 2026-12-03 ([brief 01](work/K2.2/brief-01.md) decision 1). Depends on K2.2a. Not released. |
| K2.3 | PLANNED | — |
| K2.4 | PLANNED | — |
| R1.1 | PLANNED | — |
| R1.2 | PLANNED | — |
| K3.1 | PLANNED | — |
| K3.2 | PLANNED | — |
| K3.3 | PLANNED | — |
| K3.4 | PLANNED | — |
| K4.1 | PLANNED | — |
| K4.2 | PLANNED | — |
| K4.3 | PLANNED | — |
| K4.4 | PLANNED | — |
| K4.5 | PLANNED | — |
| R2.1 | PLANNED | — |
| R2.2 | PLANNED | — |
| R2.3 | PLANNED | — |
| K5.1 | PLANNED | — |
| K5.2 | PLANNED | — |
| R1.3 | PLANNED | — |
| K5.3 | PLANNED | — |
| K5.4 | PLANNED | — |
| D1.1 | PLANNED | — |
| D1.2 | PLANNED | — |
| S1.1 | PLANNED | — |
| S1.2 | PLANNED | — |
| S1.3 | PLANNED | — |

## Old → new mapping and milestone closure

| Existing milestone | New packets | Milestone closes only after |
|---|---|---|
| K0 | K0.1–K0.2 | K0.2 ACCEPTED, including E0 |
| K1 | K1.0–K1.4, K1.4-candidate, K1.4-gate | **Owner-closed 2026-12-02**, after K1.4-gate integration at `7a685b1a6841c33b19606266886f696d7b866834`; [receipt and owner decision](work/K1.4-gate/integration-01.md). Accepted K1 matrix: 12 PASS, zero invariant violations, 3 excluded REFUSED. The exclusions and D01-CHK-04 remain K2.4’s K2/E2 obligations; the benchmark calls that part E1’s K2 extension. |
| K2 | K2.1, K2.2a, K2.2b, K2.3, K2.4 | K2.4 ACCEPTED, full E2, including the 3 dependency-alternative K0 schedules moved from K1 |
| R1 | R1.1–R1.2 initial; R1.3 supported profile | R1.2 unlocks K3; R1.3 is separately required for shipped Driver claims |
| K3 | K3.1–K3.4 | K3.4 ACCEPTED, full E4 core and owner substrate decision |
| K4 | K4.1–K4.5 | K4.5 ACCEPTED, full E4 composition |
| R2 | R2.1–R2.3 | R2.3 if selected stock surfaces ship |
| K5 | K5.1–K5.4 | K5.4 ACCEPTED, E4 operations and E5 positive value decision |
| D1 | D1.1–D1.2 | D1.2 only for an isolation claim |
| S1 | S1.1–S1.3 | S1.3 ACCEPTED, E6 on final candidate and all shipped claims |

R2 and D1 start PLANNED with conditional entry; absence of demand does not pretend completion.
The owner may DEFER them with a corresponding unsupported feature declaration. If E5 selects an
action-only product or stopping broad Kernel work, explicitly supersede affected release packets
with a new contract. Neither “narrow” nor “stop” is permission to mark the old durable Kernel gate PASS.

After every accepted packet the owner discussion/release gate in 006 applies, even within the same
parent milestone. No packet in this plan implements the speculative supervisor/lifecycle extensions
in future-plan Q3/Q9. Existing required-child and checkpoint-lifetime contracts remain binding.
