/**
 * Shared helpers of K2.2a's runners: the committed expectation set, canonical bytes of test values, and
 * the observation strings the runners record for the executed-set guard (`cases.ts`).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { toCanonicalBytes } from "@arrokothi/sdk";
import type { OperationCatalog } from "@arrokothi/operation-contract";
import { json, placeInstance, type Executed, type Location } from "./cases.ts";

export const TESTS = dirname(fileURLToPath(import.meta.url));

/** The committed expectation set (`expected-cases.json`). */
export function committed(): { readonly rows: Record<string, string>; readonly dispositions: Record<string, string> } {
  return JSON.parse(readFileSync(resolve(TESTS, "expected-cases.json"), "utf8")) as { rows: Record<string, string>; dispositions: Record<string, string> };
}

/** Canonical bytes of a test value; fails loudly for a value the SDK capture refuses. */
export function bytesOf(value: unknown): Uint8Array {
  const captured = toCanonicalBytes(value);
  if (!captured.ok) assert.fail(`not a boundary value: ${captured.issues[0]?.code}`);
  return captured.value;
}

export const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
export const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
export const sameBytes = (left: Uint8Array, right: Uint8Array): boolean => left.length === right.length && left.every((byte, index) => byte === right[index]);

/** The canonical text of an instance placed at a location, as the Kernel would hand the port. */
export const instanceText = (location: Location, value: string): string => textOf(bytesOf(placeInstance(location, json(value))));

/** What one declaration observes: accepted, or refused with its issue and the catalog left without an entry. */
export function declarationObservation(catalog: OperationCatalog, operation: string, revision: string, schema: Uint8Array): string {
  const declared = catalog.declare(operation, revision, schema);
  if (declared.ok) return "1c accepted";
  assert.equal(declared.issues.length, 1, "one issue per refusal");
  const untouched = catalog.inspect(operation, revision) === null && catalog.check({ operation, operationRevision: revision, input: "{}" }).verdict === "unknown_operation";
  return `1a ${declared.issues[0]}${untouched ? "" : " (the catalog changed)"}`;
}

/** What one instance check observes. */
export function instanceObservation(catalog: OperationCatalog, operation: string, revision: string, input: string): string {
  const answer = catalog.check({ operation, operationRevision: revision, input });
  if (answer.verdict === "valid") return "valid";
  if (answer.verdict === "invalid_input") return `invalid ${answer.issues.join(" | ")}`;
  return answer.verdict;
}

/** A recorder of executed rows. */
export function recorder(): { readonly executed: Executed[]; record(id: string, observation: string): void } {
  const executed: Executed[] = [];
  return { executed, record: (id, observation) => executed.push({ id, observation }) };
}

/** A global `fetch` spy: the function it installed, its call count, and a way to put back the one it replaced. */
export interface FetchSpy {
  readonly installed: typeof fetch;
  readonly calls: () => number;
  restore(): void;
}

/**
 * Installs a global `fetch` that counts and throws, so any network reach fails the run. It is installed in
 * each runner's own process: the Node test runner runs every test file in a separate child (K22A-R01-03).
 */
export function fetchSpy(): FetchSpy {
  let calls = 0;
  const replaced = globalThis.fetch;
  const installed = (() => {
    calls += 1;
    throw new Error("K2.2a resolves no reference: fetch must not be called");
  }) as typeof fetch;
  globalThis.fetch = installed;
  return {
    installed,
    calls: () => calls,
    restore: () => {
      globalThis.fetch = replaced;
    },
  };
}

/**
 * A runner's no-fetch assertion: its spy is still the global `fetch`, and it counted no call. The count is
 * asserted on its own, so a producer that catches the spy's throw cannot hide an attempt.
 */
export function assertNoFetch(spy: FetchSpy, scope: string): void {
  assert.equal(globalThis.fetch, spy.installed, `${scope}: the fetch spy is still installed`);
  assert.equal(spy.calls(), 0, `${scope}: no reference is resolved, so the fetch spy saw no call`);
}
