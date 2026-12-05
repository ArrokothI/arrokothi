/**
 * K2.1, owner choice 01 decision 4 (design 02 § 4): the public entry and the SDK are unchanged, and
 * ordinary construction cannot reach Effect mode. Each check compares with a value pinned from base B
 * (`4c66af477f4380cd33101ecdc1fbc441ef04728c`):
 *
 * 1. the runtime export names of `@arrokothi/kernel`;
 * 2. the coordinator's prototype and static property names and its constructor's `length`;
 * 3. the exported declaration surface (`surface-declarations.ts`), against `surface-b.json`, which the
 *    same script generated from B's `packages/kernel/src` (a reviewer regenerates it the same way);
 * 4. construction paths: the public constructor reads only its four options, and with working Effect
 *    members added (K2.2a: an operation-contract port among them) it still refuses an Effect Outcome
 *    with the K1 message, making zero adapter or port calls;
 * 5. the import graph: only tests import the factory, only the factory uses the installer, and neither
 *    the package entry nor the SDK reaches either.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as entry from "@arrokothi/kernel";
import { ExecutionCoordinator } from "@arrokothi/kernel";
import { declareTestAdmission } from "../src/test-admission.ts";
import { declarationSurface } from "./surface-declarations.ts";
import { accepted, recordingDriver, refused, submissionFor } from "./harness.ts";
import { author, bytes, effect } from "./effects-kit.ts";

const TESTS = dirname(fileURLToPath(import.meta.url));
const SOURCE = resolve(TESTS, "../src");
const REPOSITORY = resolve(TESTS, "../../..");

test("check 1: the package entry's runtime export names are B's", () => {
  assert.deepEqual(Object.keys(entry).sort(), [
    "BOUNDARY_LIMITS",
    "ExecutionCoordinator",
    "TERMINAL_STATES",
    "UNKNOWN_DESTINATION_REASON",
    "UnsupportedKernelSurfaceError",
    "creationRequestIdKey",
    "err",
    "inputIdKey",
    "isTerminal",
    "mayReachScope",
    "mintReceipt",
    "ok",
    "refuseUnsupportedSurface",
    "validateCanonicalBytes",
  ]);
});

test("check 1: the package exports map reaches no internal module", async () => {
  for (const path of ["@arrokothi/kernel/src/test-admission.ts", "@arrokothi/kernel/src/effect-dispatch.ts", "@arrokothi/kernel/src/coordinator.ts"]) {
    await assert.rejects(import(path), (error: { code?: string }) => error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED", path);
  }
});

test("check 2: the coordinator's prototype, statics and constructor arity are B's", () => {
  assert.deepEqual(Object.getOwnPropertyNames(ExecutionCoordinator.prototype).sort(), [
    "cancelExecution",
    "constructor",
    "createExecution",
    "dispatch",
    "fireTimer",
    "inspect",
    "pendingTimers",
    "recoverExecution",
    "redeliver",
    "reportProtocolFailure",
    "requestTakeover",
    "submitInput",
    "submitOutcome",
    "visibleExecutions",
  ]);
  assert.deepEqual(Object.getOwnPropertyNames(ExecutionCoordinator).sort(), ["length", "name", "prototype"]);
  assert.equal(ExecutionCoordinator.length, 1);
});

test("check 3: the exported declaration surface equals B's", () => {
  const pinned = JSON.parse(readFileSync(resolve(TESTS, "surface-b.json"), "utf8")) as Record<string, string>;
  assert.deepEqual(declarationSurface(SOURCE), pinned);
});

test("check 4: ordinary construction reads only its four options and stays in K1 mode", () => {
  const driver = recordingDriver();
  const decided: unknown[] = [];
  const invoked: unknown[] = [];
  const admission = declareTestAdmission("k21.surface-probe", (view) => {
    decided.push(view);
    return "admit";
  });
  const adapter = {
    invoke(request: unknown): undefined {
      invoked.push(request);
      return undefined;
    },
  };
  const read: string[] = [];
  const checked: unknown[] = [];
  const contracts = {
    check(request: unknown): unknown {
      checked.push(request);
      return { verdict: "valid", contract: "sha256-probe" };
    },
  };
  const values: Record<string, unknown> = { driver, clock: { now: () => 0 }, admission, adapter, contracts, effects: true, effectsPerOutcome: 4, effectMode: { admission, adapter, contracts } };
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(options, key, {
      enumerable: true,
      get() {
        read.push(key);
        return value;
      },
    });
  }
  const kernel = new ExecutionCoordinator(options as never);
  assert.deepEqual([...new Set(read)].sort(), ["clock", "driver"], "only declared options are read; mailboxCapacity/emissionsPerOutcome are absent here");

  const created = accepted(
    kernel.createExecution(author, {
      creationKey: "k1-mode",
      scope: "tenant-a",
      definitionRevision: "weekly-report@3",
      runtimeContractRevision: "runtime-contract@1",
      progressCodec: "inline-json@1",
      authorityContext: bytes({ tenant: "a" }),
      initialInput: { kind: "application.request", payload: bytes({ text: "x" }) },
    }),
  );
  const open = accepted(kernel.dispatch(author, created.executionId, { bound: 1 }));
  const refusal = refused(
    kernel.submitOutcome(
      author,
      {
        executionId: created.executionId,
        activationId: open.activationId,
        writerEpoch: open.writerEpoch,
        baseProgressRevision: open.baseProgressRevision,
        progress: bytes({ p: 1 }),
        effects: [effect("p0")],
        next: { step: "continue" },
      },
      submissionFor(driver, open.activationId),
    ),
  );
  assert.equal(refusal.classification, "malformed_envelope");
  assert.match(refusal.reason, /Effect proposals are not supported before K2/);
  assert.deepEqual([decided.length, invoked.length, checked.length], [0, 0, 0]);
  assert.equal(new Set(read).has("admission") || new Set(read).has("adapter") || new Set(read).has("effects") || new Set(read).has("contracts"), false);
});

/** Every TypeScript and JavaScript file under the repository's maintained code, outside node_modules. */
function sources(directory: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    if (name === "node_modules" || name === ".git" || name === "docs") continue;
    const path = join(directory, name);
    if (statSync(path).isDirectory()) found.push(...sources(path));
    else if (/\.(ts|mts|js|mjs)$/.test(name)) found.push(path);
  }
  return found;
}

test("check 5: only tests import the factory, only the factory uses the installer, and neither the entry nor the SDK reaches them", () => {
  const files = ["packages", "tests", "scripts", "examples"].flatMap((top) => sources(resolve(REPOSITORY, top)));
  const importers = files.filter((file) => /from\s+["'][^"']*test-admission(\.ts)?["']/.test(readFileSync(file, "utf8"))).map((file) => relative(REPOSITORY, file));
  assert.ok(importers.length > 0);
  for (const file of importers) assert.ok(file.startsWith("packages/kernel/tests/"), `${file} imports the test factory`);
  const installers = files
    .filter((file) => !relative(REPOSITORY, file).startsWith("packages/kernel/tests/") && readFileSync(file, "utf8").includes("effectModeAccess"))
    .map((file) => relative(REPOSITORY, file))
    .sort();
  assert.deepEqual(installers, ["packages/kernel/src/coordinator.ts", "packages/kernel/src/test-admission.ts"]);
  const index = readFileSync(resolve(SOURCE, "index.ts"), "utf8");
  const statements = index.split("\n").filter((line) => /^\s*(import|export)\b|\bfrom\s+["']/.test(line)).join("\n");
  assert.ok(statements.includes("./coordinator.ts"), "the entry's import/export statements are read");
  assert.doesNotMatch(statements, /test-admission|effect-dispatch|effectModeAccess/);
  for (const file of files.filter((path) => relative(REPOSITORY, path).startsWith("packages/sdk/src/"))) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /test-admission|effect-dispatch|effectModeAccess|kernel\/src\//, relative(REPOSITORY, file));
  }
});
