# Design A-02 — K2.2a (operation contract)

Written 2026-12-04 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.2a`. No
code exists. It answers [owner choice A-01](owner-choice-a-01.md) (decisions 1–4) and
[design check A-01](design-check-a-01.md) (DA01-CHK-01 to DA01-CHK-04; decision 1 closes DA01-CHK-05).
It replaces [design A-01](design-a-01.md) wherever a section below says so; a section marked
"unchanged from A-01" keeps A-01's text.

**Base.** B is `f06255adea229d1764c8264e2f0340ae74ab642a`, main after the release merge (PR #79). It
is a merge commit whose tree equals `578adf46`, the parent of design A-01. Before code, the build
merges B into `claude/k2.2a` (no conflicts, equal trees), so that B is an ancestor of C. Nothing is
rebased, so the design, check and owner-choice commits keep their SHAs.

| Source | Answer | Section |
|---|---|---|
| Decision 1 (Q1, Q3, DA01-CHK-05) | In-house interpreter for the eleven keywords. No third-party validator, copied or adapted code. K22a-5 does not apply | §2, §4 |
| Decision 2 (DA01-CHK-01) | Schema documents enter as bytes through `validateCanonicalBytes`. One snapshot. Digest without a second encoder. Producers use the SDK's value wrapper | §1.2, §1.6 |
| Decision 3: DA01-CHK-02 | Stock projection over a frozen snapshot that keeps every own key. MCP reads `tools/list` raw | §1.6 |
| Decision 3: DA01-CHK-03 | Bounded diagnostics, one per refusal | §1.5 |
| Decision 3: DA01-CHK-04 | Test plan split by refusal boundary, with a complete case manifest | §5 |
| Decision 4 (Q2, Q4, Q5, Q6) | `pattern` refused, stock included. Item 8 narrow. Option (a) plus the stock fix. Refusal record without a receipt | §3, §4, §6 |
| Check, other notes | `contracts` in the surface probe. Stale "until K2.2" prose. Module-graph guard with planted edges | §1.1, §1.7 |

## 1. Mechanism

### 1.1 The port — unchanged from A-01, with three additions

The interface, its synchronous call, the verdict-only rule, the read-once installation and the bounds
the Kernel applies to an answer are A-01 §1.1's. The additions:

- **Surface probe.** `contracts` joins the injected-but-ignored options of `effects-surface`'s
  public-constructor probe. The public entry still makes zero adapter or port calls when it sees Effects.
- **Stale prose.** The Kernel manifest description, the `index.ts` header and `test-admission.ts` say
  "until K2.2". They are restated to the owner's boundary: the public entry refuses Effects until K2.3.
  The surface does not open.
- **The catalog fits the bounds.** The catalog never produces an answer the Kernel rejects (§1.5). So
  `contract_unavailable` comes only from a broken or foreign port, never from a schema failure.

### 1.2 The contract package — replaced

`packages/operation-contract` (`@arrokothi/operation-contract`, private) contains only our code.
`createOperationCatalog()` returns four functions:

- **`declare(operation, revision, schema)`.**
  - *Arguments.* `operation` and `revision` are identity text: strings with no lone surrogate and at
    most 65,536 scalar values. That is the set K2.1's capture accepts for an intent's
    `operation`/`operationRevision`. `schema` is a `Uint8Array` holding the JSON Schema document.
  - *Result.* `{ ok: true, contract }` or `{ ok: false, issues }`, with one issue (§1.5).
  - *Order, one snapshot.*
    1. `validateCanonicalBytes(schema)` refuses anything outside the core: not bytes, shared memory,
       over a limit, not UTF-8, not JSON, a duplicate key, or not the exact canonical spelling. Its
       code passes through as the issue's code. On success it returns the frozen value V.
    2. The input is copied once into a private buffer O, using intrinsics captured at load. No code
       runs between steps 1 and 2, and step 1 refuses shared memory, so O holds exactly the bytes
       step 1 parsed.
    3. The gate (§3) reads V.
    4. The digest is taken over O.
    5. The interpreter (§2) later reads V.

    Nothing reads the caller's buffer again. No live object, and no `JSON.stringify` of one, stands in
    for the document.
  - *Digest, no second encoder.* Step 1 refuses non-canonical text, so O is exactly the canonical
    encoding of V. `contract` is `sha256-` plus the hex SHA-256 of the following, joined in order:
    - the ASCII tag `arrokothi.operation-contract/k2.2a/1` and a NUL byte;
    - the 4-byte big-endian length and UTF-8 of `operation`;
    - the same for `revision`;
    - O.

    The length prefixes make the framing unambiguous. The tag names the profile: a change to the
    gate's or the interpreter's meaning changes the tag (§4, K22a-1).
  - *Revisions.* An identical re-declaration of an active revision returns the same contract.
    Different bytes are `revision_conflict`, and the first contract stays. Re-declaring a retired
    revision is `revision_retired`.
- **`retire(operation, revision)`.** One-way. An unknown pair answers `unknown_operation` or
  `unknown_revision`.
- **`check(request)`.** The Kernel's frozen request (A-01 §1.1).
  1. It answers `unknown_operation`, `unknown_revision` or `retired_revision` first.
  2. Otherwise it encodes `request.input` (the Kernel's canonical text) to UTF-8 and parses it with
     `validateCanonicalBytes`, the same parser the schema went through. Kernel text cannot fail that
     parse; if it does, `check` throws, which the Kernel answers as `contract_unavailable`.
  3. The interpreter answers `valid` or `invalid_input` with one bounded issue.
- **`inspect(operation, revision)`.** For tests. It returns `{ contract, retired, schema }`, with
  `schema` the frozen V, or `null`.

**Why identity text arguments, not an envelope in the bytes.** Strings are primitives, read once and
immutable. Only the schema is a structured value, so only it needs the value boundary. An envelope
holding `operation` and `revision` would force each producer to either encode canonical JSON (a second
encoder) or capture the live schema twice (two observations). §8 QA-1 asks the owner to confirm this
reading of decision 2.

### 1.3 Admission order — unchanged from A-01

The nine steps, the two contract checks and the hook in between are A-01 §1.3's. Decision 4 (Q6)
confirms three points:

- After each foreign call (check 1, the hook, check 2), steps 1–5 are re-checked inside the commit
  (K1.2-DEC-19). An Execution cancelled or ended by the port or hook therefore answers
  `execution_ended`, and nothing is recorded.
- The guard frame stays pushed until check 2's answer has been observed. It is popped in `finally`.
- A refusal at check 1 never calls the hook.

### 1.4 The validation refusal record — unchanged from A-01

A refusal is permanent: a refused Effect can never be revived, and a later declaration does not change
that. It has no receipt in this internal phase; 017's L-49 gains that sentence. L-48 is unchanged.
Tooling is extended as in A-01 §1.4, with zone analysis of both port call sites.

### 1.5 Bounded diagnostics — new (DA01-CHK-03)

Every refusal from `declare` and every `invalid_input` from `check` carries exactly one issue. It is
the first failure in the fixed order of §2 (declarations: §3's order over the frozen document). An
issue is the text `<code> <mark> <pointer>`:

- **`code`.** A keyword name for an instance failure. For a declaration refusal it is one of:
  - §3's codes;
  - a value-boundary code, such as `non_canonical`;
  - `revision_conflict` or `revision_retired`.

  The list is closed, and no entry contains a space.
- **`pointer`.** An RFC 6901 JSON Pointer, escaping `~` as `~0` and `/` as `~1`. For a refused
  keyword it points to the keyword's member, so its last segment names the keyword. For an instance
  failure it points to the instance location. The root is the empty pointer.
- **`mark`.** Either `exact`, or `abbreviated`, which says the pointer is a prefix of the real one. A
  pointer longer than 256 Unicode scalar values keeps its first 255 and is marked `abbreviated`.
  Counting scalar values never splits a surrogate pair, and core strings hold none unpaired.

An issue is therefore at most 300 scalar values, which fits the Kernel's bound of 8 entries of 512.
No raw validator message and no instance value appears. Instance property names and array indices
can appear, as part of the pointer. They are bounded by the cap above, and inspection scopes the
refusal like the intent (A-01 §1.4). A real schema failure is always `invalid_input` with a
permanent refusal, however deep or long its location.

### 1.6 Stock and MCP producers — replaced (DA01-CHK-01, DA01-CHK-02)

Both producers turn a live value into schema bytes through the SDK's public value wrapper,
`toCanonicalBytes` (BINDING-01, K14-5). It captures the value once, through own descriptors. It
refuses Proxies, accessors, cycles, `undefined` members and over-limit values, and it returns
canonical bytes. No new encoder is written.

- **Stock** (`@arrokothi/operation-contract/stock`, `stockSchema(objectSchema)`). It returns
  `{ ok: true, schema: Uint8Array }` or `{ ok: false, issues }`.
  - *Constrain first.* The live `ObjectSchema` is captured once by `toCanonicalBytes`, then parsed by
    `validateCanonicalBytes` into a frozen snapshot. Nothing recurses into the live object.
  - *Projection.* The projection reads only the snapshot's own members. It builds the JSON Schema
    with own data properties (`Object.defineProperty`), never `target[key] = value`. Every field name
    survives, `__proto__`, `constructor`, `prototype` and `toString` included. A second
    `toCanonicalBytes` captures the result, which is fresh data of our own.
  - *Mapping.* The mapping is `toJsonSchema`'s, kind by kind. An `object` always emits `properties`,
    `required` (from `required: true`, in key order, omitted when empty) and an explicit
    `additionalProperties` (absent means `false`, ValueSchema's default); `any` emits `anyOf`.
  - *Values are copied verbatim, and the gate is the one judge of them.* A ValueSchema `pattern`, or
    `any`'s `anyOf`, reaches the gate and is refused there (Q2). The stock producer refuses only what
    it cannot project: a non-object node, an unknown `kind`, an unknown member of a kind, a field
    without `schema`, or a non-boolean `integer` or `required`. Nothing is silently dropped.
  - *Legacy code unchanged.* Core's `toJsonSchema` is not changed. Its `__proto__` defect stays a
    recorded legacy counterexample (§6), and a drift check ties the two projections (§5).
- **MCP** (`@arrokothi/integration-mcp`, `mcpToolSchemas(client, bindings)`).
  - *Probe finding.* On Node 26.10.0, `@modelcontextprotocol/client` 2.0.0's `listTools()` drops a
    member named `__proto__` from `inputSchema.properties`. It keeps the name in `required`. This was
    probed with the real `Client` over `InMemoryTransport`, from a server message built by
    `JSON.parse`.
  - *Raw request.* The same client's `request({ method: "tools/list" }, schema)` keeps that member
    when `schema` is an identity Standard Schema object. That object is about five lines of our own
    code, and no library is added. So the producer issues one raw `tools/list` request, one page,
    with a `nextCursor` refused rather than ignored. It never calls `listTools()`.
  - *Per binding.* The producer reads `name`, `inputSchema` and `outputSchema` once each.
    - A Tool with an `outputSchema` is refused as `output_schema_unsupported`.
    - Missing and unpublished Tools keep their existing reasons.
    - The operation identity comes from `resolveImportedOperationId`.
    - `inputSchema` is captured once by `toCanonicalBytes`, giving S.
    - `revision` is `sha256-` plus the hex SHA-256 of the tag `arrokothi.mcp-tool-revision/1`, a NUL
      byte, the length-prefixed UTF-8 published name, and then S. A server that changes its name or
      schema makes a new revision, never an update.
  - *Result.* The producer returns `{ tool, operation, revision, schema: S }` for the caller to declare.
    The original schema is declared, never a translator re-projection. MCP stays pinned at 2.0.0,
    baseline `2026-07-28`.

### 1.7 Module graph and its guard — new (decision 2)

| Package entry | May reach | Never reaches |
|---|---|---|
| `@arrokothi/kernel` | its own modules, `node:` builtins (unchanged) | any workspace or third-party package |
| `@arrokothi/operation-contract` (`.`) | its own modules, `@arrokothi/kernel` (root only), `node:crypto` | core, SDK, any integration, any third-party package, Kernel subpaths |
| `@arrokothi/operation-contract/stock` | the above plus `@arrokothi/sdk` (root only) | core directly, any integration |
| `@arrokothi/integration-mcp` | as today, plus `@arrokothi/sdk` (root only) | the Kernel, the contract package |

- **Direction.** Every edge is one-way. Nothing imports the contract package except tests.
- **Reach through the SDK.** The stock entry reaches core and the approved `canonicalize` 3.0.0 only
  through the SDK's root. That reach exists today and is not new third-party code. Its manifest
  lists exactly `@arrokothi/kernel` and `@arrokothi/sdk`. The Kernel's manifest keeps no dependencies.
- **Where it is enforced.** `boundary-policy.ts` gains an `operation-contract` zone, checked by the
  existing `loadWorkspace`/`walkModuleGraph`/`boundaryViolations` path. The Kernel quarantine ("nothing
  outside the zone depends on the Kernel") names the two importers exactly, `src/catalog.ts` and
  `src/stock.ts`. That test is keyed by line in the adoption register, which the build updates as K2.1 did.
- **Planted controls.** Each injected edge must report exactly one violation:
  - Kernel to the contract package;
  - contract `.` to core;
  - contract `.` to the SDK;
  - contract `.` to `node:fs`;
  - contract to a third-party name (`ajv`);
  - contract to a Kernel subpath;
  - stock to core directly;
  - MCP to the Kernel.

  The real tree must report zero, over a non-vacuous graph.
- **Static scan.** A scan of the contract package's source finds no `eval`, `Function`, `RegExp`,
  `import(` or `fetch`.

## 2. The validator — replaced (decision 1)

**An in-house interpreter for exactly the eleven enforced keywords.** It is independently written and
lives in the contract package. No validator dependency is added anywhere, and no third-party
validator source is copied or adapted. Design check A-01's audit of cfworker stays the record of why
it was not chosen. It is not a clearance. A-01 §2's comparison is superseded.

**Meaning.** The interpreter gives one meaning under all three accepted `$schema` values. It reads the
frozen schema and frozen instance from §1.2.

| Keyword | The instance passes when |
|---|---|
| `type` | `object` is a JSON object (not an array or `null`); `array`; `string`; `number` is any number; `integer` is a number with no fractional part (`1e300` passes); `boolean` |
| `properties` | each named member the instance owns validates against its subschema. An absent member is not checked; a present `null` is |
| `required` | each listed name is an own member, with any value, `null` included |
| `additionalProperties: false` | each own member of the instance is named in `properties` |
| `items` | every element validates |
| `maxItems` | length ≤ the value |
| `minLength`, `maxLength` | the count of Unicode code points is within the bound |
| `enum` | the instance is a string equal to an entry |
| `minimum`, `maximum` | inclusive numeric comparison |

**Reading rules.**
- *Own members only.* Every member read uses `hasOwnProperty` and `Object.keys`, captured at load.
  Nothing is looked up through `in`, inheritance or a prototype. So `toString`, `constructor` and
  `__proto__` are ordinary names: `required: ["toString"]` fails on `{}`.
- *No hidden inputs.* Nothing reads a clock, randomness, locale, regular expression or the network.
- *The environment is trusted.* The environment is cooperative, as for the Kernel: tampering with
  intrinsics before load is outside the claim.

**Order.** At each node, `type` runs first. Then, by type:
- object: `required` (in array order), then `properties` (in `Object.keys` order), then
  `additionalProperties` (extra members in `Object.keys` order);
- array: `maxItems`, then `items` (index order);
- string: `minLength`, `maxLength`, `enum`;
- number: `minimum`, `maximum`.

The first failure ends the check.

**Bounds.** Each instance node is checked against exactly one schema node. Recursion depth is at most
32, the core's depth limit. The work is linear in the schema and instance sizes, plus enum
membership (at most 4,096 string comparisons per string) and code-point counting (at most 65,536 per
string). Every input is within the core limits.

## 3. The enforced subset — dispositions unchanged from A-01; value rules added

The dialect rule, the 61-keyword disposition table and the bounds argument are A-01 §3's. Two of its
sentences are replaced by §2: the one about the validator running as 2020-12, and the one about
cfworker's base URI. DA01-CHK-04 asked for value shapes, applicability and `$schema` placement. The
gate enforces these:

| Keyword | Allowed on | Value |
|---|---|---|
| `$schema` | the root only | one of the three identifiers |
| `type` | every node except a bare-enum node; the root must be `"object"` | one of the six strings |
| `properties` | object nodes | an object whose every member is a schema node |
| `required` | object nodes | an array of distinct strings, each an own member of the sibling `properties` (`[]` allowed) |
| `additionalProperties` | object nodes | `true` or `false` |
| `items` | array nodes, where it is required | one schema node |
| `maxItems` | array nodes | an integral number ≥ 0 |
| `minLength`, `maxLength` | string nodes, not with `enum` | an integral number ≥ 0 |
| `enum` | string nodes and bare-enum nodes | a non-empty array of distinct strings |
| `minimum`, `maximum` | number and integer nodes | any number |
| `title`, `description`, `$comment` | any node | a string |
| `examples` | any node | an array; its members are data and are never inspected |
| `deprecated` | any node | a boolean |

**What counts as a schema node.** A schema node is a JSON object. The names under `properties` are
property names, not keywords, and so are all values under `examples` and `enum`. Contradictory bounds
(`minLength` 3, `maxLength` 1) are accepted with their JSON Schema meaning: nothing passes.

**Gate codes.**
- `unsupported_keyword` and `unsupported_dialect`.
- `unsupported_form`: a boolean schema, a non-object node, a `type` array or `"null"`, an `items`
  array, or a schema-valued `additionalProperties`.
- `malformed_keyword`, `misplaced_keyword` (including a nested `$schema`) and `missing_keyword`
  (`type` or `items`).
- `conflicting_keywords`: `enum` with a length.
- `root_not_object`.

**Gate order.** The gate visits the frozen document depth-first. At each node it takes members in
`Object.keys` order: a member's own refusal first, then its subschemas.

## 4. Why each criterion closes — replaced

**K22a-1 — a declared subset, enforced or refused.**
- *The one document.* It is 002's new "Operation contract (K2.2a)" section. It names the in-house
  interpreter (`@arrokothi/operation-contract`), the profile `k2.2a/1`, and the disposition and
  value-rule tables. The implementation report names the commit that contains the interpreter; that
  is decision 1's replacement for "pinned version".
- *Closing `OPEN(K2.2)`.* This is unchanged from A-01.
- *Guards (family G, §5).* Each is a deterministic test:
  - (a) A pinned inventory equals the table's keys. It lists the 61 names, with the meta-schema URLs
    the check used and no live fetch.
  - (b) Rows D-REFUSED and D-UNKNOWN cover every refused name, and default-deny names outside the
    inventory, `additionalItems` included.
  - (c) The profile tag and a SHA-256 fingerprint of the canonical disposition and value-rule tables
    are pinned in the test and in 002. A changed rule fails until both are updated.
  - (d) 002's tables equal the code tables.

**K22a-2 — zero executor calls for an invalid request.** It closes on two families.
- Boundary 2 (family O) covers input outside the core: whole-Outcome refusal, with no intent, refusal
  row or call.
- Boundary 3 covers an unknown operation, an unknown or retired revision, and schema failures.
  Families R-REF, R-INPUT and R-DIAG each record a refusal and make zero hook and adapter calls.
- Positive controls (family P) keep an always-refusing build from passing. Family U keeps
  `contract_unavailable` separate.

**K22a-3 — exact binding from intent to attempt.** Family B closes it. B is A-01's cases plus the
check's additions:
- the exact canonical text at the port;
- the exact adapter request;
- exactly one attempt on every positive control.

The ablation mutant, which removes check 2, must fail row B-9.

**K22a-4 — one subset on every path.**
- *Shared table.* One table (§5) runs through the custom, stock and MCP producers into the same
  `declare`. An accepted row's schema bytes must be equal on every path where it is representable.
  Stock is compared under one operation and revision in fresh catalogs, so even the contracts are
  equal. A refused row's issue (code, mark, pointer) must be equal on every path.
- *Direction check.* Wherever the legacy translator refuses a row, the gate refuses it too.
- *MCP rows.* Item 9 has the named rows of family M9, and item 8 those of family M8 (Q4).

**K22a-5 — does not apply (decision 1).** No third-party validator is selected. The implementation
report states that no third-party code is incorporated, and §1.7's manifest and graph guards make that
checkable.

## 5. Test plan by refusal boundary, and the case manifest — new (DA01-CHK-04)

| Boundary | Entered at | Observation pinned |
|---|---|---|
| **1** Invalid declaration | `declare`, through each producer | Refused with one issue (code, mark, pointer). The catalog is unchanged: `check` answers `unknown_*` and `inspect` answers `null`. A throwing `fetch` spy sees zero calls |
| **2** Invalid Outcome bytes | Kernel acceptance (K2.1 capture) | The whole Outcome is refused and the refusal kept, with the located value code. No intent, attempt or refusal row. No acknowledgment or progress. Zero port, hook and adapter calls |
| **3** Accepted intent, invalid operation or input | `attemptEffect` | One refusal row `{verdict, contract, issue}`. Zero hook calls for a check-1 refusal and zero adapter calls. A second call answers `refused` with zero port calls. The Effect is not pending. The refusal is visible only to a scoped caller. `complete` is still refused (L-48) |
| **4** Unusable port answer | `attemptEffect`, with a fake port | `contract_unavailable`. No refusal or attempt row. Zero adapter calls. The guard is cleared. A later call with a healthy port admits once |
| **Positive control** | `attemptEffect` | One attempt row carrying the declared contract. One hook call. One adapter call, with the intent's exact operation, revision and input. The port saw the exact canonical text |

`packages/operation-contract/tests/cases.ts` exports the rows. A manifest guard asserts that each
family's row count equals the table below, so a dropped row fails. Kernel-side families run in
`packages/kernel/tests/`, the only place allowed to import the test factory, using the custom producer.

| Family | Bd. | Paths | Rows | Contents |
|---|---|---|---|---|
| D-BYTES | 1 | custom | 15 | `schema` is not a `Uint8Array` (a string, an array, an `ArrayBuffer`); shared memory; zero length; over 1 MiB; invalid UTF-8; non-canonical (key order, whitespace, `1.0`); duplicate key; depth 33; 4,097 entries; 65,537 scalar values; an escaped lone surrogate |
| D-ARGS | 1 | custom | 6 | `operation`, then `revision`: not a string; a lone surrogate; 65,537 scalar values |
| D-DIALECT | 1 | custom, MCP | 6 | 2019-09; draft-04; draft-07 without `#`; 2020-12 with `#`; a non-string `$schema`; a nested `$schema` |
| D-REFUSED | 1 | custom, MCP; stock for `pattern`, `anyOf` | 132 | each of the 44 refused keywords, with a well-formed value, at the root, in a property schema and in an `items` schema |
| D-UNKNOWN | 1 | custom, MCP | 12 | `x-vendor`, `additionalItems`, `nullable`, `""`, a 600-scalar name (abbreviated pointer), `$Schema`; each at the root and in a property |
| D-SHAPE | 1 | all three; stock where representable | 54 | per keyword, below |
| D-REV | 1 | custom | 7 | identical re-declaration gives the same contract; different bytes give `revision_conflict` and keep the old contract; two key orders through `toCanonicalBytes` give one contract; non-canonical text of the same value is `non_canonical`; the caller's buffer mutated after `declare` changes nothing; a retired revision re-declared is `revision_retired`; retiring an unknown pair |
| S | 1→3 | all three; 4 dialect variants on custom and MCP | 22 | accepted rows, below, each with instances |
| O | 2 | Kernel | 7 | an Effect `input` that is a live object instead of bytes, non-canonical, invalid UTF-8, depth 33, 65,537 scalar values, over 1 MiB, or missing; each beside a valid sibling Effect |
| R-REF | 3 | Kernel | 4 | unknown operation; unknown revision; retired before admission; retired inside the hook (check-2 refusal, one hook call) |
| R-INPUT | 3 | Kernel | one per invalid S instance | the pinned issue of each instance (for example `type exact /a`) |
| R-DIAG | 3 | Kernel | 6 | an invalid leaf at maximum instance depth; a 600-character ASCII name under `false` (abbreviated to 255); 200 × U+1F600 (cut between code points); the name `a/b~c` (`/a~1b~0c`); 4,096 extra members (one issue); 12 nested objects with a bad leaf (one issue, the check's 13-error case) |
| R-Q6 | 3 | Kernel | 6 | cancellation inside check 1, and inside the hook (`execution_ended`, nothing recorded); a second call after a refusal (no second row); a permissive r2 declared after the refusal (still `refused`); an unscoped caller cannot see the refusal; re-entry from the port (`admission_in_progress`, the outer call completes) |
| U | 4 | Kernel, fake port | 13 | check 1 throws; answers `null`; a Proxy; an unknown verdict; `valid` without `contract`; a non-text contract; a contract with a lone surrogate; 9 issues; an issue of 513 scalar values; `issues` not an array; `verdict` as an accessor; check 2 throws (one hook call); check 2 answers `valid` with another contract |
| B | 3, control | Kernel (B-11 MCP) | 12 | B-1 the proposal object, and B-2 the input bytes, mutated after acceptance; B-3 extra answer fields (`input`, `normalized`, `default`) ignored; B-4 a write to the frozen request has no effect; B-5 a replay with changed input is `duplicate_conflict`; B-6 a corrected proposal gets a new Effect ID; B-7 r2 declared after acceptance still sends r1; B-8 r1 re-declared with other content keeps the old contract; B-9 retirement in the hook (the check-2 ablation must fail it); B-10 the attempt row's contract equals the declared one; B-11 an MCP Tool republished with a changed schema gets a new revision, and the earlier intent still checks against the old one; B-12 the port's `check` replaced after install has no effect |
| P | control | Kernel | one per valid S instance | the positive-control observation |
| M8 | — | MCP and Kernel, fake client | 4 | a validation refusal makes zero `tools/call` requests; JSON-RPC −32602 after the call, `isError` and a controlled timeout each leave one attempt row (`failed`, `handed_off`, `pending`) with `evidence: "none"`, no refusal row, and `already_attempted` on retry |
| M9 | 1 | MCP | 11 | 2020-12 pressure (`prefixItems`, `$dynamicRef`/`$dynamicAnchor`, `unevaluatedProperties`, `dependentSchemas`, `contains` with `minContains`, `$defs`); `outputSchema`; `$ref` local, remote and recursive; `__proto__` over the real client and `InMemoryTransport`, kept by the raw request, with a spy showing `listTools()` is never called |
| G | — | static | 4 + 10 | K22a-1's (a)–(d); §1.7's 8 planted edges, the real-tree check and the static scan |

**D-SHAPE (54).**
- `type` (7): an array form; `"null"`; `"float"`; `1`; missing on a property node; missing at the
  root; a root of `"string"`.
- Schema-node forms (4): `true` as a property schema; `false` as `items`; a root of `true`; a string
  as a property schema.
- `properties` (3): `[]`; on a string node; a member that is an array.
- `required` (5): `"a"`; `[1]`; `["a","a"]`; an undeclared name; on a string node.
- `additionalProperties` (4): `{}`; `{"type":"string"}`; `"false"`; on an array node.
- `items` (4): missing on an array node; an array form; `true`; on an object node.
- `maxItems`, `minLength` and `maxLength` (4 each): `-1`; `1.5`; `"2"`; on a wrong node.
- `enum` (6): `[]`; duplicates; a non-string member; `"a"`; on a number node; with `minLength`.
- `minimum` and `maximum` (2 each): `"1"`; on a string node.
- Annotations (5): each with the wrong value type.

**S (22 accepted rows).** (1) open object, optional string `a`, where `{"a":null}` fails as
`type exact /a`; (2) closed, `a` required; (3) `{"type":"object"}` alone; (4) `required: []`;
(5) string lengths 2–3, where `"😀😀"` passes and `"😀"` fails; (6) contradictory lengths; (7) typed
`enum`; (8) bare `enum`; (9) number bounds −1.5 to 2; (10) integer, minimum 0, where `1e300` passes and
`1.5` fails; (11) boolean; (12) strings, `maxItems` 2; (13) enum strings; (14) nested object, array
and object, closed; (15) the deepest nesting the declaration's depth limit allows (pinned by the
build; D-BYTES's depth-33 row is its complement); (16) root properties named `__proto__`,
`constructor`, `prototype`, `toString`, `hasOwnProperty`, `pattern`, `$ref`, `type` and `~a/b`,
closed and all required; (17) row 16 open and all optional, where `{"__proto__":4}` must fail;
(18, 19) rows 16 and 17 nested one level; (20) `description` only; (21) all five annotations at the
root and nested, `examples` holding `{"$ref":"#","pattern":"x"}`; (22) `maxItems` and `maxLength`
of `1e300`.

Each row's instances cover a passing and a failing value for every keyword the row uses, plus a
wrong JSON type at every node. The build pins every instance and its issue.

**Rules that apply across families.**
- *Stock disposition.* Every row carries either the `ValueSchema` that projects to exactly its bytes,
  or `unrepresentable` with one reason:
  - `no_kind`: no kind produces the form. Examples are a bare enum, a boolean schema, a `type` array,
    or `items` missing.
  - `fixed_member`: stock always emits, or always omits, a member that the row omits or has.
    Examples are explicit `properties` and `additionalProperties`, an empty `required`, annotations
    other than `description`, and `$schema`.
  - `refused_by_stock`: an unknown kind or member.

  S rows 3, 4, 8 and 21 are `fixed_member` or `no_kind`.
- *Drift check.* For every representable row with no `__proto__` field, the stock projection equals
  core's `toJsonSchema`.
- *Dialect variants.* Each S row is declared with `$schema` absent, with 2020-12, and with each
  draft-07 spelling, and must behave identically.
- *Retained checks.* Every K1 and K2.1 test, sweep, mutant set and packet-tool check runs with a real
  catalog in K2.1's kit. Changed expectations are listed in the implementation report.
- *The verification command.* The build's verification spec runs all of the above: the contract,
  MCP, Kernel and architecture tests, the sweeps, the packet tools and `check:builder-docs`. The new
  package joins the root workspaces and test script.

## 6. Accepted designs relied on — updated

Items 1, 2, 4, 5 and 6 are unchanged from A-01 §5. Item 3 is replaced:

**3. Legacy schema code is not lossless.**
- *Q5, option (a).* The translator's "losslessly" (`from-json-schema.ts:7`) is corrected. A 017
  limitation records the counterexamples, with a repair trigger: before any packet routes the legacy
  capability path onto the operation contract, or relies on the legacy validator for admission.
- *The counterexamples.* A-01's five (`null` as absent; `maxLength` and `minLength` in UTF-16 units;
  `pattern` without the `u` flag; the translator's `__proto__` loss), and two found since: core's
  `toJsonSchema` turns a `__proto__` field into the prototype (`value-schema.ts:338–343`,
  DA01-CHK-02; used by the legacy MCP export), and MCP client 2.0.0's `listTools()` drops a
  `properties` member named `__proto__` while keeping it in `required` (§1.6; used by the legacy
  importer).
- *Why K2.2a is unaffected.* K2.2a's admission uses none of this code. The stock producer has its own
  projection, and the MCP producer uses the raw request.

## 7. Corpus — replaced

**Maintained.**
- Every K1 and K2.1 test, sweep and mutant set.
- The refusal-confidentiality matrix and SPARK-39195.
- The translator's refusals.
- `tests/conformance/k0` and `k0-candidate`, with an empty B-to-C diff. The stock fix lives outside both.

**New.**
- §5's families, drawn from MCP backlog items 8–9.
- The `__proto__` probes. The MCP client probe was run on Node 26.10.0 for this note; the build keeps
  both it and DA01-CHK-02's projection probe as regressions.
- The check's 600-character and 13-error diagnostic cases.
- The `pattern` backtracking case, as a refusal.

## 8. Questions

- **QA-1 — declaration arguments.** *Recommended:* the schema document as bytes, with `operation` and
  `revision` as identity-text arguments (§1.2). *Alternative:* an envelope inside the bytes. That
  needs a canonical encoder in each producer or a second capture of the live schema.
- **QA-2 — the SDK wrapper as the producers' codec.** *Recommended:* the stock entry and
  `integration-mcp` import `toCanonicalBytes` from `@arrokothi/sdk`'s root (§1.7). *Alternative:*
  inject a codec function. That adds a parameter everywhere and runs the same code underneath.
- **QA-3 — MCP `tools/list`.** *Recommended:* the raw request with an identity Standard Schema.
  *Alternative:* keep `listTools()` and record the dropped `__proto__` member as a K2.2a limitation.
  That widens an optional field's contract invisibly.
- **QA-4 — one diagnostic per refusal.** *Recommended:* the first failure in fixed order.
  *Alternative:* up to eight in fixed order. That is more to bound and test, for little gain internally.

## 9. Stop conditions checked

No stop fired.
- **No third-party code.** None is selected, copied or added (decision 1). The stock entry and the MCP
  package reach the existing approved `canonicalize` only through the SDK, as today.
- **No K2.2b decision.** The hook, `AdmissionView`, grants, consent and receipts are untouched.
  Catalog retirement is revision availability, not authority.
- **No K0 change.** No change is planned under the pinned K0 suites.
- **The MCP client finding.** This is an integration-fidelity defect in a dependency. K2.2a's own
  producer avoids it, and §6 records its effect on the legacy path.
