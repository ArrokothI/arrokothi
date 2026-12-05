/**
 * K2.2a, the module-graph guard (design A-03 §1.7): direct edges are separated from permitted reach.
 *
 * - The contract root (`src/contract/`, entry `.`) imports its own directory, the Kernel's root and
 *   `node:crypto`; the stock producer (`src/stock/`, entry `./stock`) its own directory and the Kernel's
 *   and the SDK's roots. Each package's root is an allowed entry: the walk stops there, so the Kernel's
 *   internals are not judged by the contract's rules.
 * - MCP imports core's entries, the SDK's root and the MCP SDK, never `@arrokothi/kernel` or the contract
 *   package. Its producer is the package's `./contract` entry, so the `.` entry's closure is unchanged.
 *   Through the SDK it reaches the Kernel, only via the SDK's named importers.
 * - The Kernel's own full quarantine is unchanged (`kernel-landing-zone.test.ts`).
 *
 * Nine planted edges each report exactly one violation; the real tree reports none over a non-vacuous
 * graph; and an unrestricted walk from MCP reaches the Kernel only through `SDK_KERNEL_IMPORTERS`.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  boundaryViolations,
  MCP_ENTRY_MODULES,
  MCP_RULES,
  OPERATION_CONTRACT_ENTRY_MODULES,
  OPERATION_CONTRACT_RULES,
  OPERATION_CONTRACT_STOCK_ENTRY_MODULES,
  OPERATION_CONTRACT_STOCK_RULES,
  SDK_KERNEL_IMPORTERS,
  TARGET_KERNEL_ENTRY_MODULES,
  TARGET_KERNEL_RULES,
  traversableUnder,
  type BoundaryRules,
  type BoundaryViolation,
} from "./boundary-policy.ts";
import { loadWorkspace, walkModuleGraph } from "./module-graph.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const MANIFESTS: Record<string, string> = {
  "packages/kernel/package.json": JSON.stringify({ name: "@arrokothi/kernel", private: true, exports: { ".": "./src/index.ts" } }),
  "packages/core/package.json": JSON.stringify({ name: "@arrokothi/core", exports: { ".": "./src/index.ts", "./execution": "./src/execution-api.ts", "./ports": "./src/ports/index.ts", "./reference": "./src/reference/index.ts" } }),
  "packages/sdk/package.json": JSON.stringify({ name: "@arrokothi/sdk", private: true, exports: { ".": "./src/index.ts" } }),
  "packages/operation-contract/package.json": JSON.stringify({ name: "@arrokothi/operation-contract", private: true, exports: { ".": "./src/contract/index.ts", "./stock": "./src/stock/index.ts" } }),
  "packages/interoperability/mcp/package.json": JSON.stringify({ name: "@arrokothi/integration-mcp", exports: { ".": "./src/index.ts", "./contract": "./src/import/contract.ts" } }),
};

/** A minimal tree whose clean form is permitted: each planted edge is one change to it. */
const CLEAN: Record<string, string> = {
  "packages/kernel/src/index.ts": 'export { validateCanonicalBytes } from "./values.ts";\n',
  "packages/kernel/src/values.ts": "export const validateCanonicalBytes = (bytes: Uint8Array) => bytes;\n",
  "packages/core/src/index.ts": "export const core = 1;\n",
  "packages/core/src/execution-api.ts": "export const isOperationId = (value: string) => value.length > 0;\n",
  "packages/core/src/ports/index.ts": "export type Port = number;\n",
  "packages/core/src/reference/index.ts": "export const reference = 1;\n",
  "packages/sdk/src/index.ts": 'export { toCanonicalBytes } from "./host.ts";\n',
  "packages/sdk/src/host.ts": 'import { validateCanonicalBytes } from "@arrokothi/kernel";\nimport { core } from "@arrokothi/core";\nexport const toCanonicalBytes = (value: unknown) => [validateCanonicalBytes, core, value];\n',
  "packages/operation-contract/src/contract/index.ts": 'export { createOperationCatalog } from "./catalog.ts";\n',
  "packages/operation-contract/src/contract/catalog.ts": 'import { createHash } from "node:crypto";\nimport { validateCanonicalBytes } from "@arrokothi/kernel";\nexport const createOperationCatalog = () => [createHash, validateCanonicalBytes];\n',
  "packages/operation-contract/src/stock/index.ts": 'import { validateCanonicalBytes } from "@arrokothi/kernel";\nimport { toCanonicalBytes } from "@arrokothi/sdk";\nexport const stockSchema = () => [validateCanonicalBytes, toCanonicalBytes];\n',
  "packages/interoperability/mcp/src/index.ts": 'export { isOperationId } from "@arrokothi/core/execution";\n',
  "packages/interoperability/mcp/src/import/contract.ts":
    'import { toCanonicalBytes } from "@arrokothi/sdk";\nimport { isOperationId } from "@arrokothi/core/execution";\nexport const mcpToolSchemas = () => [toCanonicalBytes, isOperationId];\n',
};

type Zone = "kernel" | "contract" | "stock" | "mcp";
const RULES: Readonly<Record<Zone, readonly [readonly string[], BoundaryRules]>> = {
  kernel: [TARGET_KERNEL_ENTRY_MODULES, TARGET_KERNEL_RULES],
  contract: [OPERATION_CONTRACT_ENTRY_MODULES, OPERATION_CONTRACT_RULES],
  stock: [OPERATION_CONTRACT_STOCK_ENTRY_MODULES, OPERATION_CONTRACT_STOCK_RULES],
  mcp: [MCP_ENTRY_MODULES, MCP_RULES],
};

/** Writes the fixture tree with `changes`, and runs the real guard path for `zone` over it. */
async function violationsFor(zone: Zone, changes: Record<string, string> = {}): Promise<BoundaryViolation[]> {
  const root = await mkdtemp(resolve(tmpdir(), "arrokothi-k2.2a-graph-"));
  try {
    for (const [path, contents] of Object.entries({ ...MANIFESTS, ...CLEAN, ...changes })) {
      const absolute = resolve(root, path);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, contents, "utf8");
    }
    const [entries, rules] = RULES[zone];
    const graph = await walkModuleGraph(await loadWorkspace(root), entries, traversableUnder(rules));
    return boundaryViolations(graph, rules);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const CATALOG = "packages/operation-contract/src/contract/catalog.ts";
const STOCK = "packages/operation-contract/src/stock/index.ts";
const MCP = "packages/interoperability/mcp/src/import/contract.ts";
const appended = (file: string, line: string): Record<string, string> => ({ [file]: `${line}\n${CLEAN[file] ?? ""}` });

describe("K2.2a: planted edges, each exactly one violation", () => {
  test("the clean fixture is permitted in every zone, so the controls are not trivially red", async () => {
    for (const zone of ["kernel", "contract", "stock", "mcp"] as const) assert.deepEqual(await violationsFor(zone), [], zone);
  });

  const planted: readonly (readonly [string, Zone, Record<string, string>, RegExp])[] = [
    ["Kernel to the contract package", "kernel", { "packages/kernel/src/index.ts": 'export { validateCanonicalBytes } from "./values.ts";\nexport * from "@arrokothi/operation-contract";\n' }, /operation-contract/],
    ["contract to core", "contract", appended(CATALOG, 'import "@arrokothi/core";'), /core/],
    ["contract to the SDK", "contract", appended(CATALOG, 'import "@arrokothi/sdk";'), /sdk/],
    ["contract to node:fs", "contract", appended(CATALOG, 'import "node:fs";'), /external/],
    ["contract to a third-party package (ajv)", "contract", appended(CATALOG, 'import "ajv";'), /external/],
    ["contract to a Kernel subpath", "contract", appended(CATALOG, 'import "@arrokothi/kernel/src/values.ts";'), /export subpath/],
    ["stock to core directly", "stock", appended(STOCK, 'import "@arrokothi/core";'), /core/],
    ["MCP to @arrokothi/kernel directly", "mcp", appended(MCP, 'import "@arrokothi/kernel";'), /kernel/],
    ["contract root to ../stock/index.ts", "contract", appended(CATALOG, 'import "../stock/index.ts";'), /stock/],
  ];
  for (const [name, zone, changes, reason] of planted) {
    test(name, async () => {
      const violations = await violationsFor(zone, changes);
      assert.equal(violations.length, 1, JSON.stringify(violations));
      assert.match(`${violations[0]?.specifier} ${violations[0]?.reason}`, reason);
    });
  }
  test("the nine planted edges are the design's nine", () => assert.equal(planted.length, 9));
});

describe("K2.2a: the real tree", () => {
  for (const zone of ["contract", "stock", "mcp"] as const) {
    test(`${zone}: zero violations over a non-vacuous graph that reaches its allowed entries`, async () => {
      const [entries, rules] = RULES[zone];
      const graph = await walkModuleGraph(await loadWorkspace(REPO_ROOT), entries, traversableUnder(rules));
      assert.ok(graph.files.size >= 1 && graph.edges.length >= 2, `${zone} walks real files and edges`);
      const reached = new Set(graph.edges.flatMap((edge) => (edge.resolution.kind === "internal" ? [edge.resolution.file] : [])));
      for (const entry of rules.allowedEntries ?? []) {
        if (zone === "mcp" && entry.endsWith("reference/index.ts")) continue;
        assert.ok(reached.has(entry), `${zone} reaches ${entry}`);
      }
      assert.deepEqual(boundaryViolations(graph, rules), []);
    });
  }

  test("the contract and stock zones are disjoint, and each imports the Kernel only through its root", async () => {
    const workspace = await loadWorkspace(REPO_ROOT);
    const contract = await walkModuleGraph(workspace, OPERATION_CONTRACT_ENTRY_MODULES, traversableUnder(OPERATION_CONTRACT_RULES));
    const stock = await walkModuleGraph(workspace, OPERATION_CONTRACT_STOCK_ENTRY_MODULES, traversableUnder(OPERATION_CONTRACT_STOCK_RULES));
    for (const file of contract.files) assert.ok(!file.includes("/src/stock/"), file);
    for (const file of stock.files) assert.ok(!file.includes("/src/contract/"), file);
    const kernelImporters = [...contract.edges, ...stock.edges].filter((edge) => edge.resolution.kind === "internal" && edge.resolution.file.startsWith("packages/kernel/"));
    assert.deepEqual([...new Set(kernelImporters.map((edge) => edge.from))].sort(), [CATALOG, STOCK]);
    for (const edge of kernelImporters) assert.equal(edge.specifier, "@arrokothi/kernel");
  });

  test("positive control: an unrestricted walk from MCP reaches the Kernel only through the SDK's named importers", async () => {
    const graph = await walkModuleGraph(await loadWorkspace(REPO_ROOT), MCP_ENTRY_MODULES, () => true);
    const intoKernel = graph.edges.filter((edge) => edge.resolution.kind === "internal" && edge.resolution.file.startsWith("packages/kernel/") && !edge.from.startsWith("packages/kernel/"));
    assert.ok(intoKernel.length > 0, "MCP does reach the Kernel, through the SDK");
    assert.ok(graph.files.has("packages/kernel/src/index.ts"));
    for (const edge of intoKernel) assert.ok(SDK_KERNEL_IMPORTERS.includes(edge.from), `${edge.from} reaches the Kernel`);
    assert.equal(graph.edges.some((edge) => edge.resolution.kind === "internal" && edge.resolution.file.startsWith("packages/operation-contract/")), false, "MCP never reaches the contract package");
  });
});
