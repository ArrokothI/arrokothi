/**
 * K2.1 Effect mode: the identities, records, views and adapter boundary of accepted Effect intents and
 * their physical attempts. Internal: `index.ts` re-exports nothing from this module, and only the test
 * factory (`test-admission.ts`) can switch a coordinator into Effect mode (owner choice 01, decision 4).
 *
 * `mental-model/concepts/actions.md` owns the terms; `mechanisms/execution-cycle.md` owns the Outcome
 * decision that records intents; `mechanisms/actions.md` owns admission and sending. K2.1 implements
 * only intents, their same-Outcome binding, dispatch from committed records behind a named **test**
 * admission, and attempt records (design 01 and design 02 of `docs/development/work/K2.1/`). K2.2a adds
 * the operation-contract check around that test admission (`operation-port.ts`) and the permanent
 * validation refusal record (designs A-01 to A-03 of `docs/development/work/K2.2/`). Policy, consent and
 * the admission receipt are K2.2b's; settlement, evidence and result ingress are K2.3's.
 *
 * This module imports nothing from `outcome.ts`: the dispatcher builds every request from committed
 * Kernel records, so no proposal type is reachable from the send path (K21-5's structural guard).
 *
 * ## Identities (K1.1 rules: pure functions of accepted identities, injective packing, no counter)
 *
 * - An **Effect ID** names one logical request: `effect-` + the packed Execution ID, Activation ID and
 *   proposal key. One Outcome is accepted per Activation ID and keys are unique within it, so the ID is
 *   unique within its Execution; it is strictly longer than its own key, so the two never coincide.
 * - An **attempt ID** names one physical attempt: `effect-attempt-` + the packed Effect ID and ordinal.
 *   K2.1 allows one attempt per Effect, so the ordinal is always 1.
 *
 * ## The binding is provisional (owner choice 01, decision 2)
 *
 * A same-Outcome Effect reference in a wait is accepted as an inert dependency slot (all three W-1
 * fields `null`, which no Event matches) plus an isolated `EffectBinding` retained with the intents.
 * This is K2.1's test-mode representation: it is not a result-Event field, not a correlation contract
 * and not a fourth W-1 selector. K2.3 may replace both when it defines result ingress.
 */

import { packIdentity } from "./identity.ts";
import type { Receipt } from "./identity.ts";
import type { BoundaryValue } from "./value-types.ts";

const PrimordialObjectFreeze = Object.freeze;
const PrimordialReflectApply = Reflect.apply;
const PrimordialWeakSet = WeakSet;
const PrimordialWeakSetAdd = WeakSet.prototype.add;
const PrimordialWeakSetHas = WeakSet.prototype.has;

// -- Branded internal identities ------------------------------------------------

/** One logical request's identity within its Execution (ID-5). */
export type EffectId = string & { readonly __brand: "EffectId" };
/** One physical attempt's identity under its Effect. Never an Effect ID. */
export type ActionAttemptId = string & { readonly __brand: "ActionAttemptId" };

export const effectIdOf = (executionId: string, activationId: string, proposalKey: string): EffectId =>
  `effect-${packIdentity([executionId, activationId, proposalKey])}` as EffectId;

export const attemptIdOf = (effectId: EffectId, ordinal: number): ActionAttemptId =>
  `effect-attempt-${packIdentity([effectId, `${ordinal}`])}` as ActionAttemptId;

// -- Retained records -------------------------------------------------------------

/** One accepted intent: the immutable logical action an accepted Effect created. Frozen. */
export interface EffectIntentRecord {
  readonly effectId: EffectId;
  readonly proposalKey: string;
  /** The Activation whose accepted Outcome created it. */
  readonly activationId: string;
  readonly family: "operation";
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: BoundaryValue;
  /**
   * K2.2a: the canonical JSON text of `input`, exactly as the Outcome's acceptance captured it. The
   * operation-contract port receives this text; it is in no view.
   */
  readonly inputText: string;
  /** The Outcome-acceptance receipt: the same decision. Never proof of an attempt's authorization. */
  readonly receipt: Receipt;
}

/** The provisional same-Outcome binding of one wait dependency slot to an Effect. Frozen. */
export interface EffectBinding {
  /** The wait generation the accepting Outcome registered. */
  readonly generation: number;
  /** The inert slot's index among the wait's dependency alternatives. */
  readonly dependencyIndex: number;
  readonly proposalKey: string;
  readonly effectId: EffectId;
}

export type AttemptHandoff = "pending" | "handed_off" | "failed";

// -- Views --------------------------------------------------------------------------

export interface EffectIntentView {
  readonly effectId: string;
  readonly proposalKey: string;
  readonly activationId: string;
  readonly family: "operation";
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: BoundaryValue;
  readonly receipt: Receipt;
}

export interface EffectBindingView {
  readonly generation: number;
  readonly dependencyIndex: number;
  readonly proposalKey: string;
  readonly effectId: string;
}

/**
 * One physical attempt as inspection shows it.
 *
 * `handoff` reports the adapter call only: `failed` establishes no external failure and authorizes no
 * retry. `evidence` is `"none"` throughout K2.1: no evidence of the external result has been accepted,
 * so the result is unknown and the intent's obligation stands (design 02 § 6). K2.3 replaces it.
 */
export interface ActionAttemptView {
  readonly attemptId: string;
  readonly effectId: string;
  readonly ordinal: number;
  /** The declared name of the test admission that admitted it. Not a production admission. */
  readonly admittedBy: string;
  /** K2.2a: the operation contract check 2 answered `valid` with: the declared revision's digest. */
  readonly contract: string;
  readonly handoff: AttemptHandoff;
  readonly failure: string | null;
  readonly evidence: "none";
}

/**
 * K2.2a: one permanent validation refusal (design A-01 §1.4). The Effect is never attempted, now or
 * later, and a later declaration does not revive it. It has no receipt or acceptance position and is
 * not an admission record. Its issues name only input locations the caller of the intent can see.
 */
export interface ActionRefusalView {
  readonly effectId: string;
  readonly verdict: "retired_revision" | "invalid_input" | "unknown_operation" | "unknown_revision";
  /** The declared revision's contract; `null` when the operation or revision is unknown. */
  readonly contract: string | null;
  readonly issues: readonly string[];
}

export interface EffectsView {
  /** Accepted intents, in Outcome-acceptance order and, within one Outcome, as proposed. */
  readonly intents: readonly EffectIntentView[];
  readonly bindings: readonly EffectBindingView[];
  /** Physical attempts, in the order they were recorded. */
  readonly attempts: readonly ActionAttemptView[];
  /** K2.2a: validation refusals, in the order they were recorded. */
  readonly refusals: readonly ActionRefusalView[];
}

// -- The test admission and the adapter --------------------------------------------

/** What the test admission sees: a frozen Kernel-built view of one committed intent. */
export interface AdmissionView {
  readonly executionId: string;
  readonly effectId: string;
  readonly proposalKey: string;
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: BoundaryValue;
}

/**
 * A named test admission (decision 1 of brief 01). Only `declareTestAdmission` makes one, and Effect
 * mode accepts nothing else. Exactly `"admit"` admits; any other answer, or a throw, withholds.
 */
export interface TestAdmission {
  readonly name: string;
  readonly decide: (intent: AdmissionView) => unknown;
}

/** The exact request one attempt hands the adapter, built from committed records. Frozen. */
export interface ActionRequest {
  readonly executionId: string;
  readonly effectId: string;
  readonly attemptId: string;
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: BoundaryValue;
}

/**
 * The Kernel-created capability one attempt's adapter reports through, bound to that exact attempt.
 * The first report wins; a synchronous throw from `invoke` is an implicit `failed`. Each method returns
 * normally and works without a receiver.
 */
export interface ActionReport {
  handedOff(): void;
  failed(reason: unknown): void;
}

/** The trusted adapter of the test assembly: like a Driver's `deliver`, it returns `undefined`. */
export interface ActionAdapter {
  invoke(request: ActionRequest, report: ActionReport): undefined;
}

export interface EffectKey {
  readonly executionId: string;
  readonly effectId: string;
}

export type EffectAttemptAnswer =
  | {
      readonly attempted: false;
      readonly reason:
        | "unknown_effect"
        | "execution_ended"
        | "not_committed"
        | "already_attempted"
        | "refused"
        | "admission_in_progress"
        | "contract_unavailable"
        | "withheld";
    }
  | { readonly attempted: true; readonly attemptId: string; readonly handoff: AttemptHandoff };

/** The fixed text an adapter failure keeps when its reason is not a primitive string. */
export const ADAPTER_FAILURE_FALLBACK = "Action adapter failed";

// -- The brand ------------------------------------------------------------------------

const declared = new PrimordialWeakSet<object>();

/** Records `admission` as a declared test admission. Called only by `declareTestAdmission`. */
export const brandTestAdmission = (admission: TestAdmission): void => {
  PrimordialReflectApply(PrimordialWeakSetAdd, declared, [admission]);
};

/** Whether `value` was made by `declareTestAdmission`. */
export const isDeclaredTestAdmission = (value: unknown): boolean =>
  value !== null && typeof value === "object" && PrimordialReflectApply(PrimordialWeakSetHas, declared, [value]) === true;

// -- Builders -------------------------------------------------------------------------

/** The admission's view of one committed intent. */
export const admissionViewOf = (executionId: string, intent: EffectIntentRecord): AdmissionView =>
  PrimordialObjectFreeze({
    executionId,
    effectId: intent.effectId,
    proposalKey: intent.proposalKey,
    operation: intent.operation,
    operationRevision: intent.operationRevision,
    input: intent.input,
  });

/** The exact request of one recorded attempt, from its committed intent. */
export const requestOf = (executionId: string, intent: EffectIntentRecord, attemptId: ActionAttemptId): ActionRequest =>
  PrimordialObjectFreeze({
    executionId,
    effectId: intent.effectId,
    attemptId,
    operation: intent.operation,
    operationRevision: intent.operationRevision,
    input: intent.input,
  });
