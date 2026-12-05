# Design check A-01 — K2.2a operation contract

**Verdict: NOT APPROVED.** The port and refusal-first subset are appropriate, but the design does
not yet supply a consistent declaration/canonicalization boundary, the stock path can lose a
constraint, and the license conclusion is incomplete. Resolve DA01-CHK-01 through DA01-CHK-05 and
record the owner's validator choice before building. This is a design check under
[006](../../006-development-process.md#packet-lifecycle), not implementation acceptance or a release
of K2.2b. It does not alter 007's status.

## Identity, access and scope

- Reviewer: Codex, GPT-6, independent design-check session, 2026-12-04 (America/New_York).
- Reviewed design: [design-a-01.md](design-a-01.md) at
  `7ced7da31b39c37e7dad14af11e57f5cb96d06a0`, also the advertised `origin/claude/k2.2a` when checked.
- Design parent: `578adf464c5db1e870125a09e99bca50f0c27043`. Its cumulative difference from the
  integrated K2.1 baseline includes the K2.2 planning/release records; the design commit itself adds
  only the 331-line design note.
- Review branch: `codex/k2.2a-design-check-01`, created directly from the reviewed design in a separate
  worktree. The user's original checkout was not switched. No planner notes or `~/.claude/projects`
  were read. No subagents were used.
- Governing inputs: [brief and owner answers](brief-01.md), [release](release-01.md),
  [007 K2.2](../../007-work-packets.md#k22--concrete-schema-and-admission), 006's design-check rules,
  [AGENTS third-party policy](../../../../AGENTS.md#third-party-code-and-license-review), the mental-model
  overview/reference/Kernel, [Operation](../../../../mental-model/concepts/actions.md#operation),
  [action mechanism](../../../../mental-model/mechanisms/actions.md),
  [external protocols](../../../../mental-model/mechanisms/external-protocols.md), development front
  door and 002's value, Effect and MCP baseline. Relevant prior-art reading-map sections on canonical
  validation, plan/apply, evidence tooling and action retry were consulted as background.
- Source inspection: Kernel canonical bytes, values, entry, coordinator admission/attempt path,
  test factory, Effect types and surface guards; core `value-schema.ts`; MCP schema translator and
  the cited backlog. Independently downloaded cfworker's package and tagged repository, inspected
  source and distributed JS, notices and headers, and read the primary schema/license sources below.

Ownership remains **Kernel for immutable intent, refusal and attempt records; a trusted integration
package for schema interpretation and catalog storage**. No Runtime/Driver or deployment semantics
need to change. The build must resolve its integrated release base separately; this review does not
rebase the requested evidence. Remote main was `f06255adea229d1764c8264e2f0340ae74ab642a` at the
read-only remote check, not the design note's earlier main observation.

## Criterion closure check

These labels assess the proposed closing mechanisms, not shipped behavior. No K2.2a implementation
exists at this revision.

| Criterion | Design-check result | Deterministic closure / remaining work |
|---|---|---|
| K22a-1 | **PASS for keyword inventory; FAIL for complete declaration design** | Independently counted 61 distinct names: 57 across the seven standard vocabulary meta-schemas plus four compatibility names in the root meta-schema. All have a disposition in §3. Table equality, 44 generated refusal cases, unknown-key refusal, version pin and documentation equality are meaningful. DA01-CHK-01/04 must define declaration capture and cover invalid forms, annotations and legal keyword positions. |
| K22a-2 | **FAIL as presently specified** | Unknown operation/revision, retirement and invalid-instance spies are suitable. DA01-CHK-03 must prevent ordinary validation errors becoming `contract_unavailable`; DA01-CHK-04 separates pre-acceptance byte refusals from post-acceptance action refusals. Require zero hook/adapter calls for first-check refusals and a positive admitted control. |
| K22a-3 | **PASS for binding mechanism, subject to DA01-CHK-01** | A frozen intent, immutable revision mapping, verdict-only port, second check after the hook and contract equality protect the request. Keep mutation of all three proposal fields, r1/r2/conflicting redeclaration, retirement in the hook, changed digest and check-2 ablation. Assert exact canonical text and adapter request, plus exactly one attempt on the successful control. |
| K22a-4 | **FAIL** | A shared table and original MCP schema are the right approach. Reusing the stock projector violates the same-subset claim (DA01-CHK-02); the test table must cover its actual input language and adapters (DA01-CHK-04). Item 8's operational records and item 9's explicit refusals can close without settlement. |
| K22a-5 | **FAIL** | The brief expressly closes this by **bounded record review**, not a deterministic proof of legal compatibility. Package integrity, notice presence/content and distribution inclusion can be checked deterministically, but do not replace the source/terms judgment. The exact-version audit below confirms the four MIT notices and identifies unresolved provenance omitted from the design (DA01-CHK-05). |

Thus the answer to “does each criterion close by a deterministic test?” is **no as written**.
K22a-1 through K22a-4 can have such tests after the changes below; K22a-5 deliberately combines a
bounded human/source review with mechanical artifact checks. Do not quietly redefine that criterion.

## Dependency and packet-boundary check

**Decision 2:** the direction is correct. An internal structural port adds no third-party dependency
to `@arrokothi/kernel`, and its current manifest declares none. However, the proposed implementation
package's actual imports and canonicalization provider are contradictory (DA01-CHK-01). The build
must retain a manifest and transitive-import guard: no core, SDK, integration or validator becomes
reachable from Kernel source; built-in `node:` modules remain allowed. Exercise the guard with an
injected forbidden edge, not merely an empty dependency field.

**K2.2b authority:** PASS at design level. Keep `declareTestAdmission`, its unchanged view, and the
internal factory. Grants, policy combination, consent, revocation, dispatch epochs and admission
receipts remain K2.2b. Catalog retirement is revision availability, not an authority decision.

**K2.3 settlement:** PASS at design level. Refusal records establish that no attempt will occur;
operational handoff rows still have `evidence: "none"`. No result Event, certainty refinement, retry
permission or completion with intents is introduced. Keep L-48 even for refused intents.

**Public Effects:** PASS at design level, with an existing deterministic guard in
`packages/kernel/tests/effects-surface.test.ts`: entry exports, declarations, construction behavior
and import reachability. Add `contracts` to the injected-but-ignored public-options probe. Retain
zero adapter calls when the public entry sees Effects. Update stale “until K2.2” prose in the package
manifest/entry/test-factory comments to the owner's K2.3 boundary without opening the surface.

**Pinned K0 suites:** PASS for the reviewed tree. `git diff --quiet ac3f2ed7 7ced7da3 --
tests/conformance/k0 tests/conformance/k0-candidate` exited 0. Keep the build's exact-base diff guard;
no finding authorizes changing either directory. The stock-path correction below must live outside them.

## Numbered findings

### DA01-CHK-01 — Define a realizable declaration and canonicalization boundary

**Evidence.** Design §§1.1–1.2 say the catalog imports nothing from Kernel, declarations pass the
canonical-bytes core, and stock declarations use core `toJsonSchema`. Section 4 limits package
imports to the validator and `node:crypto`. At this candidate the strict parser, encoder and four
limits live in `packages/kernel/src/canonical-bytes.ts` and `value-types.ts`; `@arrokothi/core` is the
different, legacy package containing `toJsonSchema`. The encoder is private, and the exported
`validateCanonicalBytes` returns a frozen value, not a canonicalization service. A live
`inputSchema` object is not the `Uint8Array` input accepted by that boundary. Neither helper can be
used under the stated import allowlist. “Private unfrozen copy” also does not say which single
snapshot supplies the digest, gate and validator.

**Required change.** Specify the declaration input representation, snapshot/copy sequence, exact
codec provider and module graph, including the MCP revision hash. Keep the Kernel dependency-free.
Choose explicitly between an injected codec, an allowed one-way consumer of Kernel's value boundary,
or a separately justified implementation; do not silently duplicate or relocate the accepted core.
Place the stock projection in an explicitly allowed adapter or account for its core dependency.
Constrain the original declaration before projection/recursion and never use `JSON.stringify` as a
lossless validator of arbitrary live objects. Gate, hash and validator must consume the same owned
snapshot. Name tests for each limit, unsupported forms, post-declaration mutation, canonical digest
stability under key order, and conflicting redeclaration retaining the old contract.

### DA01-CHK-02 — The proposed stock projector can erase a supported constraint

**Evidence.** Design §1.2 reuses `toJsonSchema`; §5.3 treats the related legacy defects as outside the
new path. But `packages/core/src/schema/value-schema.ts:338–343` builds `properties = {}` and assigns
`properties[key] = child`. An own field named `__proto__` changes that object's prototype instead of
creating an own schema property. This is the same mechanism as the translator defect cited in §5.3,
and it is on the proposed new stock path.

Reproduced from the pinned source and the fetched 4.1.7 runtime: an **optional** string field named
`__proto__`, with `additionalProperties: true`, projects to an empty own `properties` map. After a
JSON data snapshot, cfworker accepts `{"__proto__":4}`; the original equivalent JSON Schema refuses
it. If the capture rejects the exotic prototype instead, stock refuses a schema the direct/MCP paths
support. Either outcome disproves an unconditional shared-subset claim. The optional/permissive case
is needed; the design's required/closed legacy case alone misses widening.

**Required change.** Make property projection preserve every own key, or explicitly refuse the
problematic authored form **before** projection and apply/document that restriction consistently.
Carry root and nested `__proto__`, `constructor`, `prototype` and `toString` fields through all three
paths, with required/optional and open/closed objects. Assert preserved schema keys and invalid-value
refusal, not merely that declaration returned. Q5 may defer legacy validation repairs, but cannot
defer this dependency of K22a-4. No broad legacy migration or K0 test changes are needed.

### DA01-CHK-03 — Bound catalog diagnostics before they cross the port

**Evidence.** Design §1.1 permits at most eight issue strings of 512 scalar values each; an oversized
answer becomes `contract_unavailable`. Section 1.2 promises JSON Pointer/keyword diagnostics but
specifies no projection/truncation rule. cfworker's `validate.ts:680–713` adds a parent error at each
nested object. Independently, twelve nested properties produce **13 errors despite short-circuiting**;
a 600-character property name produces an instance pointer of **602 characters**. Both fit the
proposed core limits. Passing these diagnostics through would convert a known invalid request into
a retryable hold without the refusal record required by K22a-2.

**Required change.** Define a total bounded diagnostic projection in the catalog: deterministic
selection/count, code-point-safe truncation or a fixed keyword-only fallback, and an explicit marker
if a location is abbreviated. Never expose raw validator messages/instance values. A real schema
failure must remain `invalid_input` with a permanent refusal even when its diagnostic location is
large. Test depth, long ASCII/non-BMP/escaped property names and more than eight upstream errors;
retain separate malformed-port tests that correctly produce `contract_unavailable`.

### DA01-CHK-04 — Make the test plan executable at each actual refusal boundary

**Evidence.** Section 4 puts outside-core input in the same “each asserts” group as accepted-intent
schema failures: recorded action refusal, retry answers `refused`, and no pending Effect. K2.1 rejects
outside-core input during whole-Outcome acceptance, so it creates no intent/Effect to retry. Also,
§3 gives keyword shapes, but the refusal-generation proposal mainly enumerates names. A keyword
inventory is not a test of malformed values, applicability, or preservation by the stock adapter.
The stock runner's “rows with a ValueSchema form” leaves the disposition of excluded rows implicit.

**Required change.** Split the test plan into (1) invalid declaration, (2) invalid Outcome bytes,
(3) accepted intent with invalid operation/input, and (4) unusable port answer. Pin the observation
at each boundary. For (2), assert whole-Outcome refusal retained, no intent/attempt/refusal-row, zero
port/hook/adapter calls, and no state advancement; do not require a nonexistent Effect to answer
`refused`. For (3), assert the permanent refusal and second-call behavior already proposed.

Use a complete case manifest with explicit stock-representable/stock-unrepresentable dispositions.
For every enforced keyword cover valid, invalid, wrong-typed and forbidden forms at all applicable
node locations, including boolean schemas, missing/array `items`, schema-valued
`additionalProperties`, empty/duplicate/non-string enums, malformed `required`/`properties`,
negative/fractional lengths/counts and forbidden keyword combinations. Specify annotation value
shapes and `$schema` placement; test that keyword-looking **property names and example data** are
not mistaken for schema keywords. The 2020-12 and two accepted draft-07 identifiers must run the same
supported cases; unrelated dialects must refuse. Include successful adapter-call controls so an
always-refusing implementation cannot pass. Put these checks, the version/disposition guards and
all retained K1/K2.1 checks in the build's verification command.

### DA01-CHK-05 — Complete the third-party provenance review before selecting cfworker

**Evidence.** The exact package omits the three upstream MIT notice blocks and the Perini notice,
as the design reports. But the complete `format.ts` also cites an optimized O'Reilly IPv4 example
(line 51), a Stack Overflow IPv6 source (line 54), and Jeff Roberson's URI regex article (line 174).
The design's assertion that every term is determined at the exact commit does not account for these.
The tagged MIT notices name only Ajv and punycode. The source references are also present in the
shipped format implementation; refusing the `format` keyword does not remove shipped material.

**Required change.** Amend the third-party record with all these provenance edges and their actual
terms. The O'Reilly permission is addressed below. Resolve the exact IPv6 source/revision and its
license or alternative grant, and the grant for the URI-derived material; record evidence rather
than assuming the umbrella MIT label settles those questions. An authoritative upstream permission
record, a reviewed package that resolves the provenance, or an independently implemented alternative
can close this. Do not merely add guessed attribution or silently strip the file and call the
result an unmodified dependency. Until resolved, apply the brief/AGENTS license stop to adding this
new dependency. This finding is an unresolved-provenance finding, not a claim of infringement or a
finding that commercial use is definitely prohibited.

## Independent license verification

### Exact artifacts and inspection

Fetched the [4.1.7 registry metadata](https://registry.npmjs.org/@cfworker%2fjson-schema/4.1.7), its
[tarball](https://registry.npmjs.org/@cfworker/json-schema/-/json-schema-4.1.7.tgz), and cloned
`https://github.com/cfworker/cfworker.git` at tag `@cfworker/json-schema@4.1.7`.

| Identity | Independently observed |
|---|---|
| Tag checkout and registry `gitHead` | `a76c3c984424ae80bc762b2a278fa1797357cd1a` |
| Tarball SHA-1 | `357b73c483d198a0586ce4065dae499addd50154` (registry value; SHA-512 below recomputed) |
| Tarball SHA-256 | `c6444b259179d6b1bbf12b0179dd5b1b9b6ca6e42334347a100cbf9cfe9bb057` |
| Tarball SHA-512, base64 | `X/SpuO5UlfOsqkKSBKSlBUjp7oO22MspkhhqeaoU8aKOF6m8SR5Lue0kX/jujURN4xEvHa0ntWA2V3/DmXqN6w==` |
| Contents | 85 files; no LICENSE/NOTICE/COPYING file; no complete license text in source or distributed JS headers |
| Source comparison | All nine packaged `src/*.ts` files byte-identical to the tagged repository |
| Runtime dependencies | None declared; ESM/CommonJS entry and internal imports inspected |

Read the root license, full third-party notices, package manifest and all nine source headers;
searched all packaged source/distributed text for license/copyright/provenance and inspected the
referenced regions. Distributed JS is included in this audit, but I did **not** rebuild it or claim
reproducible-build equivalence. No dependency was installed in ArrokothI. These downloads and probes
are audit evidence, not a newly incorporated library or copied implementation.

### The four confirmed MIT notices

If ArrokothI distributes this package or substantial portions, the following four notices must
travel with that distribution. For each, preserve the **complete source MIT text**, including the
permission, inclusion condition and warranty/liability disclaimer, not just an SPDX label or link.
The exact copyright lines and sources are:

1. **cfworker:** `Copyright (c) 2020 Jeremy Danyow` —
   [tagged LICENSE.md](https://github.com/cfworker/cfworker/blob/a76c3c984424ae80bc762b2a278fa1797357cd1a/LICENSE.md).
2. **punycode.js / `ucs2-length.ts`:** `Copyright Mathias Bynens <https://mathiasbynens.be/>` —
   [tagged THIRD_PARTY_NOTICES.md, punycode.js block](https://github.com/cfworker/cfworker/blob/a76c3c984424ae80bc762b2a278fa1797357cd1a/THIRD_PARTY_NOTICES.md).
3. **Ajv / `format.ts`:** `Copyright (c) 2015-2021 Evgeny Poberezkin` —
   [the same tagged notices, ajv block](https://github.com/cfworker/cfworker/blob/a76c3c984424ae80bc762b2a278fa1797357cd1a/THIRD_PARTY_NOTICES.md).
4. **URL regex:** `Copyright (c) 2010-2018 Diego Perini (http://www.iport.it)` —
   [pinned regex-weburl.js header](https://gist.githubusercontent.com/dperini/729294/raw/9a79083a205352e7a78f4c9a7fa81e708c8f9e18/regex-weburl.js).
   Gist API head at retrieval: `2792946bae13907d67b0f8179b2e45c4bf554d00`; the file's immutable raw
   revision is the one linked. This notice is absent even from cfworker's repository notices.

The four texts grant use, modification and distribution, including commercial distribution, subject
to carrying the notices. None of these four texts contains a noncommercial, hosted-service,
multi-tenant or copyleft restriction. That observation does not resolve the separate provenance
questions below. A source-tree `packages/operation-contract/THIRD_PARTY_NOTICES.md` alone is
insufficient if packaging omits it: require a pack/distribution check and a notice bundle accompanying
any shipped dependency or bundle. Upstream registry provenance is not license clearance.

Useful independent content hashes (SHA-256):

- `LICENSE.md`: `376944252ab78ca6b41aee44ddea8894927ee67891e77e61eb9d59af63e35094`
- `THIRD_PARTY_NOTICES.md`: `4f4a73e1f6978efa0aece85e05471f64ddbefde9378ec14d6a75184af44676fb`
- tagged `src/format.ts`: `05beba83d658706c5cf5a8a0d7a66b79544f7f2b48f09178b1ac6c050ea8b4f5`
- pinned Perini file: `672af6a89e71a40a5d3844d576694ccfd37efcd235b66558c2c71dd6669c0958`

### Additional headers and Q3 judgment

The [complete tagged format source](https://github.com/cfworker/cfworker/blob/a76c3c984424ae80bc762b2a278fa1797357cd1a/packages/json-schema/src/format.ts)
has three additional source references, not covered by the design's four-notice discussion:

- **IPv4 / O'Reilly.** The cited first-edition recipe is
  [Matching IPv4 Addresses](https://www.oreilly.com/library/view/regular-expressions-cookbook/9780596802837/ch07s16.html).
  Its [Using Code Examples](https://www.oreilly.com/library/view/regular-expressions-cookbook/9780596802837/pr02s06.html)
  permits use of examples in programs and documentation and makes attribution optional; significant
  reproduction/example collections have different permission requirements. My assessment is that
  this small embedded example fits the stated program-use permission. It does **not** add a fifth
  mandatory MIT notice. Record this separate permission and retain the source attribution.
- **IPv6 / Stack Overflow.** The header links a question with multiple answers, not a particular
  author/revision or grant. [Stack Overflow's licensing policy](https://stackoverflow.com/help/licensing)
  assigns CC BY-SA versions by contribution date. The question link is insufficient to determine
  which text was adapted and which terms apply. I did not establish an alternative MIT grant for
  that exact material. Do not invent an author/year or claim CC BY-SA necessarily governs the whole
  package; resolve the source and license first.
- **URI / Jeff Roberson.** The source cites
  [Regular Expression URI Validation](https://jmrware.com/articles/2009/uri_regexp/URI_regex.html),
  credited to Jeff Roberson and revised 2012-10-06. The article and its raw HTML offer copyable regex
  snippets but I found no explicit license grant or notice conditions there. An invitation to copy
  snippets is not enough evidence for the design's asserted complete MIT notice set. Determine the
  permission or upstream provenance applicable to this adaptation.

**Q3: I agree that the four identified MIT works have clear terms and missing notices. I do not
agree that the entire unmodified package is established as “clear terms, missing notices only.”**
The exact four confirmed mandatory notices are listed above; an exhaustive additional-obligation
list cannot honestly be supplied until the IPv6/URI provenance is resolved. The existing transitive
4.1.1 installation does not clear 4.1.7. The hold applies to the proposed new dependency, not to this
review or unrelated work. I did not independently re-audit the rejected Hyperjump/Ajv candidates;
their design-note license summaries are not endorsed by this review.

## Recommendations on Q1–Q6

| Question | Recommendation and reason |
|---|---|
| **Q1 — validator** | **Conditionally favor cfworker 4.1.7 technically; do not select/add it until DA01-CHK-05 closes.** The fetched code is synchronous, dependency-free and interpreted. Searches of packaged TS/JS found no `eval(`, `new Function`, dynamic `import(` or `fetch(`. Refusing all references/patterns/formats is a credible bounded profile, subject to the actual gate and diagnostics. If provenance cannot be resolved, use an independently implemented JSON-Schema-semantics interpreter in the separate package, with the same conformance table. Do not extend legacy `ValueSchema` semantics or silently substitute another version. The owner still chooses. |
| **Q2 — pattern** | **Refuse it.** A core length limit does not give a useful synchronous bound for arbitrary backtracking regexes. Keep pattern refusal on stock projection too, with positive string-length/enum controls. A future bounded regex profile needs its own decision. |
| **Q3 — packaging/terms** | **No blanket “clear terms” approval yet.** Preserve the four complete MIT notices and resolve the two provenance questions above. Missing tarball notices alone are remediable; the omitted source-license questions are a separate issue. |
| **Q4 — MCP item 8** | **Accept the narrow proposal.** Local validation refusal means no call and a refusal record. JSON-RPC error, Tool `isError` and timeout occur after an attempt and retain `evidence: "none"`, distinct operational observations and no retry. Use a controlled fake client, not wall-clock timeouts. Assign evidence certainty, rich results, result Events and cancellation/settlement races to K2.3; do not claim the whole research backlog item is implemented. |
| **Q5 — legacy defects** | **Choose (a) for the legacy validator, with a scoped exception for DA01-CHK-02.** Correct the lossless claim and record the five concrete legacy counterexamples in 017 with a repair trigger. Do not broadly change null handling, Unicode length or legacy validation in this packet. The stock projector used by K2.2a must be fixed or explicitly refused consistently now, with maintained regression cases outside K0. |
| **Q6 — refusal record** | **Accept a permanent Kernel validation-refusal record without a receipt in this internal phase.** It implements the canonical “no attempt ever” rule and does not settle external work or authority. Re-check eligibility after foreign calls, keep the guard through answer observation, and test cancellation/re-entry/duplicate refusal and scoped inspection. K2.2b may integrate its representation only while preserving the immutable refusal fact and old Effect's non-revivability. L-48 remains unchanged. |

## Reproducible observations and verification limits

The probes below ran successfully with the available **Node v25.2.1**. They demonstrate source-level
counterexamples; they are not repository acceptance tests on the required Node 26.10+ baseline.
A pre-existing Node 26.10.0 directory contained no Node executable, so no supported-version rerun
is claimed. The implementation must maintain and rerun these regressions under its supported Node.
No full test suite was run for this documentation-only design check. Fetches, hash comparisons, the
keyword union check, three probes and the pinned-K0 diff check succeeded. Local document links,
numbered finding/question coverage and Markdown fences were also checked.

Re-fetch into a disposable directory (no install scripts):

```sh
curl --fail --location https://registry.npmjs.org/@cfworker/json-schema/-/json-schema-4.1.7.tgz -o json-schema-4.1.7.tgz
tar -xzf json-schema-4.1.7.tgz
git clone --depth 1 --branch '@cfworker/json-schema@4.1.7' https://github.com/cfworker/cfworker.git upstream
git -C upstream rev-parse HEAD
```

Run the following with `AUDIT_DIR` set to that absolute directory and `node --input-type=module`
from the reviewed repository root. This executable probe is independently written review evidence,
not third-party source copied into ArrokothI:

```js
import assert from 'node:assert/strict';
import { toJsonSchema } from './packages/core/src/schema/value-schema.ts';
const { Validator } = await import(`${process.env.AUDIT_DIR}/package/dist/esm/index.js`);
const fields = JSON.parse('{"__proto__":{"schema":{"kind":"string"}}}');
const projected = toJsonSchema({ kind: 'object', fields, additionalProperties: true });
const input = JSON.parse('{"__proto__":4}');
const direct = JSON.parse('{"type":"object","properties":{"__proto__":{"type":"string"}},"additionalProperties":true}');
assert.deepEqual(Object.keys(projected.properties), []);
assert.equal(new Validator(JSON.parse(JSON.stringify(projected)), '2020-12').validate(input).valid, true);
assert.equal(new Validator(direct, '2020-12').validate(input).valid, false);
const key = 'x'.repeat(600);
const errors = new Validator({ type: 'object', properties: { [key]: { type: 'string' } } }, '2020-12')
  .validate({ [key]: 1 }).errors;
assert.equal(errors.at(-1).instanceLocation.length, 602);
let schema = { type: 'string' }, value = 1;
for (let i = 0; i < 12; i++) {
  schema = { type: 'object', properties: { x: schema } };
  value = { x: value };
}
assert.equal(new Validator(schema, '2020-12').validate(value).errors.length, 13);
```

The inventory was obtained by unioning the top-level `properties` keys of
[core](https://json-schema.org/draft/2020-12/meta/core),
[applicator](https://json-schema.org/draft/2020-12/meta/applicator),
[validation](https://json-schema.org/draft/2020-12/meta/validation),
[unevaluated](https://json-schema.org/draft/2020-12/meta/unevaluated),
[meta-data](https://json-schema.org/draft/2020-12/meta/meta-data),
[format-annotation](https://json-schema.org/draft/2020-12/meta/format-annotation),
[content](https://json-schema.org/draft/2020-12/meta/content), and the four compatibility properties
in the [root meta-schema](https://json-schema.org/draft/2020-12/schema).
The optional format-assertion vocabulary uses the same `format` name; the gate refuses it.
The build should pin the inventory and its provenance, not depend on live network fetches in tests.
Retain the default-deny rule for names outside that inventory and separately test draft-07-only names
such as `additionalItems`. Legal applicability and complete validator conformance remain bounded
review obligations; an inventory equality check cannot prove either.
