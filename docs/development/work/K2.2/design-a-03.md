# Design A-03 — K2.2a (operation contract)

Written 2026-12-04 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.2a`. No
code exists. It answers [owner choice A-02](owner-choice-a-02.md) (decisions 1–7) and
[design check A-02](design-check-a-02.md) (DA02-CHK-01 to DA02-CHK-06). It replaces sections of
[design A-02](design-a-02.md) where marked; sections marked "unchanged from A-02" keep A-02's text,
and A-02's own "unchanged from A-01" markers still hold. Base B is unchanged from A-02.

| Source | Answer | Section |
|---|---|---|
| Decision 1 (DA02-CHK-01, QA-3) | Pinned `2026-07-28` era, the validated listing, a total refusal result. The raw request is dropped | §1.6 |
| Decision 2 (DA02-CHK-02, QA-2) | Direct edges separated from transitive reach. Stop-at-entry rule. Two contract zones. MCP may not import the Kernel directly | §1.7 |
| Decision 3 (DA02-CHK-03) | Standalone stock projection, written out kind by kind. The legacy comparison is dropped | §1.6 |
| Decision 4 (DA02-CHK-04) | Generation rules, stable IDs, per-boundary pre- and post-state, named exceptions, an executed-set guard | §5 |
| Decision 5 (DA02-CHK-05, QA-4) | A refusal of the bytes names the whole document; identity arguments get `@` locations | §1.5 |
| Decision 6 (DA02-CHK-06) | The product work bound, and one counted fixture | §2 |
| Decision 7 (QA-1) | Schema as bytes, identities as text, both validated before use | §1.2 (unchanged) |

## 1. Mechanism

**§1.1 The port, §1.2 the contract package, §1.3 the admission order and §1.4 the refusal record are
unchanged from A-02.** One clarification to §1.2: its copy reads the caller's view only through
typed-array intrinsics captured at load, never through `slice`, `buffer`, iterators or species. The
DR family in §5 includes a control for this.

### 1.5 Bounded diagnostics — amended (decision 5)

A-02 §1.5's format and cap stand, with three changes.

- **Byte-boundary refusals name the document.** Every refusal returned by `validateCanonicalBytes` or
  `toCanonicalBytes` becomes `<code> exact ` followed by the empty pointer. Here `exact` refers to
  the whole refused document, not to a leaf inside it. The boundary's dotted path is never turned
  into a JSON Pointer, and `<omitted>` is never passed on as one.
- **Identity arguments.** A malformed `operation` or `revision` gives `<code> exact @operation` or
  `<code> exact @revision`. The codes are those of the Kernel's identity-text rule: `unsupported_form`,
  `lone_surrogate` and `string_too_long`. A JSON Pointer never begins with `@`, so the two location
  forms cannot be confused.
- **Producer locations.** Producer refusals (§1.6) point into the authored stock schema, or use
  `@connection`, `@listing` or `@binding/<index>` for MCP.

Gate and interpreter failures keep precise pointers, because their own traversal builds the segments.

### 1.6 Producers — replaced (decisions 1 and 3)

Both producers still turn a live value into bytes only through the SDK's `toCanonicalBytes`, as in
A-02. Each returns either `{ ok: true, … }` or `{ ok: false, issue }` with one issue, and never throws.

**Stock (`stockSchema(objectSchema)`).** The live `ObjectSchema` is captured once by `toCanonicalBytes`
and parsed once by `validateCanonicalBytes` into a frozen snapshot. The projection reads only that
snapshot, through own-member tests. A member is *present* when it is an own member, whatever its
value. Nothing is coerced, and nothing is dropped by truthiness. Output objects are built with own
data properties. A second `toCanonicalBytes` makes the schema bytes.

| Node (`kind`) | Members allowed | Output |
|---|---|---|
| `string` | `minLength`, `maxLength`, `pattern` | `type: "string"`, and each present member under the same name, verbatim |
| `number` | `min`, `max`, `integer` | `type: "integer"` if `integer` is `true`, `"number"` if it is `false` or absent. Then `minimum`, `maximum` verbatim |
| `boolean` | none | `type: "boolean"` |
| `enum` | `choices` (required) | `type: "string"`, `enum: choices` verbatim |
| `string_array` | `maxItems`, `choices` | `type: "array"`, `items: { type: "string" }`, plus `enum: choices` if present. `maxItems` verbatim |
| `array` | `items` (required), `maxItems` | `type: "array"`, `items` projected, `maxItems` verbatim |
| `object` | `fields` (required), `additionalProperties` | `type: "object"`; `properties` with one entry per field; `required`; `additionalProperties` verbatim if present, `false` if absent (ValueSchema's stated default) |
| field wrapper | `schema` (required), `required`, `description` | the projected `schema`, plus `description` verbatim if present (`""` included) |

How each part is decided:

- **What the gate judges.** Values carried verbatim reach the gate, which is their only judge. For
  example, `choices: false` becomes `malformed_keyword`, and `pattern` becomes `unsupported_keyword`.
- **`required`.** It lists the field names whose wrapper has `required: true`, sorted by UTF-16 code
  units. It is omitted when none is required.
- **Producer refusals, where projection is impossible.** Each has a pointer into the snapshot.
  - `stock_malformed_member`: a node, `fields` or wrapper that is not an object; or an `integer` or
    `required` that is not a boolean.
  - `stock_missing_member`: a missing `kind`, `choices`, `items`, `fields` or `schema`.
  - `stock_unknown_kind`.
  - `stock_unsupported_kind`: `any`, which has no form in the subset.
  - `stock_unknown_member`: any other member, on a kind or on a wrapper.
- **Expected outputs** are fixed bytes in the manifest (§5). The stock producer no longer claims to
  reproduce `toJsonSchema`, and neither that function nor the pinned K0 suites change.

**MCP (`mcpToolSchemas(client, bindings)`).** `client` is
`Pick<Client, "getNegotiatedProtocolVersion" | "listTools">`, so the producer has no way to call a
Tool. The producer is all-or-nothing: it returns schemas for every binding, or one refusal and no
schemas. It checks these in order:

1. **Era.** `client.getNegotiatedProtocolVersion()` must be exactly `"2026-07-28"`. Anything else,
   `undefined` included, gives `protocol_era_unsupported exact @connection`, and no listing is
   requested. A connection made with `versionNegotiation: { mode: { pin: "2026-07-28" } }` meets
   this; a legacy `2025-11-25` connection does not.
2. **Listing.** One call to `listTools()`, the client's ordinary validated one-page listing.
   - A rejection, or a result whose `tools` is not an array of objects with string names, gives
     `listing_rejected exact @listing`. A rejection here means an error response, a malformed
     envelope or Tool entry refused by the client's validation, or a transport failure.
   - An own `nextCursor` member, whatever its value, gives `listing_paginated`.
   - Two Tools with the same `name` give `duplicate_tool_name`.
3. **Each binding, in order.** Each refusal carries the location `@binding/<i>`.
   - Not listed: `tool_not_published`.
   - No own `inputSchema`: `input_schema_missing`.
   - An own `outputSchema`: `output_schema_unsupported`. A Tool nobody binds is not checked.
   - The identity reasons of `resolveImportedOperationId`.
   - The capture of `inputSchema` refused by `toCanonicalBytes`: the SDK's code.
   - Otherwise the revision and schema bytes are A-02's.

On the pinned era the client keeps the original schema object, an own `__proto__` property included
(check A-02's probe). The manifest pins this (family M, row M-proto). No legacy-protocol path is added.

### 1.7 Module graph and its guard — replaced (decision 2)

The contract package is split into two directories with disjoint zones: `src/contract/` (package
`.`) and `src/stock/` (package `./stock`). Neither imports the other.

| Origin | Direct imports allowed | Reach permitted through those edges |
|---|---|---|
| Kernel `src` | own modules, `node:` builtins (unchanged) | the same: the Kernel's full transitive quarantine is unchanged |
| contract `src/contract/` | own directory, `@arrokothi/kernel` (root), `node:crypto` | the Kernel's closure. Never `src/stock/`, the SDK or core |
| stock `src/stock/` | own directory, `@arrokothi/kernel` (root), `@arrokothi/sdk` (root) | the Kernel's and the SDK's closures (SDK, core, Kernel, `canonicalize` 3.0.0) |
| `integration-mcp` `src` | today's set plus `@arrokothi/sdk` (root). Never `@arrokothi/kernel` or the contract package | today's closure plus the SDK's, which reaches the Kernel through `sdk/src/host.ts`. This is accepted and documented |

**How the guard enforces it.**
- **A stop-at-entry rule.** `BoundaryRules` gains `allowedEntries`: package entry files that a zone
  may import directly, at which the walk stops. Each package's own zone governs what lies beyond its
  entry. Allowing the Kernel's root therefore does not test the Kernel's internals against the
  contract zone's rules.
- **Two contract zones.** The two contract zones each have their own rules. A root-zone file that
  imports `../stock/index.ts` is outside its zone and not an allowed entry, so it is a violation.
- **MCP.** MCP's existing direct-specifier tests add `@arrokothi/sdk`, exactly.
- **The Kernel quarantine.** The direct-importer list adds exactly the contract files that import
  `@arrokothi/kernel`. Type-only imports count. The expected files are `src/contract/catalog.ts` and
  `src/stock/index.ts`. `SDK_KERNEL_IMPORTERS` and every existing entry are kept.

**Controls.**
- **Negative controls, each reporting exactly one violation:**
  - Kernel to the contract package;
  - contract to core;
  - contract to the SDK;
  - contract to `node:fs`;
  - contract to `ajv`;
  - contract to a Kernel subpath;
  - stock to core directly;
  - MCP to `@arrokothi/kernel` directly;
  - contract to `../stock/index.ts`.
- **A positive control.** MCP's direct check passes with the SDK import. An unrestricted walk from
  MCP's root reaches `packages/kernel/src/index.ts` only through the SDK's named Kernel importers.
- **The real tree** reports zero violations over a non-vacuous graph.

The manifest check and the static scan are unchanged from A-02.

## 2. The validator — unchanged from A-02, except the bounds (decision 6)

**Bounds, replacing A-02's linear claim.**
- *Shape of the walk.* The check visits each instance node once, against one schema node, at
  recursion depth ≤ 32. At an object node it scans the schema node's whole `required` and
  `properties`, whether or not the instance has those members. Then it visits each instance member
  once for `additionalProperties`.
- *The bound.* Take these quantities:
  - O: the number of instance objects;
  - P and R: the largest `properties` and `required` in the schema;
  - M: the total number of object members in the instance;
  - A: the total number of array elements;
  - U: the total number of string code units;
  - E: the largest `enum`.

  The check then takes at most O·(P+R) + M + A presence and element steps, plus U·(1+E) code-unit
  steps for lengths and `enum` comparison.
- *Under the core limits.* O ≤ 349,525 (each object takes at least three bytes of 1 MiB). P, R and E
  are each at most 4,096, and U ≤ 1,048,576. So the first product is at most about 2.9 × 10⁹ and the
  second about 4.3 × 10⁹. The bound is finite and deterministic, but not small.
- *Nothing is added.* There is no index, no fuel limit and no admission policy.

The interpreter counts its presence tests in a module-internal counter, which the package entry does
not export. Fixture G-work uses the root `{"type":"object","properties":{"v":…}}` with no `required`.
Under it, `v` is an array whose `items` schema is an object with 4,096 optional string properties,
and the instance is `{"v":[…]}` holding 4,096 empty objects. The fixture pins a `valid` answer and
exactly 16,777,217 presence tests: 4,096² for the items and one for the root's `v`. Wall-clock time
is not the oracle.

## 3. The enforced subset — unchanged from A-02

## 4. Why each criterion closes — amended

- **K22a-1.** Unchanged from A-02. The fingerprint pins the tables. The interpreter's behavior is
  pinned by §5's rows, not by the fingerprint.
- **K22a-2 and K22a-3.** Unchanged from A-02, with the families corrected in §5: R-REF's hook counts,
  and B-1 split three ways.
- **K22a-4.** One rule set (§5) produces every row and runs it through the custom, stock and MCP
  producers. The comparisons:
  - Bytes are compared only where a producer can express the row.
  - Stock is compared with custom under one operation and revision, so even the contracts are equal.
  - MCP is compared with custom on schema bytes, under its own revision.
  - Issues are compared only between producers whose bytes reach `declare` equal.
  - The translator direction check is unchanged.

  Item 9 has family M's pressure, `$ref` and output-schema rows. Item 8 has family M8, unchanged.
  The legacy `toJsonSchema` comparison is removed (decision 3).
- **K22a-5.** Does not apply (owner choice A-01, decision 1). No third-party validator or validator
  source is incorporated. Existing approved dependencies, such as `canonicalize` through the SDK, are
  unchanged.

## 5. Test plan and case manifest — replaced (decision 4)

| Bd | Entered at | Before | Observation pinned |
|---|---|---|---|
| **1a** New declaration refused | `declare` | no entry for the pair | the issue. Still no entry: `inspect` is `null` and `check` answers `unknown_*`. A throwing `fetch` spy sees zero calls |
| **1b** Re-declaration refused | `declare` | entry E | the issue. E is unchanged: same contract, same retired flag, same `inspect` |
| **1c** Declaration accepted | `declare` | none, or an identical E | `{ok: true, contract}`. `inspect` returns the declared schema. The row's instances then run at 3 or as P |
| **1r** Retire | `retire` | per row | the answer and the retired flag |
| **Pr** Producer refused | `stockSchema`, `mcpToolSchemas` | — | the issue. No bytes and no schemas. MCP makes zero `tools/call` calls (counted server-side) |
| **2, 3, 4, P** | unchanged from A-02 | | |

The R-REF hook counts are per row: zero for an unknown operation, an unknown revision, and a revision
retired before admission; one for a revision retired inside the hook.

**Generation rules.**
- **Locations.** A template X is placed at one of four locations:
  - L-root: X itself.
  - L-prop: X inside W.
  - L-items: `{"type":"array","items":X}` inside W.
  - L-nested: W itself placed inside W, with the outer property named `o` instead of `v`.

  W is `{"type":"object","properties":{"v":·},"required":["v"],"additionalProperties":false}`, and
  an instance x of W is `{"v":x}`. The location's pointer prefixes the template's relative pointer:
  - L-root: nothing;
  - L-prop: `/properties/v` in the schema, `/v` in the instance;
  - L-items: `/properties/v/items` and `/v/0`;
  - L-nested: `/properties/o/properties/v` and `/o/v`.

  Object-node templates run at L-root, L-prop and L-items. Leaf templates run at L-prop, L-items and
  L-nested. Root-only templates run at L-root.
- **IDs.** An ID is `<family>.<template>.<location>.<producer>[.<instance>]`, unique across the
  manifest.
- **Producer disposition.** Each template gives either its stock form, or `unrepresentable` with a
  reason:
  - `no_kind`: no kind produces the form;
  - `fixed_member`: stock always emits, or always omits, a member that the row omits or has;
  - `refused_by_stock`: an unknown kind or member.

  A location maps to a stock wrapper mechanically: L-prop is a required field `v`, L-items is an
  `array` kind, and L-nested is an object field. Templates are written in the projection's normal
  form wherever they are representable. MCP takes every template whose root is an object.
- **The guard.** `cases.ts` exports the expanded rows. Each runner logs the ID, producer and
  instance it executed. The guard asserts that IDs are unique and that the executed set equals the
  manifest's expected set. It does not compare array lengths.

| Family | Bd | Template or row list |
|---|---|---|
| DB | 1a | A-02's D-BYTES list, with the generic depth row replaced by S15's chain made one level deeper. Decision 5 adds: `{"a.b":"\ud800"}` and `{"a":{"b":"\ud800"}}`, both `lone_surrogate exact ` followed by the empty pointer, and a lone surrogate under a path of more than 128 units (no `<omitted>`). 18 rows, each `<code> exact ` followed by the empty pointer |
| DA | 1a | `operation`, then `revision`: the number `1`, `"\ud800"`, 65,537 scalar values. Codes `unsupported_form`, `lone_surrogate` and `string_too_long`, at `@operation` or `@revision` |
| DR | 1b, 1c, 1r | identical re-declaration (1c, same contract); different bytes (1b, `revision_conflict`); retired re-declared (1b, `revision_retired`); two key orders through `toCanonicalBytes` (1c, one contract); the same value as non-canonical text (1a, `non_canonical`); the caller's buffer mutated after `declare` (1c, unchanged); retire of an unknown pair (1r); a digest vector whose contract is a literal hex string computed outside the implementation (1c); a view at a nonzero offset (1c, the same contract as a fresh array); a `Uint8Array` subclass whose `slice`, `buffer`, iterator and species are trapping getters (1c, zero traps fired) |
| DD | 1a | A-02's six refused dialects, at L-root. The four accepted variants run every S row on custom and MCP |
| DK | 1a | 44 refused keywords × L-root, L-prop, L-items. The value is the simplest one the 2020-12 meta-schema accepts: `{}` for a schema, `[{}]` for a schema array, `"#"` for a reference, `1` for a number, `"a"` for a string, `["a"]` for a string array, and `{"a":{}}` for a schema map (`dependentRequired` takes `{"a":["b"]}`). Issue `unsupported_keyword exact <prefix>/<keyword>`. Stock: `pattern` at L-prop and L-items; the rest `no_kind` |
| DU | 1a | A-02's six unknown names × L-root, L-prop |
| DS | 1a | A-02's 54 D-SHAPE templates plus `enum` with `maxLength` (55), at their applicable locations. A misplaced-keyword template runs at L-prop and L-items |
| S | 1c → 3, P | below |
| ST | 1c, 1a, Pr | below |
| M | 1c, Pr | below |
| O, R-REF, R-Q6, U, P, M8 | 2–4 | unchanged from A-02 |
| R-INPUT | 3 | every failing S instance |
| R-DIAG | 3 | below |
| B | 3, control | A-02's B-1 split into B-1a, B-1b and B-1c (the proposal's `operation`, `operationRevision` and `input` mutated after acceptance), then B-2 to B-12: 14 rows |
| G | — | K22a-1's (a)–(d); §1.7's nine negative controls, positive control and real-tree check; the static scan; G-work (§2); the manifest guard |

**S.** Leaf rows sit at L-prop, so their instance pointers are `/v`. Each failing instance is listed
as its value followed by the issue in brackets.

| Row | Schema | Passing instances | Failing instances, with issue |
|---|---|---|---|
| S01 | `{"type":"object","properties":{"a":{"type":"string"}},"additionalProperties":true}` | `{}`, `{"a":"x"}`, `{"b":1}` | `{"a":1}` [`type exact /a`]; `{"a":null}` [`type exact /a`]; `[]` [`type exact `] |
| S02 | S01 with `"required":["a"]` and `"additionalProperties":false` | `{"a":"x"}` | `{}` [`required exact `]; `{"a":"x","b":1}` [`additionalProperties exact /b`] |
| S03 | `{"type":"object"}` | `{}`, `{"x":[1]}` | `"s"` [`type exact `] |
| S04 | S01 with `"required":[]` | `{}` | `{"a":true}` [`type exact /a`] |
| S05 | string, `minLength` 2, `maxLength` 3 | `"ab"`, `"😀😀"`, `"abc"` | `"😀"` [`minLength`]; `"abcd"` [`maxLength`]; `1` [`type`] |
| S06 | string, `minLength` 3, `maxLength` 1 | none (NE-1) | `"ab"` [`minLength`]; `"abcd"` [`maxLength`] |
| S07 | string, `enum` `["a","b"]` | `"a"` | `"c"` [`enum`]; `"A"` [`enum`]; `1` [`type`] |
| S08 | `{"enum":["a"]}` | `"a"` | `1` [`enum`]; `null` [`enum`] |
| S09 | number, `minimum` −1.5, `maximum` 2 | `-1.5`, `2`, `0.5` | `-2` [`minimum`]; `2.5` [`maximum`]; `"1"` [`type`] |
| S10 | integer, `minimum` 0 | `0`, `1e300` | `1.5` [`type`]; `-1` [`minimum`] |
| S11 | boolean | `true`, `false` | `"true"` [`type`]; `0` [`type`] |
| S12 | array of strings, `maxItems` 2 | `[]`, `["a","b"]` | `["a","b","c"]` [`maxItems`]; `["a",1]` [`type exact /v/1`] |
| S13 | array of string `enum` `["x","y"]` | `["x"]` | `["z"]` [`enum exact /v/0`] |
| S14 | `o` (closed object) → `l` (array) → closed object with required integer `n` | `{"o":{"l":[{"n":1}]}}` | `{"o":{"l":[{"n":1.5}]}}` [`type exact /o/l/0/n`]; `{"o":{"l":[{}]}}` [`required exact /o/l/0`] |
| S15 | 15 nested W-shaped levels on property `c`, then a string leaf. The 16-level chain is DB's `too_deep` row | the full chain ending in `"x"` | the chain ending in `1` [`type exact /c/…/c`] |
| S16–S23 | properties `__proto__`, `constructor`, `prototype`, `toString`, `hasOwnProperty`, `pattern`, `$ref`, `type` and `~a/b`, each a string. One row for each combination of {all required, all optional}, {open, closed} and {L-root, L-nested} | all present; `{}` on optional rows; extra `zz` on open rows | each name given `4` [`type exact /~0a~1b`, …]; `{}` on required rows [`required`]; extra `zz` on closed rows [`additionalProperties exact /zz`] |
| S24 | S01 with `description` on `a` | as S01 | as S01 |
| S25 | all five annotations at the root and on `a`; `examples` holds `{"$ref":"#","pattern":"x"}` | as S01 (NE-2) | as S01 |
| S26, S27 | strings with `maxItems` `1e300`; string with `maxLength` `1e300` | 4,096 strings; 65,536 scalar values (NE-3) | `1` [`type`] |

Stock dispositions for the S rows:
- S03, S04 and S25 are `fixed_member`.
- S08 is `no_kind`.
- S01 needs `additionalProperties: true` and an optional field.
- S15 needs fifteen levels of required object fields.
- Every other row maps directly.

**Named exceptions.** Each states an observation that cannot happen, and the reachable control that
covers it instead.
- **NE-1.** S06 has no passing instance. S05 passes the same keyword pair.
- **NE-2.** Annotations never reject. S24 and S25 fail only on enforced keywords and pass with
  annotations present.
- **NE-3.** A bound of `1e300` cannot be exceeded within the core limits. S26 and S27 pass at the
  largest valid size, and S12 and S05 cover the failing side.
- **NE-4.** An absent optional member is not an exercise of its keywords. Each child keyword has a
  failing instance with the member present.
- **NE-5.** `input_schema_missing` cannot be reached through the real 2.0.0 client on the pinned era,
  because M's missing-schema row is rejected first as `listing_rejected`. It is kept for totality and
  has no row.

**ST (stock producer).**
- **1c, with fixed expected bytes:**
  - fields `b` and `a`, both required, give `"required":["a","b"]`;
  - fields `10`, `9` and `a`, all required, give `["10","9","a"]`;
  - a description of `""` is preserved;
  - absent `additionalProperties` gives `false`;
  - `integer: false` gives `number`;
  - `required: false` lists nothing.
- **1a, judged by the gate:**
  - `string_array` `choices` set to `false`, `0` or `""` [`malformed_keyword exact /properties/v/items/enum`];
  - a description set to `false` or `0` [`malformed_keyword`];
  - `additionalProperties` set to `"false"` or `0` [`malformed_keyword exact /additionalProperties`];
  - `pattern` [`unsupported_keyword`];
  - `choices: []` [`malformed_keyword`];
  - a root `kind` of `string` [`root_not_object`].
- **Pr, structural refusals:** one row for each of §1.6's producer refusals, with its pointer:
  - a non-object node, `fields` or wrapper;
  - an unknown kind;
  - a missing `kind`;
  - `any`;
  - an unknown member on a kind, and on a wrapper;
  - missing `fields`, `schema`, `items` or `choices`;
  - a non-boolean `integer` or `required`.
- **Pr, live capture:** a Proxy, an accessor member, an `undefined` member, and a cycle, each with the
  SDK's code and the empty pointer.

**M (MCP producer).** The rows run on the real 2.0.0 `Client` over `InMemoryTransport`, with a
scripted peer that replies with plain JSON (as in check A-02's probe).
- **Era:**
  - pinned modern (control, 1c);
  - legacy `2025-11-25` [`protocol_era_unsupported`, zero `tools/list` requests];
  - not connected [same].
- **Listing:**
  - an error response [`listing_rejected`];
  - each of `{}`, `{"tools":{}}`, `{"tools":[null]}`, a numeric name, and a missing `inputSchema`
    [`listing_rejected`];
  - a duplicate name [`duplicate_tool_name`];
  - `nextCursor: "c"` [`listing_paginated`].
- **Bindings:**
  - not listed [`tool_not_published`];
  - with an `outputSchema` [`output_schema_unsupported`];
  - a name that is not an operation id [its existing reason];
  - binding 0 accepted but binding 1 refused [zero schemas];
  - an unbound Tool with an `outputSchema` (control, accepted).
- **M-proto.** S16–S23 through MCP, with schema bytes equal to custom's.
- **Item 9.** The `prefixItems`, `$dynamicRef`/`$dynamicAnchor`, `unevaluatedProperties`,
  `dependentSchemas`, `contains`/`minContains`, `$defs` and three `$ref` rows are DK's IDs, run
  through MCP.

**R-DIAG.** The extra-member rows use S02 with property `a`. Their issues are exact strings:
- S15's failing leaf [`exact`];
- an extra name of 255 ASCII scalar values [a 256-value pointer, `exact`];
- an extra name of 256 ASCII scalar values [`abbreviated`, first 255 values];
- 300 × U+1F600 [`abbreviated`, `/` followed by 254 emoji, no surrogate split];
- `x` followed by 300 × `~` [`abbreviated`: `/x`, then 126 × `~0`, then a single `~`, cutting
  through an escape];
- `a/b~c` [`additionalProperties exact /a~1b~0c`];
- 4,096 extra members [one issue, the first in `Object.keys` order];
- 12 nested objects with a bad leaf [one issue].

**Verification command.** Unchanged from A-02.

## 6. Accepted designs relied on — item 3 amended

The `listTools()` counterexample is restated. On a `2025-11-25` connection, client 2.0.0's
`listTools()` drops a `properties` member named `__proto__` and keeps it in `required`. Its legacy
Tool schema parses `properties` as a record. On `2026-07-28` the member is kept (check A-02's probe).
This is a property of the legacy era, which the legacy importer uses, not of the package as a whole.
The rest of item 3 is unchanged from A-02. K2.2a's stock producer no longer compares itself with
`toJsonSchema`.

## 7. Corpus — unchanged from A-02, except

The MCP regression runs on the pinned era (M-proto). The legacy `listTools()` probe stays recorded
evidence (§6); it is not a K2.2a test.

## 8. Questions

None. Decisions 1–7 settle A-02's questions and the findings.

## 9. Stop conditions checked

No stop fired.
- No third-party code is added.
- No K2.2b decision is needed.
- The K0 suites are untouched.
- No mechanism is added beyond what each finding requires: the stop-at-entry rule, the two contract
  zones, the era check, the work counter and the manifest guard.
