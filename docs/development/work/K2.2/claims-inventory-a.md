# K2.2a — claims inventory

K22a-1 requires one document that names the validator and the enforced subset, and the closing of
`OPEN(K2.2)` in [Operation](../../../../mental-model/concepts/actions.md#operation). This inventory makes
the text search for stale claims deterministic. A grep does not prove prose true; the review reads each
owner below.

## The search

From the repository root:

```bash
grep -rniE "OPEN\(K2\.2\)|until K2\.2\b|production admission is K2\.2|losslessly|validator and (its )?enforced (schema )?subset" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=archive . | grep -vE '^(\./)?(docs/development/work/|tests/conformance/k0/|tests/conformance/k0-candidate/|tests/fixtures/k0/)' | cut -d: -f1,2 | sort
```

Declared exclusions, as in K2.1's inventory: the sealed K0 suites and fixture, the archive, and the
packet records under `docs/development/work/`.

## Remaining hits at C

| Hit | Text, in short | Disposition |
|---|---|---|
| `docs/development/002-implemented-kernel-baseline.md:689` | "It closes `OPEN(K2.2)` in Operation" | New K2.2a section; accurate |
| `docs/development/007-work-packets.md:461` | K2.2's pre-split scope: close the `OPEN(K2.2)` marker | Historical scope text, kept as written before the split (007's own note) |
| `docs/development/007-work-packets.md:469` | K2.2a's scope: closes `OPEN(K2.2)` | Scope row; the marker is now closed |
| `docs/development/007-work-packets.md:744` | K2.1's row: the public entry refuses Effects until K2.2 | Historical K2.1 status row, not rewritten |
| `mental-model/rewrite-index.md:242` | `OPEN(K2.2)` as the example of the `OPEN(<gate>)` convention | A syntax example, not a marker; kept |
| `packages/interoperability/mcp/src/import/descriptor.ts:131` | the legacy importer's refusal message: constructs the vocabulary "cannot hold losslessly" | A refusal message for refused schemas, not a claim about accepted ones; kept (pinned by the MCP tests) |
| `packages/interoperability/mcp/tests/import-identity.test.ts:169` | a test title for that refusal | As above |

## Owners and descriptions reviewed

| Text | Disposition at C |
|---|---|
| `mental-model/concepts/actions.md#operation` | Part 3 states the rule (a declared subset; other features refused at declaration, never ignored or weakened; no default, coercion or rewriting); the closing paragraph points to BASELINE for the implementation's subset and validator. The `OPEN(K2.2)` marker is deleted. The `OPEN(unassigned)` dispatcher marker stays (K2.2b) |
| `mental-model/mechanisms/external-protocols.md` | "Prefer mature validators" becomes "a mature validator, or a small independently written interpreter for exactly the declared keywords", following owner choice A-01 decision 1 |
| `mental-model/mechanisms/actions.md` | Reviewed, unchanged: validation already precedes policy and consent, and unknown operations, invalid input and unsupported constructs refuse before executor invocation |
| `mental-model/rewrite-index.md` | The "validator and enforced schema subset" open item is removed |
| 002 | New section "Operation contract (K2.2a)" (validator, profile, fingerprint, dialect, the two tables, value rules, gate order, interpreter, bounds, diagnostics, catalog, admission, producers); the summary and K2.1's facade and attempt bullets name the K2.2a answers and the `contract` field; the testing section's representative commands name `npm run test:operation-contract` and L-52 |
| 017 | L-46 and L-49 owners become K2.2b/K2.3; L-48 and L-49 gain K2.2a sentences; L-50 (the legacy schema path is not lossless), L-51 (the check's work bound) and L-52 (`npm test` does not run the contract package's tests) added |
| `docs/development/kernel-ownership.md` | Two zones, their dependency rows, the package row, the Kernel's 24 files and MCP's SDK reach; the DX-4 note no longer names `OPEN(K2.2)` |
| `packages/kernel/package.json`, `packages/kernel/src/index.ts`, `test-admission.ts`, `effect-dispatch.ts` headers | "until K2.2" restated: the public entry refuses Effects until K2.3; K2.2a adds the contract check, K2.2b production admission |
| `packages/interoperability/mcp/src/schema/from-json-schema.ts` header | "losslessly" corrected; points to 017 L-50 (owner choice A-01, decision 4, Q5 option (a)) |

Unchanged on purpose: core's `toJsonSchema` and `ValueSchema` (L-50), the translator's code and
refusals, and every K0 suite.
