/**
 * The host-pumped dispatcher on the internal facade (design 01; design 02 §§ 5, 6, 8):
 *
 * - K21-5: dispatch only from committed records; the attempt is recorded before the adapter runs;
 * - K21-6: one failed attempt disturbs nothing else, and is never retried automatically;
 * - the finite admission re-entry guard (D01-CHK-02);
 * - cross-Effect report isolation and the unknown external result, with SPARK-39195 (D01-CHK-03);
 * - owner choice 01, decisions 7 (completion), 8 (terminal fence) and 9 (no receipt).
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { effectIdOf } from "../src/effect-dispatch.ts";
import type { ActionReport } from "../src/test-admission.ts";
import { accepted, refused } from "./harness.ts";
import { author, bytes, dispatchNext, effect, effectKernel, effectsOf, kitContract, openExchange, snapshot, submit, type EffectKernel, type Open } from "./effects-kit.ts";

/** Accepts one Outcome proposing `keys` and returns the Effect IDs, in proposed order. */
function propose(env: EffectKernel, open: Open, keys: readonly string[]): string[] {
  accepted(submit(env, open, { effects: keys.map((key) => effect(key)) }));
  return keys.map((key) => effectIdOf(open.executionId, open.activationId, key));
}

const attempt = (env: EffectKernel, open: Open, effectId: string) => env.effects.attemptEffect({ executionId: open.executionId, effectId });
const rowOf = (env: EffectKernel, open: Open, effectId: string) => effectsOf(env, open.executionId).attempts.find((row) => row.effectId === effectId);

describe("K21-5: dispatch reads committed records and records the attempt first", () => {
  test("the adapter, inspecting at invocation, sees its own pending attempt row", () => {
    const seen: unknown[] = [];
    let open: Open | undefined;
    const env: EffectKernel = effectKernel({
      invoke: (request, report) => {
        seen.push(effectsOf(env, open!.executionId).attempts.map((row) => ({ ...row })));
        assert.equal(request.input !== undefined, true);
        report.handedOff();
      },
    });
    open = openExchange(env);
    const [e1] = propose(env, open, ["p0"]);
    const answer = attempt(env, open, e1!);
    assert.equal(answer.attempted, true);
    assert.ok(answer.attempted);
    // K2.2a: the row carries the contract check 2 answered with.
    assert.deepEqual(seen, [[{ attemptId: answer.attemptId, effectId: e1, ordinal: 1, admittedBy: "k21.test-admission", contract: kitContract(env), handoff: "pending", failure: null, evidence: "none" }]]);
    assert.equal(answer.handoff, "handed_off");
    assert.deepEqual(env.spies.invoked[0], { executionId: open.executionId, effectId: e1, attemptId: answer.attemptId, operation: "publish_report", operationRevision: "2", input: { reportRef: "p0" } });
  });

  test("an Effect ID a refused proposal would have had, and a real Effect ID with another Execution, are unknown", () => {
    const env = effectKernel();
    const open = openExchange(env);
    refused(submit(env, open, { effects: [effect("p0"), effect("p0")] }));
    assert.deepEqual(attempt(env, open, effectIdOf(open.executionId, open.activationId, "p0")), { attempted: false, reason: "unknown_effect" });
    const other = openExchange(env, "report-18");
    const [real] = propose(env, open, ["p1"]);
    assert.deepEqual(env.effects.attemptEffect({ executionId: other.executionId, effectId: real! }), { attempted: false, reason: "unknown_effect" });
    assert.deepEqual(env.effects.attemptEffect({ executionId: 42, effectId: real } as never), { attempted: false, reason: "unknown_effect" });
    assert.equal(env.spies.decided.length + env.spies.invoked.length, 0);
  });
});

describe("K21-6: one failed attempt disturbs nothing else", () => {
  test("E1 hands off, E2's adapter throws: E2 is failed, E1 and both intents untouched, no retry", () => {
    const env = effectKernel({
      invoke: (request, report) => {
        if (request.effectId.includes("p1")) throw new Error("adapter crashed");
        report.handedOff();
      },
    });
    const open = openExchange(env);
    const [e1, e2] = propose(env, open, ["p0", "p1"]);
    attempt(env, open, e1!);
    const e1Row = rowOf(env, open, e1!);
    assert.equal(attempt(env, open, e2!).attempted, true);
    assert.deepEqual(rowOf(env, open, e1!), e1Row);
    assert.equal(rowOf(env, open, e2!)?.handoff, "failed");
    assert.equal(rowOf(env, open, e2!)?.failure, "Action adapter failed");
    assert.equal(effectsOf(env, open.executionId).intents.length, 2);
    assert.deepEqual(attempt(env, open, e2!), { attempted: false, reason: "already_attempted" });
    assert.equal(env.spies.invoked.length, 2);
    assert.deepEqual(env.effects.pendingEffects(), []);
  });

  test("a failure reason is bounded, and the first report wins either way round", () => {
    const orders: [string, (report: ActionReport) => void, string, string | null][] = [
      ["a long failure", (report) => report.failed("x".repeat(2000)), "failed", "x".repeat(1024)],
      ["report then throw", (report) => { report.handedOff(); throw new Error("late throw"); }, "handed_off", null],
      ["throw then a late report", (report) => { setReport(report); throw "boom"; }, "failed", "boom"],
    ];
    let retained: ActionReport | undefined;
    const setReport = (report: ActionReport): void => {
      retained = report;
    };
    for (const [name, behave, handoff, failure] of orders) {
      const env = effectKernel({ invoke: (_request, report) => behave(report) });
      const open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      attempt(env, open, e1!);
      retained?.handedOff();
      retained = undefined;
      assert.equal(rowOf(env, open, e1!)?.handoff, handoff, name);
      assert.equal(rowOf(env, open, e1!)?.failure, failure, name);
    }
  });

  test("SPARK-39195: the adapter commits externally, then reports failure; nothing is inferred or retried", () => {
    let externalCommits = 0;
    const env = effectKernel({
      invoke: (_request, report) => {
        externalCommits += 1;
        report.failed("container lost after commit");
      },
    });
    const open = openExchange(env);
    const [e1] = propose(env, open, ["p0"]);
    attempt(env, open, e1!);
    assert.deepEqual(rowOf(env, open, e1!), {
      attemptId: rowOf(env, open, e1!)!.attemptId,
      effectId: e1,
      ordinal: 1,
      admittedBy: "k21.test-admission",
      contract: kitContract(env),
      handoff: "failed",
      failure: "container lost after commit",
      evidence: "none",
    });
    assert.deepEqual(attempt(env, open, e1!), { attempted: false, reason: "already_attempted" });
    assert.equal(externalCommits, 1);
    assert.equal(env.spies.invoked.length, 1);
    assert.deepEqual(env.effects.pendingEffects(), []);
    const next = dispatchNext(env, open.executionId);
    const completion = refused(submit(env, next, { next: { step: "complete", result: { ok: true } } }));
    assert.match(completion.reason, /completion_obligations_outstanding/);
  });
});

describe("design 02 § 5: the admission re-entry guard is finite", () => {
  for (const times of [1, 100]) {
    test(`same-Effect re-entry ${times} time(s): every inner call is admission_in_progress; one row, one send`, () => {
      const inner: unknown[] = [];
      let open: Open | undefined;
      const env: EffectKernel = effectKernel({
        decide: (view) => {
          for (let index = 0; index < times; index += 1) inner.push(env.effects.attemptEffect({ executionId: open!.executionId, effectId: view.effectId }));
          return "admit";
        },
      });
      open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      assert.equal(attempt(env, open, e1!).attempted, true);
      assert.equal(inner.length, times);
      for (const answer of inner) assert.deepEqual(answer, { attempted: false, reason: "admission_in_progress" });
      assert.equal(env.spies.decided.length, 1);
      assert.equal(env.spies.invoked.length, 1);
      assert.equal(effectsOf(env, open.executionId).attempts.length, 1);
    });
  }

  test("other-Effect re-entry: E2 is attempted inside E1's admission; each has one row and one send", () => {
    let open: Open | undefined;
    let ids: string[] = [];
    const env: EffectKernel = effectKernel({
      decide: (view) => {
        if (view.effectId === ids[0]) assert.equal(env.effects.attemptEffect({ executionId: open!.executionId, effectId: ids[1]! }).attempted, true);
        return "admit";
      },
    });
    open = openExchange(env);
    ids = propose(env, open, ["p0", "p1"]);
    assert.equal(attempt(env, open, ids[0]!).attempted, true);
    assert.deepEqual(effectsOf(env, open.executionId).attempts.map((row) => row.effectId).sort(), [...ids].sort());
    assert.equal(env.spies.invoked.length, 2);
  });

  test("an admission that refuses or throws withholds with no row, and the guard is cleared", () => {
    for (const decide of [() => "deny", () => { throw new Error("policy down"); }, () => ({ admit: true })]) {
      let answers = 0;
      const env = effectKernel({ decide: () => (answers++ === 0 ? decide() : "admit") });
      const open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      assert.deepEqual(attempt(env, open, e1!), { attempted: false, reason: "withheld" });
      assert.deepEqual(effectsOf(env, open.executionId).attempts, []);
      assert.equal(attempt(env, open, e1!).attempted, true, "the admission runs again: the guard was cleared");
    }
  });

  test("an Execution ended during the admission callback gets no row and no send", () => {
    const endings: [string, (env: EffectKernel, open: Open) => void][] = [
      ["cancellation", (env, open) => accepted(env.kernel.cancelExecution(author, open.executionId))],
      ["a failing Outcome", (env, open) => accepted(submit(env, dispatchNext(env, open.executionId), { next: { step: "fail", error: { why: "x" } } }))],
    ];
    for (const [name, end] of endings) {
      let open: Open | undefined;
      const env: EffectKernel = effectKernel({
        decide: () => {
          end(env, open!);
          return "admit";
        },
      });
      open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      assert.deepEqual(attempt(env, open, e1!), { attempted: false, reason: "execution_ended" }, name);
      assert.deepEqual(effectsOf(env, open.executionId).attempts, [], name);
      assert.equal(env.spies.invoked.length, 0, name);
      assert.equal(effectsOf(env, open.executionId).intents.length, 1, `${name}: the intent survives`);
    }
  });

  test("re-entry from inside the adapter answers already_attempted", () => {
    const inner: unknown[] = [];
    let open: Open | undefined;
    const env: EffectKernel = effectKernel({
      invoke: (request, report) => {
        inner.push(env.effects.attemptEffect({ executionId: open!.executionId, effectId: request.effectId }));
        report.handedOff();
      },
    });
    open = openExchange(env);
    const [e1] = propose(env, open, ["p0"]);
    attempt(env, open, e1!);
    assert.deepEqual(inner, [{ attempted: false, reason: "already_attempted" }]);
  });
});

describe("design 02 § 6: a report settles its own row only", () => {
  /** An adapter that retains every capability and reports nothing by itself. */
  const retaining = (): EffectKernel => effectKernel({ invoke: () => undefined });

  for (const order of ["E1 first", "E2 first"] as const) {
    test(`two pending attempts, reported ${order}`, () => {
      const env = retaining();
      const open = openExchange(env);
      const ids = propose(env, open, ["p0", "p1"]);
      attempt(env, open, ids[0]!);
      attempt(env, open, ids[1]!);
      const [r1, r2] = env.spies.reports;
      const steps: [string, () => void][] =
        order === "E1 first"
          ? [[ids[0]!, () => r1!.failed("late")], [ids[1]!, () => r2!.handedOff()]]
          : [[ids[1]!, () => r2!.handedOff()], [ids[0]!, () => r1!.failed("late")]];
      for (const [reported, report] of steps) {
        const before = snapshot(env, open.executionId);
        const otherId = reported === ids[0] ? ids[1]! : ids[0]!;
        report();
        report();
        const after = snapshot(env, open.executionId);
        assert.deepEqual(after.effects.attempts.find((row) => row.effectId === otherId), before.effects.attempts.find((row) => row.effectId === otherId));
        assert.deepEqual(after.effects.intents, before.effects.intents);
        assert.deepEqual(after.effects.bindings, before.effects.bindings);
        assert.deepEqual(after.pending, before.pending);
        assert.equal(after.effects.attempts.length, 2);
        assert.notEqual(after.effects.attempts.find((row) => row.effectId === reported)?.handoff, "pending");
      }
    });
  }

  test("two Executions reusing one proposal key (both ordinal 1) settle apart, also after cancellation", () => {
    const env = retaining();
    const a = openExchange(env, "report-a");
    const b = openExchange(env, "report-b");
    const [ea] = propose(env, a, ["shared"]);
    const [eb] = propose(env, b, ["shared"]);
    attempt(env, a, ea!);
    attempt(env, b, eb!);
    const [ra, rb] = env.spies.reports;
    accepted(env.kernel.cancelExecution(author, a.executionId));
    ra!.failed("late after cancellation");
    assert.equal(rowOf(env, a, ea!)?.handoff, "failed");
    assert.equal(rowOf(env, b, eb!)?.handoff, "pending");
    rb!.handedOff();
    assert.equal(rowOf(env, a, ea!)?.failure, "late after cancellation");
    assert.equal(rowOf(env, b, eb!)?.handoff, "handed_off");
    assert.equal(accepted(env.kernel.inspect(author, a.executionId)).state, "CANCELLED");
  });
});

describe("owner choice 01, decisions 7–9", () => {
  test("decision 7: complete is refused while any intent exists, whatever its attempt", () => {
    const states: [string, (env: EffectKernel, open: Open, id: string) => void][] = [
      ["undispatched", () => undefined],
      ["withheld", (env, open, id) => attempt(env, open, id)],
      ["pending", (env, open, id) => attempt(env, open, id)],
      ["handed off", (env, open, id) => attempt(env, open, id)],
      ["failed", (env, open, id) => attempt(env, open, id)],
    ];
    for (const [name, act] of states) {
      const env = effectKernel({
        decide: () => (name === "withheld" ? "deny" : "admit"),
        invoke: (_request, report) => {
          if (name === "handed off") report.handedOff();
          if (name === "failed") report.failed("x");
        },
      });
      const open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      act(env, open, e1!);
      const refusal = refused(submit(env, dispatchNext(env, open.executionId), { next: { step: "complete", result: { ok: true } } }));
      assert.equal(refusal.classification, "malformed_envelope", name);
      assert.match(refusal.reason, /completion_obligations_outstanding/, name);
    }
  });

  test("decision 7: an Execution without intents still completes in Effect mode", () => {
    const env = effectKernel();
    const open = openExchange(env);
    assert.equal(accepted(submit(env, open, { next: { step: "complete", result: { ok: true } } })).nextState, "COMPLETED");
  });

  test("decision 8: fail with earlier intents is accepted and keeps them; nothing is attempted after", () => {
    const env = effectKernel();
    const open = openExchange(env);
    const [e1] = propose(env, open, ["p0"]);
    accepted(submit(env, dispatchNext(env, open.executionId), { next: { step: "fail", error: { why: "x" } } }));
    assert.equal(effectsOf(env, open.executionId).intents.length, 1);
    assert.deepEqual(attempt(env, open, e1!), { attempted: false, reason: "execution_ended" });
    assert.equal(env.spies.decided.length, 0, "no admission call after the end");
    assert.deepEqual(env.effects.pendingEffects(), []);
  });

  test("decision 8: a late report after the end still lands on its row; no new attempt", () => {
    const env = effectKernel({ invoke: () => undefined });
    const open = openExchange(env);
    const [e1, e2] = propose(env, open, ["p0", "p1"]);
    attempt(env, open, e1!);
    accepted(env.kernel.cancelExecution(author, open.executionId));
    env.spies.reports[0]!.handedOff();
    assert.equal(rowOf(env, open, e1!)?.handoff, "handed_off");
    assert.deepEqual(attempt(env, open, e2!), { attempted: false, reason: "execution_ended" });
    assert.equal(env.spies.invoked.length, 1);
  });

  test("decision 9: attempts and reports mint no receipt and consume no acceptance position", () => {
    const positions: number[] = [];
    for (const attemptFirst of [false, true]) {
      const env = effectKernel();
      const open = openExchange(env);
      const [e1] = propose(env, open, ["p0"]);
      const receipts = accepted(env.kernel.inspect(author, open.executionId)).receipts.length;
      if (attemptFirst) assert.equal(attempt(env, open, e1!).attempted, true);
      assert.equal(accepted(env.kernel.inspect(author, open.executionId)).receipts.length, receipts);
      positions.push(accepted(env.kernel.submitInput(author, { destination: open.executionId, requestKey: "next", kind: "application.note", payload: bytes({ n: 1 }) })).acceptancePosition);
    }
    assert.equal(positions[0], positions[1]);
  });
});
