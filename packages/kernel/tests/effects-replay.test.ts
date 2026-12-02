/**
 * K21-4: an exact replay of an accepted Outcome returns the original receipt and creates no second
 * intent, attempt or dispatcher call (worked trace, step 4). Changed content conflicts.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { accepted, refused } from "./harness.ts";
import { author, bytes, effect, effectKernel, envelope, openExchange, snapshot, submit } from "./effects-kit.ts";

test("K21-4: an exact replay after one attempt changes nothing", () => {
  const env = effectKernel();
  const open = openExchange(env);
  const parts = { effects: [effect("p0"), effect("p1")] };
  const first = accepted(submit(env, open, parts));
  const key = env.effects.pendingEffects()[0]!;
  assert.equal(env.effects.attemptEffect(key).attempted, true);
  const before = snapshot(env, open.executionId);
  const calls = [env.spies.decided.length, env.spies.invoked.length];

  const replay = accepted(submit(env, open, parts));
  assert.equal(replay.replayed, true);
  assert.equal(replay.receipt, first.receipt, "the original receipt object");
  assert.deepEqual(snapshot(env, open.executionId), before);
  assert.deepEqual([env.spies.decided.length, env.spies.invoked.length], calls);

  const conflict = refused(submit(env, open, { effects: [effect("p0"), effect("p1", { input: bytes({ reportRef: "changed" }) })] }));
  assert.equal(conflict.classification, "duplicate_conflict");
  assert.deepEqual(snapshot(env, open.executionId).effects, before.effects);
});

test("K21-4: after a later cancellation, a scoped caller without the grant still replays", () => {
  const env = effectKernel();
  const open = openExchange(env);
  const parts = { effects: [effect("p0")] };
  const first = accepted(submit(env, open, parts));
  accepted(env.kernel.cancelExecution(author, open.executionId));
  const before = snapshot(env, open.executionId);
  const replay = accepted(env.kernel.submitOutcome(author, envelope(open, parts), {} as never));
  assert.equal(replay.replayed, true);
  assert.equal(replay.receipt, first.receipt);
  assert.deepEqual(snapshot(env, open.executionId), before);
});
