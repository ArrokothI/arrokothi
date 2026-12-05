# K2.2a — independent bounded delta review A-02

**ACCEPT** for candidate H2 `5c038a6e1239e97cd493995ef160361f5e3ee9cd`.

Reviewer: Codex, GPT-6, independent reviewer-of-record session assigned by the owner,
2026-12-05. This session did not implement this packet or use delegated reviewers. It did
not read `~/.claude/projects`. Review work used the separate worktree
`/private/tmp/arrokothi-k22a-review-02`, branch `codex/k2.2a-review-02`, created from H2.
The shared checkout remained on `claude/k2.2a`.

## Candidate, authority and scope

- Base B: `f06255adea229d1764c8264e2f0340ae74ab642a`.
- Previously reviewed product C: `0b201575fed4f99d50ee10e478ec75e9fb02bcf5`.
- Previously reviewed H: `53bd076a939268d84e46988988c49106cc37195d`.
- Product C2: `6b733723ccb5c472ae5dbd6b22e148dd875c369a`.
- Candidate H2: `5c038a6e1239e97cd493995ef160361f5e3ee9cd`, independently verified with
  `git ls-remote origin refs/heads/claude/k2.2a`.
- Governing scope: [owner choice A-04](owner-choice-a-04.md), especially decisions 1–4,
  and the owner's review instruction. These replace [brief 02](review-a-01/brief-02.md)'s
  full cumulative review and new-design requests. H2's [006](../../006-development-process.md)
  supplies review rules and P0–P3 severities; [008](../../008-implementation-report.md)
  supplies the record requirements.
- Read [review A-01](review-a-01.md), its probe and correction brief, and
  [implementation A-02](implementation-a-02.md). Applied the architecture and slice-audit
  skills. Read the mental-model overview/reference, Operation owner, development front door,
  operation-contract baseline and research reading-map sections on evidence tooling and
  meaningful negative controls as context; no new architectural decision is made here.

The independent coverage map is the six result lines below: the three specified closure
mechanisms, product/file-set preservation, administrative/report accuracy, and pinned CI.
Everything A-01 passed at C remains passed by the owner's instruction. This review searches
the C..C2 changes for newly introduced defects; it does not re-review those earlier passes.

## Check 1 — K22A-R01-01

**PASS — K22A-R01-01 closed.** S08 now contains non-member string `f2 = "b"` for
`{"enum":["a"]}`, alongside member-string `p0 = "a"`. The committed manifest adds
12 custom and 12 MCP rows across the three locations and four dialect variants, with
`invalid enum exact /v`, `/v/0` or `/o/v`. Stock remains explicitly unrepresentable.

The existing Kernel runner consumes the new
`R-INPUT.S08.L-prop.custom.absent.f2` row. Its `refusalObservation` checks the permanent
`invalid_input` refusal with `enum exact /v`, no adapter or admission-hook call, no attempt
row, removal from pending Effects, exactly one refusal row, and a second call answered from
that record without another port check. The existing `P.S08.L-prop.custom.absent.p0`
control verifies one attempt with the exact accepted request.

The adapted A-01 probe's control passes **364/364**. Omitting only the bare-enum
`&& inEnum(candidates, instance)` fails **4/364** maintained tests. The custom and MCP
guards each report the twelve `f2` rows observing `valid` instead of the exact enum issue.
The Kernel P/R-INPUT test fails because the attempted invalid input has no refusal record;
its guard also fails after that test stops early. The direct observation changes from
`invalid_input`, no attempt and zero adapter calls to `valid`, one attempt and one adapter
call. These are semantic assertion failures, not a compilation failure or timeout.

## Check 1 — K22A-R01-02

**PASS — K22A-R01-02 closed.** The real-client producer row uses equal-length names
`alpha` and `omega`, the same `{"type":"object"}` schema and explicit operation
`ext.lookup`. It checks delivered Tool, operation, schema bytes and fixed revision. The
schema-change row now also compares to fixed vectors. Neither producer row computes its
expected revision with `mcpToolRevision`.

All six `MCP_REVISION_VECTORS` revisions are literal strings. I independently recomputed
them using Python `hashlib` and the documented tag, NUL, four-byte big-endian UTF-8 name
length, name bytes and schema bytes; all six agree. The two names give the distinct
`ebe1f2fc…190b` and `da4dfcfd…c401` digests observed in A-01. The `t` pair distinguishes
schema bytes; the split pair distinguishes length framing. As the report states,
`split-a` uses non-schema bytes directly with the digest helper, not through the producer.

Omitting only `framed.set(name, offset);` fails **2/364** maintained tests: the vector
test fails at `alpha`, and the MCP guard rejects both producer revision rows. The direct
probe observes both names collapse to `sha256-1636bc1f49bd11a6808dd7af74239f56e9816072864cc13e0787a847c787fd8b`.
The existing B-11 accepted-intent test is unchanged and passes in the control run.

## Check 1 — K22A-R01-03

**PASS — K22A-R01-03 closed.** The MCP test module installs its own `fetchSpy()` at load.
Its final guard verifies that `DK.ref-local.L-root.mcp.fixed`,
`DK.ref-remote.L-root.mcp.fixed` and `DK.ref-recursive.L-root.mcp.fixed` ran in that
process, then calls `assertNoFetch`. That helper asserts both the installed global
function's identity and its zero call count. The template test precedes this guard;
the full control run executes and passes both.

The maintained negative control also passes. It first verifies installation of a separate
throwing spy, then supplies a listing client whose request calls `fetch`. The spy increments
its count and throws before any I/O. `mcpToolSchemas` catches that throw and returns
`listing_rejected exact @listing`; the test observes count 1 and requires `assertNoFetch`
to throw the zero-call assertion. `finally` restores the MCP runner's spy, whose identity
is checked again. Thus a swallowed exception cannot conceal the attempted fetch, and no
network access is needed to exercise the failure.

## Check 2 — product byte identity and permitted delta

**PASS — check 2.** Git tree/blob identities at C, C2 and H2 agree for
`packages/operation-contract/src`, the entire `packages/kernel` directory,
`packages/interoperability/mcp/src`, `packages/sdk/src`, `package.json` and
`package-lock.json`. The complete C..C2 path list and exact identities are retained in
[tree evidence](review-a-02/tree-evidence.json). Product sources are byte-identical to C.

C2's own six changed files are the MCP test, contract `cases.ts`, `support.ts`,
`declarations.test.ts`, `expected-cases.json` and `verification-a.json`. The other C..C2
changes are administrative records: H's report/status update, A-01's review/probe/evidence
and A-04. The A-01 report and 007 bytes at C2 equal those at previously reviewed H.
No dependency, Kernel test or SDK source changed.

The manifest has exactly **26 additions**, with no removed or changed previous row and
all **143 dispositions unchanged**: 4,231 → 4,257 rows; contract 2,214 → 2,226,
MCP 1,793 → 1,806, Kernel 224 → 225. Generation equality and executed-set guards pass.

The verification-spec diff changes only its report allowlist to `implementation-a-02.md`,
raises the repository-test floor from 5,593 to 5,595, and updates two limits strings.
The disclosed **L-46 to L-51 → L-46 to L-52** change is accurate: L-52 already exists in
unchanged 017 at C. It changes no gate, exclusion or permitted failure count. The other
string records round 2/A-04 and the production freeze. No assertion or threshold is weakened.

## Check 3 — administrative head and report accuracy

**PASS — check 3.** C2..H2 changes exactly `docs/development/007-work-packets.md` and
`implementation-a-02.md`. The 007 change appends the review, owner decision and round-2
handoff to K2.2a's row; it does not self-accept or change another packet's contract.
`packet_tools.py candidate` independently returned
[`facts_verified`](review-a-02/candidate.json) for the exact C2/H2 and spec. The prose
was also inspected; the file-set result alone is not acceptance evidence.

The report's source/manifest deltas, closure mechanisms and probe outcomes match the tree
and the independent observations above. Its correction explicitly retracts A-01's MCP
fetch-spy claim at C while preserving the historical report. The claim holds from C2 with
separate custom and MCP spies. No stock reference form exists, and refused declarations
do not become Kernel reference rows, as Q3 explains.

Q1's bounded mapping covers all eleven enforced keywords. I checked the named cases
against their schema, failing value and shared custom/MCP/Kernel expansion:

| Keyword | Distinguishing failing instance checked |
|---|---|
| `type` | S10 `f0`, numeric `1.5` against integer; other type failures are necessarily mismatches |
| `properties` | S04 `f0`, object `{"a":true}` against string property `a` |
| `required` | S02 `f0`, object `{}` |
| `additionalProperties` | S02 `f1`, object with extra `b` |
| `items` | S12 `f1`, array `["a",1]`; S13 `f0` also fails nested enum membership |
| `maxItems` | S12 `f0`, array `["a","b","c"]` |
| `minLength` | S05 `f0`, string `"😀"` |
| `maxLength` | S05 `f1`, string `"abcd"` |
| `enum` | S07 `f0`/`f1` for typed strings; new S08 `f2` for bare enum |
| `minimum` | S09 `f0`, number `-2`; S10 `f1`, integer `-1` |
| `maximum` | S09 `f1`, number `2.5` |

Q2's fixed expectations and framing explanation match the six vectors and my independent
recomputation. Q3's process ownership/restoration matches the tests. Q4's two ablations and
spy negative control reproduce the reported counts and causes. This supplies the requested
bounded answers; it does not claim a broader differential-validation or mutation campaign.

## Check 4 — CI at C2

**PASS — check 4.** Independently downloaded and inspected the artifact from
[Packet verify run 47519556132](https://github.com/ArrokothI/arrokothi/actions/runs/47519556132),
job `145672603540`, artifact `15936754730`, named
`packet-verify-6b733723ccb5c472ae5dbd6b22e148dd875c369a`. The downloaded ZIP's SHA-256 is
`5a2fd874891adabd6262667f62e28f1fe18cdca15a115e6dacb1f4c787e3b579`, matching GitHub's metadata.

[`run.txt`](review-a-02/ci-run.txt) binds both revision and checked-out head to C2, the spec to
`docs/development/work/K2.2/verification-a.json`, and Node to **v26.10.0**, Linux x86_64.
It records 2026-12-05 12:25:41–14:31:08 UTC, exit 0. The actual `verify.json` contains
`checks_passed`, `result_reuse: false`, and all **21 checks passed**: the 20 spec checks
plus the generated area gate. Command argv/catalog text, raw parsed counts and the spec's
limits agree. The artifact reports execution evidence, not acceptance.

Inspected results include repository tests **5,595**, focused tests **364**, K2.1 tests
**81**, archive **4**, examples **18**, and tool tests **777**, with the declared zero
failure/skip/cancel/todo counts; typecheck and builder-docs pass. Inventory, adoption,
dimensions, registered/refusal/value-cost mutations, both censuses, Kernel sweeps, race
search, value-cost dimensions/continuations and area gate also pass. Retained
[CI summary](review-a-02/ci-summary.json) and [artifact identities](review-a-02/ci-evidence.json)
locate the inspected payload. This is independent inspection of the run, not reliance on
the implementation report, which correctly leaves the result unclaimed at H2.

## Reproduction and limits

Locked dependencies were installed without lifecycle scripts in the review worktree.
The independent local run used Darwin arm64 and Node **v26.10.0**. H2's executable tree,
tests and verification spec equal C2; its only additions are the administrative files
checked above. [The adapted probe](review-a-02-probes.py) preserves A-01's exact mutation
sites and direct observations, pins C2's source bytes, and changes only the candidate/count
expectations and failure reporting. Both anchors still occur exactly once. Each ablation
restores the original bytes in `finally`; the post-run product diff is empty.

With Node 26.10+ and the candidate's locked dependencies:

```sh
python3 docs/development/work/K2.2/review-a-02-probes.py --output /tmp/k22a-review-a02
```

Retained [summary](review-a-02/summary.json) records direct observations, counts and log
hashes for [control](review-a-02/control.log), [bare-enum](review-a-02/bare-enum.log) and
[MCP-name](review-a-02/mcp-name.log). Raw Node failure logs retain their original whitespace;
the report, probe and JSON records pass the whitespace check. The declared search is exactly those two one-site
ablations and the maintained fetch negative control, plus inspection of the changed tests,
fixtures, specification and administrative claims. No new counterexample was found.

Not checked: A-01's unchanged passed obligations; a new cumulative B..C product review;
additional mutation sites, differential validators or a wider keyword/location search;
new provider, isolation, policy/consent, result-ingress or settlement behavior. The complete
CI suite was inspected, not rerun locally. Historical implementer-local execution chronology
and private owner conversations were not independently authenticated; this verdict uses
the supplied owner authorization, committed tree, my runs and pinned CI payload. No
third-party source was incorporated or dependency changed by this review.

## Findings and handoff

No new findings; no K22A-R02 IDs assigned. K22A-R01-01, K22A-R01-02 and K22A-R01-03
are closed with the specified maintained counterexamples and observations. All six scoped
checks pass, and A-01's prior passes carry forward under A-04. Integration, cleanup and
successor release remain the owner's actions.

Exact status for transcription: **K2.2a ACCEPTED. Independent bounded delta review A-02:
ACCEPT at H2 `5c038a6e1239e97cd493995ef160361f5e3ee9cd`; K22A-R01-01 to -03 closed;
no new findings.**

ACCEPT
