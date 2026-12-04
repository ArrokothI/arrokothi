/**
 * K2.2a, the Kernel scope of the case manifest (design A-03 §5 as amended by addendum 01): boundary 2
 * (family O), boundary 3 (R-REF, R-INPUT, R-DIAG, R-Q6), boundary 4 (U), the binding family B, the
 * positive controls P and MCP item 8 (M8). Each row runs through `attemptEffect` on a coordinator from
 * the internal test factory with a real catalog behind the operation-contract port, counting the port,
 * test-admission and adapter calls. The last test is the executed-set guard for this scope.
 *
 * Each B row is its own test, so the check-2 ablation (`contract-ablation.test.ts`) can run B-9 alone.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  B_ROWS,
  caseId,
  chain,
  chainInstance,
  guardViolations,
  json,
  M8_ROWS,
  O_ROWS,
  placeInstance,
  placeSchema,
  R_DIAG_ROWS,
  R_Q6_ROWS,
  R_REF_ROWS,
  S_TEMPLATES,
  U_ROWS,
  type Location,
} from "../../operation-contract/tests/cases.ts";
import { committed, recorder } from "../../operation-contract/tests/support.ts";
import { accepted, caller, refused } from "./harness.ts";
import { author, bytes, dispatchNext, effect, effectKernel, effectsOf, openExchange, submit, type EffectKernel, type KernelOptions, type Open } from "./effects-kit.ts";
import { attempt, attemptRowOf, B_RUNS, calls, catalogOf, OBJECT_SCHEMA, propose, refusalOf, text, utf8 } from "./contract-kit.ts";
import type { OperationCatalog } from "@arrokothi/operation-contract";

const { executed, record } = recorder();

/**
 * Boundary 3's observation of one refused Effect: the answer, the one refusal row, zero hook and adapter
 * calls beyond `hooks`, a second call answered from the record with no port call, and the Effect no
 * longer pending. Anything else is appended to the observation.
 */
function refusalObservation(env: EffectKernel, open: Open, effectId: string, hooks = 0): string {
  const before = calls(env);
  const answer = attempt(env, open, effectId);
  const after = calls(env);
  const row = refusalOf(env, open, effectId);
  const problems: string[] = [];
  if (answer.attempted || answer.reason !== "refused") problems.push(`answer ${JSON.stringify(answer)}`);
  if (row === undefined) return `no refusal row ${JSON.stringify(answer)}`;
  if (after.invoked !== before.invoked) problems.push("adapter called");
  if (attemptRowOf(env, open, effectId) !== undefined) problems.push("attempt row");
  const again = attempt(env, open, effectId);
  if (again.attempted || again.reason !== "refused" || calls(env).checked !== after.checked) problems.push("second call not answered from the record");
  if (env.effects.pendingEffects().some((key) => key.effectId === effectId)) problems.push("still pending");
  if (effectsOf(env, open.executionId).refusals.filter((candidate) => candidate.effectId === effectId).length !== 1) problems.push("not exactly one row");
  const hooksMade = after.decided - before.decided;
  return `3 refused ${row.verdict}${row.issues.length > 0 ? ` ${row.issues.join(" | ")}` : ""}${hooks >= 0 && hooksMade !== hooks ? ` hooks=${hooksMade}` : ""}${problems.length > 0 ? ` (${problems.join("; ")})` : ""}`;
}

// -- P and R-INPUT: every S instance at the row's first location ---------------------------------------

test("P and R-INPUT: each valid S instance is attempted once with the exact request; each invalid one is refused and recorded", () => {
  for (const template of S_TEMPLATES) {
    const location = template.locations[0] as Location;
    const catalog = catalogOf(["s.case", "1", placeSchema(location, json(template.schema))]);
    const contract = (catalog.inspect("s.case", "1") as { contract: string }).contract;
    const env = effectKernel({ catalog });
    const open = openExchange(env);
    const instances = template.instances ?? [];
    const proposals = instances.map((instance) => effect(instance.name, { operation: "s.case", operationRevision: "1", input: bytes(placeInstance(location, json(instance.value))) }));
    const ids = propose(env, open, proposals);
    instances.forEach((instance, index) => {
      const effectId = ids[index] as string;
      const value = placeInstance(location, json(instance.value));
      if (instance.fails === undefined) {
        const before = calls(env);
        const answer = attempt(env, open, effectId);
        const after = calls(env);
        const sent = env.spies.invoked.at(-1);
        const exact =
          answer.attempted &&
          after.invoked === before.invoked + 1 &&
          after.decided === before.decided + 1 &&
          after.checked === before.checked + 2 &&
          env.spies.checked.at(-1)?.input === text(value) &&
          sent?.operation === "s.case" &&
          sent.operationRevision === "1" &&
          text(sent.input) === text(value) &&
          attemptRowOf(env, open, effectId)?.contract === contract;
        record(caseId("P", template.name, location, "custom", "absent", instance.name), exact ? "P attempted" : `P ${JSON.stringify(answer)}`);
      } else {
        record(caseId("R-INPUT", template.name, location, "custom", "absent", instance.name), refusalObservation(env, open, effectId));
        assert.equal(refusalOf(env, open, effectId)?.contract, contract);
      }
    });
    // L-48: an Execution with a refused intent still cannot complete.
    if (instances.some((instance) => instance.fails !== undefined)) {
      const next = dispatchNext(env, open.executionId);
      assert.equal(refused(submit(env, next, { next: { step: "complete", result: { done: true } } })).classification, "malformed_envelope");
    }
  }
});

// -- R-REF ------------------------------------------------------------------------------------------------

test("R-REF: an unknown operation, an unknown revision, and a revision retired before or inside the hook", () => {
  const object = { type: "object" };
  for (const name of Object.keys(R_REF_ROWS)) {
    const catalog = catalogOf(["r.op", "1", object]);
    const options: KernelOptions =
      name === "retired-in-hook"
        ? {
            catalog,
            decide: () => {
              catalog.retire("r.op", "1");
              return "admit";
            },
          }
        : { catalog };
    const env = effectKernel(options);
    const open = openExchange(env);
    const overrides = name === "unknown-operation" ? { operation: "r.unknown", operationRevision: "1" } : name === "unknown-revision" ? { operation: "r.op", operationRevision: "9" } : { operation: "r.op", operationRevision: "1" };
    const [effectId] = propose(env, open, [effect("p0", { ...overrides, input: bytes({}) })]);
    if (name === "retired-before") catalog.retire("r.op", "1");
    const answer = attempt(env, open, effectId as string);
    const row = refusalOf(env, open, effectId as string);
    const checked = env.spies.checked.length;
    const again = attempt(env, open, effectId as string);
    const permanent = !again.attempted && again.reason === "refused" && env.spies.checked.length === checked;
    record(
      caseId("R-REF", name, "none", "custom", "fixed"),
      !answer.attempted && answer.reason === "refused" && row !== undefined && permanent
        ? `3 refused ${row.verdict} hooks=${env.spies.decided.length} adapter=${env.spies.invoked.length}`
        : `3 differs ${JSON.stringify(answer)}`,
    );
  }
});

// -- R-DIAG ------------------------------------------------------------------------------------------------

test("R-DIAG: one bounded issue, however long or deep the failing location", () => {
  const S02 = { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false };
  const extras = (names: readonly string[]) => Object.fromEntries([["a", "x"], ...names.map((name) => [name, 1])]);
  const rows: Readonly<Record<string, readonly [unknown, unknown]>> = {
    "S15-leaf": [json(chain(15)), json(chainInstance(15, "1"))],
    "name-255": [S02, extras(["n".repeat(255)])],
    "name-256": [S02, extras(["n".repeat(256)])],
    "emoji-300": [S02, extras(["😀".repeat(300)])],
    "tilde-300": [S02, extras([`x${"~".repeat(300)}`])],
    "slash-tilde": [S02, extras(["a/b~c"])],
    "4095-extras": [S02, extras(Array.from({ length: 4095 }, (_, index) => `x${String(index).padStart(4, "0")}`))],
    "12-levels": [json(chain(12)), json(chainInstance(12, "1"))],
  };
  assert.deepEqual(Object.keys(rows).sort(), Object.keys(R_DIAG_ROWS).sort());
  for (const [name, [schema, instance]] of Object.entries(rows)) {
    const env = effectKernel({ catalog: catalogOf(["d.op", "1", schema]) });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0", { operation: "d.op", operationRevision: "1", input: bytes(instance) })]);
    const observation = refusalObservation(env, open, effectId as string);
    const issue = refusalOf(env, open, effectId as string)?.issues[0] ?? "";
    assert.ok([...issue].length <= 300, "an issue is at most 300 scalar values");
    record(caseId("R-DIAG", name, "none", "custom", "fixed"), observation);
  }
});

// -- R-Q6 ---------------------------------------------------------------------------------------------------

/** A revision the kit's proposals (`{ reportRef: <string> }`) fail: `type exact /reportRef`. */
const STRICT = { type: "object", properties: { reportRef: { type: "integer" } } };

const R_Q6_RUNS: Readonly<Record<string, () => boolean>> = {
  "cancel-in-check-1": () => {
    let openRef: Open | null = null;
    const env = effectKernel({
      check: (request, _spies, real) => {
        if (openRef !== null) accepted(env.kernel.cancelExecution(author, openRef.executionId));
        return real(request);
      },
    });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    openRef = open;
    const answer = attempt(env, open, effectId as string);
    const view = effectsOf(env, open.executionId);
    // Design A-01 §1.3: nothing is re-checked between the foreign calls; the commit's re-check
    // (K1.2-DEC-19) finds the Execution ended, so nothing is recorded and nothing is sent.
    return !answer.attempted && answer.reason === "execution_ended" && view.refusals.length === 0 && view.attempts.length === 0 && env.spies.invoked.length === 0;
  },
  "cancel-in-hook": () => {
    let openRef: Open | null = null;
    const env = effectKernel({
      decide: () => {
        if (openRef !== null) accepted(env.kernel.cancelExecution(author, openRef.executionId));
        return "admit";
      },
    });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    openRef = open;
    const answer = attempt(env, open, effectId as string);
    const view = effectsOf(env, open.executionId);
    return !answer.attempted && answer.reason === "execution_ended" && view.refusals.length === 0 && view.attempts.length === 0 && env.spies.invoked.length === 0;
  },
  "second-call": () => {
    const env = effectKernel({ catalog: catalogOf(["publish_report", "2", STRICT]) });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    const first = attempt(env, open, effectId as string);
    const checked = env.spies.checked.length;
    const second = attempt(env, open, effectId as string);
    return !first.attempted && !second.attempted && second.reason === "refused" && env.spies.checked.length === checked && effectsOf(env, open.executionId).refusals.length === 1;
  },
  "permissive-r2": () => {
    const catalog = catalogOf(["publish_report", "2", STRICT]);
    const env = effectKernel({ catalog });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    attempt(env, open, effectId as string);
    assert.ok(catalog.declare("publish_report", "3", utf8('{"type":"object"}')).ok);
    const again = attempt(env, open, effectId as string);
    return !again.attempted && again.reason === "refused" && env.spies.invoked.length === 0 && effectsOf(env, open.executionId).refusals.length === 1;
  },
  "unscoped-caller": () => {
    const env = effectKernel({ catalog: catalogOf(["publish_report", "2", STRICT]) });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    attempt(env, open, effectId as string);
    const hidden = refused(env.effects.inspectEffects(caller("elsewhere", "tenant-b"), open.executionId));
    return hidden.classification === "unknown_destination" && effectsOf(env, open.executionId).refusals.length === 1;
  },
  "port-reentry": () => {
    const inner: unknown[] = [];
    let target: { executionId: string; effectId: string } | null = null;
    const env = effectKernel({
      check: (request, _spies, real) => {
        if (target !== null && inner.length === 0) inner.push(env.effects.attemptEffect(target));
        return real(request);
      },
    });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    target = { executionId: open.executionId, effectId: effectId as string };
    const outer = attempt(env, open, effectId as string);
    return outer.attempted && JSON.stringify(inner) === JSON.stringify([{ attempted: false, reason: "admission_in_progress" }]) && env.spies.invoked.length === 1;
  },
};

test("R-Q6: the refusal record's order and permanence", () => {
  assert.deepEqual(Object.keys(R_Q6_RUNS).sort(), [...R_Q6_ROWS].sort());
  for (const name of R_Q6_ROWS) record(caseId("R-Q6", name, "none", "custom", "fixed"), (R_Q6_RUNS[name] as () => boolean)() ? "3 as-designed" : "3 differs");
});

// -- U: an unusable port answer ------------------------------------------------------------------------------

test("U: every unusable answer is contract_unavailable, records nothing and calls no adapter; a healthy port then admits once", () => {
  const accessor = () => {
    const answer = {};
    Object.defineProperty(answer, "verdict", { get: () => "valid", enumerable: true });
    Object.defineProperty(answer, "contract", { value: "c", enumerable: true });
    return answer;
  };
  const first: Readonly<Record<string, () => unknown>> = {
    "check-1-throws": () => {
      throw new Error("port failed");
    },
    "answer-null": () => null,
    "answer-proxy": () => new Proxy({ verdict: "valid", contract: "c" }, {}),
    "unknown-verdict": () => ({ verdict: "maybe", contract: "c" }),
    "valid-without-contract": () => ({ verdict: "valid" }),
    "contract-not-text": () => ({ verdict: "valid", contract: 5 }),
    "contract-lone-surrogate": () => ({ verdict: "valid", contract: "\ud800" }),
    "nine-issues": () => ({ verdict: "invalid_input", contract: "c", issues: Array.from({ length: 9 }, () => "type exact ") }),
    "issue-513-scalars": () => ({ verdict: "invalid_input", contract: "c", issues: ["x".repeat(513)] }),
    "issues-not-array": () => ({ verdict: "invalid_input", contract: "c", issues: "type exact " }),
    "verdict-accessor": accessor,
  };
  const second: Readonly<Record<string, () => unknown>> = {
    "check-2-throws": () => {
      throw new Error("port failed at check 2");
    },
    "check-2-other-contract": () => ({ verdict: "valid", contract: "sha256-other" }),
  };
  assert.deepEqual([...Object.keys(first), ...Object.keys(second)].sort(), [...U_ROWS].sort());
  for (const name of U_ROWS) {
    let healthy = false;
    let call = 0;
    const env = effectKernel({
      check: (request, _spies, real) => {
        call += 1;
        if (healthy) return real(request);
        const broken = first[name] ?? (call === 2 ? second[name] : undefined);
        return broken === undefined ? real(request) : broken();
      },
    });
    const open = openExchange(env);
    const [effectId] = propose(env, open, [effect("p0")]);
    const answer = attempt(env, open, effectId as string);
    const view = effectsOf(env, open.executionId);
    const hooks = env.spies.decided.length;
    const unavailable = !answer.attempted && answer.reason === "contract_unavailable" && view.refusals.length === 0 && view.attempts.length === 0 && env.spies.invoked.length === 0;
    const expectedHooks = Object.hasOwn(second, name) ? 1 : 0;
    healthy = true;
    const later = attempt(env, open, effectId as string);
    const admitted = later.attempted && env.spies.invoked.length === 1;
    record(caseId("U", name, "none", "custom", "fixed"), unavailable && hooks === expectedHooks && admitted ? "4 contract_unavailable recorded=0 adapter=0" : `4 differs ${JSON.stringify({ answer, hooks, later })}`);
  }
});

// -- O: input outside the canonical-bytes core ------------------------------------------------------------------

test("O: an Effect input outside the core refuses the whole Outcome, beside a valid sibling", () => {
  const inputs: Readonly<Record<string, unknown>> = {
    "live-object": { reportRef: "live" },
    "non-canonical": utf8('{ "reportRef":"x"}'),
    "invalid-utf8": new Uint8Array([0x7b, 0xff, 0x7d]),
    "depth-33": utf8(`${"[".repeat(33)}${"]".repeat(33)}`),
    "65537-scalars": utf8(`"${"x".repeat(65_537)}"`),
    "over-1-mib": utf8(`"${"x".repeat(1_048_576)}"`),
    missing: undefined,
  };
  assert.deepEqual(Object.keys(inputs).sort(), [...O_ROWS].sort());
  for (const name of O_ROWS) {
    const env = effectKernel();
    const open = openExchange(env);
    const bad = effect("p1");
    if (name === "missing") delete bad["input"];
    else bad["input"] = inputs[name];
    const answer = submit(env, open, { effects: [effect("p0"), bad] });
    const view = effectsOf(env, open.executionId);
    const clean = !answer.ok && view.intents.length === 0 && env.effects.pendingEffects().length === 0;
    const { checked, decided, invoked } = calls(env);
    record(caseId("O", name, "none", "custom", "fixed"), clean ? `2 outcome-refused checks=${checked} hooks=${decided} adapter=${invoked}` : "2 accepted");
  }
});

// -- B: exact binding from intent to attempt (rows in contract-kit.ts) ------------------------------------------

for (const name of B_ROWS) {
  test(`${name}: the attempt is bound to the accepted intent`, async () => {
    const outcome = await (B_RUNS[name] as () => boolean | Promise<boolean>)();
    record(caseId("B", name, "none", name === "B-11" ? "mcp" : "custom", "fixed"), outcome ? "3 bound" : "3 unbound");
    assert.ok(outcome, `${name} holds`);
  });
}

// -- M8: MCP item 8, remote errors and validation refusals stay distinct -----------------------------------------

test("M8: a validation refusal sends nothing; −32602, isError and a timeout each leave one attempt row", () => {
  for (const name of M8_ROWS) {
    const toolCalls: string[] = [];
    // A fake MCP client in the adapter: what the remote answered decides the report.
    const env = effectKernel({
      catalog: catalogOf(["publish_report", "2", OBJECT_SCHEMA]),
      invoke: (request, report) => {
        toolCalls.push(request.operation);
        if (name === "json-rpc-invalid-params") report.failed("JSON-RPC -32602 invalid params");
        else if (name === "tool-error") report.handedOff();
        // timeout: no report, so the row stays pending.
      },
    });
    const open = openExchange(env);
    const input = name === "validation-refusal" ? bytes({ reportRef: 7 }) : bytes({ reportRef: "p0" });
    const [effectId] = propose(env, open, [effect("p0", { input })]);
    const answer = attempt(env, open, effectId as string);
    const view = effectsOf(env, open.executionId);
    const row = attemptRowOf(env, open, effectId as string);
    const retry = attempt(env, open, effectId as string);
    let ok: boolean;
    if (name === "validation-refusal") ok = !answer.attempted && answer.reason === "refused" && toolCalls.length === 0 && view.attempts.length === 0 && view.refusals.length === 1;
    else {
      const handoff = { "json-rpc-invalid-params": "failed", "tool-error": "handed_off", timeout: "pending" }[name];
      ok = answer.attempted && toolCalls.length === 1 && row?.handoff === handoff && row?.evidence === "none" && view.refusals.length === 0 && !retry.attempted && retry.reason === "already_attempted";
    }
    record(caseId("M8", name, "none", "mcp", "fixed"), ok ? "3 as-designed" : "3 differs");
  }
});

// -- The surface: the public entry still refuses Effects, with zero port calls -------------------------------------

test("the operation-contract port is internal: the package entry exports nothing of it", async () => {
  const entry = await import("@arrokothi/kernel");
  for (const name of ["readContractAnswer", "operationRequestOf", "OperationContractPort", "createOperationCatalog"]) assert.equal(name in entry, false, name);
  const internal = "@arrokothi/kernel/src/operation-port.ts";
  await assert.rejects(import(internal), (error: { code?: string }) => error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED");
});

test("the Kernel scope executed exactly its committed rows, each once, with the committed observation", () => {
  assert.ok(executed.length > 200, `the runner is non-vacuous (${executed.length} records)`);
  assert.deepEqual(guardViolations(committed().rows, "kernel", executed), []);
});

