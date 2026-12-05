# Design B-01 — K2.2b (authority and admission)

Written 2026-12-05 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.2b`, from
base B `b251dfeac82863c7dba640b1aa0d8fa955755630` (main after [release 02](release-02.md) merged, PR #82).
No code exists. It answers [brief 01](brief-01.md)'s criteria K22b-1 to K22b-6 and the nine questions of
the owner's launch prompt, under release 02 and 007's K2.2b row. It builds on K2.1
([design 02](../K2.1/design-02.md)) and K2.2a ([design A-03](design-a-03.md) with
[addendum 01](design-a-03-addendum-01.md)) as integrated on main.

**In one paragraph.** The Kernel gains three kinds of accepted fact and one fence: policy rules per
authority scope, consent decisions per Effect, withdrawals per Effect, and a dispatch epoch.
`attemptEffect` keeps K2.1's shape: answers in a fixed order, one foreign contract check, then one commit
with no foreign code in it. That commit evaluates the scope's rules and the Effect's consent as they
stand at that moment. It writes the attempt row, the decision it rests on and an admission receipt in
one apply, and only then calls the adapter. `declareTestAdmission` and its hook are removed. No port is
added: the rule language is a small data language that the Kernel evaluates itself, so the Kernel
package stays dependency-free and policy reads only local accepted facts.

## 1. Mechanism

### 1.1 New accepted facts

| Fact | Held in | Changed by | Ordered by | Receipt |
|---|---|---|---|---|
| Policy rule | a ledger per authority scope: `{ version, rules }` | host `addPolicyRule`, `removePolicyRule` | the scope's policy version, +1 per accepted change | none |
| Consent decision | the Execution record, one per (Effect ID, contract) | caller `decideConsent`, with the approve power | the Execution's acceptance position | none |
| Withdrawal | the Execution record, one per Effect | caller `withdrawEffect`, with the cancel power | the Execution's acceptance position | none |
| Dispatch epoch | the coordinator | host `claimDispatch` | an integer, +1 per claim | none |
| Admission (the attempt row) | the Execution record | the `attemptEffect` commit | the Execution's acceptance position | `effect_admission` |

Each change is a plan applied by the state owner, like every other accepted change since
COORD-REFACTOR-01. New plan kinds: `policy_change` (basis: the scope's version), `consent_decision`
and `action_withdrawal` (basis: the Execution's version), `dispatch_claim` (basis: the epoch).
`action_attempt` gains the admission fields of §1.7.

Only admission is one of [identity's six receipt boundaries](../../../../mental-model/concepts/identity.md#acceptance-boundary-and-receipt).
A consent decision and a withdrawal take an acceptance position, because admission must be ordered
against them, but mint no receipt. K1.3's cancellation set that precedent. The policy version counts
per scope, so one scope's records never reveal how many changes happened in another (the rule of
K11-R12-ID-01).

### 1.2 `attemptEffect(owner, key)`, in order

1. The key is observed once, own fields only. An own accessor runs here: this is foreign point **K**.
2. `stale_dispatcher`: `owner` is not the current dispatch owner (§1.6).
3. K2.1 and K2.2a's answers, unchanged in order: `unknown_effect`, `execution_ended`, `not_committed`,
   `already_attempted` (it now carries the original attempt ID and receipt), `refused` (from the
   validation record). Then the new `withdrawn`, then `admission_in_progress`.
4. Contract check 1, under K2.1's per-Effect in-flight guard: foreign point **C**. An unusable answer is
   `contract_unavailable` and records nothing. A refusal verdict is K2.2a's recorded refusal.
5. **The commit, with no foreign code in it.** Steps 2 and 3 are repeated (K1.2-DEC-19). The policy
   decision is computed from the scope's ledger as it now stands (§1.3). Consent is looked up by
   (Effect ID, check 1's contract) (§1.4). When the request is not permitted, the answer is one of
   `denied { policy: "deny" | "no_allow" | "attenuation", rules }`, `consent_required { contract }` or
   `consent_denied { position }`, and nothing is recorded. When it is permitted, one `action_attempt`
   plan is formed and applied.
6. The adapter's `invoke` runs with the exact request: foreign point **I**.

K2.2a's contract check 2 is dropped (Q4). It existed because the test hook ran foreign code between
the two checks. Without the hook, nothing runs between check 1's answer and the commit, so a second
check could only repeat the first. `withheld`, the hook's answer, disappears.

### 1.3 Rules and the decision (K22b-2)

A rule is data, validated and frozen by the Kernel when it is added:

```ts
interface PolicyRule {
  readonly ruleId: string;                 // identity text, unique within its scope
  readonly contract: string;               // must be this binding's "arrokothi.policy/k2.2b/1"
  readonly scope: string;                  // an authority scope; applies to Executions created in it
  readonly kind: "allow" | "deny" | "attenuate";
  readonly operation: string;              // exact operation identity
  readonly accounts?: readonly string[];   // allow and deny: narrows what the rule matches;
                                           // attenuate: the accounts a request must use
  readonly revisions?: readonly string[];  // attenuate only: the revisions a request must name
  readonly consent?: "required";           // attenuate only
}
```

Lists are non-empty, distinct identity text. An attenuation carries at least one constraint. Any other
member, value or form is refused with a code. Adding an identical rule again changes nothing and leaves
the version unchanged. Other content under the same ID is `rule_conflict`. Removing an unknown ID is
`unknown_rule`.

**The decision.** For a request `r = { operation, operationRevision, account }` and the set `S` of the
scope's current rules:

```text
D = deny rules in S for r.operation whose accounts are absent or contain r.account
if D ≠ ∅                     → denied("deny", sorted ids of D)
A = allow rules in S for r.operation whose accounts are absent or contain r.account
if A = ∅                     → denied("no_allow", [])
T = attenuate rules in S for r.operation
U = rules in T whose accounts exclude r.account, or whose revisions exclude r.operationRevision
if U ≠ ∅                     → denied("attenuation", sorted ids of U)
otherwise permitted(sorted ids of A, sorted ids of T, consentRequired = some rule in T requires consent)
```

A request with no account is in no list. Each step quantifies over a set, so the answer depends only on
which rules are in force and never on the order they arrived. The cited IDs are sorted by UTF-16 code
units, so the recorded evidence does not depend on order either. The precedence (deny, then no allow,
then attenuation, then consent) is a fixed order of checks, not an order of rules.

This meets the four parts of K22b-2 directly:
- **Additive allows combine under one policy contract.** The binding supports exactly one contract,
  `arrokothi.policy/k2.2b/1`. A rule naming another is refused when added (`unknown_policy_contract`), so
  allows from two contracts never meet (Q3).
- **Attenuations intersect.** Every attenuation must hold.
- **An explicit deny survives any union.** A deny is checked before any allow.
- **Load order never decides.** The decision is a function of the set.

### 1.4 Consent (K22b-3)

An attenuation with `consent: "required"` makes exact consent a condition of admission.
`decideConsent(approver, { executionId, effectId, contract, decision: "approve" | "deny" })` records one
decision for that Effect under that contract. The approver needs visibility of the Execution and the
approve power: an internal `Approver` type extends `AuthenticatedCaller` with `approveScopes`, so the
public `AuthenticatedCaller` is unchanged (Q6). The order of answers: the unknown-destination refusal,
identical to a missing Execution's (K2.1's confidentiality rule); `unknown_effect`; `not_authorized`;
a duplicate (below); then `execution_ended`, `not_committed`, `refused`, `withdrawn` and
`already_attempted`, each of which records nothing. Otherwise the decision is applied with the next
acceptance position.

**What consent binds.** The decision is keyed by Effect ID and contract, and its record copies the
operation, revision, account, resource version and the canonical input it was given for.
- Arguments, operation revision, account and resource version are fixed by the Effect ID. An intent is
  immutable, and K2.1's replay rule turns changed content under an accepted Activation into a conflict.
  So a request that differs in any of them is a different Effect, and it needs its own decision.
- The contract is the one coordinate that can differ for the same Effect, if the port answers
  differently. So the decision is keyed by it as well. An approval of contract X does not admit a check
  that answers Y; the answer is `consent_required { contract: Y }`.
- Two Effects with equal payloads are two actions and need two decisions: one yes covers one logical
  action.

**A duplicate approval returns the original decision.** The first accepted decision for an
(Effect, contract) pair is final. Any later decision for that pair, approve or deny, returns the
original record (the same frozen object) and consumes no position. A person who changes their mind
uses withdrawal (Q5).

**Concurrent approval and withdrawal have one ordered result.** In-process, "concurrent" means one call
made inside another's foreign point. Both are Kernel decisions with acceptance positions, so the one
applied first wins:
- approve then withdraw: the Effect is withdrawn and never admitted. Both records remain, in that order.
- withdraw then approve: the approval answers `withdrawn` and records nothing.
- An approval made inside contract check 1 is accepted before the commit, so the commit admits the
  request. A withdrawal made there is accepted before the commit too, so the commit answers `withdrawn`.

### 1.5 Withdrawal, revocation and correction (K22b-4)

**Withdrawal.** `withdrawEffect(caller, { executionId, effectId })` needs visibility and the cancel
power. It reuses `cancelScopes`: withdrawing one action is strictly weaker than cancelling the
Execution, which already stops every future admission. Before admission, the withdrawal is recorded
with the next acceptance position, and every later attempt answers `withdrawn`. A repeat returns the
original record. After admission it records nothing and answers
`{ withdrawn: false, reason: "may_have_acted", attemptId, receipt }`. The attempt row and its receipt
are unchanged. Nothing is called retracted.

**Revocation** is `removePolicyRule` of an allow, or `addPolicyRule` of a deny or an attenuation.
Applied before the commit, including from inside check 1, it is in the set the commit reads, so the
request is denied. Applied after the commit, it changes no attempt. The admission record keeps the
policy version and rules it was decided under, so a later reader can see that the revocation came
afterwards ([authority](../../../../mental-model/mechanisms/authority.md#order-revocation-against-admission):
an admitted request may still run).

**A correction message retracts nothing.** "Wait, not that recipient" is ordinary input through
`submitInput`. It is accepted as an Event and no rule reads it, so a pending Effect stays pending and
an admitted one stays admitted. No Outcome field withdraws an Effect: K2.1's Effect shape has none, and
this design adds none. To promise retraction, the application calls `withdrawEffect` before admission.

### 1.6 Dispatch ownership and epoch (K22b-5)

**Ownership.** The right to record admissions in one coordinator is held by one dispatch owner at a
time. `claimDispatch()` is a host entry with no caller, like `pendingTimers`. It advances the epoch by
one and returns a fresh frozen `DispatchOwner` capability, which is compared by object identity.
Every earlier capability is superseded from that moment. Before the first claim, no owner is current.

**What supersedes an epoch.** Only `claimDispatch`. Time, an adapter report, a refusal or any answer
of `attemptEffect` never does, just as only an accepted takeover moves a
[writer epoch](../../../../mental-model/concepts/identity.md#writer-epoch). Durable and cross-process
ownership is K3's.

**No executor call under a superseded epoch.** The adapter's `invoke` has exactly one call site: right
after the `action_attempt` apply in `#recordAttempt`. Three things stand in front of it:
- `attemptEffect` checks the owner after the key read (step 2), before any port call;
- the commit checks it again (step 5), after the last foreign call;
- the plan names `dispatchEpoch`, and the apply arm throws `STALE_PLAN` unless that equals the current
  epoch, so a plan formed under a stale epoch writes nothing and the call site is never reached.

Between the commit's check and `invoke`, no foreign code runs. So an owner superseded at any foreign
point before the commit gets `stale_dispatcher`, records nothing and makes no adapter call. An owner
superseded during `invoke` is too late to matter: its attempt is already recorded, under the old
epoch, with its receipt. The old capability is refused from then on.

**`OPEN(unassigned)`, the dispatcher concept: recommended answer (Q1, option A).** It is not its own
concept. *Action-dispatch ownership* is defined in the
[Admission](../../../../mental-model/concepts/actions.md#admission-and-physical-action-attempt) entry: one
owner per dispatch domain; an epoch that only an explicit takeover advances; and an admission under a
superseded epoch records nothing and sends nothing. Whoever runs the dispatch loop is a deployment
role, not a Kernel term. Kernel correctness depends on the fence, not on the identity of whoever holds
it. The `OPEN(unassigned)` marker is then deleted. One `OPEN(implementation)` marker takes its place for
the domain and representation of ownership, with this binding's choice recorded in 002: one domain per
coordinator, an integer epoch and a capability object. Option B keeps the marker and records this as
002's working answer, as K2.1 did. Option C defines an "action dispatcher" concept. I do not recommend C:
it would name a role with no Kernel obligation of its own.

### 1.7 The admission record and receipt (K22b-1)

One `action_attempt` apply appends one fully built row:

```ts
{ attemptId, effectId, ordinal: 1,
  contract,                                  // check 1's answer
  dispatchEpoch,                             // the epoch the commit checked
  policy: { scope, version, allows, attenuations },   // version and sorted rule IDs read at the commit
  consent: { position } | null,              // the approval the commit used, when one was required
  receipt,                                   // { boundary: "effect_admission", token: "adm:<executionId>:<position>", position }
  handoff: "pending", failure: null, evidence: "none" }
```

- **Atomic.** It is one append of one row, after the commit's checks. The arm re-asserts every one of
  them: the Execution is not terminal; the intent is committed; there is no attempt, refusal or
  withdrawal; the epoch is current; the scope version equals `policy.version`; and, when the row cites
  consent, that record exists, is an approval and matches the Effect and contract. A failed assertion throws and writes
  nothing. That is how "a versioned decision checked at commit" is built here.
- **Receipt and acceptance position.** The receipt takes the Execution's next acceptance position, which
  orders the admission against the Outcome that created the intent, any consent decision or withdrawal,
  and later exchanges. Its type is an internal `AdmissionReceipt`, minted beside `mintReceipt` with the
  same token rule. The public `ReceiptBoundary` union is unchanged until Effects go public in K2.3.
- **Duplicates.** `attemptEffect` on an admitted Effect answers `already_attempted` with the original
  attempt ID and the same receipt object. It consumes no position.
- **Not recorded.** A policy denial and `consent_required` record nothing. Both can change later, so
  neither is permanent. `consent_denied` is recorded by the consent decision, not by admission.
  K2.2a's validation refusal stays as it is, with no receipt (017 L-49, narrowed).

**`declareTestAdmission` is removed, not confined** (brief question 1). `declareTestAdmission`,
`TestAdmission`, `AdmissionView`, the brand (`brandTestAdmission`, `isDeclaredTestAdmission`) and the
row field `admittedBy` leave the Kernel source. The factory's configuration loses `admission`, and
passing one is a `RangeError`, so a stale test cannot silently run without its hook. Tests that admitted
everything add an allow rule. Tests that withheld add none. Tests that re-entered through the hook
re-enter through the contract port, which runs foreign code at the same place. The module
`test-admission.ts` becomes `effect-mode.ts` (Q6). The factory keeps its name,
`createTestEffectCoordinator`, because constructing Effect mode stays test-only until K2.3.

### 1.8 Placement (brief question 6)

| In the Kernel package (dependency-free) | Behind a port or outside |
|---|---|
| The rule ledger, rule validation, the decision function, consent and withdrawal records, the dispatch epoch, the admission commit and receipt | The operation-contract port (K2.2a, unchanged); the action adapter (K2.1, unchanged) |

A new internal module, `packages/kernel/src/admission.ts`, holds the rule type, its validation and the
decision function. It imports only Kernel modules. **No policy port exists**, so a remote policy source
has nowhere to plug in: it is refused by construction. A host that mirrors a remote source into the
ledger makes no freshness claim, and the Kernel's decision is exactly as fresh as the ledger's last
accepted change. A new 017 entry declares this (§5). No transaction is ever held across a remote call,
because none is made.

Policy, consent and withdrawal never call foreign code. Rules and records are Kernel-built frozen
copies, so the commit reads nothing a caller owns. The closed-world checks of the commit paths
(DEC-8/9, `zone-analysis.ts`) extend to `admission.ts`.

### 1.9 Facade, Effect shape and public surface

The internal facade gains `claimDispatch()`, `addPolicyRule(rule)`, `removePolicyRule(scope, ruleId)`,
`decideConsent(approver, request)` and `withdrawEffect(caller, request)`. `attemptEffect` takes the
owner. `pendingEffects` also leaves out withdrawn Effects. `inspectEffects` shows the admission fields of
attempts (§1.7) except `dispatchEpoch`, a coordinator-wide count that only the host's answer carries, and
it lists consent decisions and withdrawals.

**Account and resource version (Q2).** An operation-family Effect gains two optional identity-text
members, `account` and `resourceVersion`. They are captured with the proposal, join the Outcome's
content identity injectively (absent differs from any text), and are stored on the intent. They also
appear in its view, the consent record and the `ActionRequest` the adapter receives, so the adapter is
told the exact account. Policy constrains `account`. Consent binds both. The operation schema still
validates `input` only.

**Public surface.** `index.ts`, the package `exports`, `ExecutionCoordinator`'s members,
`AuthenticatedCaller`, `Receipt` and `ReceiptBoundary` are unchanged. The public `OutcomeEnvelope`
types `effects` as `readonly unknown[]`, so the two new Effect members do not reach the declaration
surface either. `effects-surface.test.ts` keeps checks 1 to 4 as pinned from K2.1's base, check 3
against `surface-b.json`. Its check 5, the import graph, moves to `effect-mode.ts`. The public entry and
the SDK keep refusing Effects (brief decision 4).

## 2. Why each criterion closes

| ID | Mechanism and argument | Deterministic closure |
|---|---|---|
| K22b-1 | §1.7: the commit is the last step before `invoke`, has no foreign code, and writes decision, epoch, receipt and row in one append that its arm re-asserts. `invoke` has one call site, after that apply. | AD rows (§4). The fault sweep gains an admission scenario: a fault before the apply leaves no row and consumes no position; after it, the whole row exists (within L-28). The surface test shows the hook is gone and the factory refuses `admission`. |
| K22b-2 | §1.3: the decision quantifies over a set, cites sorted IDs and refuses foreign contracts. | PG-PERM: every one of the 720 orders of six rules gives each of seven requests one identical answer and record (§4). |
| K22b-3 | §1.4: keyed by (Effect ID, contract); the intent fixes the other coordinates; first decision final; positions order approval against withdrawal. | CS rows: one per changed coordinate, equal payload, contract change, duplicate, contrary duplicate, each order of approval and withdrawal, and the reentrant cases. |
| K22b-4 | §1.5: the decision and the withdrawal check run at the commit, so anything accepted before it is seen and anything after it changes no row. Input is read by no rule. | RV rows: four controls times five points, one schedule per order (§3). |
| K22b-5 | §1.6: the owner is checked at entry and at the commit, and the arm asserts the epoch; `invoke` is unreachable from a refused plan. | DE rows: a claim at each point, the stale owner reused, no claim at all, and the new owner on an admitted Effect. |
| K22b-6 | §5's list, checked against the code at C. | Bounded text review: the pages and entries in §5, and a grep for `OPEN(` in the touched pages. |

## 3. Races (brief question 7)

The coordinator is synchronous and single-threaded. Relative to one `attemptEffect`, another decision can
be accepted at five points only: **B** before the call, **K** inside the key read, **C** inside contract
check 1, **I** inside the adapter's `invoke`, and **A** after the call returns. Between C's return and
the apply, no foreign code runs (§1.8). So for one competing control, these five points are every
possible interleaving, and the RV, DE and CS rows enumerate them.

| Control | B, K | C | I, A |
|---|---|---|---|
| REVOKE: remove the only matching allow | `denied no_allow`, 0 calls | same, decided at the commit | attempt and receipt unchanged; no second call |
| DENY: add a matching deny | `denied deny` | same | unchanged |
| NARROW: add a failing attenuation | `denied attenuation` | same | unchanged |
| WITHDRAW | `withdrawn` at entry; record kept | `withdrawn` at the commit | withdraw answers `may_have_acted`, records nothing |
| CORRECT: ordinary input | admitted; the Event is queued | admitted | unchanged |
| APPROVE (consent required) | admitted | admitted at the commit | I: not reachable, no attempt without it; A: the next call admits (CS-APPROVE) |
| CONSENT-DENY | `consent_denied` | same | I: not reachable; A: the next call answers `consent_denied` (CS-DENY) |
| CLAIM: supersede dispatch | `stale_dispatcher` at entry, 0 calls | `stale_dispatcher` at the commit, 0 calls | attempt stands under the old epoch; the old owner is refused after |
| CANCEL (existing) | `execution_ended` | same | unchanged; intents survive |

Each cell is one maintained test with its own ID (for example RV-REVOKE-C or DE-CLAIM-K). A
non-admitted cell asserts zero adapter calls and no new row, position or version. An admitted cell
asserts one call and one row.

**Is the coverage thin?** For single controls in this binding, no. The five points are complete, by the
argument above, and each cell is a deterministic test. Thinner coverage remains in three places:
- **Two controls inside one foreign point.** These are covered only by a declared bounded set: every
  ordered pair from {REVOKE, REGRANT, WITHDRAW, APPROVE, CLAIM} at point C, 25 schedules (RV-PAIR).
  Their expected answer is the single-control answer for the state the pair leaves.
- **The claim that nothing foreign runs between C and the apply.** It rests on the existing
  closed-world zone checks extended to `admission.ts`, a bounded syntactic guard like L-11.
- **Cross-process and durable dispatch** are not covered at all. They are K3's.

My recommendation to the owner is no Prompt E. If one runs, its best target is the second item: a way to
run caller code between check 1 and the apply.

## 4. Case set, guard and cost (brief question 8)

**Cases.** One committed manifest, `packages/kernel/tests/admission-cases.json`, maps each stable ID to
its expected observation string, derived from §§1–3 before code. The families:
- **AD-1 to AD-7** (K22b-1): the admitted row's fields; the fault-sweep scenario; the duplicate's
  identical receipt; position order against the Outcome before and the exchange after; the cited consent
  position; the surface checks; nothing recorded for each non-admitted answer.
- **PG** (K22b-2): PG-PERM.q1 to q7, plus PG-CONTRACT, PG-REPEAT, PG-CONFLICT, PG-REMOVE,
  PG-REMOVE-UNKNOWN, PG-SCOPE (scope B's change moves neither scope A's version nor its answers), and
  PG-SHAPE.* (one row per malformed form in §1.3).
- **CS** (K22b-3): CS-REQUIRED, CS-APPROVE, CS-EQUAL, CS-ARGS, CS-REV, CS-ACCOUNT, CS-RESVER,
  CS-CONTRACT, CS-DUP, CS-DUP-CONTRARY, CS-DENY, CS-ORDER-AW, CS-ORDER-WA, CS-APPROVE-{B,K,C},
  CS-CDENY-C, CS-POWER, CS-HIDDEN (added to K2.1's confidentiality matrix), CS-ENDED, CS-REFUSED,
  CS-ADMITTED.
- **RV and DE** (K22b-4, K22b-5): §3's cells and RV-PAIR, plus DE-STALE-REUSE, DE-NONE and DE-NEW-OWNER.
- **ABL-B1 to ABL-B8**: mechanism ablations, each a maintained test that must turn a named row red:
  1. no owner check at the commit (DE-CLAIM-C);
  2. the policy decided before check 1 (RV-REVOKE-C);
  3. the last matching rule wins (PG-PERM);
  4. cited IDs in insertion order (PG-PERM's record equality);
  5. consent keyed by Effect alone (CS-CONTRACT);
  6. a duplicate approval overwrites (CS-DUP-CONTRARY);
  7. a late withdrawal marks the attempt retracted (RV-WITHDRAW-A);
  8. one coordinator-wide policy version (PG-SCOPE).

**The permutation rows.** The rules are:
- A1, allow `publish_report` for account `a`;
- A2, allow it for `b` and `c`;
- T1, attenuate to accounts `a`, `b`, `c` and `d`;
- T2, attenuate to accounts `a` and `b`, revision `2`;
- D1, deny for `b`;
- X1, allow it for any account under a foreign contract.

The requests and their expected answers:

| Request | Expected answer |
|---|---|
| q1: account `a`, revision 2 | admitted: allows A1; attenuations T1, T2 |
| q2: `b` | `denied deny [D1]` |
| q3: `c` | `denied attenuation [T2]` |
| q4: `d` | `denied no_allow`. X1 would have allowed it, had foreign contracts combined. |
| q5: `a`, revision 3 | `denied attenuation [T2]` |
| q6: no account | `denied no_allow` |
| q7: another operation | `denied no_allow` |

Each order runs on a fresh coordinator. X1 is refused wherever it falls, and the scope version ends at
5 in every order.

**The guard checks the set that ran, not array lengths.** As in K2.2a, each runner records
`(id, observation)` pairs. Its last test compares them with the manifest rows of its prefix:
- every manifest row ran exactly once, with its committed observation;
- no row ran that the manifest lacks.

For PG-PERM, the runner records each executed order as a string and checks that it is a permutation of
the six rule IDs. The observation then states the number of *distinct* valid orders. There are exactly
6! = 720 permutations of six distinct items, so 720 distinct valid orders is the whole set, whatever the
generator did. A wrong generator shows as a count below 720, not as a passing loop.

**Work bound.** One `attemptEffect`, excluding the port (L-51) and the adapter, costs:
- O(N) to find the intent among the Execution's N intents (K2.1's lookup);
- O(R·(a+v)·L) for the decision over the scope's R rules with lists of at most a and v entries,
  comparing identity text of length at most L;
- O(R log R · L) to sort the cited IDs;
- O(C) to find the consent among the Execution's C consent records;
- one append.

All of these sizes are set by the trusted host or by accepted Outcomes. No fuel or admission limit is
needed, because no input to the decision comes from an untrusted source. 017 records the bound (§5).

## 5. Claims (brief question 9)

**Layer 3** (no build status on spec pages):
- `concepts/actions.md`, Admission: under Q1 option A, the dispatch-ownership rule from §1.6 replaces the
  `OPEN(unassigned)` marker and the sentence "Who performs the send … is not decided on this page". One
  `OPEN(implementation)` marker takes the marker's place.
- `mechanisms/authority.md`, Exact action consent: if Q5 is accepted, one sentence saying that a later
  contrary decision is also answered with the original, and that changing one's mind is withdrawal. In
  the ordering section, "action-dispatch ownership" links to its definition. Nothing else changes; the
  page already states the target this design implements.
- `mechanisms/actions.md` and `mechanisms/external-protocols.md`: inspected; no change expected. The
  first already lists what an attempt records, and the second is K2.2a's.
- `rewrite-index.md`: the action-dispatcher entry leaves "unassigned" (option A). The entry for
  "concrete policy/consent representation, grant language, remote policy backend, actual remote
  freshness" points to this binding's choice in 002 and to the new 017 entry.

**002**:
- "Effect intent API": the module rename, the configuration without `admission`, the answer order of
  §1.2 and the new attempt fields. The dispatcher bullet is replaced.
- A new section, "Admission (K2.2b)", covering:
  - the rule language and the decision;
  - consent and withdrawal;
  - dispatch ownership;
  - the record and the receipt;
  - the facade entries and which of them are host-only;
  - the work bound.
- "Operation contract (K2.2a)": its admission paragraph says one contract check.

**017**:
- **L-46** is rewritten. No test admission exists. The factory is still internal and reachable only by
  path import.
- **L-49** narrows to what K2.3 owns: `evidence: "none"`, one attempt, no retry. Attempt rows are
  admission records with receipts.
- **L-48** adds that a withdrawal or a consent denial is not yet a known disposition.
- Six new entries for the owner to approve at the design check:
  1. no remote policy source and no freshness claim (§1.8);
  2. dispatch ownership is in-process only: one coordinator, an in-memory epoch, no durable or
     cross-process fence (K3);
  3. rules apply per authority scope, and `authorityContext` is retained but not read by admission. So
     no per-Execution ceiling, no delegation (K4), and no constraint on argument values beyond the
     operation schema;
  4. consent has one approver, no expiry, and its first decision is final;
  5. policy administration and `claimDispatch` are host entries with no caller, like L-25;
  6. the work bound of §4. Effects that are denied by policy or awaiting consent stay pending, and the
     host paces any retry. The Kernel never redispatches on its own (the
     [SPARK-18113 shape](../../research/2026-11-14-apache-spark-lessons.md#1-commit-arbitration-nine-years-on-one-small-component)
     stays the host's).

## 6. What this packet does not establish

This packet establishes none of the following:
- settlement, evidence, certainty or retry (K2.3);
- durable or cross-process dispatch ownership (K3);
- remote policy or its freshness;
- delegation to children (K4);
- multiple approvers or consent expiry;
- public Effects.

Four more limits:
- That an adapter acts as `request.account`. That is adapter fidelity, which benchmark attribution
  keeps apart from Kernel correctness.
- That a human saw what they approved. The application owns the UI, and the Kernel binds only the
  decision it is sent.
- Any guarantee against a hostile caller in the same process (L-02).
- That policy prevents ambient native action. Mediation is a path, not containment.

## 7. Accepted designs relied on

- **K2.1's dispatch** (host-pumped, synchronous, one attempt per Effect, recorded before `invoke`, one
  call site, the in-flight guard): fit, and kept.
- **K2.1's test hook**: unfit as production admission by construction. It is removed (§1.7).
- **K2.2a's two contract checks** (design A-01 §1.3): the second check existed for the hook. Dropping it
  changes accepted behaviour, so it is put to the owner (Q4). The build ports the K2.2a rows that count
  hooks: 11 manifest observations and the fault-oracle classes that name "the admission".
- **The Execution's acceptance index**: admission now takes positions in it. K2.1 tests that pin a
  position after an attempt are ported, and the report lists them.
- **The plan/apply owner and its guards** (COORD-REFACTOR-01, the K1.3 successor check): fit. The new
  plan kinds change no governed lifecycle field, so they need no successor and join the owner's
  guards as K2.1's attempt plan did.

## 8. Corpus

These keep passing:
- every K1, K2.1 and K2.2a test, sweep and mutant set, with the ports listed in §7;
- K2.1's refusal-confidentiality matrix and report isolation;
- SPARK-39195: a failure reported after an external commit gives no retry permission. It is unchanged,
  since there is still one attempt per Effect;
- the MCP translator's refusals;
- `tests/conformance/k0` and `k0-candidate`, byte-unchanged.

New items:
- the manifest of §4 and the eight ablations;
- one fault-sweep scenario for each new plan kind, inside L-28's windows.

The Packet verify spec `verification-b.json` runs the Kernel suites. Because the K2.2a manifest changes,
it also runs K2.2a's `k22a-contract-tests` check (L-52).

## 9. Questions for the owner

1. **`OPEN(unassigned)`.** Option A (recommended): no separate concept. Dispatch ownership is defined in
   Admission, the marker is deleted, and an `OPEN(implementation)` marker covers its domain and
   representation. Option B: leave the marker open, with 002's working answer. Option C: define an
   "action dispatcher" concept.
2. **Account and resource version** as optional Effect members (recommended). The alternative leaves
   them inside `input`: smaller, but then policy cannot constrain the account, and the adapter is not
   told one.
3. **One policy contract per binding** (recommended), as the reading of "allows combine only under one
   policy contract". The alternative supports several contracts and intersects across them: more
   mechanism, and no K2 consumer.
4. **Drop K2.2a's second contract check** (recommended). Its reason was the removed hook.
5. **Consent semantics.** The first decision per (Effect, contract) is final, and a contrary later
   decision returns the original. Withdrawal changes one's mind. No expiry, one approver. Recommended,
   with the sentence added to `authority.md`.
6. **Powers and names.** Approval uses a new internal `approveScopes`. Withdrawal reuses the cancel
   power. Policy administration and dispatch claims are host entries. `test-admission.ts` is renamed to
   `effect-mode.ts`.
7. **017.** The L-46, L-48 and L-49 changes and the six new entries of §5.
8. **Prompt E.** My answer is in §3: no, unless the owner wants the commit's closed-world claim
   attacked.

## 10. Stop conditions checked

- **No validator change.** The validator stop conditions do not apply.
- **No third-party material is used or planned.** The license stop does not apply. The
  [research reports](../../research/README.md) read for this note (Spark §1–2; canonical-bytes §§4–6)
  are background only.
- **No K2.2a criterion needs a K2.2b authority decision.** Q4 changes K2.2a's accepted call structure,
  not one of its criteria. It is asked, not assumed.
- **No change under `tests/conformance/k0` or `k0-candidate`.**

No brief 01 stop condition fires.
