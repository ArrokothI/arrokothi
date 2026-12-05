# K2.2a — integration receipt 01

Recorded 2026-12-05 (America/New_York) by the owner's delegated Claude Code desktop session
(`claude-opus-5-5`), the same session that wrote [cleanup 01](cleanup-01.md).

## Verified integration

- Base B: `f06255adea229d1764c8264e2f0340ae74ab642a`.
- Payload C2: `6b733723ccb5c472ae5dbd6b22e148dd875c369a`.
- Accepted H2: `5c038a6e1239e97cd493995ef160361f5e3ee9cd` ([review A-02](review-a-02.md)).
- Review commit: `7e1970f7d0385a8afdf9f824b0affd95b4c6bac2`.
- Acceptance record A: `60dea71445dfff239a4a921f8fdfec960a9f5942`.
- Cleanup head: `660e96d179337d7156143f6bc553801da66efdb4` ([cleanup 01](cleanup-01.md)).
- Integration commit and observed remote main: `7ccf588bd00214b5295cb26704a05a546a6978f8`,
  [PR #80](https://github.com/ArrokothI/arrokothi/pull/80). GitHub reports the merge at
  2026-12-05 20:05:07 UTC.

Fetched remote main and verified both merge parents: B and the cleanup head. H2 and A are
ancestors of the merge. The integration tree equals the cleanup tree exactly
(`2b0f2c8b21421faaf75856a3361504787707e27d`; `git diff` between them is empty), so there is no
substantive difference. H2..A contains only review A-02's files and the K2.2a acceptance row in 007.
A..cleanup contains only the cleanup record, its 007 link and the separate 014 update. Acceptance
remains bound to H2, not to this receipt or the merge.

## Owner instruction and remaining scope

After the cleanup handoff, the owner said: “Merged on GitHub; write the integration receipt”. This
records the reported merge and requests its verification and receipt. K2.2a is independently
accepted and integrated. No owner discussion, explicit owner closure, discussion waiver or successor
release was provided by that instruction; none is inferred. `next_release: none`; K2.2b remains
PLANNED and unreleased, and K2 milestone closure remains with its later gate.

The understood result is a declared operation contract inside K2.1's internal test factory: an
in-house interpreter for eleven JSON Schema 2020-12 keywords, refusal of every other constraining
keyword at declaration, a catalog that pins each revision to a contract digest, and two contract
checks around the named test admission, so an invalid request is refused permanently with zero
adapter calls. Grants, consent and production admission remain K2.2b's; result ingress and
settlement remain K2.3's. The remaining concern is 017 L-46–L-52: no containment of the internal
factory, inert Effect-only dependencies, no admission receipt or evidence, a lossy legacy schema
path, a finite but large check cost, and contract tests outside `npm test`. No durability,
real-Driver fidelity or Agent/Workflow quality is claimed. No review finding remains open.

## Validation and process retro

Cleanup 01's fresh-A validation remains applicable to the runtime payload: Node 26.10.0,
`npm ci --ignore-scripts`, 5,595 repository tests, 364 focused contract tests, typecheck and
builder-docs all passed. Full
[Packet verify run 47519556132](https://github.com/ArrokothI/arrokothi/actions/runs/47519556132)
at C2 passed 21/21 and was inspected, not rerun. Integration is tree-identical to cleanup; no
runtime suite is repeated for this status-only receipt. Local links, whitespace and administrative
diff scope are checked. No third-party material is incorporated and no dependency changes.

The process retro is in [cleanup 01](cleanup-01.md#process-retro-and-handoff): two
implementation-review rounds to ACCEPT after three design rounds; 16 design-check findings, three
evidence P2s and two records items; no verdict flip. The change to try is pairing each enforced
branch and required negative observation with the one-site ablation that must fail, in the design
note.

Next owner action: discuss/close K2.2a when satisfied and separately decide whether to release
K2.2b. This receipt is an administrative follow-up for integration; it never names its own containing
commit.
