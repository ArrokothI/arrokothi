/**
 * K2.2a, the case manifest's guard (design A-03 §5, addendum 01 §5 items 4 and 6).
 *
 * - The generator still produces exactly the committed expectation set and dispositions.
 * - IDs are unique, carry the dialect, and the S rows run in exactly the four dialect variants.
 * - The three runner scopes partition the set and each is non-vacuous.
 * - The guard itself fails on a run with one dialect execution removed and on an ID executed twice; its
 *   domain is the committed set, never what a runner happened to execute.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { DIALECT_VARIANTS, expectedRows, guardViolations, scopeOf, type Executed, type Scope } from "./cases.ts";
import { committed } from "./support.ts";

test("the generator produces exactly the committed expectation set and dispositions", () => {
  const generated = expectedRows();
  const stored = committed();
  assert.deepEqual(generated.rows, stored.rows);
  assert.deepEqual(generated.dispositions, stored.dispositions);
});

test("every ID names family, template, location, producer and dialect, and S rows span the four dialects", () => {
  const ids = Object.keys(committed().rows);
  assert.equal(new Set(ids).size, ids.length);
  const S = new Map<string, Set<string>>();
  for (const id of ids) {
    const [family, template, location, producer, dialect] = id.split(".");
    assert.ok(family && template && location && producer && dialect, id);
    assert.ok(["L-root", "L-prop", "L-items", "L-nested", "none"].includes(location), id);
    assert.ok(["custom", "stock", "mcp"].includes(producer), id);
    if (family === "S") {
      assert.ok((DIALECT_VARIANTS as readonly string[]).includes(dialect), id);
      if (producer !== "stock" && id.split(".").length === 5) {
        const key = `${template}.${location}.${producer}`;
        S.set(key, (S.get(key) ?? new Set()).add(dialect));
      }
    } else if (!["R-INPUT", "P"].includes(family)) {
      assert.equal(dialect, "fixed", id);
    }
  }
  assert.ok(S.size > 0);
  for (const [key, dialects] of S) assert.deepEqual([...dialects].sort(), [...DIALECT_VARIANTS].sort(), key);
});

test("the three scopes partition the committed set, and each is non-vacuous", () => {
  const counts: Record<Scope, number> = { contract: 0, mcp: 0, kernel: 0 };
  for (const id of Object.keys(committed().rows)) counts[scopeOf(id)] += 1;
  for (const [scope, count] of Object.entries(counts)) assert.ok(count > 0, scope);
  assert.equal(counts.contract + counts.mcp + counts.kernel, Object.keys(committed().rows).length);
});

/** A complete, correct execution of one scope, built from the committed set. */
const complete = (scope: Scope): Executed[] =>
  Object.entries(committed().rows)
    .filter(([id]) => scopeOf(id) === scope)
    .map(([id, observation]) => ({ id, observation }));

test("the guard accepts a complete execution of each scope", () => {
  for (const scope of ["contract", "mcp", "kernel"] as const) assert.deepEqual(guardViolations(committed().rows, scope, complete(scope)), []);
});

test("negative control: a run with one dialect execution missing fails the guard", () => {
  const run = complete("contract");
  const dropped = run.findIndex((record) => record.id === "S.S05.L-prop.custom.07-https");
  assert.ok(dropped >= 0);
  const violations = guardViolations(committed().rows, "contract", run.filter((_, index) => index !== dropped));
  assert.deepEqual(violations, ["S.S05.L-prop.custom.07-https: in the manifest but not executed"]);
});

test("negative control: an ID executed twice fails the guard", () => {
  const run = complete("mcp");
  const twice = run.find((record) => record.id.startsWith("S.S05.L-prop.mcp.2020-12"));
  assert.ok(twice !== undefined);
  assert.deepEqual(guardViolations(committed().rows, "mcp", [...run, twice]), [`${twice.id}: executed twice`]);
});

test("negative controls: a wrong observation, an unknown ID and another scope's ID fail the guard", () => {
  const run = complete("kernel");
  const [first, ...rest] = run;
  assert.ok(first !== undefined);
  assert.equal(guardViolations(committed().rows, "kernel", [{ ...first, observation: "altered" }, ...rest]).length, 1);
  assert.equal(guardViolations(committed().rows, "kernel", [...run, { id: "S.S99.L-root.custom.absent", observation: "1c accepted" }]).length, 1);
  const foreign = complete("contract")[0] as Executed;
  assert.equal(guardViolations(committed().rows, "kernel", [...run, foreign]).length, 1);
});
