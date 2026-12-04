/**
 * K21-2 (whole-envelope refusal), K21-3 (a stale or invalid Outcome dispatches nothing) and design 02
 * § 7 (refusal confidentiality), in Effect mode. Every refused case leaves no intent, binding, attempt,
 * pending Effect, admission call or adapter call, even after the host pumps the dispatcher.
 */

import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { effectIdOf } from "../src/effect-dispatch.ts";
import { accepted, caller, rawBytes, refused, submissionFor } from "./harness.ts";
import { author, CONTENT_CODES, effect, effectKernel, effectsOf, envelope, openExchange, snapshot, submit, type EffectKernel, type Open } from "./effects-kit.ts";

/** The host pumps every pending Effect; a refused Outcome must leave nothing to pump. */
function pumpAll(env: EffectKernel): void {
  for (const key of env.effects.pendingEffects()) env.effects.attemptEffect(key);
}

function assertNothingCreated(env: EffectKernel, open: Open, before: ReturnType<typeof snapshot>): void {
  pumpAll(env);
  const after = snapshot(env, open.executionId);
  assert.deepEqual(after.effects, before.effects, "no intent, binding or attempt");
  assert.deepEqual(after.pending, before.pending);
  assert.deepEqual({ ...after.view, refusals: [], losingOutcomes: [] }, { ...before.view, refusals: [], losingOutcomes: [] }, "nothing but the refusal record (and a CX-6 losing index entry) changed");
  assert.equal(after.view.wait, before.view.wait);
  assert.equal(env.spies.decided.length, 0, "no admission call");
  assert.equal(env.spies.invoked.length, 0, "no adapter call");
  for (const key of ["p0", "p1", "p2"]) {
    assert.deepEqual(env.effects.attemptEffect({ executionId: open.executionId, effectId: effectIdOf(open.executionId, open.activationId, key) }), { attempted: false, reason: "unknown_effect" });
  }
}

describe("K21-2: a malformed part refuses the whole envelope", () => {
  const cases: [string, () => Record<string, unknown>, string][] = [
    ["Effect 2 has no operation", () => ({ effects: [effect("p0"), effect("p1", { operation: undefined })] }), "missing_field"],
    ["Effect 2's input is not canonical", () => ({ effects: [effect("p0"), effect("p1", { input: rawBytes("1e400") })] }), "effects[1].input"],
    ["a proposal key repeats", () => ({ effects: [effect("p0"), effect("p0")] }), "duplicate_key"],
    ["a wait names an unknown key", () => ({ effects: [effect("p0")], next: { step: "await", wait: { dependencies: [{ effect: "p9" }] } } }), "unknown_effect_reference"],
    ["a child proposal is refused by name", () => ({ effects: [effect("p0"), effect("p1", { family: "child" })] }), "effect_family_unsupported"],
    ["an unknown family", () => ({ effects: [effect("p0", { family: "service" })] }), "unsupported_form"],
    ["an Effect reference shares its alternative", () => ({ effects: [effect("p0")], next: { step: "await", wait: { dependencies: [{ effect: "p0", kinds: ["x"] }] } } }), "conflicting_selector"],
    ["complete proposes an Effect", () => ({ effects: [effect("p0")], next: { step: "complete", result: { ok: true } } }), "terminal_step_proposes_effects"],
    ["fail proposes an Effect (owner choice 01, decision 8)", () => ({ effects: [effect("p0")], next: { step: "fail", error: { why: "x" } } }), "terminal_step_proposes_effects"],
    ["an unknown field on a proposal", () => ({ effects: [effect("p0", { priority: 1 })] }), "unknown_field"],
  ];
  for (const [name, parts, code] of cases) {
    test(name, () => {
      const env = effectKernel();
      const open = openExchange(env);
      const before = snapshot(env, open.executionId);
      const refusal = refused(submit(env, open, parts()));
      assert.equal(refusal.classification, "malformed_envelope");
      assert.ok(refusal.reason.includes(code), refusal.reason);
      assertNothingCreated(env, open, before);
    });
  }

  test("more Effects than the declared limit are refused before any is read", () => {
    const env = effectKernel({ effectsPerOutcome: 2 });
    const open = openExchange(env);
    const before = snapshot(env, open.executionId);
    const refusal = refused(submit(env, open, { effects: [effect("p0"), effect("p1"), effect("p2")] }));
    assert.equal(refusal.classification, "capacity_exhausted");
    assert.match(refusal.reason, /proposes 3 Effects, above the declared limit of 2/);
    assertNothingCreated(env, open, before);
  });
});

describe("K21-3: each early refusal class creates no intent and dispatches nothing", () => {
  const valid = { effects: [effect("p0"), effect("p1")] };

  test("a superseded epoch (after takeover) is stale", () => {
    const env = effectKernel();
    const open = openExchange(env);
    accepted(env.kernel.requestTakeover(author, open.executionId, { activationId: open.activationId, writerEpoch: 1 }));
    const before = snapshot(env, open.executionId);
    assert.equal(refused(submit(env, open, valid)).classification, "stale_exchange");
    assertNothingCreated(env, open, before);
  });

  test("no grant, and a retired grant, are unauthorized", () => {
    for (const variant of ["none", "retired"] as const) {
      const env = effectKernel();
      const open = openExchange(env);
      let current = open;
      if (variant === "retired") {
        accepted(env.kernel.requestTakeover(author, open.executionId, { activationId: open.activationId, writerEpoch: 1 }));
        current = { ...open, writerEpoch: 2 };
      }
      const before = snapshot(env, open.executionId);
      const grant = variant === "none" ? ({} as never) : open.grant;
      assert.equal(refused(submit(env, current, valid, grant)).classification, "unauthorized_submission");
      assertNothingCreated(env, open, before);
    }
  });

  test("the cancellation fence refuses the loser", () => {
    const env = effectKernel();
    const open = openExchange(env);
    accepted(env.kernel.cancelExecution(author, open.executionId));
    const before = snapshot(env, open.executionId);
    assert.equal(refused(submit(env, open, valid)).classification, "cancellation_terminal_conflict");
    assertNothingCreated(env, open, before);
  });

  test("a terminal Execution refuses any further Outcome", () => {
    const env = effectKernel();
    const open = openExchange(env);
    accepted(submit(env, open, { next: { step: "fail", error: { why: "x" } } }));
    const before = snapshot(env, open.executionId);
    assert.equal(refused(submit(env, open, { ...valid, activationId: "another" })).classification, "terminal_destination");
    assertNothingCreated(env, open, before);
  });
});

describe("design 02 § 7: an early refusal discloses no content", () => {
  const faults: [string, () => Record<string, unknown>, string][] = [
    ["Effect 2 malformed", () => ({ effects: [effect("secret-key"), effect("p1", { input: rawBytes("1e400"), operation: "publish_report" })] }), "malformed_envelope"],
    ["a duplicate proposal key", () => ({ effects: [effect("secret-key"), effect("secret-key")] }), "malformed_envelope"],
    ["an unknown reference", () => ({ effects: [effect("p0")], next: { step: "await", wait: { dependencies: [{ effect: "secret-key" }] } } }), "malformed_envelope"],
    ["too many Effects", () => ({ effects: [effect("secret-key"), effect("p1"), effect("p2")] }), "capacity_exhausted"],
  ];
  type Early = [string, string, (env: EffectKernel, open: Open) => { open: Open; grant: unknown }];
  const early: Early[] = [
    ["no grant", "unauthorized_submission", (_env, open) => ({ open, grant: {} })],
    [
      "a retired grant",
      "unauthorized_submission",
      (env, open) => {
        accepted(env.kernel.requestTakeover(author, open.executionId, { activationId: open.activationId, writerEpoch: 1 }));
        return { open: { ...open, writerEpoch: 2 }, grant: open.grant };
      },
    ],
    [
      "a superseded epoch",
      "stale_exchange",
      (env, open) => {
        accepted(env.kernel.requestTakeover(author, open.executionId, { activationId: open.activationId, writerEpoch: 1 }));
        return { open, grant: open.grant };
      },
    ],
    ["a wrong base", "stale_exchange", (_env, open) => ({ open: { ...open, baseProgressRevision: 99 }, grant: open.grant })],
    ["a wrong Activation", "stale_exchange", (_env, open) => ({ open: { ...open, activationId: "not-the-open-exchange" }, grant: open.grant })],
    [
      "a cancelled Execution",
      "cancellation_terminal_conflict",
      (env, open) => {
        accepted(env.kernel.cancelExecution(author, open.executionId));
        return { open, grant: open.grant };
      },
    ],
  ];
  for (const [faultName, parts, freshClass] of faults) {
    for (const [earlyName, classification, prepare] of early) {
      test(`${faultName} under ${earlyName}: ${classification}, and nothing of the content in the answer or the record`, () => {
        const env = effectKernel({ effectsPerOutcome: 2 });
        const opened = openExchange(env);
        const { open, grant } = prepare(env, opened);
        const refusal = refused(submit(env, open, parts(), grant as never));
        assert.equal(refusal.classification, classification);
        assert.doesNotMatch(refusal.reason, CONTENT_CODES);
        assert.doesNotMatch(refusal.reason, /Effects, above the declared limit/);
        const retained = accepted(env.kernel.inspect(author, opened.executionId)).refusals.at(-1);
        assert.ok(retained !== undefined);
        assert.doesNotMatch(retained.reason, CONTENT_CODES);
        assert.equal(env.spies.decided.length + env.spies.invoked.length, 0);
        assert.deepEqual(effectsOf(env, opened.executionId).intents, []);
      });
    }
    test(`${faultName} with current coordinates and grant: the content refusal is visible`, () => {
      const env = effectKernel({ effectsPerOutcome: 2 });
      const open = openExchange(env);
      const refusal = refused(submit(env, open, parts()));
      assert.equal(refusal.classification, freshClass);
      assert.match(refusal.reason, freshClass === "capacity_exhausted" ? /proposes 3 Effects/ : /duplicate_key|unknown_effect_reference|effects\[1\]\.input/);
    });
  }

  test("a hidden Execution: submission and Effect inspection answer unknown before reading content", () => {
    const env = effectKernel();
    const open = openExchange(env);
    const stranger = caller("app-b", "tenant-b");
    let reads = 0;
    const probe = { ...envelope(open, { effects: [effect("secret-key")] }) } as Record<string, unknown>;
    Object.defineProperty(probe, "effects", {
      enumerable: true,
      get() {
        reads += 1;
        return [];
      },
    });
    const refusal = refused(env.kernel.submitOutcome(stranger, probe as never, submissionFor(env.driver, open.activationId)));
    assert.equal(refusal.classification, "unknown_destination");
    assert.equal(reads, 0);
    assert.equal(refused(env.effects.inspectEffects(stranger, open.executionId)).classification, "unknown_destination");
  });
});
