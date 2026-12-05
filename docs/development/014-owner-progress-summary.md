# Owner progress summary

Snapshot: checked 2026-12-05 against remote main / K2.2a integration
`7ccf588bd00214b5295cb26704a05a546a6978f8` (PR #80), tree-identical to cleanup head
`660e96d179337d7156143f6bc553801da66efdb4`, over base B `f06255adea229d1764c8264e2f0340ae74ab642a`
(PR #79, the K2.2 split and K2.2a release), and the accepted K2.2a candidate H2 `5c038a6e1239e97cd493995ef160361f5e3ee9cd`, payload C2
`6b733723ccb5c472ae5dbd6b22e148dd875c369a`, review commit `7e1970f7d0385a8afdf9f824b0affd95b4c6bac2`
and acceptance record A `60dea71445dfff239a4a921f8fdfec960a9f5942`. [Review A-02](work/K2.2/review-a-02.md)
accepts H2; [cleanup 01](work/K2.2/cleanup-01.md) records the fresh-A checks and unchanged payload.
K2.2a is integrated ([receipt](work/K2.2/integration-01.md)); owner discussion/closure remain unrecorded. K2.1 is integrated at `fc845a3d` (PR #77;
[receipt](work/K2.1/integration-01.md)); owner discussion/closure remain unrecorded. K1 remains
owner-closed under its [receipt](work/K1.4-gate/integration-01.md). K2.2b is released
([release 02](work/K2.2/release-02.md)), effective when it merges to main.

| Area | Current position |
|---|---|
| K0 | Closed |
| K1.0 / earlier K1.1 work | Accepted, integrated and owner-closed; the V-ENV claim is released for the bytes core only (below) |
| Repository cleanup and planning | DOCS-CLEANUP-01 and PLAN-01 accepted, integrated and owner-closed; the archive is kept locally only, by owner choice, and was re-verified on 2026-10-02 |
| Value-capture refusal bound | K1.1-correction-02 accepted, integrated and owner-closed; K1.1-correction-03 restores its V-D1 claim as a metered bound |
| K1.2 Outcome acceptance | K1.2 and its cumulative correction K1.2-correction-01 accepted, integrated and owner-closed; the earlier H14 integration hold is lifted |
| Value-capture claim holds | None remain. V-ENV ([invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md)) was released for the bytes core on 2026-10-22 ([hold release](work/BINDING-01/hold-release-01.md)); the SDK wrapper makes no V-ENV claim (017 L-01). The V-D1 and classification holds were released on 2026-10-19 ([hold release](work/K1.1-correction-03/hold-release-01.md)) |
| DESIGN-AUDIT-01 | Accepted, integrated and owner-closed. Owner [decision-01](work/DESIGN-AUDIT-01/decision-01.md) adopts CORE as the target direction and answers PROXY-01 (refuse every Proxy). [Decision-02](work/DESIGN-AUDIT-01/decision-02.md) gives the wrapper to the SDK, moved in stages |
| BINDING-01 | Independently accepted at H `b7a24c79`; integrated at `cd8d9250` (PR #53) |
| COORD-REFACTOR-01 | Independently accepted at H `23c8919f`; integrated at `d17ea6d1` (PR #56) |
| TOOLS-01 | Independently accepted at H `a50c3886`; integrated at `8f829003` (PR #45) |
| TOOLS-02 | Independently accepted and integrated (released 2026-10-23, [release 01](work/TOOLS-02/release-01.md), scope B). Range 1 (T2-1, T2-2) is accepted at H `34ab91a5de23beb4997cdd2ae209a3b67aac50a0` and integrated at `4015599e` (PR #59). Ranges 2–4 (T2-3 to T2-5) are accepted at H2 `0c2573eb61b399508df49d9dad16c732d7e1fd3b` and integrated at `3475d5d6` (PR #64). This meets K1.4's TOOLS-02 prerequisite |
| TOOLS-02A | Independently accepted and integrated (PR #51). The composed verify passes in a clean checkout and runs in the [Packet verify](../../.github/workflows/packet-verify.yml) CI workflow |
| K1.1-correction-03 | Independently accepted at H `4b121d7b`; integrated at `b976f3a3` (PR #48) |
| Known limitations | [017](017-known-limitations.md) lists what is deliberately not guaranteed (L-01–L-52; K1.4 adds L-29–L-37, K1.4-candidate L-38–L-44, the E1 evidence limits are L-45, K2.1 adds L-46–L-49, and K2.2a adds L-50–L-52) under 006 working principle 6 |
| K1.3 | Independently accepted at H `47c0b7f1`; cleanup complete; integrated at `71f9b048` (PR #62); owner closure pending; no successor released |
| K1.4 | Independently accepted at H `e307943d` (K14-1 to K14-6); its round 6 documentation correction is accepted at H `64c505bf` (review 06). Integrated at `eb8472e5` (PR #67; [receipt](work/K1.4/integration-01.md)); owner closure not recorded |
| K1.4-candidate | Independently accepted at H `a734d03a` (review 04). Integrated at `e0064da4` (PR #71; [receipt](work/K1.4-candidate/integration-01.md)); owner closure not recorded. The real-Kernel candidate captured by the benchmark's accepted E1 |
| K1.4-gate | Independently accepted at H `a82b0afea8be963bee95aeb25e703d6ccd9982c8` ([review 01](work/K1.4-gate/review-01.md)); integrated at `7a685b1a` (PR #74) and owner-closed. The accepted benchmark E1 result reproduces with every pinned path unchanged; no Kernel code changes. K2.1's separate release was integrated at `4c66af47` (PR #76), and K2.2a's at `f06255ad` (PR #79); no later packet is released |
| K2.1 | Independently accepted at H `67f4be7dff21b0b20ec57baccdd3f042c5d75fe4` ([review 01](work/K2.1/review-01.md)); cleanup complete ([record](work/K2.1/cleanup-01.md)); integrated at `fc845a3d` (PR #77); owner closure not recorded. `next_release: none` |
| K2.2a / K2.2b | K2.2 is split (2026-12-03). K2.2a, the operation contract, is independently accepted at H2 `5c038a6e1239e97cd493995ef160361f5e3ee9cd` ([review A-02](work/K2.2/review-a-02.md)); cleanup complete ([record](work/K2.2/cleanup-01.md)); integrated at `7ccf588b` (PR #80); owner closure not recorded. K2.2b, authority and admission, is released ([release 02](work/K2.2/release-02.md)) and not started |
| K1 / E1 | K1.4-gate is accepted at H `a82b0afea8be963bee95aeb25e703d6ccd9982c8`; integrated at `7a685b1a` (PR #74) and owner-closed. The reproduced K1 matrix has 12 PASS, zero invariant violations, and 3 declared exclusions REFUSED. K1 milestone is owner-closed. The exclusions remain with K2.4's K2/E2 gate; the benchmark calls that part E1's K2 extension. K2.1's separate release was integrated at `4c66af47` (PR #76), and K2.2a's at `f06255ad` (PR #79); no later packet is released |

## What has been achieved

**A private Kernel foundation.** The question was whether execution coordination could be separated
from the legacy runtime. On main, the private Kernel creates Executions, accepts input, reserves
batches, dispatches asynchronous Activations and, since K1.2, rules on their Outcomes (below).
K1.0 and the earlier K1.1 work are accepted, integrated and owner-closed. Waits and cancellation
are now accepted and integrated in K1.3; mediated Effects remain K2’s. Since K1.4, the supported application SDK
on main drives the Kernel, and the legacy runtime runs behind one Execution Driver (below).
[002](002-implemented-kernel-baseline.md) describes the implemented surface.

**A declared operation contract in the private test mode.** K2.2a answered which action requests
the Kernel may hand to an executor: how an operation declares the schema it enforces, and how an
invalid request is refused before any adapter call. The accepted branch adds the private
`@arrokothi/operation-contract` package, with an in-house interpreter for eleven JSON Schema 2020-12
keywords. Annotations that constrain nothing are allowed; every other keyword of the dialect is
refused when an operation is declared, so none is ignored or weakened. An operation catalog pins
each revision to a contract digest of its canonical schema bytes. Before and after the named test
admission, the Kernel asks that contract, through a verdict-only port, about the intent's exact
operation, revision and input. An unknown operation or
revision, a retired revision or invalid input is recorded once as a permanent refusal, with zero
adapter calls. A valid attempt records the checked contract and sends the intent's own input.
Custom, stock and MCP-imported schemas meet the same subset, and one shared case manifest exercises
all three paths. The Kernel package stays dependency-free.

The lesson from its review history is that a passing test must be shown able to fail. The first
review found three tests that could not tell a plausible wrong implementation from the right one,
although the production code was right each time: a bare enum tested only with non-strings, a
digest whose expected value came from the code under test, and a no-fetch claim made in a process
with no spy. The correction changed only tests. Removing the enum membership check, or the Tool name
from the digest, now fails a maintained test, and a controlled fetch attempt fails the no-fetch
assertion.

Status: independently accepted at H2 `5c038a6e1239e97cd493995ef160361f5e3ee9cd` by a bounded delta
review, with the first review's other passes carried forward by owner choice; cleanup complete;
integrated at `7ccf588b` (PR #80); owner closure not recorded. The fresh-A checks passed, and the full
[Packet verify run](https://github.com/ArrokothI/arrokothi/actions/runs/47519556132) at C2 passed 21/21.
Limits: this is still K2.1's internal test factory, with the public entry refusing Effects and the
SDK unchanged. It establishes no grants, consent, production admission or admission receipt (K2.2b),
and no result ingress, retry or settlement (K2.3). A refusal row is bookkeeping, not evidence. An
operation check is finite but can be large, the legacy schema path is not lossless, and `npm test`
does not run the contract package's own tests. [017](017-known-limitations.md) L-46–L-52 remain.
`next_release: none`.

**Accepted Effect intents in the private test mode.** K2.1 answered how an Outcome can retain its
requested actions together with progress, while keeping a physical attempt separate from the request.
The accepted branch now records immutable intents and same-Outcome wait bindings, returns the same
receipt on exact replay, and attempts only committed intents behind a named test admission. It records
each attempt before invoking the adapter, and a report changes only its original attempt row.
Malformed or stale Outcomes create no intent and make no adapter call.

Status: independently accepted at H `67f4be7dff21b0b20ec57baccdd3f042c5d75fe4`; cleanup complete;
integrated at `fc845a3d` (PR #77); owner closure not recorded. The fresh-A checks passed, and the full
[Packet verify run](https://github.com/ArrokothI/arrokothi/actions/runs/47052238833) at C passed 20/20.
Limits: this is an internal test factory, with the public entry and SDK unchanged. It establishes no
production admission, settlement, result ingress, durability or containment. Effect-only dependencies
are inert, completion is refused while intents exist, and an adapter's handoff/failure is not proof
of the external result. Fault-free acceptance is coherent; injected host faults retain L-28's
no-rollback limit. [017](017-known-limitations.md) L-46–L-49 and the two open P3 follow-ups in
[cleanup 01](work/K2.1/cleanup-01.md#open-review-follow-ups) remain. `next_release: none`.

**Answerable Outcome acceptance.** K1.2, completed by its cumulative correction, answered whether
the Kernel can rule on an asynchronous Runtime's answer. The Kernel accepts the answer whole or
refuses it without changing accepted state, with one authorized writer per exchange through
takeover, recovery holds and late reports. The private Kernel now:

- accepts an Outcome whole or refuses it whole. An exact replay returns the original receipt and
  conflicting content is refused. A stale proposal is refused before submission authority is
  checked, and authority is checked before content.
- gives each Runtime attempt its own `SubmissionGrant`, handed over as the third `deliver`
  argument. Redelivery keeps the grant; takeover replaces it.
- on acceptance, acknowledges the whole reserved batch, installs progress, records Emissions and the
  typed result, and moves the Execution to `READY`, `COMPLETED` or `FAILED`. At `complete` or `fail`,
  every still-queued Event gets a terminal disposition.
- advances the writer epoch through control-authorized takeover, and only when the Driver declares
  replacement safe.
- keeps the Execution `RUNNING` under a code hold (pinned code unavailable) or a protocol-failure
  hold, with a visible reason, permitted next actions and a retained recovery history.
- lets a late delivery report settle only its own delivery row.
- can answer, take over, hold and clear every Activation ID it mints.
- bounds refusal diagnostics while keeping exact identities and issue counts.

Outcome acceptance and the three recovery controls build every record before changing state.
A fault-injection sweep over 66 declared scenarios checks this. A poisoned-prototype sweep checks
that the Kernel reads no member its objects may not own.

The lesson from its review history is that evidence tooling needs the same adversarial checking as
the code it judges. Most late findings were checks that recognized chosen regressions without
establishing the general claim. The accepted evidence names every comparison its fault checker makes,
shows each one is needed, and draws its list of control exits from the source rather than from the
scenarios.

Status: K1.2 and its cumulative correction are independently accepted, integrated and owner-closed;
K1.3’s accepted and integrated additions are described below. Limits:
- The Kernel is in-process and not durable. How submission authority survives a restart is open
  for K3.2.
- Public mediated Effects (K2) and output reads (K4.4) remain unimplemented; K2.1's accepted internal
  test mode is integrated and described above. Waits, deadlines and cancellation are
  integrated through K1.3.
- Kernel fencing does not stop a superseded native attempt; the Driver must exclude it or refuse
  takeover.
- The sweeps are finite evidence for their declared scenarios, not a proof over arbitrary future
  code.
- The supported SDK is unchanged.
- One value-capture claim inherited from K1.1 was held: code that runs before or during capture
  could declare a global `let JSON` that steers the canonical bytes, so a conflicting creation retry was
  answered as a replay ([invalidation-03](work/DESIGN-AUDIT-01/invalidation-03.md)). Since BINDING-01
  (below), it is released for the bytes core only. The refusal-cost and re-prototyped built-in claims are
  restored by K1.1-correction-03 (below).

**Waits, deadlines and cancellation.** K1.3 answered how the Kernel can pause for a declared observation
and order its arrival against timeout, cancellation and an Outcome without losing accepted input.
The accepted private Kernel branch now:

- accepts finite wait alternatives and input subscriptions, checks existing queued Events before the
  deadline, and retires each wait generation once;
- selects the next batch using the retired wait’s selector, preserving the required waking Event or
  timeout while retaining unmatched backlog;
- exposes an injected clock and host-fired timers, with an immutable optional Execution deadline set
  at creation;
- gives explicit cancellation and Execution-deadline expiry one logical terminal path, retains losing
  Outcome refusals for exact retry, and requests Driver cancellation after commit;
- checks the whole proposed successor’s declared state relations before writing, then commits exactly
  those admitted values. Structural controls and deterministic tests cover the mechanism.

The lesson is to check the state that will actually exist. Counts and agreement among selected plan
fields missed both changed disposition values and a newly appended timeout. The accepted mechanism
checks the complete successor and makes its application explicit.

Status: independently accepted at H `47c0b7f1`; [cleanup](work/K1.3/cleanup-01.md) complete;
integrated at `71f9b048` (PR #62); owner closure pending. Limits: this is the in-process private Kernel, not the supported SDK
bridge or an E1 result. It provides no persistence, physical stop, live trusted dependency-result ingress
or automatic recovery from an interrupted commit. A later governed call whose successor still violates
the checked relations throws; cancellation or retry does not always repair it. The bounded searches,
sweeps and evidence-credit limits remain as stated in [017](017-known-limitations.md) and the review.

**The supported SDK on the Kernel.** K1.4 answered whether the supported application SDK can drive the
private Kernel through the asynchronous exchange while the legacy runtime keeps its own behaviour. K1.4, now on
main:

- makes every `createApplication` start, run, input, confirmation and cancellation a Kernel call. The SDK host
  creates the Execution, dispatches it, delivers through one Execution Driver and submits the Outcome to the
  coordinator. It pumps the Kernel's timers and exposes cancellation, and one stalled Runtime does not block
  another Execution;
- runs the 0.8.x Harness, the stock Agent and Workflow controllers, Effects and process-local resumptions as
  that Driver's native Runtime, a managed native job. Import guards keep it apart from Kernel internals, and a
  legacy wait becomes a Kernel wait declared in an Outcome;
- disposes of every public SDK and guide feature in one closed inventory: preserved with a test through the new
  entry, migrated, or refused by name;
- exports the value wrapper `toCanonicalBytes` under its cooperative contract, with the L-01 startup check that
  refuses a serializer environment changed since the SDK loaded;
- maps each legacy conformance file to ported, replaced with the property it kept, or retired with a reason.

`@arrokothi/sdk` stays `"private"` until a release packet. A direct `@arrokothi/core` Harness remains available
and is not routed through the Kernel.

The lesson is that an exit path needs the same evidence as a progress path, and that a request is not an
effect. Late findings were exits that ended an exchange without settling its batch accounting or its native
lineage, and finally prose that treated a fulfilled native cancellation request as an ended member. The
accepted packet keeps maintained fault rows and ablations for its labelled cleanup sites, and records what
native cleanup does not guarantee (L-36) instead of claiming it.

Status: independently accepted at H `e307943d` (K14-1 to K14-6). The round 6 documentation correction of
CLEANUP-K14-01 is accepted at H `64c505bf` (review 06); [cleanup](work/K1.4/cleanup-02.md) is complete; integrated
at `eb8472e5` (PR #67, [receipt](work/K1.4/integration-01.md)); owner closure is not recorded. Limits: this is the bridge, not an
E1 result; the K1/E1 gate (K14-G) is K1.4-gate's. The Kernel stays in-process and not durable. An
acknowledgment means the native mailbox took the Event, not that native work ran (L-29). Every takeover of a
bridge exchange is refused (L-30). Native cleanup is a request: a running member whose step fails can stay
`RUNNING` with no hold (L-36). The cleanup census is a bounded syntactic guard (L-37). Legacy Effects run
natively, outside Kernel governance, until K2. 017 L-29 to L-37 list the rest.

**A K0 fixture candidate that drives the real Kernel.** K1.4-candidate answered whether the K0 public fixture can
run against the private Kernel's public entry, so that the benchmark's E1 has a real candidate to capture instead of
recording `REFUSED`. Main now has, in `tests/conformance/k0-candidate/`:

- `kernelCandidate`, which implements the fixture's `K0Candidate` port by driving `ExecutionCoordinator` through the
  `@arrokothi/kernel` package root, with a deterministic fake Driver and a laboratory clock. It never reads the
  fixture's expectations;
- pinned verdicts through the fixture's unmodified runner and independent operation ledger. 12 schedules PASS. The 3
  schedules in which a dependency alternative wakes a wait are REFUSED by command capability before any command,
  because the K1 Kernel has no trusted non-timeout Event source;
- one name ledger per scope, which translates every Kernel identity into the fixture's names one-to-one and keeps
  each name for the whole run;
- a recording laboratory with an identity oracle that judges each command against its recorded coordinator calls,
  answers, deliveries and settlement reports. It runs over a declared matrix of 75 cases and 2,708 mutations and a
  bounded search of 4,126 runs;
- five Kernel ablations, each turning a supported schedule to FAIL at its named step, and seven mutants of the
  identity rule. All twelve are mutation-registry cases with no semantic credit.

Kernel source is unchanged. By the owner's choice, the K1/E1 gate covers the 12 schedules the K1 Kernel has a
surface for. The other 3, with the fixture's acknowledgment-order convention, move to K2's E2 gate.

The lesson from its review history is that an oracle must judge how records relate, not each record alone. The
defects were in the laboratory, never in the Kernel: names that could collide, then an oracle that checked a
command's call, its answer and the final inspection separately, so another Execution's inspection or a swallowed
refusal passed. The accepted oracle joins each command to everything it caused and decides how a run ended from the
recorded answers.

Status: independently accepted at H `a734d03a` (review 04); [cleanup](work/K1.4-candidate/cleanup-01.md) is
complete; integrated at `e0064da4` (PR #71, [receipt](work/K1.4-candidate/integration-01.md)); owner closure is not
recorded. Its local test run remains the candidate's own report. The benchmark's separate E1 capture is
accepted, integrated and reproduced by K1.4-gate; [007](007-work-packets.md#authoritative-status) owns the
gate decision and review status. Its fake Driver and in-memory coordinator say nothing about a real Driver, transport, persistence or the
SDK (L-43). Four Observation fields are bounded projections (L-42), and an empty `effectIntents` and operation ledger
show no Effect prevention (L-41). The identity search is bounded, and the registry kills earn no semantic credit
(L-44). 017 L-38 to L-45 list the candidate and external evidence limits.

**An independently accepted K1/E1 gate.** K1.4-gate answered whether the benchmark's accepted E1
applies to the Kernel bytes at this packet's base and reproduces the predeclared K1 matrix. The gate
record binds the benchmark review, integration and both pins, verifies that the pinned paths are
unchanged, and retains a fresh-clone rerun with 12 in-scope PASS, zero invariant violations and the
3 declared exclusions REFUSED. Review 01 independently checked those identities and reproduced the result.

Status: independently accepted at H `a82b0afea8be963bee95aeb25e703d6ccd9982c8`; integrated at `7a685b1a` (PR #74) and owner-closed; K2.1's separate release was integrated at `4c66af47` (PR #76); no later packet is released. K1 milestone closure is recorded in the integration receipt.
Limits: this is offline, in-process evidence with a fake Driver on one Darwin arm64 host, under a
cooperative-operator assumption. It establishes the reviewed rerun's declaration order, not the original
capture's timing, and no K2/K4, real-Driver, persistence, isolation or model-quality result
([017](017-known-limitations.md) L-45). The 3 excluded schedules and D01-CHK-04 remain K2.4's K2/E2 work.

**A root-cause audit of accepted design.** DESIGN-AUDIT-01 answered which choices accepted in
K0.1–K1.2 keep producing defect families, and what the owner's options are for each. It looked hardest at
the in-process capture threat model. What now exists, starting from [its register](work/DESIGN-AUDIT-01/register.md):

- A design-debt register. It covers 278 classified review-finding labels in 16 families and six items: the
  same-process threat model, the own-array and serializer environment, exotic classification,
  coordinator responsibilities, evidence infrastructure, and process notes. Each option has its cost,
  the accepted claims it would keep, narrow or remove, and how its follow-up would close.
- 23 decision drafts, with the adopted CORE direction and SDK-wrapper ownership recorded separately
  in the owner decisions below. The joint CORE draft describes a scoped contract, a canonical-bytes
  Kernel core, a caller-side
  live-object wrapper and a separate transport adapter. The proposed sequence is TOOLS-01,
  K1.1-correction-03, a binding packet, a coordinator refactor, then K1.3.
- A hostile-input corpus of 16 recorded labels and 8 serializer bindings, with executable
  expectations. It shows that Node's `--frozen-intrinsics` flag alone does not stop the serializer's
  bindings being replaced. Only bindings pinned non-writable and non-configurable before caller code
  refuse it.
- One verify command that regenerates the register, measurements and corpus checks.

The lesson from its review history concerns the corpus. Twice, a counterexample the corpus held had a
variant one access form further on that defeated the drafted closure: first replacing a whole global
binding, then declaring a global `let`. The second also defeated the integrated Kernel, which is the
invalidation-03 hold above. A corpus entry needs to vary how a binding is reached, not only which
binding.

Status: independently accepted, integrated and owner-closed. Owner
[decision-01](work/DESIGN-AUDIT-01/decision-01.md) adopts CORE as the target direction and answers PROXY-01:
refuse every Proxy at capture. Adoption ships nothing; the implementing packets change the canonical pages.
Limits:
- The audit itself changes no code and releases no held claim. Owner decisions select direction;
  the implementing packets must establish it.
- Per-option reconciliation closes by reading. Its checkers catch omissions, not wrong prose.
- Realm hardening is evaluated, not guaranteed. A declaration made before the binding starts remains
  outside every check that reads only the global object.
- Probes ran only on Node v25 and v26; no other engine was tried.

**Maintained packet evidence tooling.** TOOLS-01 answered how to check a packet's exact source and
historical evidence while keeping observations, credit and acceptance distinct. It now provides:

- A verifier for B/C/H identities, administrative file sets, preserved source and accessible evidence;
  a provenance inventory of 1,549 origins; and one composition for the declared checks.
- An isolated mutation runner with passing controls, reached witnesses and qualifying probe assertions,
  plus negative controls for the tooling's own refusal and comparison rules. Target-set observations
  remain separate and earn no kill.
- Revalidation of 154 earlier origin mappings: 107 close through checked routes and 47 remain
  explicitly transferred. The 1,395 origins it left pending went to TOOLS-02, which disposes of them (below).
- A conservative intrinsic-contact register, attributed held witnesses and an advisory report of open
  origins in touched areas. The accepted corpus retains 49 preserved members and 15 target readings;
  it claims zero adoption kills.

The lesson is to require positive evidence before granting credit. Successive attempts to recognize
only dangerous syntax missed combinations that still reached a credited result. The accepted rule
holds every recognized intrinsic reference in the declared run set, with no safe-position exemption,
and checks the path from recognition through every credit consumer.

Status: independently accepted and [integrated](work/TOOLS-01/integration-01.md) at `8f829003`
(PR #45). Limits: this is development tooling, not a Kernel capability,
complete historical-corpus adoption, a sound analysis of arbitrary JavaScript, a hold release or an
E1 result. The advisory report blocks no packet. Live-provider, large-memory/timing and the recorded
known-base-failure profile were not run. The repository verification floor is now Node 26.10+;
this does not change the supported SDK's runtime declaration.

**A read census that unrelated files do not churn.** TOOLS-02's range 1 answered two questions. Can the
preserved-test read census stay valid when unrelated files are added, while still catching a real change to what
a test reads? Can any fixture be written from an unclean tree? The evidence tooling now:

- records each preserved test's reads by form. A named or fixture read keeps its identity at C; any other
  enumerated read is recorded by its walk root. Adding an unrelated file or test no longer invalidates the table.
- expands recursive listings for identity, compares them at the pin, and gives listing entries their type.
- admits only an explicit matrix of traced read calls. Any other traced call refuses preservation of its test.
  So do a recursive listing that crosses a symlink, a path that is not a Git entry at C under its exact spelling
  (rule P), and an options object whose prototype is neither `Object.prototype` nor `null` (rule O).
- refuses every fixture-writing operation in a checkout with entries not tracked at C, and makes a new
  `regenerate` operation the only writer of the preserved table. A bounded census classifies the tooling's
  writers.

The correction refused seven formerly preserved `mcp-boundaries` members, leaving 23 of 1,272 members preserved.
Their two origins went to range 4 for revalidation ([owner choice 03](work/TOOLS-02/owner-choice-03.md)); no other
member changed status.

The lesson from its review history is to state the threat model before the design. Each correction closed the
last counterexample, and the next review found another access form one step further on: a deeper listing, a
symlink, an array glob, a case variant of a path, an inherited options prototype. The drift ended when the owner
made the census's threat model cooperative test code and recorded evasive forms as a limit
([owner choice 05](work/TOOLS-02/owner-choice-05.md)).

Status: range 1 is independently accepted at H `34ab91a5` and [integrated](work/TOOLS-02/integration-01.md) at
`4015599e` (PR #59). Limits:
- Range 1 is part of TOOLS-02, not the whole packet. It changed neither the origin corpus nor the hold register,
  apart from the two transferred origins above. Ranges 2–4 (below) deal with both.
- The census assumes cooperative test code. A test written to hide a read from the trace can keep preservation
  credit (017 L-18). Reads the tracer cannot see, such as native or module-loader reads, are outside it.
- One value-cost registry case may exceed its 900 s timeout on a loaded local machine (L-16). The Packet verify
  CI run at range 1's C passed it.
- This is development tooling. It changes no Kernel behaviour, claim or hold, and gives no E1 result.

**The inherited evidence corpus, disposed of.** TOOLS-02's ranges 2–4 answered three questions. Can a mutation kill
be shown to come from the named test's own assertion? Can the hold register agree with the claims the owner has
released? Can every origin TOOLS-01 left open get one checked disposition? The evidence tooling now:

- credits a target-set kill only from a witnessed assertion of the named test, run in its own process, which binds
  the file and the full test name. Forged frames, rethrows across tests, hooks, and production code that names
  `AssertionError` earn nothing.
- marks hold-register entries matched only by a released claim (V-ENV, V-D1, Proxy, re-prototyped built-in) as
  `unread`, unless an entry has its own reading. An unread entry earns no credit and assigns no semantic limit, and
  the corpus check refuses any mismatch. No entry is held. At the reviewed C, 1,174 of the 1,186 entries are unread
  (017 L-17).
- gives each of the 1,549 origins exactly one disposition:
  - 269 are closed under P1;
  - 1,280 are retired by a declared rule: 793 covered elsewhere, 395 not a counterexample, 71 superseded and 21
    recorded limits.

  Retirement earns no credit and deletes no evidence. The reviewer drew a seeded sample of 150 retired origins and
  found 0 unsafe errors (bound 3). Both relevance samples of 10 found every binding relevant.
- extracts 16 new regression tests, in `origin-regressions`, `control-observation`, `nondisclosure` and
  `builder-docs-anchor`, and 152 adoption cases with 179 mutants. All the mutants are killed in one complete pass
  within the owner's 1,200 s cap.

The lesson from its review history is to state a figure taken from regenerated evidence together with its source.
The docs copied the register's unread count by hand at one checkpoint. The corpus was then recomputed, the count
moved from 983 to 1,174, and nothing compared the two. Current prose now cites the corpus report's rows and pins the
figure to the revision it was measured at.

Status: ranges 2–4 are independently accepted at H2 `0c2573eb`, by review 06 over review 05. Their
[cleanup](work/TOOLS-02/cleanup-02.md) is complete, and they are [integrated](work/TOOLS-02/integration-02.md) at
`3475d5d6` (PR #64). Limits:
- Some closures rest on reading, not on a mechanism. 98 family members close through `covered` pointers and 114
  through shared mutation routes, at about S5's strength. Review 05 mutated 12 sampled `covered` members, and each
  had a pointer that failed.
- The triage is audited by sampling, not exhaustively. The audit found three minor errors in 150. Closure context
  is one hop by design, so it reads less than TOOLS-01 did.
- Unread register entries carry no credit until a packet reads them (L-17).
- This is development tooling plus regression tests. It changes no product source, Kernel claim or hold, and gives
  no E1 result.

**Metered value refusal cost.** K1.1-correction-03 answered whether refusing a live value can be
proven to cost no more than accepting one at the limits, and whether capture can refuse Proxies and
re-prototyped built-ins instead of silently projecting them. The private Kernel's in-process capture
now:

- charges every operation it performs on a caller value to one work meter per root, with budget
  B = 3 × 1,048,576 units. No accepted value needs more, so the meter never refuses a valid value.
  Capture stops at the first unit past B, and nothing but unwinding runs after a stop.
- refuses every Proxy before any other look at it, at every depth and on every root consumer.
- refuses re-prototyped built-ins with internal slots by engine type checks before listing any keys,
  including null-prototype Maps, Dates and typed arrays, arguments objects and raw JSON.
- finds cycles in constant time per visit, so refusal work no longer grows with nesting depth.

Accepted values, canonical bytes and diagnostic weights are unchanged. The owner released the V-D1 and
classification holds on that basis ([hold release](work/K1.1-correction-03/hold-release-01.md)).

The lesson is to size the evidence to the claim. The production change is about a thousand lines in two
files. Review 01 found one real production defect, while reviews 02 and 03 found none: their findings
were about the evidence tooling, which grew far larger than the code. The owner
then limited blocking findings to real production defects and false current claims, and recorded the
deliberate limits in [017](017-known-limitations.md). That rule now applies to every packet (006
working principle 6).

Status: independently accepted at H `4b121d7b` and integrated at `b976f3a3` (PR #48). Limits:
- The bound is metered work, not wall-clock time. Four engine residuals (R1–R4), host interceptor
  objects and request-wide totals are stated limits (017 L-03–L-07, L-13).
- Re-prototyped built-ins without a cheap engine predicate (WeakRef, Temporal, Intl, iterators and
  others) are still accepted as plain data (L-08). A Proxy request envelope can still run caller code
  between root captures (L-09).
- The in-process binding has a cooperative contract; it is no defence against hostile code in the same
  process (L-02). V-ENV is now claimed for the bytes core only; BINDING-01 (below) moved capture out of the Kernel.
- The static checks are bounded syntactic guards, and mutation credit covers a declared assertion
  vocabulary only (L-11, L-12). The reviewer's run of the full verify failed on a census difference,
  which TOOLS-02A has since closed.

**A bytes-only Kernel value core.** BINDING-01 answered whether the Kernel can admit values without
trusting caller objects or the globals present at call time. The private Kernel now:

- takes each value root as a `Uint8Array`, copied into Kernel-owned storage on entry;
- validates it with its own strict canonical parser, which refuses invalid UTF-8, duplicate keys and any
  spelling other than the canonical one, using intrinsics captured at load;
- produces bytes identical to the earlier `canonicalize@3.0.0` identity over the accepted corpus;
- has an internal transport adapter that refuses any root over 8 MiB before decoding it.

Live-value capture, with its Proxy and brand refusals and its work meter, moved unchanged into
`packages/sdk` as an internal, unexported wrapper.

Status: independently accepted at H `b7a24c79` and integrated at `cd8d9250` (PR #53). Limits: the wrapper
keeps K1.1-correction-03's cooperative limits (017 L-04–L-09) and is Node-only. Realm hardening is not done
(L-01, narrowed to the wrapper). The decoder has no metered cost bound (L-14). The supported SDK surface was
unchanged until K1.4, whose accepted bridge exports the wrapper behind an L-01 startup check (above). The owner
released the V-ENV hold for the core on 2026-10-22; the wrapper makes no V-ENV claim (L-01).

**One owner for Kernel state.** COORD-REFACTOR-01 answered whether the coordinator can stop writing accepted
state itself, so that later packets add behaviour as new plan variants. The private Kernel now:

- forms each state-changing decision, refusals included, as one frozen, data-only plan of a closed union;
- applies plans only in `KernelState`, which holds the records privately and refuses a plan whose Execution
  changed after the plan was formed;
- gives the coordinator read-only readers, and a module rule check denies raw state access anywhere else.

Behaviour without engine faults is unchanged: every complete-decision scenario and both sweeps pass as before.
By [owner choice 01](work/COORD-REFACTOR-01/owner-choice-01.md), a decision or report whose build faults now
commits nothing. A faulting `dispatch` or `submitInput` no longer consumes a position or an Activation ID, and
a faulting delivery report leaves its row pending.

The lesson from its review is that a fault argument in a design needs a fault test. Review 01 found that a
creation-key fault left an Execution findable but unlisted. The design had considered that split and argued it
away.

Status: independently accepted at H `23c8919f` and integrated at `d17ea6d1` (PR #56). Limits: plan selection
and refusal precedence stay semantic claims, checked by the oracle and the suites (017 L-15). The structural
checks are bounded syntactic guards (L-11). The supported SDK is unchanged.

**A smaller current documentation tree.** DOCS-CLEANUP-01 answered how to preserve closed evidence
while making current guidance easier to find. The sealed archive and relocated active fixtures now
exist. The packet is accepted, integrated and owner-closed. By the owner's choice the archive is
kept locally only. [Archive](archive.md) records its verification and the Git fallback. This establishes no Kernel capability or gate
result.

**Bounded value-capture refusal.** K1.1-correction-02 answered whether a small shared object graph or
an oversized scalar could make refusal require unbounded Kernel traversal. Capture now charges each
occurrence while reading and bounds scalar/key scanning and descriptor classification. The work is
accepted, integrated and owner-closed. Its broader V-D1 claim, that refusing costs no more than
accepting at the limits, was held when some refusals were shown to cost more than the costliest
acceptance; K1.1-correction-03 restores it as a metered bound (above). Host
enumeration and caller callbacks remain outside the Kernel traversal bound. This implements neither
tombstone retention nor a wire decoder.

**An explicit product sequence.** PLAN-01 records the owner's direction: build the Kernel/Driver
foundation first, then ArrokothI's own Agent and Workflow systems. It also records packet preparation
obligations. The plan is accepted, integrated and owner-closed; it implements no runtime feature.

## The next few steps

K1 is closed. K2.1 is integrated with a verified [receipt](work/K2.1/integration-01.md);
the owner next discusses/closes its result. K2.2a, the operation contract, is integrated with a
verified [receipt](work/K2.2/integration-01.md); the owner next discusses/closes its result. K2.2b, authority and admission, is released
([release 02](work/K2.2/release-02.md)) and not started. The accepted benchmark E1 is available, with its three declared exclusions
still assigned to K2.4's K2/E2 gate. Neither K2.1 nor K2.2a recaptures E1 or closes K2.
The evidence.md rewrite remains a separate task after K1 closure. Earlier packets' separate
owner-closure records and K1.3's supported-entry fixture confirmation remain as recorded.

Carry forward:
- the historical Node 22.22.3 legacy Effect-test cancellation limitation, distinct from TOOLS-01's
  accepted Node 26.10 verification and host-handle test fix;
- the reference review's five non-blocking P3 observations and its authentication limit;
- the limits stated in the K1.2-correction-01 report and review: finite sweeps, and runs on Node 25 only, with no
  Node 22 run (the poison sweep needs Node 22.15 or later);
- the audit review's three non-blocking P3 intake items for TOOLS-01 or the successor corpus, listed in
  the cleanup record;
- TOOLS-02 review 05's three P3 notes and its design 06 §5 note, listed in
  [cleanup 02](work/TOOLS-02/cleanup-02.md);
- K1.4's owner item O-3 from its [Layer-3 check](work/K1.4/reference-check-01.md), answered by
  [K1.4-gate brief 01](work/K1.4-gate/brief-01.md) decision 2: the scheduled `evidence.md` rewrite is a separate
  mental-model task once K1 closes; this packet does not trigger it (O-2 was taken in round 6);
- K1.4 review 06's P3 observations R6-OBS-01..03, listed in [cleanup 02](work/K1.4/cleanup-02.md): the
  round 6 spec's fresh-clone ordering sentence and two L-22 wording items in the quick start and the
  `humanWaitDeadlineMs` doc comment.

Their scope remains in the ledger's pinned reviews. The cited external result is bounded K1 evidence;
it establishes no K2/K4, real-Driver, durability, isolation or model-quality result.

## Maintaining this page

Rewrite this account in place when accepted results change. Keep a checked-revision snapshot,
current status table, concrete achievements and the next few steps. Explain the question answered,
what exists, its status and its limits; keep review rounds in packet records, decisions in 007 and
implemented capability in 002. Do not turn preparation, acceptance or cleanup into integration or
successor release.
