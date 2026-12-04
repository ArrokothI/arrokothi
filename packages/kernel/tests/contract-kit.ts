/**
 * K2.2a Kernel-test helpers: catalogs, proposals and attempts over the K2.1 kit, and the B family's rows
 * (design A-02 §5 family B, corrected by design A-03 §5). The rows live here, outside a test file, so
 * `contract-ablation-child.ts` can run B-9 against an ablated copy of the Kernel without the test runner.
 */

import assert from "node:assert/strict";

import { createOperationCatalog, type OperationCatalog } from "@arrokothi/operation-contract";
import { mcpToolSchemas } from "@arrokothi/integration-mcp/contract";
import { effectIdOf } from "../src/effect-dispatch.ts";
import { accepted, refused } from "./harness.ts";
import { bytes, dispatchNext, effect, effectKernel, effectsOf, openExchange, submit, type EffectKernel, type KernelOptions, type Open } from "./effects-kit.ts";

export const text = (value: unknown): string => new TextDecoder().decode(bytes(value));
export const utf8 = (value: string): Uint8Array => new TextEncoder().encode(value);

/** A catalog declaring each `[operation, revision, schema value]`. */
export function catalogOf(...declarations: readonly (readonly [string, string, unknown])[]): OperationCatalog {
  const catalog = createOperationCatalog();
  for (const [operation, revision, schema] of declarations) {
    const declared = catalog.declare(operation, revision, bytes(schema));
    if (!declared.ok) assert.fail(`${operation}/${revision}: ${declared.issues[0]}`);
  }
  return catalog;
}

/** Proposes `effects` in the open exchange's Outcome and returns their Effect IDs. */
export function propose(env: EffectKernel, open: Open, effects: readonly Record<string, unknown>[]): string[] {
  accepted(submit(env, open, { effects }));
  return effects.map((proposal) => effectIdOf(open.executionId, open.activationId, proposal["proposalKey"] as string));
}

export const attempt = (env: EffectKernel, open: Open, effectId: string) => env.effects.attemptEffect({ executionId: open.executionId, effectId });
export const refusalOf = (env: EffectKernel, open: Open, effectId: string) => effectsOf(env, open.executionId).refusals.find((row) => row.effectId === effectId);
export const attemptRowOf = (env: EffectKernel, open: Open, effectId: string) => effectsOf(env, open.executionId).attempts.find((row) => row.effectId === effectId);
export const calls = (env: EffectKernel) => ({ checked: env.spies.checked.length, decided: env.spies.decided.length, invoked: env.spies.invoked.length });

// -- B: exact binding from intent to attempt ----------------------------------------------------------------------

export const OBJECT_SCHEMA = { type: "object", properties: { reportRef: { type: "string" } }, required: ["reportRef"], additionalProperties: false };

/** One B row's kernel: `publish_report` revision 2 declared as an object with a required string. */
export function bKernel(options: KernelOptions = {}): { env: EffectKernel; catalog: OperationCatalog; open: Open; contract: string } {
  const catalog = options.catalog ?? catalogOf(["publish_report", "2", OBJECT_SCHEMA]);
  const env = effectKernel({ ...options, catalog });
  const open = openExchange(env);
  return { env, catalog, open, contract: (catalog.inspect("publish_report", "2") as { contract: string }).contract };
}

/** The attempt sent exactly the intent: operation, revision, input, and the port saw the accepted text. */
export function sentExactly(env: EffectKernel, open: Open, effectId: string, input: unknown, contract: string): boolean {
  const sent = env.spies.invoked.at(-1);
  return (
    sent !== undefined &&
    sent.effectId === effectId &&
    sent.operation === "publish_report" &&
    sent.operationRevision === "2" &&
    text(sent.input) === text(input) &&
    env.spies.checked.every((request) => request.input === text(input) && request.operation === "publish_report" && request.operationRevision === "2") &&
    attemptRowOf(env, open, effectId)?.contract === contract
  );
}

export const B_RUNS: Readonly<Record<string, () => boolean>> = {
  "B-1a": () => {
    const { env, open, contract } = bKernel();
    const proposal = effect("p0");
    const [effectId] = propose(env, open, [proposal]);
    proposal["operation"] = "other_operation";
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-1b": () => {
    const { env, open, contract } = bKernel();
    const proposal = effect("p0");
    const [effectId] = propose(env, open, [proposal]);
    proposal["operationRevision"] = "9";
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-1c": () => {
    const { env, open, contract } = bKernel();
    const proposal = effect("p0");
    const [effectId] = propose(env, open, [proposal]);
    proposal["input"] = bytes({ reportRef: "changed" });
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-2": () => {
    const { env, open, contract } = bKernel();
    const input = bytes({ reportRef: "p0" });
    const [effectId] = propose(env, open, [effect("p0", { input })]);
    input.fill(0x20);
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-3": () => {
    const { env, open, contract } = bKernel({ check: (request, _spies, real) => ({ ...real(request), input: { reportRef: "injected" }, normalized: { reportRef: "normalized" }, default: { extra: 1 } }) });
    const [effectId] = propose(env, open, [effect("p0")]);
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-4": () => {
    let wrote = "not attempted";
    const { env, open, contract } = bKernel({
      check: (request, _spies, real) => {
        try {
          (request as { operation: string }).operation = "other_operation";
          wrote = "written";
        } catch {
          wrote = "refused";
        }
        return real(request);
      },
    });
    const [effectId] = propose(env, open, [effect("p0")]);
    return attempt(env, open, effectId as string).attempted && wrote === "refused" && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-5": () => {
    const { env, open } = bKernel();
    propose(env, open, [effect("p0")]);
    const conflict = refused(submit(env, open, { effects: [effect("p0", { input: bytes({ reportRef: "changed" }) })] }));
    return conflict.classification === "duplicate_conflict" && effectsOf(env, open.executionId).intents.length === 1;
  },
  "B-6": () => {
    const { env, open } = bKernel();
    const [first] = propose(env, open, [effect("p0", { input: bytes({ reportRef: 1 }) })]);
    const corrected = dispatchNext(env, open.executionId);
    const [second] = propose(env, corrected, [effect("p0")]);
    const intents = effectsOf(env, open.executionId).intents;
    return first !== second && intents.length === 2 && JSON.stringify(intents[0]?.input) === JSON.stringify({ reportRef: 1 }) && attempt(env, open, first as string).attempted === false;
  },
  "B-7": () => {
    const { env, catalog, open, contract } = bKernel();
    const [effectId] = propose(env, open, [effect("p0")]);
    assert.ok(catalog.declare("publish_report", "3", utf8('{"type":"object"}')).ok);
    return attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-8": () => {
    const { env, catalog, open, contract } = bKernel();
    const [effectId] = propose(env, open, [effect("p0")]);
    const redeclared = catalog.declare("publish_report", "2", utf8('{"type":"object"}'));
    return !redeclared.ok && redeclared.issues[0] === "revision_conflict exact @revision" && attempt(env, open, effectId as string).attempted && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
  "B-9": () => {
    let catalogRef: OperationCatalog | null = null;
    const { env, catalog, open, contract } = bKernel({
      decide: () => {
        catalogRef?.retire("publish_report", "2");
        return "admit";
      },
    });
    catalogRef = catalog;
    const [effectId] = propose(env, open, [effect("p0")]);
    const answer = attempt(env, open, effectId as string);
    const row = refusalOf(env, open, effectId as string);
    return !answer.attempted && answer.reason === "refused" && row?.verdict === "retired_revision" && row.contract === contract && env.spies.decided.length === 1 && env.spies.invoked.length === 0;
  },
  "B-10": () => {
    const { env, open, contract } = bKernel();
    const [effectId] = propose(env, open, [effect("p0")]);
    attempt(env, open, effectId as string);
    return attemptRowOf(env, open, effectId as string)?.contract === contract && contract.startsWith("sha256-");
  },
  "B-11": () => {
    // A fake listing client: the producer needs no transport (design A-03 §1.6; addendum 01).
    const listing = (schema: string) => ({
      getNegotiatedProtocolVersion: () => "2026-07-28",
      request: async () => JSON.parse(`{"tools":[{"name":"lookup","inputSchema":${schema}}]}`),
    });
    const firstSchema = '{"type":"object","properties":{"key":{"type":"string"}},"required":["key"]}';
    const secondSchema = '{"type":"object","properties":{"key":{"type":"number"}},"required":["key"]}';
    let outcome = false;
    const run = async () => {
      const first = await mcpToolSchemas(listing(firstSchema), [{ tool: "lookup", operation: "ext.lookup" }]);
      const second = await mcpToolSchemas(listing(secondSchema), [{ tool: "lookup", operation: "ext.lookup" }]);
      if (!first.ok || !second.ok) return;
      const a = first.schemas[0] as { operation: string; revision: string; schema: Uint8Array };
      const b = second.schemas[0] as { operation: string; revision: string; schema: Uint8Array };
      const catalog = createOperationCatalog();
      assert.ok(catalog.declare(a.operation, a.revision, a.schema).ok);
      const env = effectKernel({ catalog });
      const open = openExchange(env);
      const [effectId] = propose(env, open, [effect("p0", { operation: a.operation, operationRevision: a.revision, input: bytes({ key: "k" }) })]);
      assert.ok(catalog.declare(b.operation, b.revision, b.schema).ok);
      outcome = a.revision !== b.revision && attempt(env, open, effectId as string).attempted && env.spies.invoked.at(-1)?.operationRevision === a.revision;
    };
    return run().then(() => outcome) as unknown as boolean;
  },
  "B-12": () => {
    const { env, open, contract } = bKernel();
    const [effectId] = propose(env, open, [effect("p0")]);
    // The installed port's `check` is replaced after installation: the Kernel read it once.
    let replaced = 0;
    (env.contracts as { check: unknown }).check = () => {
      replaced += 1;
      return { verdict: "unknown_operation" };
    };
    return attempt(env, open, effectId as string).attempted && replaced === 0 && sentExactly(env, open, effectId as string, { reportRef: "p0" }, contract);
  },
};

