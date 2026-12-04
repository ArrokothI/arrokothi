# Implementation report — K2.2a, round 1

## Identity

- **Packet:** K2.2a, the operation contract (K22a-1 to K22a-5). Records: [release 01](release-01.md);
  [brief 01](brief-01.md) with the owner's answers; designs [A-01](design-a-01.md), [A-02](design-a-02.md)
  and [A-03](design-a-03.md); design checks [A-01](design-check-a-01.md), [A-02](design-check-a-02.md) and
  [A-03](design-check-a-03.md) (Codex GPT-6, each NOT APPROVED); owner choices [A-01](owner-choice-a-01.md),
  [A-02](owner-choice-a-02.md) and [A-03](owner-choice-a-03.md) (each "Accept all"); and
  [addendum 01](design-a-03-addendum-01.md), committed at `99e7da061812e77e5f2ecf57e03e3f5b4e174a62` before
  any code. Owner choice A-03 decision 5: the approved design is A-03 as amended by addendum 01, with no
  fourth design check. Process: [006](../../006-development-process.md), [008](../../008-implementation-report.md),
  [012](../../012-review-methods.md), [017](../../017-known-limitations.md).
- **Prerequisite:** K2.1 accepted and integrated (`fc845a3d`, PR #77; receipt PR #78); the K2.2a release
  merged in B (PR #79).
- **Implementer:** Claude Code desktop, Claude Opus 5.5 (`claude-opus-5-5`), on the owner's Mac (Darwin
  arm64), 2026-12-03 to 2026-12-04, one session continued across context compaction. Node v26.10.0 from
  `~/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin`, npm 11.19.1, Python 3, `gh`. No subagents. It wrote
  designs A-01 to A-03 and the addendum; it is not a design checker or the reviewer.
- **Branch:** `claude/k2.2a`. Base B `f06255adea229d1764c8264e2f0340ae74ab642a`, merged into the branch at
  `8369922c` (no rebase; design A-02 "Base"). Payload C `0b201575fed4f99d50ee10e478ec75e9fb02bcf5`: the build `d76709a4`; `128d922e`, which drops an extra blank line at the end of two
  new test files (the `candidate` check's whitespace rule); `04218acb`, the first H; and `0b201575`, which drops the
  import-only test entry that Packet verify run `47422575897` refused at `128d922e` (deviation 1). C therefore
  holds the first versions of this report and the 007 row, and H replaces both. No review of either
  candidate has started.
- **Candidate H:** the commit containing this report. C..H changes exactly the spec's administrative
  allowlist: this report and the 007 row.
- **Push:** C is pushed before the CI dispatch; H's SHA goes in the external handoff.

## Changes (B..C)

| Group | Files |
|---|---|
| **The contract package** (`@arrokothi/operation-contract`, private; entries `.` and `./stock`). The subset tables, profile tag and fingerprint source; identity text and bounded issue text; own-member reads; the gate; the interpreter with its two module-internal work counters; the catalog (`declare`, `retire`, `check`, `inspect`) and the contract digest. The stock producer `stockSchema` | `packages/operation-contract/src/contract/{subset,text,json,gate,interpreter,catalog,index}.ts`, `src/stock/index.ts`, `package.json` |
| **The Kernel port and admission.** The internal port, the answer reader and the request builder; the factory requires `contracts`; `attemptEffect` gains `refused` and `contract_unavailable` and calls check 1, the test admission and check 2 under the guard, then one commit; the `action_refusal` plan, its owner arm and record; the attempt row's `contract`; the intent's accepted canonical text (`inputText`, in no view); the Effects view's `refusals` | `packages/kernel/src/operation-port.ts` (new), `coordinator.ts`, `effect-dispatch.ts`, `plan.ts`, `state.ts`, `state-records.ts`, `test-admission.ts`, `index.ts` (header), `package.json` (description) |
| **The MCP producer.** `mcpToolSchemas` and `mcpToolRevision` on the one validated `tools/list` request, as the package's `./contract` entry (`.` and its closure unchanged); MCP's manifest adds that export and `@arrokothi/sdk` | `packages/interoperability/mcp/src/import/contract.ts` (new), `package.json`; the translator's header (`from-json-schema.ts`) |
| **The case manifest and its runners.** The generator, the committed expectation set (4,231 rows, 143 template dispositions), the guard and its negative controls, the contract-scope runner, the G family | `packages/operation-contract/tests/{cases,support,declarations.test,manifest.test,subset.test}.ts`, `expected-cases.json` |
| **MCP and Kernel runners.** Family M and every MCP row on the real 2.0.0 client; the direction check. The Kernel scope (P, R-INPUT, R-REF, R-DIAG, R-Q6, U, O, B, M8), the check-2 ablation, and the sweep's K2.2a scenarios with their oracle controls | `packages/interoperability/mcp/tests/operation-contract.test.ts`; `packages/kernel/tests/contract-{admission.test,kit,ablation.test,ablation-child,oracle.test}.ts` |
| **The module-graph guard.** Two contract zones, `allowedEntries` (stop at a package entry), the contract, stock and MCP rules; nine planted edges, the positive control and the real tree; the quarantine's two new importers; MCP's direct specifiers add `@arrokothi/sdk` | `tests/conformance/architecture/{boundary-policy.ts,operation-contract-boundaries.test.ts,kernel-landing-zone.test.ts,mcp-boundaries.test.ts,kernel-state-ownership.test.ts}`, `tests/conformance/legacy-mapping.json` |
| **K2.1's tests and guards, extended.** The kit installs a real catalog; two attempt-row expectations gain `contract`; the surface probe injects `contracts`; planner, arm, commit and writer tables; the port call and the `check` host read inventoried; the reader witness; the poison catalog's two refusal windows and its fake port; the sweep's port, `checked` count, four K2.2a scenarios and the oracle's port decisions; K2.1's pinned attempt classes | `packages/kernel/tests/{effects-kit.ts,effects-dispatch.test.ts,effects-surface.test.ts,control-commits.test.ts,ambient-reads.test.ts,state-plans.test.ts,poison-catalog.test.ts,fault-oracle.test.ts,zone-analysis.ts,zone-inventory.ts}`, `sweep/fault-{scenarios,oracle}.ts` |
| **Packet-tool fixtures.** Two source files in the value-cost inventory (`operation-port.ts`, MCP's `contract.ts`; the contract package is outside that registry's source trees); the test counts of the eight families that run `control-commits.test.ts` (+2) and of `fault-oracle.test.ts` (382 → 398); the regenerated derived preserved table | `tests/fixtures/packet-tools/{value-cost-source-files,k13-controls,state-owner-controls,oracle-controls,adoption}.json` |
| **Workspace.** The new workspace and `test:operation-contract`; the lockfile adds only the workspace, its link and MCP's SDK dependency | `package.json`, `package-lock.json` |
| **Documents.** 002's "Operation contract (K2.2a)" section and K2.1-section updates; `OPEN(K2.2)` closed in the Operation concept; the external-protocols wording; rewrite-index; the ownership inventory; 017 L-46, L-48, L-49 updated, L-50, L-51 and L-52 added; the testing section's representative commands name `test:operation-contract` | see the [claims inventory](claims-inventory-a.md) |
| **Packet records.** Addendum 01 (before code), claims inventory, verification spec | `docs/development/work/K2.2/` |

Preserved at B and checked by the spec: `tests/conformance/k0`, `tests/conformance/k0-candidate`,
`tests/fixtures/k0`, `packages/sdk`, `packages/core`, `scripts`, `tests/tooling`, `examples`, `tests/archive`,
`tsconfig.json`, K2.2's brief and release, and every other packet's records (K2.1's included).
**Ownership:** Kernel (the port's reading, the admission order, the refusal record); the catalog, gate,
interpreter and producers are trusted components outside the Kernel package, behind the port, like K2.1's
adapter. No Driver, Runtime or deployment change. **Third-party material:** none incorporated; no
dependency added (K22a-5 does not apply, owner choice A-01 decision 1).

## Why each criterion is met (implementer's assessment, not acceptance)

- **K22a-1 — a declared subset, enforced or refused.** 002's "Operation contract (K2.2a)" is the one
  document: the in-house interpreter in `@arrokothi/operation-contract` at this C, profile
  `arrokothi.operation-contract/k2.2a/1`, fingerprint `sha256-86433d35…5031`, and the disposition and
  value-rule tables. `subset.test.ts`: (a) the 61-keyword inventory, with its meta-schema URLs, equals the
  table's keys (11/5/1/44); (b) DK holds one row per refused keyword at three locations and DU six unknown
  names, `additionalItems` included; (c) the tag and fingerprint are pinned here and in 002; (d) 002's
  tables equal the code's. `OPEN(K2.2)` is closed in the Operation concept.
- **K22a-2 — zero executor calls for an invalid request.** Boundary 2 (O): seven inputs outside the core
  refuse the whole Outcome, with no intent and zero port, hook and adapter calls. Boundary 3: R-REF (four),
  R-INPUT (every failing S instance, 119), R-DIAG (eight) each record one refusal row with zero adapter
  calls (zero hook calls for check-1 refusals), answer a second call from the record with no port call, and
  leave the Effect not pending; L-48 still refuses `complete`. Boundary 4 (U, thirteen): every unusable
  answer is `contract_unavailable`, records nothing, calls no adapter, and a later healthy call admits
  once. Positive controls (P, 49) keep an always-refusing build from passing.
- **K22a-3 — exact binding.** B-1a to B-12 (fourteen): each mutated field leaves the port's text and the
  adapter's request equal to the accepted intent, answer extras are ignored, the frozen request cannot be
  written, a replay with changed input conflicts, a correction is a new Effect, r2 or a re-declared r1 does
  not change r1's contract, retirement inside the hook is refused at check 2, a republished MCP Tool gets a
  new revision, and a replaced `check` has no effect. `contract-ablation.test.ts`: with check 2 removed from
  a copy of the Kernel, B-9 fails; it holds on the unchanged tree.
- **K22a-4 — one subset on every path.** One generator (`cases.ts`) produces every row; custom, stock and
  MCP producers reach the same `declare`. Bytes are compared where a producer delivers them (stock under
  one operation and revision, MCP under its own revision), and issues only where both delivered equal
  bytes. The committed set's 4,231 rows are executed exactly once each by the three scope runners, with
  the committed observation. The direction check: of 560 expanded templates the legacy translator refuses
  262, and the gate refuses every one. Item 9: DK's `prefixItems`, `$dynamicRef`/`$dynamicAnchor`,
  `unevaluatedProperties`, `dependentSchemas`, `contains`/`minContains`, `$defs` rows and the three
  concrete `$ref` rows run through MCP with the fetch spy at zero; a bound Tool's output schema is refused.
  Item 8 (M8): a validation refusal makes zero Tool calls; −32602, `isError` and a timeout each leave one
  attempt row (`failed`, `handed_off`, `pending`) with `evidence: "none"` and no refusal row.
- **K22a-5 — does not apply** (owner choice A-01, decision 1): no third-party validator or source.

## Decisions 1–4 and design precision

- **Decision 1** (one validated listing): `mcpToolSchemas` takes `McpToolListingClient`
  (`getNegotiatedProtocolVersion`, `request({ method: "tools/list" })`) and calls `request` once, with no
  cursor, `params` or result schema. M's `listing-two-pages` row observes exactly one wire `tools/list`
  request, `listing_paginated`, zero schemas and zero `tools/call`; `proto-request-path` keeps an own
  `__proto__` on that path. Implemented as stated.
- **Decision 2** (bound-only output schema): `output_schema_unsupported` at `@binding/<i>` only for a
  bound Tool; `unbound-output-schema` is accepted. Implemented as stated.
- **Decision 3** (enum candidates): the interpreter counts presence tests and candidate comparisons in a
  module-internal counter; G-work pins 16,777,217 presence tests and G-enum 262,144 candidate comparisons,
  both `valid`. Implemented as stated.
- **Decision 4** (manifest changes): S15's stock row is `capture_limit` (`Pr too_deep exact `) and S28 is
  the ten-level equality control; R-DIAG uses `a` plus 4,095 extras (`x0000`…`x4094`); an MCP row the
  client rejects first records `Pr listing_rejected exact @listing`, and the runner asserts the rule
  predicted it; every ID carries its dialect; the three `$ref` rows are concrete templates; the expectation
  set is committed, and the guard fails on a missing dialect run and on a duplicate ID.

**Design precision, recorded here (no change of meaning):**
1. **The gate's order.** A-02 §3 says "members in `Object.keys` order: a member's own refusal first, then
   its subschemas". The build makes the node-level checks exact: a node's kind comes from a valid `type`
   (or `enum` without `type`); placement is judged only when the kind is known; a missing `type`, a root
   bare-enum node and a missing `items` are reported after the members. An invalid `type` is refused at its
   own key position. This is the order addendum 01's `$ref` rows assume; the first build checked `type`
   before the members, which reported `missing_keyword` before `$ref`, and was corrected. 002 states it.
2. **Codes and locations not pinned by the designs:** `root_not_object` at the empty pointer;
   `revision_conflict` and `revision_retired` at `@revision`; MCP's listing refusals at `@listing`; the
   identity arguments are checked before the bytes. A `retire` answers `{ ok: true }` or
   `{ ok: false, reason }`. A port answer's empty `issues` list is usable.
3. **The SDK's capture codes.** ST's live-capture rows record the SDK's own codes (`unsupported_form`,
   `unrepresentable_member`, `undefined_member`, `cycle`), probed from the unchanged SDK.
4. **The stock producer can throw** `WrapperEnvironmentError` from the SDK's L-01 environment check before
   capture; otherwise it returns a result and never throws.
5. **The MCP revision digest** uses the platform's Web Crypto (`globalThis.crypto.subtle`), so MCP's direct
   specifiers stay core, the MCP SDK and `@arrokothi/sdk`, exactly (A-03 §1.7).

## Deviations from the designs, and self-found gaps

1. **`npm test` does not run the contract package's tests (A-02 §5 said the package joins the root test
   script).** TOOLS-01's sealed verification catalog (`docs/development/work/TOOLS-01/checks.json`, the
   adoption corpus's `verification`, also read by the node-floor tooling) pins the script's exact text, so
   adding a glob fails `corpus` with "catalog script drift: test" (self-found by a regeneration dry run).
   The first candidate (`128d922e`) instead imported the package's three test files from
   `tests/conformance/operation-contract/contract-package.test.ts`. Packet verify run `47422575897` refused
   that: the verify tool credits each test to the file that defines it, so the entry file reported no
   result and the three files were outside the script's globs (`repository-tests`: 5,615 tests and 0
   failures, but the catalog was invalid). Moving the files under `tests/conformance/` fails the preserved
   architecture test "conformance tests use published package surfaces"
   (`legacy-core-boundaries.test.ts:161`), and `subset.test.ts` needs the package's internals. The owner
   chose, in the implementer's session on 2026-12-04, "Drop the shim (C)": the entry file and its
   legacy-mapping row are deleted; the tests stay in `packages/operation-contract/tests/` and run in the
   spec's `k22a-contract-tests` and in `npm run test:operation-contract`; `repository-tests`' floor is
   5,593; [017](../../017-known-limitations.md) L-52 records the gap and its cause, and 002 names the command.
2. **The fault sweep and the poison catalog use a fake port, not the catalog.** A-02 §5 says K1 and K2.1
   checks run "with a real catalog in K2.1's kit"; the kit does. The sweep wraps every intercepted
   intrinsic before the Kernel loads, so the catalog would capture wrapped intrinsics and faults would land
   in code outside the Kernel; the poison catalog likewise keeps every window inside the Kernel. Both
   ports answer from the request alone, and the Kernel's reading of their answers is swept.
3. **The gate's order** (see "Design precision" 1) was first built with `type` judged before the members,
   which reported `missing_keyword` where addendum 01's `$ref` rows expect `unsupported_keyword`; the
   contract runner caught it on its first run and the gate now follows A-02 §3's member order.
4. **S16–S19 list `required` in UTF-16 order** (the stock projection's normal form); the first generator
   used authoring order, which the stock rows caught.
5. **A test-ordering finding in the oracle model:** after a refusal verdict, a fault before the record
   leaves the same state as "threw after contract check 1"; the duplicate class was removed and only
   "threw after the refusal was recorded" is added.
6. **Line-keyed files.** The adoption register keys `mcp-boundaries.test.ts`, `fault-oracle.test.ts`,
   `kernel-landing-zone.test.ts`, `control-commits.test.ts`, `ambient-reads.test.ts` and
   `poison-catalog.test.ts` by line; each edit keeps those files' line positions (entries share lines, as
   K2.1's did). A first draft added two lines to `mcp-boundaries.test.ts`; the regeneration showed the
   shift and it was folded back.

7. **The MCP producer is the `./contract` entry** (`@arrokothi/integration-mcp/contract`), not a re-export of
   `.`. `mcp-boundaries.test.ts:143` (the bare specifiers reachable from `index.ts`) is an `unread_witness`
   for the held V-ENV claim (BINDING-01, owner choice 08 rule 1); `corpus` requires its pinned body, and
   editing it made the witness "refused" ("a witness member has another status"). With the producer as its
   own entry, `.`'s closure is B's and that test is unchanged; MCP's direct edge to `@arrokothi/sdk` stays
   and is enforced by the all-files specifier test (`:158`, not a witness, which now admits exactly
   `@arrokothi/sdk`) and by `MCP_RULES` over both entries. A-03 §1.7's policy is unchanged; only the
   export path differs from A-03 §1.6's wording "`@arrokothi/integration-mcp`". Self-found by `corpus`.

8. **The value-cost inventory lists only that registry's source trees.** A first version added the
   contract package's eight files too; the value-cost sandbox copies only `value-cost.json`'s source
   trees, so every case reported `invalid_baseline` (source policy: partial inventory). The inventory now
   adds only `operation-port.ts` and MCP's `contract.ts`. Self-found by the value-cost mutation run.

## Validation

- **Packet verify** at C: run [`47450547984`](https://github.com/ArrokothI/arrokothi/actions/runs/47450547984) (`packet-verify.yml`, spec
  [`verification-a.json`](verification-a.json)). Its result is not known at H and is not claimed here.
- **Packet verify at the first candidate** (`128d922e`): run
  [`47422575897`](https://github.com/ArrokothI/arrokothi/actions/runs/47422575897) answered `attention_required`. One check failed:
  `repository-tests`, whose catalog was invalid (deviation 1) although its 5,615 tests had 0 failures and
  none cancelled, skipped or todo. The other 20 checks passed: tool tests (777), inventory, adoption,
  dimensions, the registered, refusal and value-cost mutants, both censuses, typecheck, K2.1's Effect tests
  (81), the K2.2a set (362), the archive tests (4), the kernel sweeps, the race search, value-cost dimensions
  and continuations, the example tests (18), builder-docs and the area gate. C differs from `128d922e` only
  in the files `0b201575` changes and in the first versions of this report and the 007 row. An earlier
  dispatch, run `47422150624` at `d76709a4`, was cancelled about ten minutes in, when the local `candidate`
  check found the two blank lines; it validated a superseded payload.
- **`candidate`** on C and a trial H with this report's administrative scope: `facts_verified`.
- **Local runs on the owner's Mac** (Darwin arm64, Node v26.10.0, npm 11.19.1, Python 3). `b4cf0d0e` has
  `d76709a4`'s tree, which differs from C only in those two trailing blank lines; `98a372b9` differs from
  `d76709a4` only in `value-cost-source-files.json`; the
  sweeps, race search, tool tests and censuses ran on an earlier candidate whose Kernel, sweep, fixture and
  tooling files equal C's. For the guarded operations the shared checkout was made pristine by moving four
  ignored leftovers (`.env`, an archived `work/K1.1/`, two review logs) and an empty `.claude/worktrees/`
  out of the tree; all were restored afterwards.
  - `npm run typecheck`; `npm run check:builder-docs` (75 Markdown files, 2,455 links/anchors); example
    tests 18/18; refusal census 358/358; oracle census 35/35; tool tests 777 OK.
  - `npm run test:kernel-sweeps`: exit inventory 63/63; fault sweep 91 scenarios, 23,211 runs, 0 violations
    (25 intercepted operations); poison sweep over 74 Kernel test files, 2,435 tests in each of the four
    modes, 0 zone firings.
  - Race search: 456,976 exhaustive runs and 20,000 supplementary words, 20 classes, passed.
  - At `d76709a4`: the spec's `k22a-contract-tests` set 362/362 (the contract scope, the MCP scope, the Kernel scope,
    the ablation, the oracle controls, the surface and three architecture files); K2.1's Effect tests 81/81;
    architecture tests 406/406 at `98a372b9`.
  - `inventory`: `provenance_verified`. `coverage`: `coverage_reported`. Mutants at `98a372b9`: registered
    `selected_cases_passed`, 356 killed (2,385 s); refusal guards `selected_cases_passed`, 358 killed. At
    `b4cf0d0e`: value-cost `selected_cases_passed`, 238 killed.
  - At C (`0b201575`), with the checkout made pristine the same way: a dry `regenerate` answered
    `table_current` (1,272 members, none changed; statuses as at B), `corpus` `mappings_complete`,
    `inventory` `provenance_verified` and `coverage` `coverage_reported`. `regenerate` and `corpus` ran
    through the wrapper described below, here with one more log line per catalog: `repository-tests` valid over 240 files, 5,593 tests,
    all passed, none refused or unselected (`capture-stop.test.ts` included, on a quieter host). Architecture
    tests 406/406, `npm run typecheck`, `npm run check:builder-docs`, and the K2.2a set 362/362.
  - Not run locally: the archive tests (they need the pinned evidence snapshot), value-cost dimensions and
    continuations (SDK capture, unchanged at B); Packet verify runs them.
  - `npm test`: 5,612 of 5,613 at an earlier candidate. The one failure,
    `packages/sdk/tests/capture-stop.test.ts` "the declared small continuation subset has no work after a
    stop", is the test's own 900 s `execFileSync` budget for `tests/tooling/capture-continuations.mjs small`;
    it took 983 s here, both in the full suite and alone. That child copies only
    `packages/sdk/src/internal` (unchanged at B) and reads nothing this packet changed; this Mac ran at a
    load average near 16 on 8 cores from unrelated processes throughout. In run `47422575897` the whole
    suite passed on CI, `capture-stop.test.ts` included.
- **The census and this host.** The adoption census runs each scoped test file in the whole-suite catalog
  run and again under the read trace. Under this host's load, the first two local regenerations marked all
  105 members of `packages/sdk/tests/value-capture.test.ts` (unchanged since B; its bounded children have
  60 s budgets) "the traced run differs from the catalog run, or did not load the trace", which a quieter
  host does not. The last regeneration and `corpus` ran through a local wrapper (`census.py`, scratch, not
  committed) that also reruns that file alone after the whole-suite run and logs any verdict difference:
  both found none and no member flipped, so the committed table is what the unmodified tool computed.
  `regenerate --write`: 1,272 members, statuses equal to B's (985 unread, 263 refused, 1 superseded, 23
  preserved); derived fields change where production reads now include the new Kernel module.
  `corpus` at `98a372b9`: `mappings_complete` (1,549 origins, 621 counterexamples, 26 families, 74 suite
  targets, register 1,211 entries as at B, no pending origin). A dry `regenerate` at `b4cf0d0e` (the first
  C's tree) answered `table_current`, with no member changed; so did the one at C, above.

## Limits and risks

- 017: L-46 to L-49 as updated; **L-50** (the legacy schema path is not lossless; repair before any packet
  routes the legacy capability path onto the operation contract), **L-51** (the check's work bound is
  about 8.6 × 10⁹ steps within the core limits; no index or fuel limit) and **L-52** (`npm test` does not
  run the contract package's tests, because TOOLS-01's sealed catalog pins the root script) are new. L-28 still bounds the
  fault claim.
- The interpreter's meaning is pinned by the manifest's rows and the fingerprint by the tables; a change to
  either changes the profile tag. Effect mode, the port and the catalog stay reachable only by convention
  inside the repository (L-46).
- Strongest remaining risk: the gate's node-level order and the unpinned codes and locations listed under
  "Design precision" are this build's choices, stated in 002; the review may prefer others.
- Third-party material: none incorporated; no dependency added or changed. The SDK and core are internal.

## Handoff

Ready for independent review (GPT-6, review of record). B, C and H with the verified remote SHA are in the
external handoff; the Packet verify run's result is to be read from the run itself. No self-acceptance;
cleanup, integration and any successor release (K2.2b) stay the owner's.
