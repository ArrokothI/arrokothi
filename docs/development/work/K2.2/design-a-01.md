# Design A-01 — K2.2a (operation contract)

Written 2026-12-03 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.2a`. No
code exists. It answers [brief 01](brief-01.md) (K22a-1 to K22a-5, with the owner's answers) under
[release 01](release-01.md) and 007's K2.2a row, building on K2.1's
[design 02](../K2.1/design-02.md), [implementation 01](../K2.1/implementation-01.md) and
[review 01](../K2.1/review-01.md).

**Base.** Release 01 sets B to main after the release merge. At writing, origin/main was still
`ac3f2ed7`, and the release commit `578adf46` existed only on `origin/claude/k2.2-brief`, with no PR.
This note is written on `578adf46` (main plus the two K2.2 record commits) so its links resolve. B is
recorded once the merge lands, and the branch is rebased if that merge is a squash.

## 1. Mechanism

### 1.1 The port (decision 2)

An internal Kernel module, `packages/kernel/src/operation-port.ts`, which `index.ts` does not re-export:

```ts
interface OperationCheckRequest {      // frozen; built by the Kernel from the committed intent
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: string;              // canonical JSON text (JCS) of the intent's input, from the core encoder
}
type OperationCheckAnswer =
  | { verdict: "valid" | "retired_revision"; contract: string }
  | { verdict: "invalid_input"; contract: string; issues: readonly string[] }
  | { verdict: "unknown_operation" | "unknown_revision" };
interface OperationContractPort { check(request: OperationCheckRequest): OperationCheckAnswer }
```

- **Synchronous**, like K2.1's dispatch; §3 makes validation local and bounded.
- **Read like the adapter.** `check` is read once at install (`hostMember`). The answer is observed
  once, own fields only: `contract` must be identity text, and `issues` at most 8 identity-text entries
  of at most 512 scalar values. A throw or any other shape is *unusable* (§1.3).
- **Verdict only.** The Kernel never reads a value, default or normalized input from the port; the
  adapter still receives the intent's own input, so a validator cannot mutate, default or coerce what
  is sent. `contract` is the catalog's revision digest (§1.2), recorded but not computed by the Kernel.
- **No dependency in either direction.** The Kernel package keeps zero dependencies. The implementation
  package satisfies the interface structurally and imports nothing from the Kernel. Only tests wire the
  two, as K2.1's tests wire the adapter.

Installation: `createTestEffectCoordinator(options, { admission, adapter, contracts, effectsPerOutcome })`.
`contracts` is required, with no default and no permissive catalog. K2.1's test kit gets a real catalog
declaring the operations its tests use; non-object inputs there become `invalid_input` (§3).

### 1.2 The implementation package

A new workspace package, `packages/operation-contract` (`@arrokothi/operation-contract`, private), is
the only package that depends on the validator, under an exact pin (§2). `createOperationCatalog()`
returns:

- **`declare({ operation, revision, inputSchema })`** → `{ ok: true, contract }` or
  `{ ok: false, issues }`. The document first passes the canonical-bytes core (its four limits bound it;
  its numbers are core doubles), then the **subset gate** (§3, our code), which refuses with located,
  keyworded issues. Only then is a validator built, over a private unfrozen copy, because cfworker
  writes non-enumerable `__absolute_uri__` onto schema nodes. `contract` is `sha256-` plus the hex
  digest of the canonical bytes of `{ operation, revision, inputSchema, validator: "<name>@<version>" }`.
  An identical re-declaration is idempotent; different content is `revision_conflict`. Revisions never
  change once declared.
- **`retire(operation, revision)`** is one-way; afterwards `check` answers `retired_revision`.
- **`check(request)`** answers `unknown_operation`, `unknown_revision` or `retired_revision` first;
  otherwise it validates `JSON.parse(request.input)` with short-circuiting and answers `valid` or
  `invalid_input`. Issues hold the JSON Pointer and keyword, never instance values.
- **`declareStock(operation, revision, objectSchema)`** is the **stock** path: ArrokothI's own
  operations are written as core `ObjectSchema`, projected by core's existing `toJsonSchema` into the
  same `declare`.

**The MCP path** stays in `@arrokothi/integration-mcp`, which keeps the MCP types.
`declareImportedTool(catalog, tool, binding)` refuses a Tool with an `outputSchema`
(`output_schema_unsupported`), takes the identity from the existing `resolveImportedOperationId`, and
derives the revision from content (`sha256-` of the canonical bytes of the published name and
`inputSchema`), so a server that changes its schema makes a new revision, never an update. It declares
the **original** `inputSchema`, not a translator re-projection. MCP stays pinned at
`@modelcontextprotocol/client` 2.0.0, protocol baseline `2026-07-28`.

### 1.3 Admission calls the port; policy and consent stay on the test hook

`attemptEffect` keeps design 02 §5's order and gains two answers and two foreign calls:

1. `unknown_effect`, 2. `execution_ended`, 3. `not_committed`, 4. `already_attempted` (unchanged).
5. **`refused`**: a validation refusal is already recorded (§1.4). Answered from it, no port call.
6. `admission_in_progress` (the unchanged guard).
7. **Contract check 1.** The guard frame is pushed and `port.check(request)` runs. A refusal verdict
   goes to step 9. An unusable answer is **`contract_unavailable`**: nothing is recorded and a later call
   may succeed — a hold, never an ambient fallback.
8. **The test hook, then contract check 2.** On `valid`, the test admission's `decide(view)` runs as in
   K2.1; anything but `"admit"` is `withheld`. Check 2 is the last foreign call before the commit. An
   unusable answer, or `valid` with a contract other than check 1's, is `contract_unavailable`; a
   refusal verdict goes to step 9. The guard is popped in `finally`.
9. **One commit.** Steps 1–5 are re-checked (K1.2-DEC-19), then exactly one plan: `action_refusal`, or
   `action_attempt` carrying check 2's `contract` and followed by the adapter as in K2.1.

**Why two checks.** Validation must precede policy and consent
([actions mechanism](../../../../mental-model/mechanisms/actions.md#admission-and-sending)), and K2.2b's
consent must bind validated arguments. But the test hook is foreign code that can retire or re-declare a
revision, so check 2 makes the recorded verdict current at the commit. Re-entry into the same Effect
from either check or the hook answers `admission_in_progress`. `AdmissionView` is unchanged; K2.2b
replaces only step 8's hook.

### 1.4 The validation refusal record

K22a-2 requires the refusal to be recorded. An `action_refusal` plan writes a frozen
`{ effectId, verdict, contract | null, issues }` into `ExecutionRecord.actionRefusals`. Its owner guard
requires a committed intent, a nonterminal Execution, no attempt and no earlier refusal. It is permanent,
at most one per Effect: a request refused at validation gets "no attempt … and none ever will be"
([admission](../../../../mental-model/concepts/actions.md#admission-and-physical-action-attempt)), and a
later declaration does not revive it. `pendingEffects` excludes the Effect; `inspectEffects` gains
`refusals`, scoped like the intent, whose issues reveal only input property names that caller can
already see. Like attempt rows (L-49) it has no receipt or acceptance position and is not an admission
record; K2.2b decides whether its admission record absorbs it (Q6). L-48 is unchanged: completion is
refused while any intent exists, refused ones included.

The attempt row gains `contract`. Tooling is extended as in K2.1 (planner shapes, owner guards, zone
analysis of the new foreign call site, poison catalog, sweep scenarios, CHECKS and oracle mutants).
**Ownership:** Kernel for the records and answer order; the catalog, gate and validator are trusted
components behind the port, like the adapter. No Runtime, Driver or deployment change.

## 2. Validator candidates (decision 2)

Each third-party candidate was inspected at its latest version on 2026-12-03: the `npm pack` tarball,
every LICENSE, NOTICE and file header in it, and the upstream repository where the tarball names one.

| Candidate | 1 · licence | 2 · no runtime codegen | 3 · local `$ref` only | 4 · deterministic, bounded |
|---|---|---|---|---|
| `@cfworker/json-schema` 4.1.7 | MIT; notices missing from tarball (below) | Yes: interpreter; no `Function`, `eval`, `import()`, `fetch` | Yes: lookup built from given schemas; unresolved `$ref` throws | Yes within §3: synchronous, zero dependencies; recursive `$ref` and `pattern` unbounded (both refused) |
| `@hyperjump/json-schema` 1.18.1 | MIT; bundles BSD-3/AFL and Apache-2.0 material without notices | Yes: none found | No by default: unregistered URIs fetched from network or filesystem (README) | Async `validate`/`compile`, sync `interpret`; seven dependencies and a required peer |
| Ajv 8.20.0 | MIT; bundles BSD-3/AFL meta-schemas without notice | **No**: `lib/compile/index.ts:171` `new Function`; standalone mode covers only build-time schemas, not MCP imports | Configurable (`loadSchema`) | n/a |
| In-house | Our code | Yes | Nothing resolved | Yes by construction; unwritten (§5.3) |

**License findings**
- **`@cfworker/json-schema` 4.1.7**: sha512
  `X/SpuO5UlfOsqkKSBKSlBUjp7oO22MspkhhqeaoU8aKOF6m8SR5Lue0kX/jujURN4xEvHa0ntWA2V3/DmXqN6w==`,
  gitHead `a76c3c98` (tag `@cfworker/json-schema@4.1.7`).
  - **The tarball has no LICENSE or NOTICE file and no licence header in any file.** Only
    `package.json` says `MIT`. `src/format.ts:1` reads "Portions derived from Ajv. See
    ../../../THIRD_PARTY_NOTICES.md", a file outside the package.
  - At the tag, `LICENSE.md` is MIT, "Copyright (c) 2020 Jeremy Danyow". `THIRD_PARTY_NOTICES.md` lists
    punycode.js (MIT, Mathias Bynens; `ucs2-length.ts`) and Ajv (MIT, 2015–2021 Evgeny Poberezkin;
    `format.ts`). `format.ts` also takes its URL regex from Diego Perini's gist 729294, whose header
    is MIT (2010–2018 Diego Perini); upstream's notices omit it.
  - All nine `src/*.ts` are byte-identical to the tag; `dist/`, the code that runs, was not rebuilt
    from them. No runtime dependencies. The repository already holds 4.1.1 through `@langchain/core`.
- **`@hyperjump/json-schema` 1.18.1** (sha1 `92acfc7b`, no gitHead): LICENSE MIT, "Copyright (c) 2022
  Hyperjump Software, LLC". It ships the JSON Schema meta-schemas (upstream BSD-3-Clause or AFL-3.0,
  "Copyright (c) 2022 JSON Schema Specification Authors") and OpenAPI schemas (source repository
  Apache-2.0) without either notice. Its seven dependencies and peer `@hyperjump/browser` are declared
  MIT on the registry; not inspected.
- **Ajv 8.20.0** (sha1 `304b3636`, no gitHead): LICENSE MIT, "Copyright (c) 2015-2021 Evgeny
  Poberezkin". `lib/refs/` ships the meta-schemas without their BSD notice; dependency `fast-uri` is
  BSD-3-Clause per the registry. Not reviewed further: it fails rule 2.

**No term is restricted.** I judge cfworker as *clear terms, missing notices*, not *unclear*: every
term can be determined from primary sources at the exact commit. If the owner reads it as unclear, the
brief's licence stop applies and the in-house option is the fallback (Q3).

**Recommendation: `@cfworker/json-schema` 4.1.7, exact pin, behind the gate.** It alone meets all four
rules with no configuration, no dependency and a synchronous API. Upstream runs it against the official
JSON-Schema-Test-Suite, so it checks our gate independently. Its weaknesses (no `$dynamicRef`, `format`
asserted by default, regular expressions) lie outside the subset, and the gate refuses them first.
**The in-house alternative** needs about 200 lines and no notice work, but the mechanism says "prefer
mature validators" ([external protocols](../../../../mental-model/mechanisms/external-protocols.md#value-and-schema-fidelity)),
and `ValueSchema` is not JSON Schema (§5.3): it would be a new interpreter in the same package, not an
extension of `ValueSchema`. **The owner picks at the design check (Q1).**

## 3. The enforced subset

**Dialect: JSON Schema 2020-12.** `$schema` may be absent or one of the translator's three spellings
(2020-12; draft-07 with `http` or `https`). The subset means the same in both dialects, and the
validator always runs as 2020-12. Any other `$schema` is `unsupported_dialect`.

**The gate is an allowlist.** A keyword is enforced only at the node types below, ignored only if it is
an annotation, and otherwise refused naming the keyword, including names in no vocabulary. The validator
never receives a refused document, which matters because cfworker silently ignores keywords it does not
implement.

| Node | Enforced keywords and constraints |
|---|---|
| root | `type: "object"` |
| every node | `type`: exactly one of `object`, `array`, `string`, `number`, `integer`, `boolean`; required except on a bare string `enum` |
| object | `properties` (subschemas); `required` (distinct names, each declared in `properties`); `additionalProperties` (boolean only; absent means `true`) |
| array | `items` (one subschema; required); `maxItems` (non-negative integer) |
| string | `minLength`, `maxLength` (non-negative integers, in code points); `enum` (non-empty distinct strings; not with a length) |
| number, integer | `minimum`, `maximum` (core doubles) |

**Annotations** (ignored; they constrain no value): `title`, `description`, `$comment`, `examples`,
`deprecated`. **Refused, every other 2020-12 keyword** (`unsupported_keyword`):

| Vocabulary | Refused |
|---|---|
| Core | `$id` `$ref` `$anchor` `$dynamicRef` `$dynamicAnchor` `$vocabulary` `$defs` |
| Applicator | `prefixItems` `contains` `patternProperties` `dependentSchemas` `propertyNames` `if` `then` `else` `allOf` `anyOf` `oneOf` `not` |
| Unevaluated | `unevaluatedItems` `unevaluatedProperties` |
| Validation | `const` `multipleOf` `exclusiveMinimum` `exclusiveMaximum` `pattern` `minItems` `uniqueItems` `minContains` `maxContains` `minProperties` `maxProperties` `dependentRequired` |
| Meta-data | `default` `readOnly` `writeOnly` |
| Format annotation | `format` |
| Content | `contentEncoding` `contentMediaType` `contentSchema` |
| 2020-12 meta-schema compatibility | `definitions` `dependencies` `$recursiveRef` `$recursiveAnchor` |

That is all 61 keywords: 11 enforced, 5 annotations, the dialect keyword `$schema`, and 44 refused.
`type` arrays, `type: "null"`, `items` arrays and schema-valued `additionalProperties` are refused as
forms of enforced keywords. **`$ref` bounds (MCP item 9):** no reference of any kind is resolved, so
the resource bound is zero; local, remote and recursive forms are refused at declaration.

**Stricter than the translator** (K22a-4 needs only translator-refused ⇒ gate-refused): `pattern`
(Q2), length and count values that are not non-negative integers, repeated `required` names, and
`outputSchema` on the MCP path. `pattern` fails rule 4: ECMA-262 patterns backtrack, so `^(a+)+$`
against 65,536 scalar values is exponential; flags also differ (cfworker `u`, `ValueSchema` none).

**Bounds and determinism.** With no references, regular expressions or formats, each enforced keyword
reads its part of the instance once. Schemas and instances stay within the core limits (1 MiB, depth 32,
4,096 entries, 65,536 scalar values per string), so a check terminates in O(schema × instance). cfworker
reads no clock, randomness, locale or network; its environment-dependent base URI (`self.location`)
resolves only the refused `$id` and `$ref`.

## 4. Why each criterion closes

**K22a-1 — a declared subset, enforced or refused.** The gate's disposition table in code is the single
source. **The one document** is a new 002 section, "Operation contract (K2.2a)", naming the validator,
its pin and that table. **Closing `OPEN(K2.2)`:** concept part 3 and its closing paragraph are restated
as the rule (a declared 2020-12 subset; everything else refused at declaration; no default, coercion or
mutation), and the marker is deleted. Tests: (a) a fixture lists the 61 keywords, transcribed from the
2020-12 vocabulary meta-schemas with their URLs cited, and must equal the table's keys, so a keyword
with no disposition fails; (b) one generated refusal test per refused keyword, at the root and nested,
expecting `unsupported_keyword` naming it, plus an unknown name (`x-vendor`), `type: "null"` and a
`type` array; (c) the installed validator's version must equal the pin, so an upgrade fails until it is
reviewed again; (d) 002's table must equal the code table.

**K22a-2 — zero executor calls for an invalid request.** Mechanism: §§1.3–1.4. Cases, each with an
adapter spy and a port spy: an unknown operation; an unknown revision; a retired revision; one invalid
input per enforced keyword (a wrong type at each node type, a missing required property, an extra
property under `false`, a bad item, too many items, too short or too long in code points, below or above
a bound, not in the `enum`, a non-object root); and input outside the canonical-bytes core, which
K2.1's capture refuses at acceptance with the Outcome refusal retained. Each asserts zero adapter calls,
a recorded refusal with its verdict and contract, a second `attemptEffect` answering `refused` with zero
port calls, and `pendingEffects` excluding the Effect. Controls for `contract_unavailable` (a port that
throws, a non-object answer, an unknown verdict, oversized issues) record and call nothing, and a later
call with a healthy port proceeds.

**K22a-3 — exact binding from intent to attempt.** The request is built only from the frozen intent,
the port receives canonical text, only its verdict is read, and revisions are immutable. The tests
mutate each bound field between acceptance and admission:
- **Operation and input.** Mutating the proposal object and its input after acceptance changes nothing:
  the port's text equals the acceptance-time canonical text byte for byte, and the adapter's request
  equals the intent. A `valid` answer with extra fields (`input`, `normalized`, `default`), or a write
  to the frozen request, is ignored. A replay with changed input is `duplicate_conflict` (K2.1); a
  corrected proposal in a later Activation gets a new Effect ID and leaves the old intent as it was.
- **Revision.** Declaring r2 after acceptance still sends r1. Retiring r1 is a `retired_revision`
  refusal. Re-declaring r1 with other content is `revision_conflict`, and checks keep the original
  contract. A retirement inside the test hook is refused at check 2 (mutant: removing check 2 must
  fail this test); a changed contract at check 2 is `contract_unavailable`. The attempt row's
  `contract` equals the declared one. A Tool re-published with a changed `inputSchema` is a new revision.

**K22a-4 — one subset on every path.** One case table, `operation-contract/tests/cases.ts`: each row
holds a schema, the expected gate disposition and instance–verdict pairs. Three runners: custom
(`declare`); stock (`declareStock`, for every row with a `ValueSchema` form, including `pattern` and
`any`, both refused); and MCP (`declareImportedTool`). Every accepted row also sends its instances
through Kernel admission with spies. A direction check asserts, for every row, that translator-refused
implies gate-refused. Named rows:
- **MCP item 9.** *2020-12 pressure:* `prefixItems`, `$dynamicRef`/`$dynamicAnchor`,
  `unevaluatedProperties`, `dependentSchemas`, `contains` with `minContains`, and `$defs`, with a
  control showing cfworker alone accepting an instance a `$dynamicRef` schema should refuse. *Output
  schemas:* a Tool with an `outputSchema` is `output_schema_unsupported`. *`$ref` bounds:* local
  (`#/$defs/x`), remote (`https://…`) and recursive (`#`) references are refused, with a global `fetch`
  spy that throws and a static check limiting the package's imports to the validator and `node:crypto`.
- **MCP item 8**, through a fake MCP client and a test adapter. A validation refusal makes zero
  `tools/call` requests. A JSON-RPC −32602 after the call, an `isError` result and a timeout each leave
  exactly one attempt row (`failed`, `handed_off`, `pending`), with `evidence: "none"`, no refusal
  record and `already_attempted` on retry. A remote error never becomes a validation refusal, and a
  refusal never becomes a send. Distinguishing their certainty is settlement, K2.3's (Q4).
- **The five legacy-divergence rows** of §5.3.

**K22a-5 — third-party review recorded.** The build writes `docs/development/work/K2.2/third-party-01.md`
in the form of DESIGN-AUDIT-01's `third-party-03.md`, and `packages/operation-contract/THIRD_PARTY_NOTICES.md`
with the four MIT notices (from tag `a76c3c98` and gist 729294). Reuse: an unmodified npm dependency
under an exact pin; nothing copied, vendored or bundled. Closes by bounded record review; it does not
apply if the in-house option is picked.

## 5. Accepted designs relied on

1. **K2.1's dispatch path** (answer order, guard, re-check, attempt before invoke): fit; extended (§1.3).
2. **The canonical-bytes core** (BINDING-01): fit; the port receives its canonical text.
3. **The MCP translator's claim to translate "losslessly"** (`from-json-schema.ts:7`) does not hold for
   its own validator. Probed against cfworker 4.1.7:

| Schema → instance | Translator + `ValueSchema` | JSON Schema (cfworker) | Cause |
|---|---|---|---|
| optional `a: string` → `{"a": null}` | accepted, `a` dropped | refused | `value-schema.ts:240` treats `null` as absent |
| `maxLength: 1` → `"😀"` | refused | accepted | `:106` counts UTF-16 units |
| `minLength: 2` → `"😀"` | accepted | refused | same |
| `pattern: "^.$"` → `"😀"` | refused | accepted | `:112`, no `u` flag |
| required `__proto__`, closed → `{}` | accepted | refused | `from-json-schema.ts:378` sets the prototype |

   K2.2a's admission never uses this validator, so no K2.2a criterion depends on it; the legacy
   capability path does (Q5).
4. **`createCapabilityCatalog`** (`capability-catalog.ts:30`) silently overwrites a duplicate
   declaration. That is legacy; K2.2a's catalog refuses a conflicting one.
5. **The 0.8.x MCP result mapping** (`result.ts:45`) reads JSON-RPC −32602 and its siblings as definite
   failure on the server's word. K2.2a does not adopt it (`evidence` stays `"none"`); K2.3 should decide.
6. **L-48.** An intent refused at validation still blocks `complete`: conservative, unchanged until K2.3.

## 6. Corpus

**Maintained:** every K1 and K2.1 test, sweep and mutant set; the refusal-confidentiality matrix;
SPARK-39195; the translator's refusals; `tests/conformance/k0` and `k0-candidate` (empty B-to-C diff).
**New:** §4's tests and case table, from MCP backlog items 8–9, the five §5.3 probes (Node 26.10.0),
cfworker's missing `$dynamicRef` (its 4.1.7 source) and the `pattern` backtracking case.

## 7. Questions

- **Q1 — validator.** Recommended: `@cfworker/json-schema` 4.1.7. Alternative: an in-house
  JSON-Schema-semantics interpreter. Not recommended: Hyperjump, Ajv.
- **Q2 — `pattern`.** Recommended: refuse it in K2.2a; a bounded profile or linear-time engine is its
  own design.
- **Q3 — cfworker's packaging.** No licence text in the tarball; ArrokothI carries the four MIT notices
  itself (K22a-5). Clear terms, or unclear and stop?
- **Q4 — item 8.** Recommended: the named case above (remote errors and validation refusals stay
  distinct records); the certainty distinction among JSON-RPC errors, Tool errors and unknown outcomes
  goes to K2.3.
- **Q5 — §5.3's legacy defects.** Recommended: (a) correct the translator's header and add a 017
  limitation in K2.2a, fixing the code later; or (b) fix `ValueSchema` and the translator in K2.2a.
- **Q6 — the refusal record.** Recommended: K2.2a's, with no receipt; K2.2b's admission record may
  absorb it. No K2.2b decision is needed now.

## 8. Stop conditions checked

No stop fired. The recommended validator needs no code generation, network access or `$ref` resolution.
No licence term is restricted; Q3 records the notice gap and leaves the owner to say whether it makes the
terms unclear. No K2.2a criterion needs a K2.2b authority decision (Q6). No change is planned under the
pinned K0 suites. The unmerged release is reported under **Base** above.
