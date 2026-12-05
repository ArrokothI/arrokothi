# K1.0 ownership inventory and dependency policy

This is the human-readable half of K1.0's boundary. The executable half is
[`tests/conformance/architecture/boundary-policy.ts`](../../tests/conformance/architecture/boundary-policy.ts),
and [`kernel-landing-zone.test.ts`](../../tests/conformance/architecture/kernel-landing-zone.test.ts)
asserts that the two agree, so neither can describe a boundary the other does not enforce.

Nothing here is Kernel semantics. [Kernel](../../mental-model/kernel.md) and [Runtime](../../mental-model/runtime.md)
own what the Kernel means. This file owns only *where code lives and what it may import*.

## Zones

Seven owners, by repo-relative path prefix. A file belongs to the zone whose matching root is
longest, so `legacy-bridge` owns its files and `host-sdk` owns the rest of `packages/sdk/src`; two
zones with an equal-length matching root are refused (`zoneOf`). A path in no zone (tests,
examples, scripts, docs) is unzoned and carries no new rule from this packet.

| Zone id | Roots | Owner and status |
|---|---|---|
| `target-kernel` | `packages/kernel/src` | New Kernel work under the target Activation/Outcome protocol. **K1.1 implements creation, input ingress, reservation and dispatch; K1.2 Outcome acceptance, takeover and the recovery holds; every later boundary refuses by name.** |
| `legacy-core` | `packages/core/src` | The current 0.8.x `Harness`/controller implementation. Explicitly legacy, fully supported, unchanged by this packet. |
| `runtime-integrations` | `packages/agents/strands/src`, `packages/models/gemini/src`, `packages/retrieval/local/src`, `packages/interoperability/mcp/src` | Provider and Runtime adapters. Depend inward on `legacy-core` today. |
| `operation-contract` | `packages/operation-contract/src/contract` | K2.2a's operation catalog, subset gate and in-house interpreter behind the Kernel's internal operation-contract port (package entry `.`). Only tests import it. |
| `operation-contract-stock` | `packages/operation-contract/src/stock` | K2.2a's stock schema producer (package entry `./stock`). Disjoint from `operation-contract`; only tests import it. |
| `legacy-bridge` | `packages/sdk/src/legacy-bridge` | K1.4's legacy Driver: the 0.8.x `Harness` as a managed native job behind the Kernel's Driver protocol, with its lineage scheduler, root identity scope, codec, lineage classifier, commit-signalling store facade, batch ledger and the deprecated Harness view. Execution-side code, not Kernel code (DX-5, DX-6). |
| `host-sdk` | `packages/sdk/src` | Application bootstrap and host composition. |

`packages/kernel` is a new directory rather than a rename of `packages/core`. A rename would carry
the existing Harness/controller graph into the target name, and [structural evidence](../../mental-model/mechanisms/evidence.md#structural-evidence)
is explicit that moving code is not migrating it: a new directory or package name decides where
future work lands and changes nothing about what the code does. The target zone is
`private` in its manifest, so an unimplemented Kernel cannot be published by accident.

## Current cross-boundary dependencies

Measured over the candidate tree (the payload commit named in the implementation report) by the
same analyzer the guards use, over every `.ts` file in each zone, following relative paths,
package roots and package subpaths.

This table describes the current tree, not historical packet evidence. BINDING-01 adds the
canonical-byte codec, value types and internal JSON transport adapter to the Kernel (16 files),
and moves live-object capture plus its own-array helper to SDK internal code (6 files).
COORD-REFACTOR-01 adds the plan union, the state owner and its record shapes (19 Kernel files).
K1.3 adds the injected clock's reading (`time.ts`) and the pure wait semantics (`waits.ts`): 21 Kernel files.
K2.1 adds the Effect records (`effect-dispatch.ts`) and K2.2a the internal operation-contract port
(`operation-port.ts`): 24 Kernel files. K2.2a adds the two contract zones, each importing the Kernel
only through its package root and the stock zone also the SDK's root (design A-03 §1.7), and MCP's
direct import of the SDK root (its producer's codec); through the SDK, MCP reaches the Kernel only via
the SDK's named importers.
The core reaches no legacy, SDK or third-party module. The wrapper retains the unchanged
`canonicalize@3.0.0` dependency and imports no Kernel or bridge module. K1.4 routes the SDK through
the Kernel: the host and bridge files named in `SDK_KERNEL_IMPORTERS` reach `@arrokothi/kernel`
through its package root only, and `host-sdk` and `legacy-bridge` reach each other by relative path
(the table names the zone). The third column lists every workspace reach, not only `legacy-core`.

| Zone | `.ts` files | Reaches `legacy-core` via | Reaches third-party |
|---|---|---|---|
| `target-kernel` | 24 | nothing | nothing |
| `legacy-core` | 143 | — | nothing |
| `runtime-integrations` | 17 | `@arrokothi/core`, `@arrokothi/core/execution`, `@arrokothi/core/ports`, `@arrokothi/core/reference`, `@arrokothi/sdk` | `@langchain/core/documents`, `@langchain/textsplitters`, `@modelcontextprotocol/client`, `@modelcontextprotocol/server`, `@strands-agents/sdk` |
| `operation-contract` | 7 | `@arrokothi/kernel` | nothing |
| `operation-contract-stock` | 1 | `@arrokothi/kernel`, `@arrokothi/sdk` | nothing |
| `legacy-bridge` | 8 | `@arrokothi/core`, `@arrokothi/core/ports`, `@arrokothi/kernel`, `host-sdk` | nothing |
| `host-sdk` | 8 | `@arrokothi/core`, `@arrokothi/core/ports`, `@arrokothi/core/reference`, `@arrokothi/kernel`, `legacy-bridge` | `canonicalize` |

Every zone reaches `node:` builtins; those are omitted above. `legacy-core` reaching no third-party
package is the existing vendor-neutrality property, retained and re-attributed to the legacy zone by
[`legacy-core-boundaries.test.ts`](../../tests/conformance/architecture/legacy-core-boundaries.test.ts).

## Export ownership

One row per package, with a normalised `Published?` value, so the agreement oracle can compare the
row relation against the manifests rather than checking that each name occurs somewhere on the page.

| Package | Exported subpaths | Published? |
|---|---|---|
| `@arrokothi/kernel` | `.` | No (private) |
| `@arrokothi/core` | `.`, `./execution`, `./ports`, `./reference`, `./testing` | Yes |
| `@arrokothi/sdk` | `.` | No (private) |
| `@arrokothi/integration-strands` | `.` | Yes |
| `@arrokothi/provider-gemini` | `.` | Yes |
| `@arrokothi/retrieval-local` | `.` | Yes |
| `@arrokothi/integration-mcp` | `.`, `./contract` | Yes |
| `@arrokothi/operation-contract` | `.`, `./stock` | No (private) |

Only `@arrokothi/kernel` is new at K1.0; K2.2a adds the private `@arrokothi/operation-contract`. K1.4 makes `@arrokothi/sdk` private as well: it depends on the
private Kernel, so it is unpublishable until a release packet decides how to publish both
([K1.4 owner choices 01](work/K1.4/owner-choices-01.md) Q1, [owner choices 02](work/K1.4/owner-choices-02.md) D).

`@arrokothi/core`'s five subpaths export 227 / 227 / 44 / 33 / 21 runtime names. K1.0 moves no legacy
source, so those counts and the digests over their sorted name lists are pinned in the guard; a later
packet that intends to change a public surface changes them deliberately.

## What the target zone may import

1. Modules inside `packages/kernel/src`.
2. `node:` builtins.
3. Nothing else. BINDING-01 removes the former exact `canonicalize` allowance from the core.
   The wrapper's exact package pin and the core's rejection of that import have separate guards.

There is **no approved portable leaf** at K1.0. `packages/core/src/util/{hash,json,result}.ts` and
`packages/core/src/schema/value-schema.ts` are the plausible candidates, and the guard demonstrates
that an explicitly approved leaf would be accepted while its unaudited sibling in the same directory
would still be rejected. None is approved here, because K1.0 implements no target module that needs
one, and approving a leaf without a consumer would freeze a dependency nobody has audited against a
real use. Adding an entry is a reviewed decision in the packet that needs it, not a convenience edit.

A further third-party package for the target zone needs a new owner decision under
[AGENTS.md's third-party review](../../AGENTS.md), not an allowlist edit in a test. The
former `canonicalize` approval remains applicable to the unchanged dependency now used by SDK capture; its source, version, license,
reuse method and obligations are recorded in [K1.1's round-3 report](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1/implementation-03.md).

## Deferred extraction and bridge owners

What the target zone cannot reach yet, and who owns changing that. `migratable` means the behaviour
is a plausible portable leaf, still subject to that packet's own audit. `legacy-only` means it stays
behind a legacy bridge. `refused` means the contract is not carried forward in this shape.

| Id | Current path | Disposition | Owner | Why it is assigned there |
|---|---|---|---|---|
| DX-1 | `packages/core/src/util/hash.ts` | migratable | K1.1 | First packet that needs stable identity/receipt hashing. |
| DX-2 | `packages/core/src/util/json.ts` | migratable | K1.1 | Same packet: canonical value encoding for pinned progress. |
| DX-3 | `packages/core/src/util/result.ts` | migratable | K1.1 | Same packet: accept/reject results at the dispatch boundary. |
| DX-4 | `packages/core/src/schema/value-schema.ts` | migratable | K1.2 | Whole-envelope Outcome validation is where a value schema first earns its place. |
| DX-5 | `packages/core/src/runtime/harness.ts` | legacy-only | K1.4 | The synchronous Harness is the legacy Runtime bridge, not target Kernel code. |
| DX-6 | `packages/core/src/runtime/resumption-processor.ts` | legacy-only | K1.4 | `ControllerResumption` may survive privately inside a legacy Runtime adapter; it must stop driving Kernel wait types. |
| DX-7 | `packages/core/src/runtime/effect-processor.ts` | legacy-only | K2.1 | Effect mediation is K2's responsibility. K2.1 adds Kernel intents and test-mode attempts behind an internal factory; the public entry still refuses Effects, so this legacy processor keeps the SDK's Effects until production admission (K2.2). |
| DX-8 | `packages/core/src/ports/runtime-store.ts` | legacy-only | K3.1 | Persistence profile work owns the store contract. |
| DX-9 | `packages/core/src/ports/scheduler.ts` | legacy-only | K3.1 | Same packet: scheduling belongs with the persistent profile. |
| DX-10 | `packages/core/src/controllers` | legacy-only | R2.1 | Stock Agent/Workflow controllers are Runtime behaviour, not Kernel semantics. |
| DX-11 | `packages/agents/strands/src/agent-executor.ts` | legacy-only | R1.1 | A step adapter whose fidelity is R1's claim to test, not a whole-native-Runtime Driver. |
| DX-12 | `packages/core/src/ports/controller.ts` | refused | K1.1 | The closed `DefinitionKind` controller port is replaced by the Driver boundary; it is not carried forward in this shape. |

An assignment is an owner, not a promise that the named packet will preserve the behaviour.

## What this packet does not establish

K1.0 is structural. It implements no protocol handler, freezes no target semantics, introduces no
no-op target API, moves no legacy source file and rewrites no native Runtime. A passing guard is
evidence about dependency direction only. It is not an E1 result, not a K1 acceptance, not a package
release, and not evidence of durability, isolation or Driver fidelity. K1.4 rechecks these structural
obligations against actual behaviour.

## K1.1 disposition of its assigned rows

K1.1 owns four of the deferred rows above. An assignment is an owner, not a promise to preserve the
behaviour, and this is that owner's decision. No entry was added to `TARGET_KERNEL_ALLOWED_LEAVES`:
the approved-leaf list is still empty. The target zone now imports only internal modules and
`node:` builtins. The following dispositions retain their original extraction decisions; BINDING-01
moves the live-object implementation of DX-2 to the SDK wrapper.

- **DX-1** (`util/hash.ts`, migratable) — **not extracted, and not needed.** K1.1 compares logical
  values by their canonical bytes directly, so no content hash takes part in any identity decision.
  A receipt token is minted from its boundary and an acceptance position, not from a digest. The row
  stays open for the first packet that genuinely needs hashing; it is not this one.
- **DX-2** (`util/json.ts`, migratable) — **not extracted; canonical bytes delegated to the
  owner-approved third-party JCS implementation.** The legacy canonical encoder (`canonicalJson` in
  `util/hash.ts`, alongside `util/json.ts`'s validity walk) maps `undefined` to `null`, admits
  non-finite numbers through `JSON.stringify`, enforces none of the four semantic limits and rejects
  no invalid value. Extracting it would import exactly the repair-on-encode behaviour
  [values](../../mental-model/concepts/values.md) forbids. `packages/sdk/src/internal/value-capture.ts` now keeps
  that validation, limits and single capture pass, and calls unmodified
  `canonicalize@3.0.0` only to serialize the immutable snapshot that capture produced. Owner approval
  and the AGENTS.md third-party record are in [K1.1's round-3 report](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1/implementation-03.md);
  the former K1.1-OPEN-2 question is closed by that decision. K1.1 round 4 removed the separately
  callable seal from the zone's export surface: validation, canonical bytes and retained content come
  from one capture, so there is no supported way to seal a value the zone has not validated
  ([K11-R2-VAL-02](https://github.com/ArrokothI/arrokothi/blob/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/development/work/K1.1/implementation-04.md)).
- **DX-3** (`util/result.ts`, migratable) — **not extracted; implemented in-zone.** The legacy file
  is ten lines of the same shape. Crossing the boundary to reuse them would freeze a dependency edge
  for no behaviour.
- **DX-12** (`ports/controller.ts`, refused) — **refused, as assigned.** The target Driver boundary
  carries no `DefinitionKind` and no Agent/Workflow discriminator; which code can interpret an
  Execution's progress is answered by the pinned Definition revision, Runtime contract revision and
  progress codec. `packages/kernel/tests/boundary.test.ts` holds the zone's sources to that.

## K1.2 disposition of its assigned row

K1.2 owns one deferred row, DX-4. As for K1.1's rows, the assignment names an owner, not a promise to
preserve the behaviour. No entry was added to `TARGET_KERNEL_ALLOWED_LEAVES`, and no third-party
specifier was added.

- **DX-4** (`schema/value-schema.ts`, migratable) — **not extracted, and not needed.** Whole-envelope
  Outcome validation checks one fixed shape, which `packages/kernel/src/outcome.ts` reads field by field
  from its own fields, validating each copied byte root once through `values.ts`. A general schema
  language adds nothing to that. The legacy module would also bring in its optional lossless coercion
  (`"420"` becoming `420`), which [values](../../mental-model/concepts/values.md) forbids at a Kernel
  boundary: a value is validated, never repaired. K2.2a validates operation arguments with its own
  in-house interpreter in `@arrokothi/operation-contract` ([operation](../../mental-model/concepts/actions.md#operation),
  [BASELINE](002-implemented-kernel-baseline.md#operation-contract-k22a)), not with this module, so the
  row stays open with no consumer.
