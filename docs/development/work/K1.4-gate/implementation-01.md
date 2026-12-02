# Implementation report — K1.4-gate, round 1

## Identity
- Implementer: Codex, GPT-6, 2026-12-01 (America/New_York); implementation support agent performed a read-only documentation self-check, not acceptance.
- Packet/parent: K1.4-gate / K1. Contract: [brief 01](brief-01.md), owner's five accepted answers, blob `dc2c4f258cf5e9bced276126796cf90f97547d5e` at B; [release 01](release-01.md). No design note/check (decision 3).
- Governing 006/008 baseline and base B: `19f6927977390c70b45058f02798531ef1e83e86`, origin/main after release merge PR #73. The owner confirmed the merge during this session; it was fetched and verified before branching.
- Branch: `codex/k1.4-gate`; configured origin: `https://github.com/ArrokothI/arrokothi.git`.
- Prerequisite K1.4-candidate: ACCEPT H `a734d03a9eb352bd29988bff1a68d9d6ca9bb2d3`, integrated `e0064da4820579b89faca44316053171ab4ab63c`; [receipt](../K1.4-candidate/integration-01.md). Benchmark prerequisite is bound below.
- Final payload C: `e5e4cefc8f53a4780e7a76504f270b4e71e1af07`. Previous reviewed H/review: none. Candidate H is the commit containing this report; full H belongs in the external handoff.
- State at H: WAITING_FOR_REVIEW. Fresh C was clean before and after validation. Only declared administration follows C; push pending at report writing, to be verified externally.
- Exact C..H allowlist: `docs/development/007-work-packets.md` (only this packet's status/report link), this `implementation-01.md`, and these files under `validation-01/`:
  `MANIFEST.md`, `SHA256SUMS`, `c-clone.log`, `c-npm-ci.log`, `c-environment-before.log`, `c-npm-test.log`, `c-architecture.log`, `c-builder-docs.log`, `c-doc-checks.log`, `c-state-after.log`. All attachments are output/identity records, never scripts or evaluator rules.

## Changes and coverage
- Ownership: development gate/evidence administration. Payload edits 002, 007, 014 and 017, adds raw observations, and changes no Kernel, SDK, fixture, benchmark code, dependencies or specification. Cumulative review is B..H.
- 012 methods: external evidence/gate (identity, attribution, reproducibility) and process/documentation (role/status transitions, bounded live-page search, links and Git scope). No new oracle, semantic/race search, Driver benchmark or mutation-registry claim is appropriate to this records-only brief; existing tests remain intact.
- Layer 3: [evidence attribution](../../../../mental-model/mechanisms/evidence.md#attribution-and-gates) already owns the relevant rule; no semantic change or new specification status. The evidence rewrite remains a separate task after K1 closes (decision 2). Guides/skills and all tests are unchanged; no legacy code or dependency is retired.
- Whole-packet self-review found stale live E1 assertions in 007's introduction and 014's next steps, plus already-resolved O-3 wording. Corrected those dependents while preserving dated history and candidate-local attribution.
- Self-found validation defect: the first payload `d181f760c9ebf32f89466dd3719e54cc3227d6d3` linked an evidence directory; builder-docs requires a file. Final C links the three evidence files. The initial 5,322-pass test run and failed builder check are retained as `superseded-c-*.log`; final validation below is entirely rerun at final C.
- No prior packet finding or accepted design is reopened; no new counterexample/corpus item, semantic correction, unresolved obligation or stop condition. No benchmark diagnosis or subject-checkout modification was performed.

## External decision and evidence identities
- Benchmark E1's **ACCEPT** is [review 09](https://github.com/ArrokothI/benchmark/blob/7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed/docs/development/work/E1/review-09.md), decision commit `dfe0de67eb5a4aa1acb1b46c59d40c7d73379761`, binding H `9f8a81a67cdbea48307ae02fcf839abaad3c927d`.
- Integration PR #2: `38ff10f8fd51ef5aff724f773a5996acbe26f9d1`; benchmark main after PR #3: `7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed`. Receipt: [`docs/development/work/E1/integration-18.md`](https://github.com/ArrokothI/benchmark/blob/7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed/docs/development/work/E1/integration-18.md).
- Subject pin: `sha256:c06ba3f5d8fdac990752685197c22c990ef4958a0c43557af82930b2fedbff3f` (`fixtures/e1/kernel-subject-pin.json`, `kernelSubjectPinHash`).
- Fixture pin: `sha256:0fc902abf9011fc14a977a83f1576f572dc205e1ec64eea11201f5063402e093` (`fixtures/e1/kernel-fixture-pin.json`, `kernelFixturePinHash`).
- Fixture preparation and the external ACCEPT pre-exist this packet. This implementer freshly verified the records and ran the existing benchmark-main evaluator; neither a local test pass nor this rerun supplies independent ArrokothI acceptance.

| Criterion | Implementer assessment and distinguishing observation |
|---|---|
| KG-1 | PASS: fresh benchmark clone resolves all four cited benchmark SHAs and `merge-base --is-ancestor` exits 0 for each against main; both pin fields equal the full hashes above. [Identity log](validation-01/kg1-identities.log) includes review and receipt bytes. |
| KG-2 | PASS: `git diff --name-only e0064da4 19f6927977390c70b45058f02798531ef1e83e86 -- packages/kernel tests/conformance package.json package-lock.json` exits 0 with 0 stdout bytes. [Log](validation-01/kg2-pinned-paths.log). |
| KG-3 | PASS: fresh-clone `npm ci`, then the supplied-subject `npm run validate:e1`, exit 0; `ZERO_VIOLATIONS_IN_K1_SCOPE`, 12 PASS / 0 FAIL / 0 REFUSED in scope and 3 excluded REFUSED; recapture and invariant report byte-identical. [Run](validation-01/kg3-validate-e1.log), [before](validation-01/kg3-environment-before.log), [after](validation-01/kg3-state-after.log). |
| KG-4 | PASS: 007's packet and K1 milestone rows record the positive bounded gate decision while retaining independent acceptance as the closure condition. The three exclusions and D01-CHK-04 remain K2.4's K2/E2 obligation; the benchmark calls those exclusions E1's K2 extension. 017 L-45 links L-E1-01/L-E1-02 and states fake-Driver/one-host limits; 014 agrees. |
| KG-5 | PASS: every hit in the repository-wide search outside work is classified below; stale live summaries are corrected or point to 007. Specification pages gain no status. [Fresh-C search/link/scope log](validation-01/c-doc-checks.log). |

## KG-5 bounded search classification
`git grep -n K1.4-gate -- ':!docs/development/work/**'` at C: 26 matching lines in 7 files; none in `mental-model/`. Numbers below are C lines and remain the same in H; H only changes 007's status/report link. Paths are relative to `docs/development/` unless stated.

| Hits | Classification / disposition |
|---|---|
| `002-implemented-kernel-baseline.md:1000` | Live evidence statement updated; review/closure points to 007. |
| `007-work-packets.md:7,724,759` | Live introduction, authoritative packet row, milestone row updated; no self-acceptance. |
| `007-work-packets.md:411,425,427,450,482` | Scope, heading, gate ownership and dependencies; retained. |
| `007-work-packets.md:722,723` | All dated K1.4/K1.4-candidate history, including past PLANNED statements, retained unchanged. |
| `014-owner-progress-summary.md:3,12,34,35,186,423,426,428,445` | Live snapshot, bounded result, next review step and owner decision updated. |
| `014-owner-progress-summary.md:150` | Accurate bridge-versus-E1 attribution retained. |
| `017-known-limitations.md:117,119` | L-43 points to 007; L-45 adds the owner-approved external evidence limits. |
| `research/2026-11-14-apache-spark-lessons.md:525` | Explicit dated research snapshot retained. |
| Repository `tests/conformance/k0-candidate/README.md:8`, `verdicts.test.ts:10` | Accurate local-run disclaimers; outside live-doc scope and inside pinned paths, unchanged. |

## Validation and interpretation
- Requested local verification in a fresh `--no-hardlinks` clone detached at final C, after its own `npm ci`. Reproduction command: `npm test && node --test --experimental-strip-types tests/conformance/architecture/*.test.ts && npm run check:builder-docs`. No packet-specific verification spec/CI run was added; the owner explicitly requested fresh-clone local commands.
- Toolchain: Node v26.10.0 and npm 11.19.1, Darwin arm64/macOS 26.6.2; Node directory `/Users/rex-shih/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin` first in PATH. Benchmark invocation: `ARROKOTHI_K0_CHECKOUT=~/Documents/ArrokothI/e1-subject-e0064da4 npm run validate:e1`; the subject stayed clean at the pinned integration.
- Final-C summary: all commands exit 0; `npm test` 5,322/5,322 (570 suites), architecture 390/390 (39 suites), both 0 failed/cancelled/skipped/todo; builder-docs 75 Markdown files, 2,391 local links/anchors, 58 public package imports.
- `git diff --check`, changed local file links/anchors, and unchanged `packages/`, `tests/`, `scripts/`, manifests and `mental-model/` all pass. Logs, commands, environment, exact revisions and SHA-256 digests are in [validation manifest](validation-01/MANIFEST.md).
- Not run: typecheck, separate eval/live-provider, isolation/durability and standalone registry campaigns; no changed code or claim calls for them. Kernel and benchmark `src/e1` source were not inspected; `~/.claude/projects` was not read.
- Strongest remaining limits: cooperative operator, unknown original-capture timing, offline fake Driver on one host; the three exclusions remain REFUSED. No K2/K4, real Driver, persistence, isolation, production-readiness or model-quality result. 017 L-45 carries these bounds.
- Third-party incorporation: none. Existing locked dependencies were installed only in disposable verification clones; no third-party source was copied/adapted and no dependency/service was added or changed. Install warnings remain in raw logs; no new legal-clearance claim.

## Handoff
Ready for the owner-selected fresh Claude review of KG-1 to KG-5. This is implementer evidence, not acceptance. External handoff supplies full B/C/H and the verified advertised push SHA; temporary clones are removed after handoff preparation. Owner integration/discussion and successor release remain separate; `next_release: none`.
