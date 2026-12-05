# Design check A-03 — K2.2a operation contract

**Verdict: NOT APPROVED.** The chosen MCP `listTools()` call aggregates pages and removes the cursor,
so it cannot implement the owner's one-page listing refusal. A-03 also narrows the owner's
listing-wide output-schema refusal to bound Tools. These are a mechanism failure and a broken owner
decision, respectively, within [owner choice A-02](owner-choice-a-02.md) decision 8's blocking rule.
The remaining work-bound correction and manifest findings are distinguished below. **The manifest
findings alone would warrant APPROVED WITH REQUIRED CHANGES**, with corrections made in the build.
This is a design check, not implementation acceptance or release of K2.2b.

## Identity and review boundary

- Reviewer: Codex, GPT-6, independent design-check session, 2026-12-04 (America/New_York).
- Candidate: [design-a-03.md](design-a-03.md) at
  `59f311f87d123f97ffac8d90881a676d9ab53bbf`. The live remote `refs/heads/claude/k2.2a` was verified at
  that SHA. The candidate contains no K2.2a implementation.
- Review branch: `codex/k2.2a-design-check-03`, created directly from that commit in the clean shared
  checkout. Only this review document changes.
- Governing inputs: owner choice A-02, [check A-02](design-check-a-02.md), and A-03. A-02 was consulted
  for retained sections and the material A-03 incorporates by reference, not as an alternative to
  A-03's replacements.
- Scope: closure of DA02-CHK-01 through DA02-CHK-06 and DA01-CHK-01, -02 and -04; defects in A-03's
  newly added mechanisms. No earlier PASS was reopened. In particular, authority/settlement scope,
  public Effects, pinned K0 suites, the single semantic snapshot, and the already accepted bounded
  instance-diagnostic mechanism were not re-audited. No subagents or `~/.claude/projects` were used.

Ownership stays with the contract package for interpretation, producers for projection/import, and
Kernel for admission and records. There is no proposed Runtime/Driver or deployment change. The
architecture overview/reference, Operation, action admission and external-protocol fidelity owners,
development front door/baseline, process and relevant research reading-map sections supplied context;
none expands decision 8's scope. Prior-art reports were background, not evidence for findings.

## Assessment of the new mechanisms

| Mechanism | Assessment at design level |
|---|---|
| Era check | **PASS.** The installed 2.0.0 Client exposes `getNegotiatedProtocolVersion()`. Exact equality distinguishes the pinned era from legacy/disconnected states. The ordinary modern validator retains an own `properties.__proto__`. |
| Listing refusals | **FAIL.** The validated call selected by A-03 is not one-page (DA03-CHK-01); the unbound-output exception contradicts decision 1 (DA03-CHK-02). Missing input schemas really are rejected by the modern Client before the binding check, consistent with NE-5. |
| Stop-at-entry and two contract zones | **PASS for the proposed mechanism.** An allowed entry can be accepted as an edge without adding it to the traversal predicate. Separate directory rules reject root → stock before reaching SDK. Keeping Kernel's existing full traversal and named SDK importers preserves its quarantine. The real SDK closure has 165 files; every edge to the Kernel root comes from the retained named SDK importers. The existing Kernel walk has 21 files and zero violations. No new guard implementation is claimed to have run. |
| Standalone stock table | **PASS for the projection mechanism.** Own-member presence, verbatim mapped values, structural refusals, UTF-16 required-name sorting and own data-property output remove the contradictory legacy oracle. The `string_array` enum belongs in `items`, as ST's explicit pointer confirms. Producer representability still needs the manifest correction in DA03-CHK-04. |
| Byte-refusal locations | **PASS.** The empty pointer names the entire refused document and no longer purports to recover a leaf from an ambiguous dotted path. Identity arguments have distinct fixed `@` locations. |
| Work counter and bound | **PASS for G-work's counted object scan; FAIL for a complete work bound.** Both fixture documents pass the value boundaries and the stated traversal counts 16,777,217 presence tests. Enum candidate comparisons need a separate term (DA03-CHK-03). |
| Manifest generation and guard | **Workable, with required manifest changes.** Distinct declaration outcomes, hook counts, named exceptions, special-key combinations and scalar truncation are improvements. Unique IDs plus executed-set equality can close the declared coverage deterministically once DA03-CHK-04/05 fix the rows and expansion identities. |

The retained K22a-2 and K22a-3 closing mechanisms are not reopened. K22a-1 retains its earlier
inventory mechanism and needs the manifest completion below. K22a-4 cannot close as written because
of the MCP mechanism findings. K22a-5 remains inapplicable under the earlier owner decision.

## Numbered findings

### DA03-CHK-01 — `listTools()` hides the pagination the producer must refuse

**Manifest-level: no. Mechanism failure; blocking under decision 8.**

**Evidence.** A-03 §1.6:81–95 restricts the producer to `getNegotiatedProtocolVersion` and
`listTools`, calls `listTools()` without a cursor, describes it as one-page, and then checks for an
own `nextCursor`. The pinned installed `@modelcontextprotocol/client@2.0.0` does something else:

- `dist/index.mjs:4190–4205` selects `_listAllPages` when no cursor is supplied.
- `:3657–3687` follows each cursor, appends Tools, deletes `acc.nextCursor`, and can cache the result.
- The per-page branch at `:4195–4201` requires an explicit cursor. An invented first-page cursor is
  not an equivalent request for a server's initial page.

A real Client connected over `InMemoryTransport`, pinned and observed at `2026-07-28`, received a
first page with Tool `first` and `nextCursor: "c"`, then a second page with Tool `second`:

| Call | Wire `tools/list` cursors | Returned Tools | Own `nextCursor` |
|---|---|---|---|
| `client.listTools()` | absent, then `"c"` | `first`, `second` | absent |
| `client.request({ method: "tools/list" })`, ordinary validation | absent only | `first` | `"c"` |

Both retained the own `__proto__` schema member and made zero `tools/call` requests. Thus A-03's
`listing_paginated` branch cannot observe this valid paginated reply; M's cursor case cannot pass
with its stated observation. One public method call is not one wire request. This is newly selected
A-03 behavior, not a reopening of the earlier schema-preservation PASS.

**Required change.** Use the owner-authorized equivalent **validated one-page `tools/list` request**
without an identity-schema override. Adjust the producer's narrow client interface/facade accordingly;
do not expose or use Tool invocation for discovery. Refuse an own returned cursor before processing
bindings or producing any schemas. Keep a real-client two-page peer control that asserts exactly one
wire listing request, `listing_paginated`, zero schemas and zero Tool calls, plus the `__proto__`
control on that same path. The modern codec still rejects malformed envelopes and Tool entries.

### DA03-CHK-02 — Restore the owner's listing-wide output-schema refusal

**Manifest-level: no. Broken owner decision; blocking under decision 8.**

**Evidence.** Owner choice A-02 decision 1 requires a total refusal result **for the listing**,
including “a present output schema, refused as `output_schema_unsupported`”, and zero declarations
for a refused listing. A-03 §1.6:96–99 instead checks output schemas only inside the binding loop and
expressly exempts a Tool nobody binds. Its M control at line 350 pins acceptance of that exemption.
No owner decision authorizes that narrowing.

The real modern Client accepts a valid listing containing `chosen` with no output schema and
`unbound` with `outputSchema: { type: "object" }`, returning both Tools. Thus the discrepancy is
reachable; the client's validation does not remove the need for the owner's producer refusal.

**Required change.** Check output-schema presence across the entire validated listing before returning
schemas for bindings, with one explicit listing location and fixed refusal order. Change the unbound
output-schema control to expect `output_schema_unsupported`, zero schemas and zero Tool calls. A
bound-Tools-only policy would require an owner amendment; this review does not make that choice.

### DA03-CHK-03 — Account for enum candidates even when the instance string is empty

**Manifest-level: no. The revised analytical bound is incomplete.**

**Evidence.** A-03 §2:155–167 adds `U·(1+E)` code-unit steps for lengths and enum comparison to
`O·(P+R) + M + A`. This bounds character inspection, but omits the constant work of examining each
enum candidate. An empty string still requires equality/length tests against preceding entries.
The new presence counter measures the object scan only; its correct result does not bound that work.

A bounded example uses this accepted shape:

```text
schema:   object → property v → array → string enum
enum:     ["x0", "x1", …, "x62", ""]  (64 distinct entries, empty last)
instance: {"v": ["", "", …, ""]}     (4,096 entries)
```

Both documents pass capture and strict validation (459 and 12,295 bytes). An independent sequential
enum scan, without an index and stopping on the first match, performs **262,144 candidate comparisons**
and every instance passes. The displayed structural term is 4,098. Instance string units are only
one even counting key `v`; even counting *all schema and instance keys and string values* gives
U = 229 and `U·65 = 14,885`. Neither interpretation accounts for the repeated enum-element work.
This probe demonstrates the missing operation category, not execution of an unbuilt interpreter.

**Required change.** Define the counted categories and U's scope, and include the per-string enum
candidate work, for example `T·E` comparisons in addition to `U·(1+E)` code-unit work, where T is the
number of string-instance visits. State the overall bound with its ordinary traversal overhead and
revise the numerical illustration accordingly. Keep G-work's presence-test pin and use the small
empty-string example to substantiate the additional term. No index, fuel limit, admission policy or
change to validation semantics is needed; decision 6's honest accounting is sufficient.

### DA03-CHK-04 — Assign manifest rows to boundaries they can actually reach

**Manifest-level: yes. Required build correction, not a redesign.**

**Evidence.** Three concrete cases remain inconsistent with A-03's existing boundary mechanisms:

1. **Stock S15.** Lines 281 and 291 map the fifteen-level schema chain to fifteen required stock
   object fields. The custom schema passes at 1,262 bytes. The authored stock chain adds
   `fields`/wrapper/`schema` containers and `toCanonicalBytes` refuses it as `too_deep` before
   projection. Its producer disposition cannot be successful byte equality. A ten-level stock
   control passes capture; the custom sixteen-level DB complement is correctly refused as
   `too_deep` by the strict parser.
2. **R-DIAG member count.** Lines 356 and 364 use S02 with required `a` plus 4,096 extra members.
   Including `a` gives 4,097 members and fails the core as `too_many_entries` before boundary 3.
   Omitting `a` instead makes the interpreter's first issue `required`, not the advertised
   extra-member diagnostic. `a` plus 4,095 extras passes the core and can reach the intended check.
3. **MCP refusal boundaries.** DD is labeled 1a on line 249, including the inherited non-string
   `$schema` case. The real modern Client rejects that Tool as an invalid listing before `declare`.
   Likewise DS's missing/wrong root `type` cases have JSON-object documents but are rejected by the
   Client, despite line 239 saying MCP takes every template whose root is an object. The modern
   Tool schema requires `inputSchema.type === "object"` and a string `$schema` when present
   (`dist/src-D_zzAWoS.mjs:2770–2781`). The probe reproduced all three rejections. NE-5 already uses
   the right distinction for missing `inputSchema`; apply it to these cases too.

**Required change.** Record S15's stock capture refusal explicitly (with a limit-based producer
disposition) and retain a representable shorter stock chain as the equality control. Use 4,095 extras
beside required `a` for R-DIAG. Give each MCP shape/dialect row its actual Pr/`listing_rejected`
observation when the Client rejects first, and retain custom declaration coverage. Compare gate
issues only when both producers actually delivered equal bytes, as §4 already requires. Apply these
checks after location expansion as well: a near-limit schema can exceed the limit when wrapped.

### DA03-CHK-05 — Finish the manifest's expansion identities and reference variants

**Manifest-level: yes. Required build correction, not a redesign.**

**Evidence.** A-03 has a viable executed-set guard, but two specific generation details remain open:

- Lines 229–230 define IDs from family/template/location/producer/instance; line 249 runs every S
  row in four dialect variants. The rule gives no dialect discriminator. Literal expansion repeats
  IDs, and collapsing them into a set would conceal skipped dialect runs.
- Line 250 generates one reference value, `"#"`, for each refused reference keyword. Lines 352–354
  nevertheless claim **three** `$ref` rows are DK's IDs. No generation rule produces distinct local,
  remote and recursive `$ref` fixtures. Those are retained item-9 obligations, not three executions
  of the same `"#"` row under new labels.

**Required change.** Include the dialect in each expanded identity (or define explicit dialect-specific
template IDs), with a fixed four-variant domain. Give the three reference cases concrete documents,
distinct IDs and first-failure pointers; place the reference so another refused member does not mask
it in the gate's order. Keep the fetch spy at zero. Commit the complete generated expectation set
and producer/boundary dispositions, and compare actual runner records against that set. Exercise the
guard with a missing dialect execution and a duplicate ID; do not infer its required domain solely
from whatever the runner happened to execute. These are finite manifest completions the build can
make and independent review can check.

## Closure of the nine open earlier findings

- **DA02-CHK-01 — PARTIALLY CLOSED.** Exact era checking, modern schema preservation and validated
  malformed-listing rejection are specified and feasible. Listing pagination and output-schema
  scope remain open as DA03-CHK-01/02; actual boundary observations need DA03-CHK-04.
- **DA02-CHK-02 — CLOSED AT DESIGN-MECHANISM LEVEL.** A-03 separates direct edges from permitted
  closures, keeps the named SDK importers and Kernel quarantine, and specifies disjoint contract
  zones with a stop at permitted package entries and the requested controls.
- **DA02-CHK-03 — CLOSED AT DESIGN-MECHANISM LEVEL.** The standalone projection replaces the legacy
  equality oracle and defines presence, verbatim values, structural refusals and sorted required
  names. DA03-CHK-04 corrects a manifest representability claim, not that projection.
- **DA02-CHK-04 — PARTIALLY CLOSED; REMAINDER MANIFEST-LEVEL.** Distinct declaration states, hook
  counts, special-key combinations, scalar/escape truncation and named impossible-observation
  exceptions are addressed. DA03-CHK-04/05 finish reachable rows and deterministic expansion.
- **DA02-CHK-05 — CLOSED AT DESIGN LEVEL.** Whole-document byte locations and fixed identity
  locations remove the ambiguous dotted-path conversion. DB includes both ambiguous names, the
  omitted-path case and inherited invalid UTF-8. Precise gate/interpreter pointers remain.
- **DA02-CHK-06 — PARTIALLY CLOSED.** The repeated object-scan product and G-work count are correct;
  the linear claim is withdrawn. DA03-CHK-03 supplies the missing enum-candidate cost.
- **DA01-CHK-01 — PARTIALLY CLOSED.** The previously passed snapshot/digest boundary is retained
  and the graph mechanism is now closed. The MCP portion remains subject to DA03-CHK-01/02 and the
  producer-boundary manifest corrections. No previously passed component is reopened.
- **DA01-CHK-02 — CLOSED AT DESIGN-MECHANISM LEVEL; MANIFEST CORRECTION REQUIRED.** Own data
  properties and the standalone projection preserve special keys; S16–S23 now cover required/open
  and optional/closed as well as the earlier combinations. DA03-CHK-04 corrects stock depth
  representability; it does not reintroduce the original key-loss mechanism.
- **DA01-CHK-04 — PARTIALLY CLOSED; REMAINDER MANIFEST-LEVEL.** Boundary-specific observations and
  a runnable finite expansion are now structurally possible. DA03-CHK-04/05 are the remaining
  manifest corrections. They alone do not justify NOT APPROVED under decision 8.

DA01-CHK-03 and DA01-CHK-05 were already closed and are outside this round's closure audit.

## Reproducible evidence and limits

Probes ran outside the repository on the available **Node v25.2.1**, against the candidate's sources
and installed MCP client/server **2.0.0**. They are design evidence, not the required Node 26.10+
implementation acceptance run. No K2.2a implementation exists to test, and no unrelated runtime
suite is claimed. No third-party code was copied/adapted, no dependency was added, and no probe file
is included in this commit; the scripts independently exercise existing APIs and the stated walks.

Temporary reproduction scripts:

- `/tmp/k22a-review03-probe.mjs`: real pinned Client and linked `InMemoryTransport`; scripted peer
  answers discovery with `supportedVersions: ["2026-07-28"]`, `capabilities: { tools: {} }` and
  listing envelopes with `resultType: "complete", ttlMs: 0, cacheScope: "private"`. Replies are
  plain JSON, schema special keys are created with `JSON.parse`, and the server counts requests.
  It compares the two calls in DA03-CHK-01, duplicates, missing schema, non-string dialect, wrong
  and missing root type, unbound output schema, and numeric/empty cursors. Numeric cursors are
  rejected by modern validation; the valid empty-string cursor survives the one-page request.
- `/tmp/k22a-review03-values.mjs`: invokes the existing SDK capture and Kernel strict validator on
  the chains, wide fixture, member-count cases and empty-string enum case described above. Its
  independent counters reproduce the specified object/enum scans. It also confirms the five
  R-DIAG pointer lengths and prefixes: 256 exact; 257 abbreviated to 255; `/` plus 254 emoji;
  `/x` plus 126 `~0` escapes and one `~`; and `/a~1b~0c`.
- `/tmp/k22a-review03-graph.mjs`: existing `loadWorkspace`/`walkModuleGraph` over SDK and Kernel,
  checks the retained SDK importer list and Kernel quarantine. This checks the current graph;
  A-03's future allowed-entry guard still needs its stated planted controls in the build.

Commands: `node /tmp/k22a-review03-probe.mjs`, and
`node --experimental-strip-types /tmp/k22a-review03-values.mjs` / `.../k22a-review03-graph.mjs`.
The concrete fixtures and observations above remain reproducible after temporary files are removed.

The pinned dependency is recorded at `package-lock.json:436–439`. Installed primary-artifact SHA-256:

| Artifact under `node_modules/@modelcontextprotocol/client/` | SHA-256 |
|---|---|
| `dist/index.mjs` | `af3ec9fcf3a70fb4681e9b3c11aa18a7ce9aca36fed9f138a6e704043695d414` |
| `dist/src-D_zzAWoS.mjs` | `fb539b120913afb2a469cfdd8f233b4c6aac98d7532f3172e783258aaadef084` |

The report's file scope, links, finding/closure inventory and whitespace are checked before commit.
