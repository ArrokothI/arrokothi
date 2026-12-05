# Design A-03, addendum 01 — K2.2a (operation contract)

Written 2026-12-04 by the implementer (Claude Code desktop, `claude-opus-5-5`) on `claude/k2.2a`,
before any K2.2a code. It records [owner choice A-03](owner-choice-a-03.md) decisions 1–3 as
amendments to [design A-03](design-a-03.md) §1.6 and §2, and decision 4's manifest changes to §5,
from [design check A-03](design-check-a-03.md) (DA03-CHK-01 to DA03-CHK-05). Under decision 5 the
approved design is design A-03 as amended here; there is no fourth design check, and the independent
review checks this addendum with the build. Everything not named below is unchanged from A-03.

## §1.6 MCP — amended (decisions 1 and 2)

**The client interface (decision 1).** `mcpToolSchemas(client, bindings)` takes this structural
interface instead of `Pick<Client, "getNegotiatedProtocolVersion" | "listTools">`:

```ts
interface McpToolListingClient {
  getNegotiatedProtocolVersion(): string | undefined;
  request(request: { readonly method: "tools/list" }): Promise<unknown>;
}
```

A real 2.0.0 `Client` satisfies it. The producer calls `request` exactly once, with the argument
`{ method: "tools/list" }`: no `params`, no cursor and no result-schema argument, so the client's own
era codec validates the reply. That is one wire request for the server's first page. `listTools()`
is not used, and nothing in the interface reaches Tool invocation.

**Step 2, replaced.** One call to `client.request({ method: "tools/list" })`, in this order:
- a rejection, or a result whose `tools` is not an array of objects with string names, gives
  `listing_rejected exact @listing`;
- an own `nextCursor` member, whatever its value, gives `listing_paginated exact @listing`. It is
  refused before any binding is read, so no schema is produced;
- two Tools with the same `name` give `duplicate_tool_name exact @listing`.

Steps 1 and 3 are unchanged.

**Output schemas (decision 2).** Owner choice A-03 amends owner choice A-02 decision 1: an output
schema is refused only on a bound Tool, as `output_schema_unsupported exact @binding/<i>`. A Tool that
no binding names is not checked. A-03 §1.6 step 3 and family M's unbound-Tool control (accepted) stand.

**Controls added to family M.** A real-client peer returning a first page with `nextCursor: "c"` and
a second page shows exactly one wire `tools/list` request, `listing_paginated`, zero schemas and zero
`tools/call` requests. M-proto runs on this same `request` path.

## §2 Bounds — amended (decision 3)

**Counted categories.** The check's elementary steps fall into these categories:
- *node visits:* each instance value is visited once, against one schema node, with at most a fixed
  number c of keyword reads (c ≤ 16, the enforced and annotation keywords it can read);
- *presence tests:* at each instance object, one own-member test for each entry of the schema node's
  `required` and `properties`;
- *member and element visits:* each instance object member once for `additionalProperties`, and each
  array element once;
- *candidate comparisons:* at each string instance whose schema node has `enum`, one comparison per
  candidate examined, in array order, stopping at the first equal one;
- *code-unit steps:* counting code points, and the code units compared inside candidate comparisons.

A presence or member test is one step whatever the name's length; hashing the name is the engine's.

**Quantities.** O, P, R, M, A and E are A-03's. V is the number of instance values. T is the number
of string-instance visits. U is the total length, in UTF-16 code units, of the strings visited as
instances; property names are not in U.

**The bound.** At most

  c·V + O·(P+R) + M + A + T·E + U·(1+E)

steps. T·E is the candidate work, which an empty instance string still costs. U·(1+E) is the
code-point count plus the code units compared: comparing s with a candidate examines at most |s| + 1
code units.

**Under the core limits.** V ≤ 2²⁰, O ≤ 349,525 and T ≤ 349,525 (each takes at least three bytes of
1 MiB), P, R and E ≤ 4,096, U ≤ 1,048,576. So O·(P+R) ≤ about 2.9 × 10⁹, T·E ≤ about 1.4 × 10⁹ and
U·(1+E) ≤ about 4.3 × 10⁹, and the whole is at most about 8.6 × 10⁹ steps. The terms share one 1 MiB
budget, so the sum is loose. It is finite and deterministic, not small. No index, fuel limit or
admission policy is added, and validation semantics are unchanged.

**Counted fixtures.** The module-internal counter counts presence tests and candidate comparisons
separately; the package entry exports neither.
- *G-work* is unchanged: `valid`, exactly 16,777,217 presence tests.
- *G-enum* is new. The schema is `object → property v → array → string enum` with 64 distinct entries
  `"x0"` … `"x62"` and then `""`. The instance is `{"v":[…]}` holding 4,096 empty strings. It pins
  `valid` and exactly 262,144 candidate comparisons (4,096 × 64).

## §5 Manifest — amended (decision 4)

Each change below is a required build change; the independent review verifies it.

1. **S15 and its stock control (DA03-CHK-04).** S15's stock form, fifteen levels of required object
   fields, is deeper than 32 as a ValueSchema: each field level adds three nesting levels
   (`fields`, the wrapper, `schema`). So its stock disposition is a new limit-based one,
   `capture_limit`: `stockSchema` refuses with `too_deep exact ` and the empty pointer (Pr), and no
   bytes are compared. A new row **S28**, the same chain at ten levels, is the equality control: its
   stock leaf sits at depth 31, it captures, and custom, stock and MCP deliver equal bytes. S15 runs
   at L-root only, since a wrapper would push it past depth 32.
2. **R-DIAG extras.** The extra-member row is S02 with `a` present and 4,095 extras named `x0000` to
   `x4094`, so the instance has 4,096 members and passes the core. Its one issue is
   `additionalProperties exact /x0000`.
3. **MCP rows the client rejects first.** An MCP row delivers its document only when the expanded
   root is an object whose `type` is exactly `"object"` and whose `$schema`, if present, is a string.
   Every other MCP row's observation is Pr: `listing_rejected exact @listing`, zero schemas, zero
   `tools/call` requests. This covers DD's non-string `$schema` and DS's missing, wrong and non-string
   root `type`. The custom row keeps its 1a observation, and issues are compared only where both
   producers delivered equal bytes. The test asserts that the real client's observation equals this
   rule's prediction on every MCP row. Representability is judged on the expanded document, after
   the location wrapper.
4. **The dialect in every ID (DA03-CHK-05).** An ID is
   `<family>.<template>.<location>.<producer>.<dialect>[.<instance>]`. For S rows the dialect is one of
   a fixed four-value domain: `absent`, `2020-12`, `07-http`, `07-https`. Every other row is declared
   once, with the template's own `$schema` or none, and its dialect segment is `fixed`.
5. **Three concrete `$ref` rows.** DK's generic `"#"` rows stay. Item 9's three rows are separate
   templates with their own IDs, placed so that no other refused member precedes `$ref` in the gate's
   order (in particular, no `$defs`):
   - **ref-local:** `{"type":"object","properties":{"v":{"$ref":"#/properties/w"},"w":{"type":"string"}}}`,
     issue `unsupported_keyword exact /properties/v/$ref`;
   - **ref-remote:** the same with `"$ref":"https://example.com/s.json"`, same issue;
   - **ref-recursive:** `{"type":"object","properties":{"v":{"$ref":"#"}}}`, same issue.

   Each runs on custom and MCP, with the throwing `fetch` spy at zero calls.
6. **A committed expectation set.** `packages/operation-contract/tests/expected-cases.json` holds
   every expanded ID with its boundary and producer disposition. A test asserts that the generator
   still produces exactly that set, and each runner compares its executed records with the committed
   set filtered to its own scope; the scopes partition the set. The guard is exercised by two negative
   controls: a run with one dialect execution removed, and a run with one ID executed twice. Both
   must fail. The guard's domain comes from the committed set, never from what a runner executed.
