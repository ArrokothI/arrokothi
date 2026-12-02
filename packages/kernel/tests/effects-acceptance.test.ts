/**
 * K21-1 (amended by owner choice 01, decision 1): an accepted Outcome's intents are recorded in the
 * same in-process commit as its acknowledgment, progress, emissions and next state, and no fault-free
 * observer sees one without the others. The fault-prefix half is the extended fault sweep
 * (`sweep/fault-scenarios.ts`, Effect scenarios).
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { effectIdOf } from "../src/effect-dispatch.ts";
import { accepted } from "./harness.ts";
import { author, effect, effectKernel, effectsOf, envelope, openExchange, snapshot, submit } from "./effects-kit.ts";

for (const count of [0, 1, 3]) {
  test(`K21-1: ${count} Effect proposals become ${count} intents in the one Outcome decision`, () => {
    const env = effectKernel();
    const open = openExchange(env);
    const before = snapshot(env, open.executionId);
    assert.deepEqual(before.effects.intents, []);
    const proposals = Array.from({ length: count }, (_, index) => effect(`p${index}`));
    const answer = accepted(submit(env, open, { progress: { phase: "drafted" }, effects: proposals, emissions: [{ emissionKey: "draft", value: { text: "d" } }] }));
    const after = snapshot(env, open.executionId);

    // Everything of the decision moved together.
    assert.equal(after.view.progressRevision, before.view.progressRevision + 1);
    assert.deepEqual(after.view.acceptedProgress, { phase: "drafted" });
    assert.deepEqual(after.view.acknowledged, answer.acknowledged);
    assert.equal(after.view.emissions.length, 1);
    assert.equal(after.view.state, "READY");
    assert.equal(after.effects.intents.length, count);
    for (let index = 0; index < count; index += 1) {
      const intent = after.effects.intents[index]!;
      assert.equal(intent.proposalKey, `p${index}`);
      assert.equal(intent.effectId, effectIdOf(open.executionId, open.activationId, `p${index}`));
      assert.notEqual(intent.effectId, intent.proposalKey);
      assert.equal(intent.activationId, open.activationId);
      assert.equal(intent.receipt, answer.receipt, "the intent carries the Outcome's own receipt: the same decision");
      assert.deepEqual(intent.input, { reportRef: `p${index}` });
    }
    assert.deepEqual(after.effects.attempts, [], "acceptance attempts nothing");
    assert.equal(env.spies.decided.length + env.spies.invoked.length, 0, "acceptance calls neither the admission nor the adapter");
    assert.equal(after.pending.length, count, "committed intents are pending for the host-pumped dispatcher");
  });
}

test("K21-1: an observer running during capture sees the state before the decision, with no intent", () => {
  const env = effectKernel();
  const open = openExchange(env);
  const seen: { intents: number; revision: number }[] = [];
  const base = envelope(open, { effects: [effect("p0"), effect("p1")] });
  const observed = { ...base } as Record<string, unknown>;
  Object.defineProperty(observed, "next", {
    enumerable: true,
    get() {
      seen.push({ intents: effectsOf(env, open.executionId).intents.length, revision: accepted(env.kernel.inspect(author, open.executionId)).progressRevision });
      return base.next;
    },
  });
  accepted(env.kernel.submitOutcome(author, observed as never, open.grant));
  assert.deepEqual(seen, [{ intents: 0, revision: 0 }]);
  assert.equal(effectsOf(env, open.executionId).intents.length, 2);
});
