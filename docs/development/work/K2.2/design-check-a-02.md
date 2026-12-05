# Design check A-02 — K2.2a operation contract

**Verdict: NOT APPROVED.** A-02 adopts the owner's interpreter choice and supplies a workable
canonical-byte binding and bounded instance diagnostics. Its new producer/graph contracts and case
manifest still need the corrections below before implementation. This is a design check, not
implementation acceptance, a change to 007, or release of K2.2b.

## Identity and bounded scope

- Reviewer: Codex, GPT-6, independent design-check session, 2026-12-04 (America/New_York).
- Candidate: [design-a-02.md](design-a-02.md) at
  `8dd9d229389af68f57469eb7c602fc992a7f466d`, also the local `origin/claude/k2.2a` reference.
  That commit adds only the design note; it implements none of the proposed mechanisms.
- Review branch: `codex/k2.2a-design-check-02`, created directly from that commit in a separate
  worktree. The original checkout remains on `claude/k2.2a`.
- Governing review inputs: [check A-01](design-check-a-01.md),
  [owner choice A-01](owner-choice-a-01.md), A-02, and A-01's retained port, admission/refusal,
  subset and maintenance obligations. The brief's criterion definitions remain the criterion IDs;
  owner decision 1 replaces validator selection/version and makes K22a-5 inapplicable.
- Scope: owner decisions 1–4, DA01-CHK-01 through DA01-CHK-05, and defects introduced by A-02's new
  mechanisms. A-01's unchanged passes on authority/settlement scope, public Effects and pinned K0
  suites are not reopened. No planner notes, `~/.claude/projects`, or subagents were used.

Ownership remains Kernel for intent/admission/refusal records, the contract package for interpretation,
and producers for lossless import/projection. No new Runtime/Driver or deployment rule is needed.
Architecture was checked through the overview/reference, Kernel, Operation, action admission and
external-protocol value-fidelity owners; the development front door, relevant 002 baseline and 006
design-check rule supply implementation/process context. The research reading-map sections on
canonical validation, live capture, plan/apply, evidence and action retry were background only.

## Owner decisions 1–4

| Decision | Assessment |
|---|---|
| 1 — independent interpreter; no third-party validator | **Answered.** §§2–4 select our eleven-keyword interpreter, retain the refusal/annotation inventory, and identify its implementation commit/profile. No third-party validator code is selected, copied or adapted by this design. The candidate is documentation only. Manifest/import checks do not themselves prove source provenance; the build report must still state the reuse method. This does not clear cfworker. |
| 2 — bytes, Kernel value boundary, one snapshot, guarded graph | **Partly answered.** §1.2's byte/digest mechanism is realizable; §1.7's direct-versus-transitive policy is contradictory (DA02-CHK-02). |
| 3 — stock preservation, bounded diagnostics, complete boundary-specific manifest | **Partly answered.** Own-key projection and first-failure diagnostics address the original mechanisms. Projection/oracle details and the executable manifest remain incomplete (DA02-CHK-03 through DA02-CHK-05). |
| 4 — pattern refusal; narrow item 8; legacy documentation; permanent refusal | **Answered at design level.** `pattern` reaches the gate, M8 keeps operational observations distinct with `evidence: "none"`, §6 records legacy counterexamples/repair triggers, and §§1.3–1.4 preserve rechecks, non-revival and L-48. Correct the manifest's blanket zero-hook assertion for retirement in the hook; this does not change the accepted order. |

## Single snapshot and digest (§1.2)

**PASS at design level.** The existing public validator calls the slot-based byte copier and strict
parser, returning only the frozen value ([values.ts](../../../../packages/kernel/src/values.ts):11–19;
[canonical-bytes.ts](../../../../packages/kernel/src/canonical-bytes.ts):57–69, 300–315). It rejects
shared backing memory and non-canonical text. Under the stated cooperative environment, an immediate
native copy after that synchronous call, without caller callbacks or property reads, has the same
contents. Gate and interpreter can share V while the digest uses its uniquely corresponding O.

This is one **semantic snapshot**, not one physical byte copy: the validator already makes an owned
copy internally. The producer's copy must use captured typed-array slot access/native copying, not
caller `slice`, `buffer`, iterator or species hooks. No new encoder or Kernel export is needed.
The fixed tag/NUL and byte-length-prefixed identity strings make the digest framing unambiguous;
canonical input removes key-order/spelling ambiguity. D-BYTES, D-ARGS and D-REV are appropriate
closing families. Include a fixed digest vector, nonzero-offset byte view and zero-caller-hook copy
control when pinning those fixtures; don't derive the expected digest with the implementation helper.

## Diagnostic bound (§1.5)

**PASS for instance failures.** One first failure, a closed code list, and a pointer capped by Unicode
scalar count fit comfortably inside the port's 8 × 512 limit. Escaping before measuring and marking
an abbreviated prefix avoid both surrogate splitting and falsely claiming an exact long location.
`invalid_input` therefore stays a permanent refusal rather than becoming `contract_unavailable`.
The one-issue mechanism supersedes the third-party validator's many-error behavior.

Two details still need correction: the non-BMP truncation fixture never reaches the scalar cap
(DA02-CHK-04), and byte-parser refusals do not already carry JSON Pointers (DA02-CHK-05).

## Deterministic criterion closure and manifest (§§4–5)

These labels assess the proposed closing design, not shipped behavior. **The answer is not yet yes
for all of K22a-1 through K22a-4.** Each has a deterministic route to closure; the current manifest
cannot be run literally to establish all four.

| Criterion | Result | Closing mechanism / remaining correction |
|---|---|---|
| K22a-1 | **FAIL for the complete executable plan; retain A-01's inventory PASS** | Pinned 61-name inventory, 132 keyword-location refusals, unknown-key cases, profile/table fingerprint and documentation equality are deterministic. Value/form/location coverage and impossible S-instance obligations need DA02-CHK-04. A table hash detects table drift, not arbitrary interpreter behavior changes. |
| K22a-2 | **PASS for the closing mechanism, with manifest corrections required** | O checks whole-Outcome rejection without an intent; R-REF/R-INPUT/R-DIAG check permanent refusal and zero adapter calls; U distinguishes unusable answers; P prevents always-refusing implementations passing. A check-2 refusal has already called the hook once, as the row itself correctly says. |
| K22a-3 | **PASS for the closing mechanism** | B binds exact operation/revision/canonical input, ignores replacement/default fields, retains immutable revision mappings, records the contract and kills removal of check 2 with B-9. Positive controls assert exactly one attempt and the exact adapter request. Keep all three proposal-field mutations explicit in B-1. |
| K22a-4 | **FAIL as written** | Shared accepted/refused cases, declared stock representability, M8 and M9 are suitable in principle. MCP era/refusal handling, stock projection/oracle agreement and producer cases need DA02-CHK-01/03/04. |
| K22a-5 | **INAPPLICABLE by owner decision 1** | No selected third-party validator; no new license investigation is required for this choice. Existing dependency use is not a claim that the whole application has no third-party code. |

## Numbered findings

### DA02-CHK-01 — Bind the MCP raw-request claim to an enforced protocol era and refusal contract

**Evidence.** A-02 §1.6:158–176 asserts that client 2.0.0's `listTools()` loses `__proto__`, substitutes
an identity Standard Schema, and names baseline `2026-07-28`. It accepts a supplied `client` but does
not state how its negotiated era is checked or how a malformed listing is returned as a refusal.
M9 has no malformed-response or cursor row.

The package version alone does not determine the behavior. Independent probes with the installed
2.0.0 client and real `InMemoryTransport` produced:

| Connection / result | Identity-schema raw request | Normal `listTools({ cursor: "first" })` |
|---|---|---|
| Legacy `2025-11-25`; own `properties.__proto__` | Preserved | Dropped |
| Legacy; `{}`, `tools: {}`, `tools: [null]`, numeric Tool name, missing input schema | Accepted by the request | Rejected as an invalid result |
| Pinned modern `2026-07-28`; the same own `__proto__` | Preserved | **Preserved** |
| Pinned modern; the five malformed payloads above, with valid modern result/cache envelope | Rejected as an invalid result | Rejected as an invalid result |

This follows the package's primary code: `request` selects either the supplied Standard Schema or
`codecResultValidator`; the modern codec's `decodeResult` validates the wire result before returning
the original payload's members. The modern Tool schema keeps `properties` through its loose schema
object, whereas the legacy Tool schema uses a record parser. Relevant installed artifact:
`@modelcontextprotocol/client@2.0.0/dist/src-D_zzAWoS.mjs`, lines 1056–1074, 2770–2785,
3920–3980, 5978–5984 and 6140–6145. Thus it would be incorrect to claim the raw request bypasses
all modern wire validation, or that the demonstrated loss necessarily occurs on A-02's stated baseline.

**Required change.** Specify the accepted client/era and a total listing failure result before
producing declarations. Prefer enforcing the stated modern baseline and using the ordinary
schema-validated one-page `request({ method: "tools/list" })`, with a regression proving original
schema preservation. If legacy connections remain supported, the identity path needs explicit,
non-transforming structural validation; it cannot inherit `listTools()`'s guarantees by name.
Validate/refuse the listing envelope, Tool entries/names and ambiguous duplicate names, define
missing input-schema and present output-schema handling, and define request-rejection handling.
Keep `nextCursor` an explicit refusal, including its presence/type policy. Pin all these cases on
the actual supported era, with zero returned declarations for a refused whole listing and zero
`tools/call` calls. Do not replace preserved raw schemas with a lossy parsed clone.

### DA02-CHK-02 — Separate direct import policy from transitive reachability

**Evidence.** §1.7:180–205 permits MCP → SDK root but says MCP never reaches Kernel. The actual path is:

```text
integration-mcp → sdk/src/index.ts → application.ts → host.ts → @arrokothi/kernel
```

[SDK index](../../../../packages/sdk/src/index.ts):1 exports `application.ts`;
[application.ts](../../../../packages/sdk/src/application.ts):18–19 also names Kernel types and imports
the host; [host.ts](../../../../packages/sdk/src/host.ts):13 imports Kernel runtime values. A full
`walkModuleGraph` from SDK root visited 165 files and reached `packages/kernel/src/index.ts`.
Stock likewise reaches SDK/core/`canonicalize`, and Kernel's own builtins, beyond the table's
apparent inherited allowlist.

The existing quarantine at
[kernel-landing-zone.test.ts](../../../../tests/conformance/architecture/kernel-landing-zone.test.ts):500–542
checks **direct resolved importer edges**, despite its broad English title. By contrast,
`walkModuleGraph` follows internal imports transitively, and `boundaryViolations` checks the edges
the walk supplies ([module-graph.ts](../../../../tests/conformance/architecture/module-graph.ts):298;
[boundary-policy.ts](../../../../tests/conformance/architecture/boundary-policy.ts):158–204).
Merely allowing Kernel's root file would also reject its internal imports under an unmodified
contract-zone traversal. Likewise, a package-wide contract zone must not let the root entry acquire
SDK access by importing its sibling `stock.ts`.

**Required change.** Make the MCP prohibition explicitly **no direct Kernel import**, accepting and
documenting Kernel reach through SDK. Split the table into direct-entry edges and permitted transitive
closures. Keep Kernel's own full transitive dependency quarantine unchanged. Define origin-sensitive
rules/traversal boundaries for the contract root and stock entry, preserving the ban on contract-root
→ stock → SDK. Preserve existing named SDK importers when adding `catalog.ts`/`stock.ts` to the direct
quarantine. Add positive controls for the intended SDK → host → Kernel path and negative controls for
a direct MCP → Kernel edge and a root → stock → SDK bypass. If literal no-transitive-Kernel reach is
desired instead, QA-2 must change to codec injection or another separately approved public codec
entry; the proposed SDK-root import cannot satisfy it.

### DA02-CHK-03 — Make stock projection and its legacy drift oracle agree

**Evidence.** §1.6:148–154 says both “the mapping is `toJsonSchema`'s” and “values are copied verbatim”.
§5:414–415 promises equality with legacy projection for every representable non-`__proto__` row.
The cited [legacy projector](../../../../packages/core/src/schema/value-schema.ts):310–350 does more
than the known key bug:

- `additionalProperties === true` turns malformed `"false"` into `false` instead of passing it to
  the gate. `string_array.choices` values `false`, `0` and `""` disappear through a truthiness test.
  Field descriptions `false`, `0` and even the valid empty string are omitted. These observations
  were reproduced from the candidate's source. A-02's verbatim rule must explicitly supersede these
  branches; the same mapping cannot both retain their output and leave the gate sole judge.
- For valid stock fields authored in order `b`, `a`, both required, legacy projection produces
  `required: ["b", "a"]`. A-02 first canonicalizes/parses the stock schema, so projection sees
  `a`, `b` and produces `["a", "b"]`. Canonical JSON does not reorder array elements. Comparing
  against the original live object's legacy projection therefore fails even without a special key.

**Required change.** Specify the projection's presence tests and structural refusals for each stock
kind/field wrapper. Preserve present mapped values for the gate, or name a producer refusal where
projection is impossible; never use legacy truthiness/coercion to make malformed data disappear.
Define exact handling of absent/malformed `fields`, `choices`, `items`, descriptions and extra field
wrapper members. Compare legacy projection only on well-formed supported inputs over the **same
frozen canonical stock snapshot**, with explicit exclusions for deliberate corrections such as empty
description preservation and `__proto__`. Add the reversed required-key order and falsy-value cases
to the producer manifest. This is clarification of the new stock path, not a demand to repair the
legacy projector or pinned K0 suites.

### DA02-CHK-04 — Replace contradictory manifest obligations with explicit runnable cases

**Evidence.** §5 is substantially better than A-01's plan, but its counts do not yet define a complete
executable oracle:

1. D-REV is labeled boundary 1, whose universal observation is refusal, `inspect === null` and
   `unknown_*`. D-REV includes successful identical redeclaration and conflicting/retired redeclaration
   that must retain an existing catalog entry. M9's successful `__proto__` preservation control also
   cannot use that universal invalid-declaration observation. §4:313 says every R-REF case makes zero
   hook calls, while its retirement-inside-hook row correctly requires one.
2. R-DIAG's `200 × U+1F600` name yields a pointer of **201 scalar values**, although 401 UTF-16 code
   units. It is not truncated by a 256-scalar cap. It cannot prove code-point-safe truncation.
3. S's universal “passing and failing value for every keyword” is impossible literally: contradictory
   lengths have no satisfying string, annotation keywords never reject instances, and `maxItems` or
   `maxLength` of `1e300` cannot be exceeded by a core-valid instance. A wrong-type failure proves
   `type`, not those bounds. Optional-property absence is not a passing exercise of its child bounds.
4. D-SHAPE gives 54 templates but does not pin the schema-node placements/expansion counts required
   by DA01-CHK-04. It covers `enum` plus `minLength`, not the separately forbidden `maxLength`
   combination. S16–19 cover required/closed and optional/open special-key objects at root/nested
   positions, but not required/open and optional/closed. No family exercises the new stock producer's
   structural refusals/live capture; no M9 row exercises malformed listings or pagination refusal.
5. Stock dispositions are promised rather than enumerated, and most accepted schemas, instances and
   issue oracles remain “pinned by the build”. Family row counts alone cannot catch duplicate IDs,
   skipped adapter executions, or a missing location/form replaced by another row. R-INPUT/P have
   no fixed instance inventory from which their counts can currently be derived.

**Required change.** Provide a finite manifest or explicit generation rules with stable IDs, concrete
schema/instance inputs, expected issue/verdict, producer disposition, boundary and pre/post-state.
Separate new-declaration failure from retained-entry failure and successful declaration controls;
scope issue equality to producers that actually reach `declare` with the same schema bytes. Use a
pointer longer than 256 scalars (for example 300 emoji) and pin both exact and abbreviated outputs,
including escaped-name truncation. Replace impossible instance obligations with named exceptions
and reachable controls; place all leaf-schema examples inside valid object-root fixtures. Expand
form/location and special-key dimensions, add stock intake and MCP response cases, and reconcile
counts. The guard must check unique IDs and the executed path/instance set, not just array length.
Keep the stated aggregate verification command and check-2 mutant. No unrelated test expansion is
required.

### DA02-CHK-05 — Define the diagnostic fallback for byte-boundary failures

**Evidence.** §1.5 gives every declaration refusal a code/mark/JSON-Pointer issue, but §1.2's selected
API returns legacy-style located paths, not JSON Pointers. The parser constructs dotted/array paths
and substitutes `<omitted>` after 128 UTF-16 units
([canonical-bytes.ts](../../../../packages/kernel/src/canonical-bytes.ts):247–250). Both byte inputs
`{"a.b":"\ud800"}` and `{"a":{"b":"\ud800"}}` produce `lone_surrogate` at `path: "a.b"`.
The correct JSON Pointers would be `/a.b` and `/a/b`; the API's answer cannot distinguish them.
For invalid UTF-8 or truncated JSON there may be no parsed node at all. The cap is sound, but the
projection is not specified for these failures.

**Required change.** Define a total fallback without changing or re-parsing the accepted Kernel
boundary. A small option is a documented whole-document root pointer for every byte-boundary
refusal, with `exact` referring to the refused document, not a claimed offending leaf. Give malformed
identity arguments similarly explicit locations. Never reinterpret the dotted path as a JSON Pointer
or pass `<omitted>` as one. Pin the two ambiguous-path examples, an omitted path and an invalid-UTF-8
case. Keep precise pointers for schema-gate and instance failures, whose traversals own the segments.

### DA02-CHK-06 — Correct the new interpreter's work bound

**Evidence.** §2:248–251 claims work linear in schema and instance sizes, except enum membership and
code-point counting. Its ordered object rule nevertheless scans schema `properties` for every
instance object, including absent optional members. Put 4,096 optional string properties on an array
item schema, and put 4,096 empty objects in that array under the object root: this demands
**16,777,216 property-presence checks**. The schema and instance encode to 105,480 and 12,295 bytes
respectively in the reproduced fixture and pass the core limits. Checking each instance node against
one schema node does not make each schema-member scan occur only once. A-01's retained §3 product
bound and A-02's new linear claim also disagree.

**Required change.** State an honest product bound for the specified algorithm, including repeated
schema-member/required scans and string comparison cost, or specify indexed traversal that supports
the stronger claim while preserving the chosen first-failure order. A deterministic counted fixture
for the wide-schema/repeated-empty-object case should substantiate the chosen argument; do not use
a wall-clock timeout as its oracle. This finding does not require a new admission policy, arbitrary
fuel limit, or third-party validator.

## Closure of earlier findings

- **DA01-CHK-01 — PARTIALLY CLOSED.** §1.2 resolves bytes, canonical codec, framing, frozen value and
  mutation/redeclaration mechanics. §1.7 still needs DA02-CHK-02; the producer/test corrections above
  prevent declaring the complete boundary finished.
- **DA01-CHK-02 — PARTIALLY CLOSED.** Own data-property projection fixes the original `__proto__`
  loss mechanism, and the optional/open regression is explicitly retained. Complete the required
  special-key matrix and projection/oracle rules in DA02-CHK-03/04 before closing the stock claim.
- **DA01-CHK-03 — CLOSED AT DESIGN-MECHANISM LEVEL.** One bounded first-failure diagnostic keeps
  real schema failure `invalid_input`. Correct the non-BMP test in DA02-CHK-04. DA02-CHK-05 concerns
  the new declaration-byte diagnostic mapping, not a reopening of the old instance-error defect.
- **DA01-CHK-04 — NOT CLOSED.** The four refusal boundaries are now correct in principle; the manifest
  still has impossible observations, missing dimensions and unspecified row oracles (DA02-CHK-04).
- **DA01-CHK-05 — CLOSED BY OWNER DECISION 1.** No third-party validator is selected and no validator
  source is to be copied/adapted. K22a-5 does not apply. The earlier provenance audit remains historical
  evidence against selecting cfworker without a resolved review, not a license clearance.

## Recommendations on QA-1 through QA-4

| Question | Recommendation |
|---|---|
| **QA-1 — declaration arguments** | **Accept schema bytes plus primitive identity-text arguments.** They retain one semantic snapshot and unambiguous digest framing. Validate both identities before use. An envelope is unnecessary for this owner decision. |
| **QA-2 — SDK root as producer codec** | **Accept with DA02-CHK-02's explicit direct-edge policy.** It reuses the approved wrapper, but MCP then reaches Kernel transitively. Document that fact and test origin-sensitive restrictions; use injection only if the owner instead requires literal transitive exclusion. |
| **QA-3 — raw `tools/list`** | **Do not approve the unconditional recommendation or its stated alternative.** On the advertised modern baseline the tested `listTools()` preserves the key and the codec rejects malformed wire results. Prefer the ordinary validated one-page request with an enforced era and explicit cursor/error handling. If supporting legacy requires an identity schema, pair it with non-transforming validation and tests. Do not accept silent widening as a limitation. |
| **QA-4 — one diagnostic** | **Accept one first failure in fixed order.** It is sufficient for this internal refusal record and has a simple total bound. Fix the declaration-byte fallback and scalar-boundary fixtures; retain permanent refusal and scoped visibility. |

## Evidence and verification limits

Source probes ran on the available **Node v25.2.1**, using the installed MCP client/server **2.0.0**
and the candidate's SDK/core/Kernel sources. These are design-counterexample probes, not the required
Node 26.10+ implementation acceptance run. The build must retain/run the corrected fixtures there.
No validator dependency, third-party implementation, or probe code was added to the repository.

The MCP probe used a real Client and `InMemoryTransport.createLinkedPair()`, with a controlled peer
returning plain JSON data; the special-key fixture was built by `JSON.parse`. For legacy it answered
`initialize` with `2025-11-25`; for modern the Client pinned `2026-07-28`, discovery supplied
`supportedVersions`, and listing replies carried
`resultType: "complete", ttlMs: 0, cacheScope: "private"`. It asserted the negotiated era. The supplied
Standard Schema was the independently written identity `{ "~standard": { version: 1, vendor:
"arrokothi-review", validate: value => ({ value }) } }`. The table above records successful probes;
early malformed modern envelopes were rejected before Tool validation, as the codec requires.

Other probes directly compared `toJsonSchema(stock)` with
`toJsonSchema(validateCanonicalBytes(toCanonicalBytes(stock).value).value)`, inspected the two
ambiguous byte refusals, counted Unicode scalars, checked wide fixture sizes, and walked the real
SDK graph. No A-02 implementation exists to execute; no unrelated runtime suite was claimed.
Only this review document changes on the review branch.
