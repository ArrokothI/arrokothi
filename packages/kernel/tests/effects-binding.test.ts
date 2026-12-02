/**
 * K21-7 (same-Outcome key binding) under the provisional representation of owner choice 01, decision 2
 * (design 02 § 2), and the wait wording of decision 3 (design 02 § 3).
 *
 * An Effect reference is accepted as an inert dependency slot, which no Event matches, plus an isolated
 * `EffectBinding` retained with the intents. A wait whose only arms are Effect dependencies ends only by
 * its deadline or by cancellation; a mixed wait's input subscriptions keep waking it.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { effectIdOf } from "../src/effect-dispatch.ts";
import { accepted, refused, submissionFor } from "./harness.ts";
import { author, bytes, dispatchNext, effect, effectKernel, effectsOf, openExchange, submit, type EffectKernel, type Open } from "./effects-kit.ts";

const INERT = { eventIdentity: null, kinds: null, correlation: null };

function clocked(): { env: EffectKernel; clock: { now: number } } {
  const clock = { now: 0 };
  return { env: effectKernel({ clock: { now: () => clock.now } }), clock };
}

const input = (env: EffectKernel, open: Open, requestKey: string, extra: Record<string, unknown> = {}) =>
  accepted(env.kernel.submitInput(author, { destination: open.executionId, requestKey, kind: "editor.correction", payload: bytes({ text: requestKey }), ...extra }));

test("K21-7: a live wait's Effect reference is bound to the Effect ID; key and ID are distinct", () => {
  const env = effectKernel();
  const open = openExchange(env);
  const answer = accepted(
    submit(env, open, {
      effects: [effect("publish"), effect("archive")],
      next: { step: "await", wait: { dependencies: [{ effect: "archive" }, { kinds: ["k"] }, { effect: "publish" }] } },
    }),
  );
  assert.equal(answer.wait?.result, "waiting");
  const view = accepted(env.kernel.inspect(author, open.executionId));
  assert.deepEqual(view.wait?.declaration.dependencies, [INERT, { eventIdentity: null, kinds: ["k"], correlation: null }, INERT]);
  const bindings = effectsOf(env, open.executionId).bindings;
  assert.deepEqual(bindings, [
    { generation: 1, dependencyIndex: 0, proposalKey: "archive", effectId: effectIdOf(open.executionId, open.activationId, "archive") },
    { generation: 1, dependencyIndex: 2, proposalKey: "publish", effectId: effectIdOf(open.executionId, open.activationId, "publish") },
  ]);
  for (const binding of bindings) assert.notEqual(binding.effectId, binding.proposalKey);
});

test("design 02 § 3: a mixed wait with an eligible input already queued retires at registration, binding kept", () => {
  const env = effectKernel();
  const open = openExchange(env);
  input(env, open, "early", { subscriptionClass: "editor-correction" });
  const answer = accepted(
    submit(env, open, {
      effects: [effect("publish")],
      next: { step: "await", wait: { dependencies: [{ effect: "publish" }], subscriptions: [{ subscriptionClass: "editor-correction" }] } },
    }),
  );
  assert.equal(answer.wait?.result, "woken");
  const view = accepted(env.kernel.inspect(author, open.executionId));
  assert.equal(view.state, "READY");
  assert.deepEqual(view.retiredWaits[0]?.declaration.dependencies, [INERT]);
  assert.deepEqual(effectsOf(env, open.executionId).bindings.map((binding) => binding.proposalKey), ["publish"]);
});

test("design 02 § 3: a mixed wait is woken while waiting by an arriving input", () => {
  const env = effectKernel();
  const open = openExchange(env);
  accepted(
    submit(env, open, {
      effects: [effect("publish")],
      next: { step: "await", wait: { dependencies: [{ effect: "publish" }], subscriptions: [{ subscriptionClass: "editor-correction" }] } },
    }),
  );
  assert.equal(accepted(env.kernel.inspect(author, open.executionId)).state, "WAITING");
  assert.equal(input(env, open, "later", { subscriptionClass: "editor-correction" }).disposition.kind, "queued");
  assert.equal(accepted(env.kernel.inspect(author, open.executionId)).state, "READY");
});

test("design 02 § 3: an Effect-only wait ignores spoofed input and ends by its deadline; complete stays refused", () => {
  const { env, clock } = clocked();
  const open = openExchange(env);
  accepted(submit(env, open, { effects: [effect("publish")], next: { step: "await", wait: { dependencies: [{ effect: "publish" }], deadline: 10 } } }));
  const effectId = effectIdOf(open.executionId, open.activationId, "publish");
  input(env, open, "spoof-1", { kind: effectId });
  input(env, open, "spoof-2", { kind: "effect.result", subscriptionClass: effectId });
  assert.equal(accepted(env.kernel.inspect(author, open.executionId)).state, "WAITING");
  clock.now = 10;
  assert.equal(env.kernel.fireTimer({ executionId: open.executionId, kind: "wait_deadline", generation: 1 }).result, "expired");
  assert.equal(accepted(env.kernel.inspect(author, open.executionId)).state, "READY");
  assert.equal(effectsOf(env, open.executionId).bindings.length, 1);
  const next = dispatchNext(env, open.executionId);
  assert.match(refused(submit(env, next, { next: { step: "complete", result: { ok: true } } })).reason, /completion_obligations_outstanding/);
});

test("design 02 § 3: an Execution deadline cancels; the intent and binding stay, nothing is attempted", () => {
  const { env, clock } = clocked();
  const created = accepted(
    env.kernel.createExecution(author, {
      creationKey: "deadline",
      scope: "tenant-a",
      definitionRevision: "weekly-report@3",
      runtimeContractRevision: "runtime-contract@1",
      progressCodec: "inline-json@1",
      authorityContext: bytes({ tenant: "a" }),
      initialInput: { kind: "application.request", payload: bytes({ text: "x" }) },
      executionDeadline: 5,
    }),
  );
  const open = dispatchNext(env, created.executionId);
  accepted(submit(env, open, { effects: [effect("publish")], next: { step: "await", wait: { dependencies: [{ effect: "publish" }] } } }));
  clock.now = 5;
  assert.equal(env.kernel.fireTimer({ executionId: open.executionId, kind: "execution_deadline", generation: null }).result, "cancelled");
  assert.equal(accepted(env.kernel.inspect(author, open.executionId)).state, "CANCELLED");
  const view = effectsOf(env, open.executionId);
  assert.equal(view.intents.length, 1);
  assert.equal(view.bindings.length, 1);
  assert.deepEqual(env.effects.attemptEffect({ executionId: open.executionId, effectId: view.intents[0]!.effectId }), { attempted: false, reason: "execution_ended" });
  assert.equal(submissionFor(env.driver, open.activationId), open.grant);
});
