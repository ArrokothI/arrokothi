/**
 * K2.2a (design A-01 §1.4): the fault sweep's K2.2a attempt scenarios. Each is clean and reaches exactly
 * its recorded decision classes, and the oracle compares the two observation parts K2.2a adds: the
 * recorded validation refusals (in the Effects view) and the operation-contract port's calls (in the
 * Effects calls). Kept apart from `fault-oracle.test.ts`, whose registrations keep their places.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { checkContext, classify, sourceModel, type Attempt, type Context, type State } from "./sweep/fault-oracle.ts";

const TESTS = dirname(fileURLToPath(import.meta.url));
const MODEL = sourceModel(resolve(TESTS, "../src/coordinator.ts"));

/** The decision classes each K2.2a scenario reaches on clean code (the sweep's own record). */
const K22A_CLASSES: Record<string, readonly string[]> = {
  "K2.2a attempt: refused, the input fails its contract": [
    "completed",
    "contract check 1 faulted before its call: contract_unavailable, nothing recorded",
    "contract check 1's answer could not be read: contract_unavailable, nothing recorded",
    "the key could not be read: unknown_effect, nothing recorded",
    "threw after contract check 1, before the admission",
    "threw before the admission: the no-call state",
  ],
  "K2.2a attempt: refused, an unknown operation": [
    "completed",
    "contract check 1 faulted before its call: contract_unavailable, nothing recorded",
    "contract check 1's answer could not be read: contract_unavailable, nothing recorded",
    "the key could not be read: unknown_effect, nothing recorded",
    "threw after contract check 1, before the admission",
    "threw before the admission: the no-call state",
  ],
  "K2.2a attempt: an unusable contract answer": [
    "a contained fault: the uninjected decision",
    "completed",
    "contract check 1 faulted before its call: contract_unavailable, nothing recorded",
    "the key could not be read: unknown_effect, nothing recorded",
    "threw before the admission: the no-call state",
  ],
  "K2.2a attempt: answered from the recorded refusal": ["completed", "the key could not be read: unknown_effect, nothing recorded", "threw before the admission: the no-call state"],
};

interface Report {
  readonly violations: number;
  readonly results: { name: string; violations: string[] }[];
  readonly examples?: Record<string, { context: Context; byClass: Record<string, Attempt> }>;
}

const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", resolve(TESTS, "sweep/fault-child.ts"), "--scenarios", "K2.2a attempt", "--examples"], {
  cwd: resolve(TESTS, "../../.."),
  encoding: "utf8",
  timeout: 300_000,
  maxBuffer: 256 * 1024 * 1024,
});
const report = JSON.parse(run.stdout) as Report;
const examples = report.examples ?? {};

const withEffects = (attempt: Attempt, change: (effects: NonNullable<State["effects"]>) => NonNullable<State["effects"]>): Attempt => {
  const effects = attempt.observation.state.effects;
  assert.ok(effects !== null, "an Effect-mode example");
  return { ...attempt, observation: { ...attempt.observation, state: { ...attempt.observation.state, effects: change(effects) } } };
};

test("K2.2a: the attempt scenarios' sweep is clean and each reaches exactly its recorded classes", () => {
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(report.results.flatMap((result) => result.violations), []);
  assert.deepEqual(Object.keys(examples).sort(), Object.keys(K22A_CLASSES).sort());
  for (const [name, { context, byClass }] of Object.entries(examples)) {
    assert.deepEqual(checkContext(context, MODEL), [], `${name}: reference`);
    assert.deepEqual(Object.keys(byClass).sort(), [...(K22A_CLASSES[name] ?? [])].sort(), name);
    for (const [kind, attempt] of Object.entries(byClass)) {
      const verdict = classify(context, MODEL, attempt);
      assert.ok(verdict.ok && verdict.kind === kind, `${name}: ${kind}`);
    }
  }
});

describe("K2.2a: the refusals and the port's calls are compared", () => {
  const parts: [string, (attempt: Attempt) => Attempt][] = [
    ["a refusal added to the Effects view", (attempt) => withEffects(attempt, (effects) => ({ ...effects, view: { ...effects.view, refusals: [...(effects.view.refusals ?? []), "altered"] } }))],
    ["a refusal removed from the Effects view", (attempt) => withEffects(attempt, (effects) => ({ ...effects, view: { ...effects.view, refusals: (effects.view.refusals ?? []).length === 0 ? ["altered"] : [] } }))],
    ["port calls no decision makes", (attempt) => withEffects(attempt, (effects) => ({ ...effects, calls: { ...effects.calls, checked: (effects.calls.checked ?? 0) + 1000 } }))],
  ];
  for (const [name, kinds] of Object.entries(K22A_CLASSES)) {
    for (const kind of kinds) {
      for (const [part, alter] of parts) {
        test(`${name} / ${kind} / ${part}`, () => {
          const entry = examples[name];
          const attempt = entry?.byClass[kind];
          assert.ok(entry !== undefined && attempt !== undefined, `${name} reached "${kind}"`);
          const verdict = classify(entry.context, MODEL, alter(attempt));
          assert.equal(verdict.ok, false, `${part}: the oracle accepted it as "${verdict.ok ? verdict.kind : ""}"`);
        });
      }
    }
  }
  test("a refusal scenario whose uninjected call answers otherwise is a violation", () => {
    const entry = examples["K2.2a attempt: refused, the input fails its contract"];
    assert.ok(entry !== undefined);
    assert.deepEqual(checkContext(entry.context, MODEL), []);
    assert.notDeepEqual(checkContext({ ...entry.context, attemptAnswer: "attempted" }, MODEL), []);
    assert.notDeepEqual(checkContext({ ...entry.context, attemptAnswer: "contract_unavailable" }, MODEL), []);
  });
});
