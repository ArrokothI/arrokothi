# K2.1 — design check 02

**Verdict: APPROVED.** Design 02 resolves D01-CHK-01 through D01-CHK-07 at the design level
under owner choice 01. The bounded review found no new actionable defect in those changes.
This approves the proposed mechanism and closing checks, not an implementation or a passing
test run. Owner choice 01 is applied as decided; unchanged design-01 work is not re-reviewed.

## Identity, scope and access

- Date: 2026-12-02, America/New_York.
- Reviewer: the owner's delegated Codex desktop design-check session, GPT-6. This session did
  not author either design or owner choice 01.
- Reviewed revision: `c32c19f09329181d3558ac47f22dc1b07ab7f58d`, fetched from and verified against
  `origin/claude/k2.1`. Its change from parent `a7b722411e242367ab57ad9daf82ea4818b407df` is
  only `design-02.md`.
- Governing decision: [owner choice 01](owner-choice-01.md), at that parent. Prior findings:
  [design check 01](https://github.com/ArrokothI/arrokothi/blob/c095cb95315e8ffa815ddb714aa02edf7fca7982/docs/development/work/K2.1/design-check-01.md).
  [Design 01](design-01.md) is unchanged from `e4064a427dda31def83b5dbe0a2d838f5fc72ca1`;
  its referenced mechanisms were read only to interpret design 02's replacements and additions.
- Integrated base B named by the design: `4c66af477f4380cd33101ecdc1fbc441ef04728c`.
  Review branch: `codex/k2.1-design-check-02`, created directly from the reviewed revision.
- Scope: closure of the seven prior findings according to owner choice 01, and defects introduced
  by the changes. This is the pre-build design check under
  [006](../../006-development-process.md#packet-lifecycle), not a C/H acceptance review,
  packet-status change, integration or successor release.
- Access: repository Markdown and Git metadata only. No implementation or test source was read;
  no runtime tests, source probes or compiler checks were run; `~/.claude/projects` was not read.
  Assertions about existing statement order, matching helpers and public declarations remain
  implementation premises to verify at build/review, not facts independently established here.

The reference index, relevant Outcome/replay, wait, action and lifecycle contracts, development
front door, baseline, process and L-28/L-41 supplied context for the changed obligations. The
research reading map's plan/apply, evidence-tooling and Spark failure-shape material was background
only; no external project's implementation or current status is used as acceptance evidence.

## D01 finding disposition

**Resolved (PASS)** below means the written design and its specified checks answer the prior
finding under the recorded owner decision. It does not mean those checks have been implemented
or executed. Section and line references are to [design 02](design-02.md) at the reviewed SHA.

| Finding | Disposition | Evidence and closing check |
|---|---|---|
| D01-CHK-01 | **Resolved (PASS)** | Owner decision 1 is adopted explicitly in §1, lines 19–24: fault-free in-process coherence plus the bounded L-28 prefix claim, without claiming a transaction. Lines 26–51 distinguish replay publication from exchange resolution and specify inspection, replay, pending, direct-attempt and later-decision behavior for Pre/Post/complete. A retained incomplete Outcome remains ineligible; cancellation makes it terminal. Lines 53–70 retain the existing observation and add intent/binding/attempt views, pending sets, direct probes with admission/adapter counts, negative controls, oracle mutations and the clause-(3) ablation. The sweep therefore has an explicit discriminator for an attempt or send from an incomplete Outcome. |
| D01-CHK-02 | **Resolved (PASS)** | §5, lines 132–158, places a per-Effect in-flight guard before the admission callback, returns `admission_in_progress` on same-Effect re-entry, clears the guard in `finally`, and creates no accepted row or ordinal before admission. It rechecks eligibility after the callback. Named tests cover repeated same-Effect calls, other-Effect re-entry, refusal/throw and guard reuse, cancellation/failure during admission, and adapter-time re-entry. The prior impossible expectation of an already-existing row during the admission callback is replaced. |
| D01-CHK-03 | **Resolved (PASS)** | §6, lines 165–187, binds each report to immutable Execution/Effect/attempt identity and requires the exact pending row. The two-pending trace reports E1 while E2 remains pending, reverses the order, repeats across Executions sharing a key/ordinal, and covers duplicate and terminal late reports. Reports preserve the other row, intents, bindings, dispatch eligibility and attempt count. The external-commit-then-`failed` fixture explicitly requires one invocation, `already_attempted`, continued completion refusal and `evidence: "none"`; operational failure cannot imply external failure or permission to retry. |
| D01-CHK-04 | **Resolved (PASS)** | §7, lines 191–204, crosses all four named content faults with missing/retired authority, three stale-coordinate cases and cancellation. It checks the early classification and absence of content detail in both returned and retained refusals, then exposes the content issue in a fresh authorized equivalent. It addresses cancellation-loser retention and hidden destinations explicitly. §9, lines 232–234, preserves scoped accepted replay without the old grant after cancellation. This tests confidentiality separately from zero sends. |
| D01-CHK-05 | **Resolved (PASS)** | §2, lines 74–92, specifies the private declaration, conflict/unknown-key refusals and content identity, then lowers the reference to an inert internal slot with a frozen `EffectBinding { generation, dependencyIndex, proposalKey, effectId }`. Binding and intent publish together in the retained Outcome, including immediate wait retirement. No correlation equality or general fourth selector is selected; the slot and record are explicitly replaceable by K2.3. The identity-separation/refusal checks retained from design 01 are read with this replacement representation; §3 and the closing table require live and retired-at-registration binding checks. |
| D01-CHK-06 | **Resolved (PASS)** | §3, lines 96–105, limits the no-result-ingress statement to Effect dependencies and preserves mixed-wait input wakes. Tests distinguish queued input at registration, input arriving during a live mixed wait, and spoofed input that cannot wake an Effect-only wait. A wait deadline yields `READY`; an Execution deadline cancels. Binding and completion responsibility survive both. §8, lines 210–217, carries the owner's completion/failure decisions without treating expiry as settlement. |
| D01-CHK-07 | **Resolved (PASS)** | §4, lines 109–128, withdraws the new public-class methods and returns the three Effect controls through the internal factory's separate facade. The test plan compares runtime exports, prototype/static members and constructor arity, full exported structural declarations against B, ordinary-construction getter behavior and Effect refusal, and factory/installer/SDK import paths. The baseline declaration snapshot is independently regenerable. Hiding a module alone is no longer the claimed proof of an unchanged public surface. |

## Changed-mechanism interactions

**Partial publication versus later dispatch.** The new argument does not infer completion from
the presence of a receipt or replay record. In the declared Post prefixes, the originating exchange
is still open. Exact replay returns the retained record without completing the interrupted commit;
a different Outcome conflicts; takeover retains the same logical exchange; dispatch cannot replace
an unresolved exchange. Cancellation can close it but also trips the terminal fence. On those stated
transitions, neither condition can turn the incomplete intent into dispatchable work. The guard must
compare the originating logical exchange, which takeover preserves, rather than mistake a changed
writer epoch for a new exchange. This follows the design's exchange wording and the
[canonical retry/takeover distinction](../../../../mental-model/mechanisms/execution-cycle.md#retry-versus-takeover).
The argument stays within the declared fault model and does not claim rollback or arbitrary
host-fault containment. Verifying its apply-order premises and the full prefix observations belongs
to the build, as §1 specifies.

**Binding versus wait eligibility.** The all-null slot is an internal placeholder for an already
validated Effect reference, paired with its separate binding; it is not permission for callers to
submit an empty ordinary W-1 alternative. No eligibility or successor logic consumes the binding,
and the written design gives the slot no matching behavior. Consequently mixed waits continue to
wake through their input subscriptions, while an Effect-only wait receives no synthetic result.
Retaining the binding in the Outcome rather than solely in the live wait preserves the relation
when registration immediately retires. This implements the owner's provisional representation
without deciding K2.3's result-Event format or changing the public declaration types.

**Callbacks versus attempts and reports.** The guard protects the admission callback interval;
post-callback validation protects against a callback that terminalizes the Execution. Once the row
exists, the one-attempt check protects adapter-time re-entry. Reports address the immutable original
row even when another Effect is pending or the Execution has ended. The added `evidence: "none"`
describes the absence of external-result evidence, while handoff remains operational reporting;
neither field discharges the retained intent. These changes fit together without importing K2.2
production admission or K2.3 settlement.

**Owner decisions carried through the changes.** §8 preserves the OPEN marker and records the
working dispatcher answer in 002; keeps completion blocked while intents exist; separately refuses
new Effects on `fail` while retaining earlier intents; allows late reports but no new terminal
attempt; and keeps test admission separate from receipt-bearing production admission. The scoped
claims inventory retains all three owner-approved exclusions, the mechanism-page Status convention
and L-41's distinction between public K1 evidence and private Effect-mode evidence. §9 also carries
the unchanged pinned-path check and runs into the build. These are implementations of decisions
6–10, not reconsiderations of them.

## New findings

None within the declared review scope. No D02-CHK finding or required change is opened.

## Validation and handoff

This review compares the pinned records and reasons over their stated transitions. It does not
re-certify unchanged design 01, existing K1 source behavior, or the eventual implementation. The
build still has to execute the specified fault sweep, re-entry/report/confidentiality/wait tests,
public-surface comparison and pinned-suite checks, and maintain the affected documentation.
That work is the approved plan, not an outstanding design finding.

Review payload: this file only. Artifact validation checks all seven disposition rows, local
Markdown link targets/anchors and `git diff --check`; Git checks bind the branch parent to the
reviewed revision and compare the pushed commit with the remote branch SHA. No third-party code,
tests, assets or dependencies are copied, adapted or introduced by this review.
