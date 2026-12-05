/**
 * K2.1's only way into Effect mode: the named test admission and the test factory (brief 01, owner
 * decision 1; owner choice 01, decision 4).
 *
 * `index.ts` does not re-export this module and the package `exports` map reaches only `index.ts`, so
 * neither the public entry nor the SDK can make an Effect-mode coordinator. Conformance tests import it
 * by path and declare each admission by name. The public `ExecutionCoordinator` gains no method: the
 * Effect controls live on the facade this factory returns, which reaches the coordinator's private
 * machinery through `effectModeAccess`.
 *
 * The admission is a **test** admission. It makes no production-admission claim, mints no receipt and
 * consumes no acceptance position (decision 9). K2.2a puts the operation-contract check around it: the
 * factory requires an operation-contract port (`operation-port.ts`), with no default and no permissive
 * catalog. K2.2b replaces the test admission with ordered production admission and its receipt; the
 * public entry refuses Effects until K2.3.
 */

import { effectModeAccess, ExecutionCoordinator, type CoordinatorOptions } from "./coordinator.ts";
import {
  brandTestAdmission,
  type ActionAdapter,
  type AdmissionView,
  type EffectAttemptAnswer,
  type EffectKey,
  type EffectsView,
  type TestAdmission,
} from "./effect-dispatch.ts";
import { hostMember } from "./envelope.ts";
import type { AuthenticatedCaller } from "./identity.ts";
import type { OperationContractPort } from "./operation-port.ts";
import type { RefusalRecord } from "./refusal.ts";
import type { Result } from "./result.ts";

const PrimordialObjectFreeze = Object.freeze;
const PrimordialRangeError = RangeError;

export type {
  ActionAdapter,
  ActionReport,
  ActionRequest,
  ActionAttemptView,
  ActionRefusalView,
  AdmissionView,
  EffectAttemptAnswer,
  EffectBindingView,
  EffectIntentView,
  EffectKey,
  EffectsView,
  TestAdmission,
} from "./effect-dispatch.ts";
export type { OperationCheckAnswer, OperationCheckRequest, OperationContractPort } from "./operation-port.ts";

/** The Effect controls of one Effect-mode coordinator. */
export interface EffectTestFacade {
  /** The caller's view of one Execution's intents, bindings and attempts; scoped like `inspect`. */
  inspectEffects(caller: AuthenticatedCaller, executionId: string): Result<EffectsView, RefusalRecord>;
  /** Committed intents with no attempt yet. A host entry: no caller. */
  pendingEffects(): EffectKey[];
  /** Attempts one committed intent once, behind the test admission. A host entry: no caller. */
  attemptEffect(key: EffectKey): EffectAttemptAnswer;
}

export interface TestEffectConfiguration {
  readonly admission: TestAdmission;
  readonly adapter: ActionAdapter;
  /** K2.2a: the operation-contract port. Required; `check` is read once at installation. */
  readonly contracts: OperationContractPort;
  /** The declared most Effects one Outcome may carry. Default 256. */
  readonly effectsPerOutcome?: number;
}

const DEFAULT_EFFECTS_PER_OUTCOME = 256;

/** Declares one named test admission. Exactly `"admit"` from `decide` admits an attempt. */
export function declareTestAdmission(name: string, decide: (intent: AdmissionView) => unknown): TestAdmission {
  if (typeof name !== "string" || name.length === 0) throw new PrimordialRangeError("a test admission needs a name");
  if (typeof decide !== "function") throw new PrimordialRangeError("a test admission needs a decide function");
  const admission: TestAdmission = PrimordialObjectFreeze({ name, decide });
  brandTestAdmission(admission);
  return admission;
}

/** A coordinator in Effect mode, and its facade. Test use only; nothing public reaches it. */
export function createTestEffectCoordinator(
  options: CoordinatorOptions,
  configuration: TestEffectConfiguration,
): { readonly coordinator: ExecutionCoordinator; readonly effects: EffectTestFacade } {
  const access = effectModeAccess();
  const coordinator = new ExecutionCoordinator(options);
  const limit = hostMember(configuration, "effectsPerOutcome") ?? DEFAULT_EFFECTS_PER_OUTCOME;
  access.install(coordinator, configuration.admission, configuration.adapter, configuration.contracts, limit as number);
  const effects: EffectTestFacade = PrimordialObjectFreeze({
    inspectEffects: (caller: AuthenticatedCaller, executionId: string): Result<EffectsView, RefusalRecord> => access.inspect(coordinator, caller, executionId),
    pendingEffects: (): EffectKey[] => access.pending(coordinator),
    attemptEffect: (key: EffectKey): EffectAttemptAnswer => access.attempt(coordinator, key),
  });
  return PrimordialObjectFreeze({ coordinator, effects });
}
