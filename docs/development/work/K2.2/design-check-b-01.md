# Design check B-01 — K2.2b authority and admission

## Verdict and identity

**APPROVED WITH REQUIRED CHANGES**, bound exclusively to design commit
`872950b57acc8cafa354bd04c23e9d8f871f03d0`,
[design B-01](design-b-01.md). The remaining findings concern the completeness and detail of
the closing case set, including regression ports and the bounded claims review. The proposed
mechanisms can work; none of K22b-1 through K22b-6 lacks a deterministic route to closure.
Under [release 02](release-02.md), decision 3, the build makes these changes and independent
review verifies them. This is neither implementation acceptance nor an owner answer to Q1–Q8.

- Reviewer: Codex, GPT-6-based design-check session, 2026-12-05. No implementation role in this packet;
  no delegation or adversary session used. The planner's notes directory, including
  `~/.claude/projects`, was not read.
- Governing policy: AGENTS.md, 006, 008, brief 01 and release 02 at the checked commit. Release 02
  decisions 3 and 4 govern the verdict and Prompt E recommendation. No stop-and-redesign trigger
  from 006 has occurred in this first check.
- Implementation baseline: `b251dfeac82863c7dba640b1aa0d8fa955755630`. The complete diff from that
  baseline to the checked commit adds only `design-b-01.md`; source and tests inspected in this
  worktree are therefore exactly the requested baseline source and tests.
- Branch: `codex/k2.2b-design-check-01`, created from the checked commit, in separate worktree
  `/private/tmp/arrokothi-k2.2b-design-check-01`. The shared checkout was left on `claude/k2.2b`.
- Ownership: Kernel admission, accepted authority facts and fencing. Adapter fidelity, Runtime
  cognition and deployment containment are separate. No new provider contract is required.

## Criterion closure

Here **PASS** means the design has a checkable closing mechanism, not that unwritten code passed.
The required findings below are build/review obligations. No criterion is deferred.

| Criterion | Design-check result | Closing mechanism and remaining evidence |
|---|---|---|
| K22b-1 | PASS, required case details | One state-owner apply retains the final policy/consent decision, attempt and admission receipt. Execution basis, scope version and dispatch epoch are independent fences. AD and the fault sweep must distinguish an admission's position from control writes and operational reports; DB01-CHK-03/04. |
| K22b-2 | PASS, required case additions | Fixed deny/no-allow/attenuation/consent precedence over sets, with sorted evidence, is order-independent. All seven stated answers are correct. The selected set does not yet witness all of union/intersection; DB01-CHK-02. |
| K22b-3 | PASS, required case details | Immutable accepted intent plus `(Effect ID, operation contract)` consent key binds the action; changed Outcome content conflicts, and a new Effect needs new consent. First decision and withdrawal use ordered positions. Pin optional-field identity and duplicate/order observations; DB01-CHK-01/03/04. |
| K22b-4 | PASS, required case details | Policy and withdrawal are reread after C and before apply. Accepted earlier controls govern; later controls cannot retract the attempt. Ordinary input does not itself withdraw. Five locations suffice for one control in this synchronous binding; DB01-CHK-03 makes the oracle precise. |
| K22b-5 | PASS, required case details | Capability identity at entry and commit, plus epoch at apply, prevents a superseded caller from reaching invoke. I/A supersession cannot recall the already admitted attempt. Keep refusals, unusable answers and nested calls distinct; DB01-CHK-03/04. |
| K22b-6 | PASS, required bounded-review details | The proposed Layer-3 placement, baseline and limitation updates can accurately describe this internal binding while public construction still refuses Effects. Expand the text-check checklist as in DB01-CHK-05. |

## Check 1 — Q4 and the last foreign-code boundary

**Recommend dropping check 2.** This follows from the actual baseline path, not just from the
absence of an `await`:

1. `coordinator.ts:2991–2996` reads both key fields through `observeOwn` before eligibility and the
   guard. `envelope.ts:244–256` can run both a Proxy descriptor trap and the subsequent get/accessor.
   These belong to K, including either field, and can reenter the facade. The owner and all eligibility
   checks must therefore remain after the entire key capture. K is a phase, not a single property read.
2. `coordinator.ts:2919–2934` resolves `contracts.check` and `adapter.invoke` once at installation
   through `hostMember`; later dispatch does not read these methods again from caller-owned objects.
   A callable Proxy's apply trap, if installed as a method, runs at C or I, respectively.
3. `#checkContract` (`coordinator.ts:3039–3046`) calls the captured function and then
   `readContractAnswer`. `operation-port.ts:114–129` rejects a Proxy before descriptor access;
   `ownData` at lines 67–71 rejects accessors without running them. The issues list is likewise
   Proxy-checked and copied through own data descriptors (lines 94–107). Primitive contract text is
   checked using captured intrinsics (`canonical-bytes.ts:13–31,40–53`). Returned readings are new
   frozen Kernel records, not retained port objects. Neither answer getters nor Proxy traps create
   an extra point after C. A Promise/thenable is not assimilated.
4. After that reading, the existing guard pop and outcome classification touch owned fields.
   `#recordAttempt` (`coordinator.ts:3077–3095`) reads the state owner, committed intent and primitive
   identities, constructs a plan, applies it, and invokes the adapter. `state.ts:1204–1222` resolves
   the basis and checks eligibility before appending. `effect-dispatch.ts:248–256` builds the adapter
   request from the committed intent; `coordinator.ts:3103–3117` calls the captured invoke. There is
   no live adapter getter in the admission-to-send interval.
5. The facade is frozen forwarding closures (`test-admission.ts:88–97`), reaching private methods
   through a frozen accessor (`coordinator.ts:1013–1022`). It supplies no callback between check and
   apply. Reentry through it from C remains inside C: same-Effect recursion is guarded, and an
   inner other-Effect decision completes before the outer commit rereads its basis and policy.
   Adapter reports bound their reason without property reads/coercion and update only their own row
   (`coordinator.ts:449–460`, `state.ts:1242–1250`).

This establishes the baseline path after removing the hook and its second check. The future
`admission.ts`, policy/consent readers and new receipt builder must satisfy the same ownership
discipline. A frozen object alone is insufficient if an absent optional field is later read through
its prototype: use owned absence slots or own-descriptor reads for optional policy/Effect fields,
and copy rule lists rather than retaining caller arrays. Review the actual new code and the extended
zone inventory, not merely a green syntactic guard. `zone-analysis.ts:3–25` itself documents that
the guard is bounded and that declared types are not a universal proof.

This is the existing trusted-initialization/cooperative binding claim. It does not cover hostile
replacement of Kernel module prototypes, arbitrary VM instrumentation or containment. Nor can
two checks prove that a dishonest port's answer represents its private state: the port must answer
truthfully for the request when it returns. A test wrapper that retires a catalog revision must do
so before obtaining the verdict it returns; moving the old hook after `real(request)` inside C
would manufacture a stale port answer, not preserve the old test's placement.

## Check 2 — Q2 and legacy content identity

**Optional coordinates are compatible in principle, but byte preservation is not yet specified
or evidenced.** `outcome.ts:899–923` packs eight base fields and, when Effects exist, their count
and one packed list of exactly four fields per Effect: proposal key, operation, revision, input.
Adding two empty/absent placeholders per Effect changes every existing Effect-bearing identity.
Appending optional fields without a presence tag would also conflate absent with empty text.
`identityTextIssue` accepts empty text; a JavaScript truthiness test is insufficient.

One deterministic compatible construction is to leave that entire old encoding unchanged and
append a tagged extension to the outer identity only when at least one coordinate is present.
The extension can encode each Effect's index and each field's presence and text with `packIdentity`.
An old Outcome ends at the old field boundary; an extended one has an additional field. This
separates old/new encodings and absent/empty/other text without changing any old byte. It is an
example of a closure route, not an owner-selected wire format. DB01-CHK-01 requires the build to
state its chosen equivalent construction and prove it against the baseline.

Effect IDs themselves remain functions of Execution, Activation and proposal key
(`effect-dispatch.ts:50–51`). Changing content under the accepted Activation must therefore remain
a conflict, not a new same-ID action. A deliberate new action comes from a new accepted proposal
identity. Neither account nor resource version should change the operation schema digest: the
port still validates only the exact canonical input.

## Check 3 — Race locations and RV-PAIR

**B/K/C/I/A are complete phase classes for one competing synchronous control in this binding.**
Setup-time getters are before the call (B); key traps/accessors are K; the installed check and its
nested calls are C; the installed invoke and its nested calls are I; queued later work is A.
There is no separate clock/policy callback on the planned commit path. Multiple reads within K
need representative witnesses, but all complete before the same entry checks. C ends only after
the contract result has been safely converted to the owned reading described above.

The matrix is not a claim about every return path: its main rows assume a usable key, committed
live intent, current initial owner and a `valid` port result, with stated policy/consent setup.
APPROVE/CONSENT-DENY at I are unreachable without prior consent. A supersession combined with an
unusable port answer need not return `stale_dispatcher`, because §1.2 returns
`contract_unavailable` before the commit; it must still create no admission or call. A valid or
refusal verdict that reaches a commit must recheck the new fence.

**RV-PAIR is a sound bounded search domain, not exhaustive multi-control coverage.** The 25 ordered
pairs at C are finite and exercise repeated controls, revoke/regrant and control precedence.
It becomes a reproducible search only when initial facts, control arguments, answers, retained
records and positions are fixed (DB01-CHK-03). It excludes mixed locations, pairs containing
DENY/NARROW/CORRECT/CANCEL/CONSENT-DENY, longer sequences and cross-process dispatch. Those exclusions
must be stated rather than credited to the 25 cases.

## Check 4 — Rule decision and permutation answers

The algorithm in §1.3 is order-independent: set selection determines D/A/T/U; priority between
those sets is fixed; sorting by UTF-16 units makes evidence order deterministic. Rejecting X1 at
declaration leaves five accepted rules and scope version 5 in every insertion order. Optional
constraints mean “no constraint when absent”; no account belongs to no explicit account list.

I independently enumerated all 720 insertion orders and all seven requests, taking revision 2
for the rows that omit a revision. All 5,040 answers agree with the table: q1 admitted with A1 and
T1/T2; q2 deny D1; q3 attenuation T2; q4 no allow; q5 attenuation T2; q6/q7 no allow.
The fixture nevertheless admits no request through A2 and never makes T1 independently decisive.
DB01-CHK-02 supplies the missing witnesses; no change to the decision algorithm is recommended.

## Check 5 — Acceptance positions and regression ports

Positions may now contain an admission, consent decision or withdrawal between the old boundaries.
That preserves `concepts/identity.md:200`'s per-record order. There is no promise that two old public
receipts remain adjacent in an Effect-mode coordinator. An admission receipt is distinct from the
Outcome receipt already attached to every intent, and must be retained as the same frozen object
for duplicate answers. A report remains operational and must not consume another acceptance position.

The regression guarantees to retain are whole-Outcome acceptance/refusal, exact replay and conflict,
committed-intent eligibility, per-Effect reentry exclusion, other-Effect progress, terminal fencing,
first-report wins, report isolation, no retry after external-commit failure, inert Effect wait
bindings, confidentiality and the public surface restriction. The corresponding inspected tests are
`effects-{acceptance,refusal,replay,binding,dispatch,surface,ablation}.test.ts`,
`contract-admission.test.ts`, `contract-kit.ts`, the state/commit guards and the Effect fault oracle.
§7 is directionally correct, but “11 manifest observations” is not a sufficient semantic port map:
the two-check cases and the no-position assertion need explicit dispositions (DB01-CHK-04).

## Check 6 — Layer 3, 002, 017 and the public boundary

Q1 option A fits the canonical division: Admission defines the dispatch fence independently of
the Runtime writer epoch; an implementation chooses its domain and representation. One coordinator
and an identity-compared capability are an in-process binding, not a universal architectural token.
Keep the `OPEN(implementation)` marker and make the explicit-takeover-only rule clear.

Public refusal is structurally compatible with all proposed additions: the public constructor still
initializes `#effects = null` (`coordinator.ts:1008–1009`); `OutcomeEnvelope.effects` remains unknown[];
the package exports only `index.ts`; and the internal facade can own `AdmissionReceipt` without
widening the public receipt union. Do not put an `effect_admission` object into the public
`Receipt[]` by a type assertion. Retain it on the internal attempt/view and preserve all four
pinned surface checks, updating only the import-graph target and obsolete test-hook fixture setup.

§5 has the right owners. In the bounded text review also check 002's opening summary and proposal
shape, the receipt API description, L-49's unchanged validation-refusal exception, and the exact
meaning of L-48 after withdrawal. L-47 remains unchanged; L-50's legacy-path limitation remains;
L-51 is still a finite-cost, not a latency claim; L-52 still requires the dedicated contract suite.
`mechanisms/actions.md` can remain unchanged: the attempt's Effect ID links to the immutable exact
request, while the admission row holds the decision and order. Its canonical target is not a
claim that K2.3 settlement or public sending has shipped.

## Findings

### DB01-CHK-01 — P2: pin absence-preserving identity compatibility

**Evidence:** design B-01 lines 270–275, 341–344, 483–488; `packages/kernel/src/outcome.ts:899–923`.
The stated CS changes test exact consent but do not pin old bytes. For a one-Effect request
`p / op / 1 / {}`, the old packed Effect list is `1:p2:op1:12:{}`. Adding two empty absence fields
makes it `1:p2:op1:12:{}0:0:` and changes the outer identity even though the user supplied neither
new field. A finite reviewer probe reproduced that difference against baseline `captureOutcome`.

**Required change:** add a compatibility family with an explicit absence-preserving encoding rule,
baseline expected identities (and unchanged existing digest pins), zero/one/multiple Effects,
mixed old/new Effects, account-only, resourceVersion-only, both, absent versus empty text and changed
text. Include injectivity across Effect boundaries and post-acceptance mutation/replay checks.
Retain the original absent-field branch structurally so the all-existing-Outcomes claim does not
rest solely on examples. No K0/K0-candidate change or repinning is authorized. K1/K2.1 identity
fixtures remain unchanged; receipt-position expectations are a separate authorized port.

### DB01-CHK-02 — P2: make union and intersection independently observable

**Evidence:** design lines 356–377. T1's account set strictly contains T2's; every allowed request
that passes T2 passes T1. Removing T1's enforcement while still listing T1 in the record passes
all 5,040 stated observations; the reviewer's independent model confirmed this. A2 never produces
an admitted result: b is denied, c fails T2. No permitted result cites multiple allows.

**Required change:** retain the 720-order table and add small sets with (a) overlapping matching
allows whose sorted IDs both appear, (b) requests admitted by each disjoint allow, (c) two
incomparable attenuations, with one request failing only each and one satisfying both, and
(d) consent-required combined with another attenuation. Include an unconstrained allow with no
account and the account-constrained refusal of that same request. Demonstrate that ignoring either
attenuation, intersecting allows, or ignoring required consent makes its named observation fail.
These are extra witnesses for the existing algorithm, not a request for multiple policy contracts.

### DB01-CHK-03 — P2: define race observations relative to control writes

**Evidence:** design lines 315–323 say a non-admitted cell creates no row, position or version,
yet WITHDRAW-C expressly records a withdrawal and consumes a position (lines 151–155); CANCEL-C
also changes accepted state. APPROVE then WITHDRAW and WITHDRAW then APPROVE leave a withdrawn
Effect but different consent records/position deltas. “The state the pair leaves” is not a complete
oracle for ordered control answers. REGRANT and the pair's initial consent state are not specified.

**Required change:** commit each row's setup, exact control request(s), answers and expected state
delta before coding its runner. Separate *no admission write/call* from the legitimate control
write(s), and admission version changes from adapter-report changes. Specify REGRANT as adding the
exact removed allow ID/content, including its identical-add and unknown-remove answers. For each
of the 25 ordered pairs assert both control answers, final outer answer, retained facts, policy
version, consent/withdrawal positions, receipt identity and call count. Count 25 distinct ordered
pairs, not just 25 runs. State the initial owner, allow and consent-required rule and whether any
consent already exists. Cover duplicate-after-withdrawal: an existing decision returns its original
record, whereas a first approval after withdrawal returns `withdrawn` (§1.4's answer order).

Declare the main matrix's valid-port assumption, then give refusal/unusable port branches their
own fence/no-call observations. Add K witnesses for both key fields and Proxy descriptor/get traps;
keep same-/other-Effect nested calls. Explicitly list RV-PAIR exclusions. This closes the search
without inventing an exhaustive asynchronous or multi-process claim.

### DB01-CHK-04 — P2: port semantic obligations, not just hook counts

**Evidence:** design lines 471–495; `effects-dispatch.test.ts:333–344` asserts equal next-input
positions with and without an attempt. `contract-admission.test.ts:109–139,192–205,258–308` includes
retired-in-hook, cancel-in-hook and two check-2-specific unusable answers.
`contract-kit.ts:141–153` is B-9's retirement witness; `sweep/fault-oracle.ts:933–1000` models the
old foreign windows. Those are more than textual `hooks=` observations.

**Required change:** include an old-case → new-case/retired-mechanism map in the build report.
Move retirement to before the verdict returned from the sole check, preserving the permanent
refusal/no-send assertion. Port cancellation and same-/other-Effect reentry to that check. Retire
the specifically impossible second-check divergence mechanism explicitly; retain unusable-first-
answer retry/guard cleanup and replace cross-contract consent coverage with CS-CONTRACT. Keep
Proxy/accessor-answer tests trap-free, add the contract-field accessor and revoked Proxy witnesses,
and verify post-install method replacement is not read by dispatch.

Replace the old no-position test with exactly one admission position/receipt, none for reports or
duplicate attempts, ordered after consent/Outcome and before subsequent input/dispatch. Preserve
Outcome-receipt object identity on replay after admission, cancellation and later exchanges.
Extend failure injection to receipt construction, row append and counter advancement: no consumed
acceptance position without its retained fact, no admitted row without its decision/receipt, and
no adapter call before a successful apply, within L-28. Do not loosen the incomplete-Outcome
eligibility ablation or collapse independent report failures into successful execution evidence.

### DB01-CHK-05 — P2: complete the bounded claims-review case set

**Evidence:** design lines 398, 402–446 and 433 in particular; authority mechanism lines 31–42;
`state.ts:532–571` scans intent, attempt and refusal collections; baseline L-48 at
`017-known-limitations.md:122` currently says no known disposition exists because K2.1 creates none.
The new withdrawal has a known request disposition even though K2.3 completion accounting remains
unimplemented. “No input ... comes from an untrusted source” is stronger than “accepted Outcome”:
value validation does not turn Runtime-proposed content into host policy authority.

**Required change:** give the bounded text review explicit assertions for these cases:

- L-48 says that withdrawal/consent denial still does not discharge completion accounting in this
  binding; it must not deny that a withdrawal records a known request disposition. L-49 retains the
  no-receipt/no-position validation-refusal limitation while removing that claim for admission.
- Q7's scope-wide authority and ignored `authorityContext` are an explicit implementation limit,
  not a claim that per-Execution ceilings or argument-sensitive grants are enforced. Document the
  trigger before any consumer relies on those stronger guarantees. Trusted approval ingress must
  arrange validation of the exact request before asking for consent, as authority.md requires;
  neither an Effect ID nor an unchecked caller-supplied contract string proves that UI workflow.
  Include a validated-request → consent → fresh admission-check case, and do not claim the Kernel
  proves what a human saw. Pin approver attribution/decision identity in the retained consent record.
- The work-bound statement covers the actual lookup/copy scans (including attempts/refusals and
  withdrawals), string-comparison costs and the cost of the chosen owner implementation. It claims
  neither fixed latency nor safety for unbounded hostile input. Use trusted policy administration
  and the existing accepted-value limits as distinct assumptions.
- 002's summary, Effect proposal/receipt sections and one-check description agree; the public
  declarations, exports, constructor refusal and SDK import graph remain pinned. Six new 017 entries
  receive the normal rationale, trigger, owner and source-decision fields after the owner's Q7 answer.

These are details of the planned claims and evidence, not requests to implement K2.3/K3/K4 or a
new policy language in this packet.

## Owner questions Q1–Q8

| Question | Recommendation |
|---|---|
| Q1 — dispatcher concept | **Choose A.** Define action-dispatch ownership in Admission, remove the unassigned concept marker, retain the implementation marker for domain/representation. Keep the Runtime writer fence independent. |
| Q2 — optional account/resourceVersion | **Accept**, with DB01-CHK-01's legacy-byte preservation and absent/empty distinction. Store and forward exact captured values; no input rewriting or schema-digest change. |
| Q3 — one policy contract | **Accept.** Reject foreign contracts on declaration. This is a sufficient bounded interpretation of allows combining only within one contract; there is no need for cross-contract intersection now. Keep the policy language contract distinct from the operation-contract digest used by consent. |
| Q4 — remove second check | **Accept**, on the concrete closed-path reasoning above and preservation of the answer reader, captured methods and owned commit data. DB01-CHK-04 supplies the explicit regression-port obligations. |
| Q5 — first consent decision final | **Accept.** A contrary duplicate returns the original, so a first denial cannot be changed to approval on the same pair; withdrawal is irreversible for that Effect, and reconsideration requires a new action. Make that consequence explicit. One eligible approver/no expiry is acceptable in the declared binding; retain attribution and validated-request preparation as described in DB01-CHK-05. |
| Q6 — powers and names | **Accept.** Internal `approveScopes` keeps approval separate from visibility; using cancel power for withdrawal follows the existing power to stop all future admissions. Host policy/dispatch entries fit this assembly. Rename the module, retain the test-only factory and refuse stale `admission` configuration. |
| Q7 — limitations | **Accept the proposed scope**, with the precise wording/checks of DB01-CHK-05. In particular, scope-wide grants are the supported binding; no per-Execution attenuation/delegation or remote freshness is implied. L-47, L-50, L-51 and L-52 remain effective. These recommendations do not themselves approve new 017 entries. |
| Q8 — Prompt E | **No Prompt E recommended by default.** The single-control race coverage for K22b-4/5 is not too thin once the explicit oracle details are filled. The bounded pair search supplements the structural ordering argument; it does not replace it. |

## Prompt E recommendation under release 02 decision 4

The missing items are finishable additions to the build's declared corpus, not evidence of an
unworkable admission boundary or an undiscovered sixth foreign phase. The baseline trace supplies
a concrete reason to trust the five-phase partition. I therefore recommend proceeding without a
separate adversary round after the owner resolves Q1–Q8.

If the owner elects Prompt E, bound it to attempts to run caller code after C's return and before
apply/invoke in the new optional-field, rule-list, consent-reader and receipt paths; include nested
facade calls that supersede dispatch or withdraw another Effect. It should produce finite maintained
counterexamples, not reopen validator selection, K0 fixtures, settlement or cross-process fencing.

## Evidence performed and exclusions

- Read the requested governing records, canonical owners and relevant 002/017 sections; inspected
  baseline coordinator, envelope/answer capture, Effect types, identity encoding, plan/apply owner,
  tests, surface guards, zone inventory and fault-oracle paths named above. The prior-art reading
  map's live-object/realm/Proxy, identity, fencing, timers, plan/apply, evidence and Spark admission
  sections were read as background. No external project's claims are used as acceptance evidence,
  and no third-party source, dependency or asset was incorporated.
- Ran a dependency-free source probe with installed Node `v25.2.1`: ordinary Proxy answer, revoked
  Proxy answer and contract accessor were unusable with **zero foreign reads**; a valid reading was
  a frozen independent copy. Baseline `captureOutcome` matched the four-field packing and differed
  from the two-absence-placeholder variant. The concrete input/output in DB01-CHK-01 reproduces
  the identity counterexample. This is a supplemental design probe, not Node 26.10+ conformance.
- Ran an independent Python enumeration: **720 distinct orders × 7 requests = 5,040 matching
  answers**. Repeated with T1 enforcement omitted but its evidence ID retained: **5,040 still
  matched**. The fixed rule/request sets and mutation are given in Check 4 and DB01-CHK-02, so the
  surviving model is reproducible without relying on a random seed.
- No K2.2b implementation exists; no implementation, atomicity or new-zone proof is claimed.
  Full Kernel/K0/K1/K2.1/K2.2a suites, sweeps, mutants, typecheck, Packet verify and CI were **not
  rerun** for this documentation-only design check. The installed shell Node is below the repository
  floor. Their current tests were inspected as regression obligations, not reported as fresh passes.
- Did not check settlement, completion accounting beyond the retained refusal, durable recovery,
  distributed policy freshness, multi-process/native fencing, real adapters/providers, approval UI,
  latency, hostile-process containment, licensing of any future dependency, or public Effect sending.
  No design or historical acceptance record was edited, no K0 fixture changed, and no implementation
  change was made. The owner's Q1–Q8 decisions and build/review remain outstanding.

**Outcome: APPROVED WITH REQUIRED CHANGES for design B-01 at
`872950b57acc8cafa354bd04c23e9d8f871f03d0`.**
