# K2.2a — correction brief 02

Correct the same released packet K2.2a on `claude/k2.2a`.
Base `f06255adea229d1764c8264e2f0340ae74ab642a`; reviewed H
`53bd076a939268d84e46988988c49106cc37195d`; review record
`docs/development/work/K2.2/review-a-01.md` on `codex/k2.2a-review-01`
(use the verified review commit supplied in the reviewer's handoff).
Open findings: K22A-R01-01, K22A-R01-02, K22A-R01-03. Required outcomes and
counterexamples are in that record. Owner supplemental decisions: none.
Unresolved product-semantic authority: none; any amendment to the approved evidence design
requires the owner's disposition before implementation.

Read this brief first. Answer its questions in `design-a-04.md`; get a design check when
006 requires it. Apply 006 and 012: fix the mechanism, add every counterexample to the
corpus, then re-audit the cumulative packet. Fix additional in-scope defects with separate
provenance. Use 008 for `implementation-a-02.md` and 006 for new C/H and evidence/push
handoff. No successor release.

## Goal

Make the operation contract's deterministic acceptance evidence distinguish enforcement,
identity contents and prohibited side effects from weaker implementations. Preserve C's
correct behavior and the approved packet bounds.

## Suspect design

S08's approved instance pair distinguishes strings from other types but never tests a
non-member string. The MCP revision example varies schema only and asks the same production
helper to recompute an expected hash. The manifest checks complete row execution without
carrying the required no-fetch observation into the separate MCP process. These are gaps
in what the evidence observes, despite correct current production code and passing tests.

## Questions before code

1. Which finite interpreter branches require a same-type failing instance so type checking
   cannot stand in for the declared keyword? Map existing controls and add missing ones;
   do not promise an unbounded differential-validation project.
2. How will independent MCP revision expectations cover the tag, name framing/content and
   schema bytes, including a same-length name change? How will the producer-level test stay
   independent of the production digest helper while preserving accepted intent bindings?
3. Which test process owns the no-fetch assertion for each reference path? How will a
   controlled swallowed fetch attempt make that assertion fail without any network access?
4. Which maintained tests kill the two attached ablations and exercise the side-effect
   assertion? Declare a finishable search and its limits; no new mutation-registry tooling
   is required merely to obtain a count.

## Counterexamples to retain

- Bare enum `["a"]` versus instance `"b"`, through the shared custom/MCP table and Kernel
  admission; member-string positive control; exact issue, permanent refusal, zero adapter calls.
- Omit only `inEnum` from the bare-enum branch: the maintained tests must fail.
- Two equal-length Tool names (`alpha`, `omega`), identical `{"type":"object"}` schema and
  explicit `ext.lookup` operation: distinct revisions, plus independently fixed digest vectors.
- Omit only the Tool-name copy into the digest framing: the maintained tests must fail.
- The three existing local/remote/recursive reference fixtures in the MCP process with a
  throwing fetch spy and an asserted zero count; a controlled attempted-fetch negative control.

Reproductions and original/mutated raw runs are linked by review A-01. The probe intentionally
expects the old suite to survive at H; use its mutation sites and counterexamples to show the
corrected maintained suite now fails for the right reason.

## Acceptance and scope

Close every review finding with the specified observations. Refresh the committed manifest
and counts where they change, correct the implementation report's fetch-spy claim, and run
the applicable packet verification at the new C on Node 26.10+. Independently review the
full cumulative packet, not only these additions. Keep the public Effects refusal, dependency-free
Kernel, in-house validator, immutable revisions and all owner A-03 required changes. Keep
`tests/conformance/k0` and `k0-candidate` unchanged. No K2.2b authority, K2.3 settlement or
unsolicited TOOLS/root-script redesign. The first implementation review does not itself
trigger 006's repeated-review stop rule.
