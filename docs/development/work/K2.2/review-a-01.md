# K2.2a — independent review A-01

**CHANGES REQUIRED** for candidate H
`53bd076a939268d84e46988988c49106cc37195d`.

Reviewer: Codex, GPT-6, independent reviewer-of-record session assigned by the owner on
2026-12-05. This session did not implement or design-check this packet. It did not read
`~/.claude/projects`. No delegated reviewers were used.

## Candidate and authority

- Base B: `f06255adea229d1764c8264e2f0340ae74ab642a`.
- Product C: `0b201575fed4f99d50ee10e478ec75e9fb02bcf5`.
- Reviewed H: `53bd076a939268d84e46988988c49106cc37195d`, fetched from
  `origin/claude/k2.2a` and verified before review.
- Review branch: `codex/k2.2a-review-01`, created from H in a separate worktree.
- Policy baseline: H's [006](../../006-development-process.md),
  [008](../../008-implementation-report.md), [012](../../012-review-methods.md),
  [017](../../017-known-limitations.md), and repository instructions. Architecture and
  slice-audit skills were applied; 006 controls the verdict and severities.
- Contract: [brief 01](brief-01.md), [release 01](release-01.md), owner choices
  [A-01](owner-choice-a-01.md), [A-02](owner-choice-a-02.md),
  [A-03](owner-choice-a-03.md), [design A-03](design-a-03.md) with
  [addendum 01](design-a-03-addendum-01.md), and the retained sections of
  [A-02](design-a-02.md) and [A-01](design-a-01.md). All three design checks were read.
- Candidate claims: H's [implementation A-01](implementation-a-01.md), C's
  [verification specification](verification-a.json) and [claims inventory](claims-inventory-a.md).

B is an ancestor of C. The cumulative B..C review covered the new catalog, gate,
interpreter, stock/MCP producers, Kernel port and admission/recording changes, their tests,
boundary guards, fixture changes and current documentation. C..H changes **only**
`docs/development/007-work-packets.md` and `implementation-a-01.md`, both declared administrative
files: the status row and report are updated for the replacement candidate and its evidence.
There is no source, test, fixture, verification-specification or architecture change in C..H.
The reviewer also ran `packet_tools.py candidate` with those exact C/H and the declared
specification; it returned [`facts_verified`](review-a-01/candidate.json). Its file-set checks
supplement the administrative prose review above; the tool does not evaluate acceptance.

## Per-criterion result

PASS below means the stated obligation was checked, not that the whole packet is accepted.
An evidence failure is distinguished from a demonstrated defect in C's production behavior.

| Criterion | Result | Evidence and disposition |
|---|---|---|
| K22a-1 — declared subset, enforced or refused | **FAIL** | 002, the pinned profile/fingerprint, the 61-keyword inventory, default refusal and per-keyword refusal tests agree. Independently fetched the eight named official meta-schemas: their property-name sets match the inventory exactly (9/15/2/20/7/1/3/4). However S08 cannot distinguish bare-enum membership enforcement from accepting every string: K22A-R01-01. |
| K22a-2 — invalid requests make zero executor calls | **FAIL** | O, R-REF, R-INPUT, R-DIAG and U exercise the declared refusal boundaries, permanence, retry behavior and spies. The extra bare-enum counterexample is correctly refused by C, but removing its membership check allows an adapter call while every maintained focused test still passes: K22A-R01-01. |
| K22a-3 — exact accepted intent to attempt | **PASS** | B-1a through B-12 exercise proposal/input/revision changes, frozen requests, extra port-answer fields, catalog replacement/retirement, check-2 identity and corrected proposals. Kernel builds the port request and adapter request from accepted intent data. The published Tool-name revision obligation is additional producer identity evidence and fails separately in K22A-R01-02; this PASS does not certify it. |
| K22a-4 — one subset on all paths; MCP items 8–9 | **FAIL** | The shared manifest, representability dispositions, byte comparisons, translator direction check and M8 records run. S08 shares the insufficient instance pair across custom/MCP and Kernel admission (K22A-R01-01). The MCP reference rows lack the explicitly required throwing-fetch observation (K22A-R01-03). |
| K22a-5 — conditional third-party validator review | **PASS — applicability checked** | Owner choice A-01 decision 1 makes the validator review inapplicable. The validator is in-house; no validator dependency, copied validator source or adapted validator code was found. Existing MCP dependencies remain at their prior pins. This is not new legal clearance for those dependencies. |

## Required design-check changes

| Obligation | Result | Check |
|---|---|---|
| DA03-CHK-04: S15 stock capture refusal and shorter equality control | **PASS** | S15 is root-only with stock `capture_limit: too_deep`; S28 is the ten-level custom/stock/MCP equality control. Generator checks expanded schema depth. |
| DA03-CHK-04: R-DIAG member count | **PASS** | Required `a` plus 4,095 extras reaches validation with 4,096 members and reports `/x0000`. |
| DA03-CHK-04: actual MCP first-refusal boundary after expansion | **PASS** | `mcpTakes`/`mcpDelivers` operate on expanded documents; the real 2.0.0 Client's result is asserted against the rule. Non-string `$schema` and missing/wrong root `type` keep custom gate observations and MCP `listing_rejected` observations. |
| DA03-CHK-05: fixed dialect domain in identities | **PASS** | Every ID has a dialect segment; S expands absent/2020-12/07-http/07-https, other rows use `fixed`. |
| DA03-CHK-05: distinct, unmasked local/remote/recursive references | **PASS** | Three distinct documents/IDs point to `/properties/v/$ref`, with no preceding `$defs` refusal; custom and MCP execute them. |
| DA03-CHK-05: throwing fetch spy stays at zero on those paths | **FAIL** | Installed and asserted in the custom/stock runner only. The separately executed MCP runner has no spy: K22A-R01-03. |
| DA03-CHK-05: committed complete expectation set and exercised guard | **PASS** | 4,231 committed rows and 143 dispositions; generation equality and each runner's executed-set comparison pass. Missing-dialect and duplicate-ID negative controls fail the guard as required. |

Owner choice A-03 decisions 1–3 also match the build: one validated `request({ method:
"tools/list" })`, no result-schema override, cursor refusal before bindings, output-schema
refusal only for bound Tools, real-client pagination/`__proto__` controls, and the amended
work bound. G-work pins 16,777,217 presence tests; G-enum pins 262,144 candidate comparisons.
No index, fuel policy or semantic expansion was introduced.

## Packet bounds and document accuracy

**PASS — bounds.** Policy/consent still use the named test admission. No K2.2b grants, consent,
dispatch epochs or admission receipts were introduced. No K2.3 result ingress, settlement,
retry permission or completion-with-intents was introduced. Refusals remain permanent
test-mode bookkeeping without receipts or acceptance positions. The public entry still refuses
Effects, including injected `contracts`; the surface and boundary tests pass. The Kernel
manifest has no dependencies and its source graph stays within its own modules and builtins.
Contract code contains no third-party validator. B..H has an empty diff under both
`tests/conformance/k0` and `tests/conformance/k0-candidate`.

**PASS — current architecture/implementation distinction.** Read the Operation concept and the
actions, authority and external-protocols mechanisms against the affected code. The concept's
subset marker is closed, the interpreter choice is allowed, and authority/settlement remain
target contracts with their implementation gap explicitly stated in 002/017. 002's profile,
subset tables, first-refusal order, diagnostics, catalog identity, double check and producer
descriptions match C. L-46 through L-52 retain the real limits: internal facade rather than
containment; no result wakeup; refused intents still block completion; no admission receipt;
legacy schema divergence; expensive but finite work; separate contract-package tests.
Layer 1/2 changes are unnecessary. No new product-semantic correction is proposed by this review.

**Report deviations.** Deviations 1–8 match the resulting tree and inspected mechanisms.
In particular, deviation 1 and L-52 correctly describe the unchanged root `test` script,
TOOLS-01's exact-text catalog check (`scripts/packet_tools.py`, `catalog script drift`), the
absence of the import-only shim, and execution through `test:operation-contract` plus the
explicit packet check. This review relies on the owner choice recorded in the report; it did
not access the implementer's private conversation. L-52 is a current tooling limitation with
a named TOOLS correction, not a permanent prohibition on changing the test command.

The real catalog is installed in the ordinary K2.1 kit; fake ports in the poison/fault sweeps
keep their injected faults in the Kernel. Gate ordering and sorted required fields match the
reported corrections. Line-keyed control/adoption changes preserve their declared identities;
adoption statuses did not change. The separate MCP `./contract` entry preserves the old root
closure while enforcing the new direct SDK edge. The value-cost inventory adds the two files
within that registry's existing source trees. Historical failed trial runs were not rerun;
their reported causes were checked against the current tooling. The report's MCP **fetch-spy
claim is inaccurate**, as recorded below, so the report as a whole does not pass unchanged.

## Evidence inspected and independently run

The reviewer downloaded and inspected the actual `run.txt`, `summary.json` and raw embedded
check output in `verify.json` from [Packet verify run 47450547984](https://github.com/ArrokothI/arrokothi/actions/runs/47450547984),
artifact `packet-verify-0b201575fed4f99d50ee10e478ec75e9fb02bcf5` (artifact ID `15907470999`,
ZIP digest `sha256:f3a8fa3b7c9053950f36676a55ccd1439ed6959fd376b79fb11042d7320571b7`).
The accessible pinned artifact, owned by the repository's Packet verify workflow, supplies
the CI evidence; this is not reliance on the implementation report's success assertion.

`run.txt` binds revision and head to C, Node **v26.10.0**, Linux x86_64; start
2026-12-04 23:56:01 UTC, finish 2026-12-05 01:29:28 UTC, exit 0. All **21** checks passed,
with `result_reuse: false`; the tool explicitly does not evaluate acceptance. Inspected results
include repository tests **5,593/5,593**, K2.1 Effect tests **81/81**, focused K2.2a tests
**362/362**, archive **4/4**, examples **18/18**, tool tests **777**, typecheck, builder-docs,
inventory/adoption/dimensions and area gate. Registered/refusal/value-cost mutants killed
**356/358/238**, with their recorded control results; both censuses passed. Kernel fault/poison
sweeps, race search (456,976 exhaustive runs and 20,000 supplementary words), value-cost
dimensions and continuations passed within their declared domains. No new semantic credit is
inferred for held/unread registry entries.

Locally, locked dependencies were installed without lifecycle scripts. On Darwin arm64 with
Node **v26.10.0**, the reviewer independently ran the exact `k22a-contract-tests` argv from
`verification-a.json`: **362 pass, 0 fail/cancelled/skipped/todo**. The full CI command was
not rerun locally; the remaining checks above rely on inspected CI evidence.

The additional search was deliberately bounded: two one-site semantic omissions, each with
an unmodified control, a direct distinguishing observation, and the entire focused suite.
The first isolates string membership from type checking in a bare enum, with a one-property
object through the real catalog and Kernel adapter spy. The second isolates MCP Tool-name
content from its encoded length, using two five-byte names, the same schema and the same
operation binding. These are not an exhaustive mutation search.

Reproduce in a disposable worktree at H with its locked dependencies and Node 26.10+:

```sh
python3 docs/development/work/K2.2/review-a-01-probes.py --output /tmp/k22a-review-probes
```

The [probe](review-a-01-probes.py) verifies each edited source equals C, requires each anchor
exactly once and restores exact bytes in `finally`. It asserts the direct observations as well
as suite counts. [Summary](review-a-01/summary.json) and raw output are retained here:
[control](review-a-01/control.log), [bare-enum ablation](review-a-01/bare-enum.log),
[MCP-name ablation](review-a-01/mcp-name.log). The summary records each raw log's SHA-256.
All three runs pass **362/362**. No production-file change is retained in this review branch.

## Findings

### K22A-R01-01 — P2 — bare-enum membership can disappear without a failing test

**Evidence.** At C, `packages/operation-contract/tests/cases.ts:331` (S08) accepts `"a"`
and rejects `1` and `null` for `{"enum":["a"]}`. It has no unequal **string** instance.
In `packages/operation-contract/src/contract/interpreter.ts:86`, remove only
`&& inEnum(candidates, instance)` from the bare-enum branch. The focused 362 tests still pass.
For `{"type":"object","properties":{"v":{"enum":["a"]}},"required":["v"]}` and
`{"v":"b"}`, C gives `invalid_input`, `enum exact /v`, a permanent refusal and zero adapter
calls. The ablation gives `valid`, an attempt and **one adapter call**. The attached probe
and both raw runs reproduce this difference.

**Contract and cause.** K22a-1/2/4 require enforced semantics, invalid-input refusal and
the same subset on every path. The weakness originates in the approved A-03 S08 instance
table: both invalid controls test type, so complete expansion/execution of that table still
does not test membership. Typed-string enum rows do not cover the interpreter's separate
bare-enum branch. C currently implements the correct behavior; this is a missing meaningful
acceptance test, not a claim that C currently sends the invalid request.

**Required change.** Add a non-member string and a member-string control to bare-enum
coverage, run them through the existing custom/MCP expansions and Kernel R-INPUT/P paths,
and retain stock's explicit unrepresentability. Pin the refusal diagnostic, permanence and
zero adapter calls. Review the finite semantic branches for the same type-only-control
mechanism. The maintained test must fail this exact membership omission. This touches
admission semantics and cooperative input correctness, a build-right-now obligation under
017; it is P2 under 006, not optional mutation bookkeeping.

### K22A-R01-02 — P2 — the MCP revision tests do not bind the published name bytes

**Evidence.** `packages/interoperability/mcp/src/import/contract.ts:98` copies the UTF-8
Tool name into the framed revision digest. Removing only `framed.set(name, offset);`
still passes all 362 focused tests. With schema `{"type":"object"}` and explicit operation
`ext.lookup`, names `alpha` and `omega` produce different revisions at C:
`sha256-ebe1f2fcda43966095ff9abd8083eda6486ce8a59a12b8b34344348399ac190b` and
`sha256-da4dfcfda415aea8f510c1126e6a62ca03c5c01765eb1d7e943ecb8ab4d2c401`.
Under the ablation both produce
`sha256-1636bc1f49bd11a6808dd7af74239f56e9816072864cc13e0787a847c787fd8b`.
Equal name lengths isolate the omitted contents from length framing.

**Contract and cause.** Retained design A-02 §1.6 requires a change to published name
**or** schema to yield a new revision. `operation-contract.test.ts:150–158` exercises only
schema changes and recomputes its expected identity with the same production
`mcpToolRevision`; B-11 also changes the schema. Neither independently distinguishes loss
of name content. The catalog's separate digest vector does not cover MCP's different
revision framing. C's name handling is correct, but its identity contract lacks meaningful
regression evidence. Identity is a build-right-now item under 017, hence P2.

**Required change.** Maintain an independent expected revision vector for the MCP framing
and an actual producer control changing only equal-UTF-8-length name contents while schema
and explicit operation stay fixed. Keep the schema-change and accepted-intent binding
controls. The tests must reject this name-copy omission; expected digests must not be
computed by the function under test. Cover the framing components as a finite identity
contract, without expanding into K2.2b or changing the approved revision meaning.

### K22A-R01-03 — P2 — MCP reference cases do not make the claimed no-fetch observation

**Evidence.** Addendum 01 §5 item 5 explicitly requires the three concrete reference rows
on custom **and MCP**, with a throwing `fetch` spy at zero. The implementation report's
K22a-4 evidence, line 83, says the MCP rows run with that spy. The only installation is
`packages/operation-contract/tests/declarations.test.ts:31`, asserted at line 288.
`packages/interoperability/mcp/tests/operation-contract.test.ts:18,175–199,213–216`
neither installs the helper nor checks a fetch count. `support.ts` exports the helper but
does not install it on import. The declared Node test command executes these files in
separate processes; the declaration runner's global replacement cannot observe the MCP
runner. Counts of `tools/list` and `tools/call` do not observe a reference fetch.

**Contract and cause.** This leaves part of DA03-CHK-05 / owner choice A-03 decision 4
unimplemented, and the report claims an observation the runner never made. The manifest
proves that MCP rows execute and refuse; its observation strings do not prove the required
absence of this side effect. Source inspection found no reference fetch in C; no current
network access is alleged. P2 follows from the missing explicit required test and inaccurate
current evidence claim, rather than a hypothetical containment guarantee.

**Required change.** Install the throwing spy in the process executing the MCP reference
rows and assert zero calls after them. Ensure an attempted fetch cannot be swallowed by
the producer while leaving the test green; retain the explicit count assertion. Keep all
three concrete fixtures and actual client delivery/refusal observations. Correct the report
to describe the evidence actually produced, and validate the assertion with a controlled
attempted-fetch negative control that makes no real network request.

## Limits and handoff

No live/paid model or remote MCP server was exercised. The real MCP Client runs over an
in-memory scripted peer; M8 uses the approved fake adapter and establishes bookkeeping,
not external certainty. No full second Packet verify, exhaustive interpreter differential
test, all-site mutation campaign, wall-clock/heap study, hostile same-process containment,
durability or process-death test was performed. K2.2b authority and K2.3 settlement were
checked only for scope intrusion. Historical trials and private owner conversations were
not independently reconstructed. No K0 fixture/gate was changed or newly certified.

This is the first implementation review; the repeated-implementation-review stop rule has
not fired. The common evidence mechanism is that table completeness and shared helpers can
leave a semantic branch or required observation untested. The correction should amend that
finite evidence design, not change already-correct production behavior to accommodate tests.
The reviewer wrote [correction brief 02](review-a-01/brief-02.md) under 006/008. Owner approval
of any design amendment remains with the owner; no successor is released.

Exact status for transcription: **K2.2a CHANGES_REQUESTED. Independent review A-01:
CHANGES REQUIRED at H `53bd076a939268d84e46988988c49106cc37195d`;
K22A-R01-01, K22A-R01-02 and K22A-R01-03 (all P2) remain open.**

CHANGES REQUIRED
