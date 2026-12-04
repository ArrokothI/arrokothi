/**
 * The scenarios of the DEC-9 fault-injection sweep (contract revision 10): its declared scope.
 *
 * One scenario per exit of `recoverExecution`, `reportProtocolFailure`, `requestTakeover` and
 * `submitOutcome`, with a second scenario where an exit is reached from a materially different state
 * (a hold beside another hold, a hidden versus an unknown Execution, a missing versus a usable
 * Activation identity). Each names the exit its uninjected call must take: the method whose `return`
 * it executes and a snippet unique to that return among the method's returns, as `fault-oracle.ts`'s
 * exit inventory renders them (the enclosing `if` conditions, then the returned expression). The
 * sweep checks that the call takes it, and that each exit the inventory finds is taken by some
 * scenario.
 *
 * The five `takeover: refused, the safety callback …` scenarios are review 12's reentry exits: the
 * Driver's `isSafeToReplace` makes a nested decision and then returns true, and the takeover's
 * revalidation refuses. The callback is trusted Driver code, not part of the call under test:
 * `Hooks` lets the sweep suspend fault injection and exit coverage while it runs, so the swept
 * operations are the takeover's own, and each nested decision is itself a scenario of its own control.
 *
 * The module imports no Kernel code at load: `faultKit` receives the Kernel and the harness, so
 * `fault-child.ts` can import them only after it has wrapped the built-ins.
 */

import type * as KernelModule from "../../src/index.ts";
import type * as TestAdmissionModule from "../../src/test-admission.ts";
import type * as EffectDispatchModule from "../../src/effect-dispatch.ts";
import type * as HarnessModule from "../harness.ts";
import type { Control, EffectsState, Expect, State } from "./fault-oracle.ts";

type Kernel = InstanceType<typeof KernelModule.ExecutionCoordinator>;

export interface Env {
  readonly kernel: Kernel;
  readonly driver: ReturnType<typeof HarnessModule.recordingDriver>;
  readonly who: ReturnType<typeof HarnessModule.caller>;
  readonly executionId: string;
  readonly open: { readonly activationId: string; readonly writerEpoch: number; readonly baseProgressRevision: number };
  /** The answer of an Outcome the setup accepted, for the exact replay. */
  setupAnswer: unknown;
  /** K2.1: the Effect-mode facade, or `null` for a K1-mode coordinator. */
  readonly effects: TestAdmissionModule.EffectTestFacade | null;
  /** K2.1: the admission and adapter calls so far. */
  readonly counts: { checked: number; decided: number; invoked: number };
  /** K2.1: an exchange a setup dispatched after the setup exchange, when a scenario needs one. */
  later: { readonly activationId: string; readonly writerEpoch: number; readonly baseProgressRevision: number } | null;
}

export type Call = () => { ok: boolean; value?: unknown; error?: unknown };

export interface Scenario {
  readonly name: string;
  readonly control: Control;
  readonly expect: Expect;
  /** The method whose `return` the uninjected call executes, and a snippet unique to it. */
  readonly exit: readonly [method: string, snippet: string];
  readonly setup: (env: Env) => void;
  /** Builds the call's arguments (outside the swept call) and returns the call itself. */
  readonly call: (env: Env) => Call;
  /** A request the same call may legitimately be answered as when a contained fault makes a field unreadable. */
  readonly alternate?: (env: Env) => Call;
  /** The nested decision the Driver's safety callback makes before it returns true. */
  readonly callback?: (env: Env) => void;
  readonly unsafeDriver?: boolean;
  readonly emissionsPerOutcome?: number;
  /** Review 11's exact setup: no input accepted after the reservation. */
  readonly bare?: boolean;
  /** K1.3: the coordinator's clock reads this value, or throws; absent means no clock. */
  readonly clock?: number | "throws";
  /** K1.3, CX-6: the call is a well-formed proposal for the setup exchange that loses to a cancellation, indexed with its coordinates. */
  readonly losing?: true;
  /**
   * K2.1: an Effect-mode coordinator from the internal test factory, with a counting test admission
   * (`admit`, `deny`, or `reenter`: it asks for the same Effect again, then admits) and a counting adapter
   * (`handoff`, or `throw`).
   */
  readonly effectMode?: {
    readonly limit?: number;
    readonly admission?: "admit" | "deny" | "reenter";
    readonly adapter?: "handoff" | "throw";
    /** K2.2a: the port answers `valid`, a refusal verdict, or an unusable answer. */
    readonly contract?: "valid" | "refuse" | "unusable";
  };
  /** K2.1: proposal keys of the setup exchange whose Effect IDs the attempt probe tries, last. */
  readonly probe?: readonly string[];
  /** K2.1: an `attemptEffect` scenario's declared answer: `attempted` or the refusal reason. */
  readonly answer?: string;
}

/** Suspends the sweep around the Driver's safety callback. */
export interface Hooks {
  enterCallback(): void;
  exitCallback(): void;
}

const refused = (classification: string): Expect => ({ refused: classification });

export interface EffectModules {
  readonly testAdmission: typeof TestAdmissionModule;
  readonly dispatch: typeof EffectDispatchModule;
}

export function faultKit(kernel: typeof KernelModule, harness: typeof HarnessModule, hooks: Hooks, effectModules: EffectModules) {
  const { ExecutionCoordinator } = kernel;
  // Fixtures are encoded before the swept call: fault injection measures the core only.
  const bytes = (value: unknown): Uint8Array => value instanceof Uint8Array ? value : harness.jsonBytes(value);
  const AVAILABLE = { definitionRevisions: bytes(["weekly-report@3"]), runtimeContractRevisions: bytes(["runtime-contract@1"]), progressCodecs: bytes(["inline-json@1"]) };
  const MISSING_DEFINITION = { ...AVAILABLE, definitionRevisions: bytes([]) };
  const MISSING_CODEC = { ...AVAILABLE, progressCodecs: bytes([]) };
  const create = (): KernelModule.CreateExecutionRequest => {
    const request = harness.createRequest();
    return { ...request, authorityContext: bytes(request.authorityContext), initialInput: { ...request.initialInput, payload: bytes(request.initialInput.payload) } };
  };

  const codeHold = (env: Env, available = MISSING_DEFINITION): void => {
    harness.accepted(env.kernel.recoverExecution(env.who, env.executionId, { activationId: env.open.activationId, available }));
  };
  const protocolHold = (env: Env): void => {
    harness.accepted(env.kernel.reportProtocolFailure(env.who, env.executionId, { activationId: env.open.activationId, writerEpoch: 1, diagnostic: "setup" }));
  };
  const outcome = (env: Env, overrides: Record<string, unknown> = {}): KernelModule.OutcomeEnvelope => {
    const value = harness.outcomeFor(env.executionId, env.open, overrides);
    const { emissions, ...base } = value;
    const next = value.next;
    return { ...base, progress: bytes(value.progress),
      ...(emissions === undefined ? {} : { emissions: emissions.map(item => ({ ...item, value: bytes(item.value) })) }),
      next: next.step === "complete" ? { ...next, result: bytes(next.result) } : next.step === "fail" ? { ...next, error: bytes(next.error) } : next,
    };
  };
  const grant = (env: Env) => harness.submissionFor(env.driver, env.open.activationId);
  const answerOutcome = (env: Env, overrides: Record<string, unknown> = {}): void => {
    env.setupAnswer = harness.accepted(env.kernel.submitOutcome(env.who, outcome(env, overrides), grant(env)));
  };
  const complete = (env: Env): void => answerOutcome(env, { next: { step: "complete", result: { done: true } } });
  const nothing = (): void => {};
  /** K1.3: cancels the Execution with the scenario caller plus cancel power. */
  const cancel = (env: Env): void => {
    harness.accepted(env.kernel.cancelExecution({ ...env.who, cancelScopes: ["tenant-a"] }, env.executionId));
  };
  /** K1.3: an input an `await` subscribing to class `s` is eligible for, queued outside the batch. */
  const eligibleInput = (env: Env): void => {
    harness.accepted(env.kernel.submitInput(env.who, { destination: env.executionId, requestKey: "eligible", kind: "update", payload: bytes({ eligible: true }), subscriptionClass: "s" }));
  };

  const hidden = () => harness.caller("hidden", "other-scope");
  const recover = (available: typeof AVAILABLE, activationId?: string) => (env: Env): Call => {
    const request = { activationId: activationId ?? env.open.activationId, available };
    return () => env.kernel.recoverExecution(env.who, env.executionId, request);
  };
  const report = (fields: Record<string, unknown> = { diagnostic: "unclassifiable" }, activationId?: string) => (env: Env): Call => {
    const request = { activationId: activationId ?? env.open.activationId, writerEpoch: 1, ...fields } as never;
    return () => env.kernel.reportProtocolFailure(env.who, env.executionId, request);
  };
  const takeover = (writerEpoch = 1, activationId?: string) => (env: Env): Call => {
    const request = { activationId: activationId ?? env.open.activationId, writerEpoch };
    return () => env.kernel.requestTakeover(env.who, env.executionId, request);
  };
  /** An Outcome submission whose envelope and grant are built before the call. */
  const submit = (overrides: Record<string, unknown> = {}, copyGrant = false) => (env: Env): Call => {
    const envelope = outcome(env, overrides);
    const presented = copyGrant ? { ...grant(env) } : grant(env);
    return () => env.kernel.submitOutcome(env.who, envelope, presented);
  };
  /** A control call from a caller that cannot see the Execution (`hidden`) or naming none (`unknown`). */
  const unseen = (control: Control, how: "hidden" | "unknown") => (env: Env): Call => {
    const who = how === "hidden" ? hidden() : env.who;
    const executionId = how === "hidden" ? env.executionId : "no-such-execution";
    const activationId = env.open.activationId;
    if (control === "recoverExecution") return () => env.kernel.recoverExecution(who, executionId, { activationId, available: MISSING_DEFINITION });
    if (control === "reportProtocolFailure") return () => env.kernel.reportProtocolFailure(who, executionId, { activationId, writerEpoch: 1, diagnostic: "x" });
    if (control === "requestTakeover") return () => env.kernel.requestTakeover(who, executionId, { activationId, writerEpoch: 1 });
    const envelope = outcome(env, { executionId });
    const presented = grant(env);
    return () => env.kernel.submitOutcome(who, envelope, presented);
  };
  /** A control call from a caller that can see the Execution but holds no control power. */
  const asObserver = (control: "recoverExecution" | "reportProtocolFailure" | "requestTakeover") => (env: Env): Call => {
    const who = harness.observer("fault");
    const activationId = env.open.activationId;
    if (control === "recoverExecution") return () => env.kernel.recoverExecution(who, env.executionId, { activationId, available: MISSING_DEFINITION });
    if (control === "reportProtocolFailure") return () => env.kernel.reportProtocolFailure(who, env.executionId, { activationId, writerEpoch: 1, diagnostic: "x" });
    return () => env.kernel.requestTakeover(who, env.executionId, { activationId, writerEpoch: 1 });
  };

  // -- K2.1 Effect mode ------------------------------------------------------------------------
  const eff = (proposalKey: string): Record<string, unknown> => ({ proposalKey, family: "operation", operation: "publish_report", operationRevision: "2", input: bytes({ ref: proposalKey }) });
  const effectIdOf = (env: Env, key: string): string => effectModules.dispatch.effectIdOf(env.executionId, env.open.activationId, key);
  const facade = (env: Env): TestAdmissionModule.EffectTestFacade => {
    if (env.effects === null) throw new Error("not an Effect-mode scenario");
    return env.effects;
  };
  /** Accepts the setup exchange's Outcome proposing `keys`. */
  const proposeInSetup = (...keys: string[]) => (env: Env): void => answerOutcome(env, { effects: keys.map(eff) });
  const attemptCall = (key: string) => (env: Env): Call => {
    const request = { executionId: env.executionId, effectId: effectIdOf(env, key) };
    return () => ({ ok: true, value: facade(env).attemptEffect(request) });
  };
  /** Accepts an Outcome proposing `p0` for the setup exchange, then dispatches the next exchange. */
  const intentThenNext = (env: Env): void => {
    proposeInSetup("p0")(env);
    env.later = harness.accepted(env.kernel.dispatch(env.who, env.executionId, { bound: 1 }));
  };
  const completeLater = (env: Env): Call => {
    const exchange = env.later;
    if (exchange === null) throw new Error("no later exchange");
    const envelope = { ...outcome(env, { next: { step: "complete", result: { done: true } } }), activationId: exchange.activationId, writerEpoch: exchange.writerEpoch, baseProgressRevision: exchange.baseProgressRevision };
    const presented = harness.submissionFor(env.driver, exchange.activationId);
    return () => env.kernel.submitOutcome(env.who, envelope, presented);
  };

  const UNNAMED = "record === null → return err(this.#refusal(\"unknown_destination\"";
  const NOT_THE_OPEN = "is not the unresolved exchange of Execution";
  const NO_OPEN = "has no unresolved Activation to";
  const ENDED = "there is no exchange to ${verb}";
  const NO_CONTROL = "holds no control power over its scope";
  const UNUSABLE = "The proposal's Activation identity was not usable;";
  const USABLE = "`Outcome for Activation ${diagnosticIdentity(activationId)}";

  const SCENARIOS: readonly Scenario[] = [
    // -- recoverExecution: 14 --------------------------------------------------------------------
    { name: "recover: enter a code hold", control: "recoverExecution", expect: "accepted", exit: ["recoverExecution", "return answer;"], setup: nothing, call: recover(MISSING_DEFINITION) },
    { name: "recover: update a code hold", control: "recoverExecution", expect: "accepted", exit: ["recoverExecution", "return answer;"], setup: (env) => codeHold(env), call: recover(MISSING_CODEC) },
    { name: "recover: clear a code hold", control: "recoverExecution", expect: "accepted", exit: ["recoverExecution", "return answer;"], setup: (env) => codeHold(env), call: recover(AVAILABLE) },
    { name: "recover: nothing to change", control: "recoverExecution", expect: "unchanged", exit: ["recoverExecution", "changed: false"], setup: nothing, call: recover(AVAILABLE) },
    { name: "recover: the same hold again (idempotent)", control: "recoverExecution", expect: "unchanged", exit: ["recoverExecution", "changed: false"], setup: (env) => codeHold(env), call: recover(MISSING_DEFINITION) },
    { name: "recover: enter a code hold beside a protocol hold", control: "recoverExecution", expect: "accepted", exit: ["recoverExecution", "return answer;"], setup: protocolHold, call: recover(MISSING_DEFINITION) },
    { name: "recover: clear a code hold beside a protocol hold", control: "recoverExecution", expect: "accepted", exit: ["recoverExecution", "return answer;"], setup: (env) => { protocolHold(env); codeHold(env); }, call: recover(AVAILABLE) },
    { name: "recover: refused, unknown Execution", control: "recoverExecution", expect: "unnamed", exit: ["recoverExecution", UNNAMED], setup: nothing, call: unseen("recoverExecution", "unknown") },
    { name: "recover: refused, Execution hidden from the caller", control: "recoverExecution", expect: "unnamed", exit: ["recoverExecution", UNNAMED], setup: nothing, call: unseen("recoverExecution", "hidden") },
    { name: "recover: refused without control power", control: "recoverExecution", expect: refused("unauthorized_control"), exit: ["#requireControl", NO_CONTROL], setup: nothing, call: asObserver("recoverExecution") },
    { name: "recover: refused malformed request", control: "recoverExecution", expect: refused("malformed_value"), exit: ["recoverExecution", "recovery request is not acceptable"], setup: nothing, call: (env) => { const request = { activationId: env.open.activationId } as never; return () => env.kernel.recoverExecution(env.who, env.executionId, request); } },
    { name: "recover: refused stale Activation", control: "recoverExecution", expect: refused("stale_exchange"), exit: ["#openExchange", NOT_THE_OPEN], setup: nothing, call: recover(MISSING_DEFINITION, "no-such-activation") },
    { name: "recover: refused with no unresolved exchange", control: "recoverExecution", expect: refused("no_unresolved_exchange"), exit: ["#openExchange", NO_OPEN], setup: (env) => answerOutcome(env), call: recover(MISSING_DEFINITION) },
    { name: "recover: refused after the Execution ended", control: "recoverExecution", expect: refused("terminal_destination"), exit: ["#openExchange", ENDED], setup: complete, call: recover(MISSING_DEFINITION) },

    // -- reportProtocolFailure: 12 ---------------------------------------------------------------
    { name: "report: enter a protocol hold", control: "reportProtocolFailure", expect: "accepted", exit: ["reportProtocolFailure", "return answer;"], setup: nothing, call: report(), alternate: report({ diagnostic: 0 }) },
    { name: "report: enter a protocol hold without a diagnostic", control: "reportProtocolFailure", expect: "accepted", exit: ["reportProtocolFailure", "return answer;"], setup: nothing, call: report({}) },
    { name: "report: enter a protocol hold beside a code hold", control: "reportProtocolFailure", expect: "accepted", exit: ["reportProtocolFailure", "return answer;"], setup: (env) => codeHold(env), call: report(), alternate: report({ diagnostic: 0 }) },
    { name: "report: the same hold again (idempotent)", control: "reportProtocolFailure", expect: "unchanged", exit: ["reportProtocolFailure", "changed: false"], setup: protocolHold, call: report() },
    { name: "report: refused, unknown Execution", control: "reportProtocolFailure", expect: "unnamed", exit: ["reportProtocolFailure", UNNAMED], setup: nothing, call: unseen("reportProtocolFailure", "unknown") },
    { name: "report: refused, Execution hidden from the caller", control: "reportProtocolFailure", expect: "unnamed", exit: ["reportProtocolFailure", UNNAMED], setup: nothing, call: unseen("reportProtocolFailure", "hidden") },
    { name: "report: refused without control power", control: "reportProtocolFailure", expect: refused("unauthorized_control"), exit: ["#requireControl", NO_CONTROL], setup: nothing, call: asObserver("reportProtocolFailure") },
    { name: "report: refused malformed report", control: "reportProtocolFailure", expect: refused("malformed_value"), exit: ["reportProtocolFailure", "protocol-failure report is not acceptable"], setup: nothing, call: report({ writerEpoch: "one" }) },
    { name: "report: refused stale Activation", control: "reportProtocolFailure", expect: refused("stale_exchange"), exit: ["#openExchange", NOT_THE_OPEN], setup: nothing, call: report(undefined, "no-such-activation") },
    { name: "report: refused with no unresolved exchange", control: "reportProtocolFailure", expect: refused("no_unresolved_exchange"), exit: ["#openExchange", NO_OPEN], setup: (env) => answerOutcome(env), call: report() },
    { name: "report: refused after the Execution ended", control: "reportProtocolFailure", expect: refused("terminal_destination"), exit: ["#openExchange", ENDED], setup: complete, call: report() },
    { name: "report: refused stale writer epoch", control: "reportProtocolFailure", expect: refused("stale_exchange"), exit: ["reportProtocolFailure", "a superseded attempt cannot hold the exchange"], setup: nothing, call: report({ writerEpoch: 2, diagnostic: "stale" }) },

    // -- requestTakeover: 17 ---------------------------------------------------------------------
    { name: "takeover: accepted (review 11's seed)", control: "requestTakeover", expect: "accepted", exit: ["requestTakeover", "return answer;"], setup: nothing, call: takeover(), bare: true },
    { name: "takeover: accepted, clearing a protocol hold", control: "requestTakeover", expect: "accepted", exit: ["requestTakeover", "return answer;"], setup: protocolHold, call: takeover() },
    { name: "takeover: refused, unknown Execution", control: "requestTakeover", expect: "unnamed", exit: ["requestTakeover", UNNAMED], setup: nothing, call: unseen("requestTakeover", "unknown") },
    { name: "takeover: refused, Execution hidden from the caller", control: "requestTakeover", expect: "unnamed", exit: ["requestTakeover", UNNAMED], setup: nothing, call: unseen("requestTakeover", "hidden") },
    { name: "takeover: refused without control power", control: "requestTakeover", expect: refused("unauthorized_control"), exit: ["#requireControl", NO_CONTROL], setup: nothing, call: asObserver("requestTakeover") },
    { name: "takeover: refused malformed request", control: "requestTakeover", expect: refused("malformed_value"), exit: ["requestTakeover", "takeover request is not acceptable"], setup: nothing, call: (env) => { const request = { activationId: env.open.activationId } as never; return () => env.kernel.requestTakeover(env.who, env.executionId, request); } },
    { name: "takeover: refused stale Activation", control: "requestTakeover", expect: refused("stale_exchange"), exit: ["#openExchange", NOT_THE_OPEN], setup: nothing, call: takeover(1, "no-such-activation") },
    { name: "takeover: refused with no unresolved exchange", control: "requestTakeover", expect: refused("no_unresolved_exchange"), exit: ["#openExchange", NO_OPEN], setup: (env) => answerOutcome(env), call: takeover() },
    { name: "takeover: refused after the Execution ended", control: "requestTakeover", expect: refused("terminal_destination"), exit: ["#openExchange", ENDED], setup: complete, call: takeover() },
    { name: "takeover: refused stale writer epoch", control: "requestTakeover", expect: refused("stale_exchange"), exit: ["requestTakeover", "is not the current epoch ${currentEpoch} of Activation"], setup: nothing, call: takeover(2) },
    { name: "takeover: refused while a code hold stands", control: "requestTakeover", expect: refused("recovery_held"), exit: ["requestTakeover", "${exchange.codeHold.reason}"], setup: (env) => codeHold(env), call: takeover() },
    { name: "takeover: refused by a Driver that cannot replace safely", control: "requestTakeover", expect: refused("unsafe_replacement"), exit: ["requestTakeover", "the Driver did not establish"], setup: nothing, call: takeover(), unsafeDriver: true },
    // Review 12's five reentry exits: the safety callback decides, then the revalidation refuses.
    { name: "takeover: refused, the safety callback ended the Execution", control: "requestTakeover", expect: refused("terminal_destination"), exit: ["requestTakeover", "there is no exchange to take over"], setup: nothing, call: takeover(), callback: (env) => answerOutcome(env, { next: { step: "complete", result: null } }) },
    { name: "takeover: refused, the safety callback resolved the exchange", control: "requestTakeover", expect: refused("no_unresolved_exchange"), exit: ["requestTakeover", "resolved while establishing safe replacement"], setup: nothing, call: takeover(), callback: (env) => answerOutcome(env) },
    { name: "takeover: refused, the safety callback dispatched a different exchange", control: "requestTakeover", expect: refused("stale_exchange"), exit: ["requestTakeover", NOT_THE_OPEN], setup: nothing, call: takeover(), callback: (env) => { answerOutcome(env); harness.accepted(env.kernel.dispatch(env.who, env.executionId, { bound: 1 })); } },
    { name: "takeover: refused, the safety callback took the exchange over itself", control: "requestTakeover", expect: refused("stale_exchange"), exit: ["requestTakeover", "is not the current epoch ${exchange.activation.writerEpoch}"], setup: nothing, call: takeover(), callback: (env) => { harness.accepted(env.kernel.requestTakeover(env.who, env.executionId, { activationId: env.open.activationId, writerEpoch: 1 })); } },
    { name: "takeover: refused, the safety callback held the exchange's code", control: "requestTakeover", expect: refused("recovery_held"), exit: ["requestTakeover", "${postCallbackHold.reason}"], setup: nothing, call: takeover(), callback: (env) => codeHold(env) },

    // -- submitOutcome: 29 -----------------------------------------------------------------------
    { name: "outcome: continue", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, call: submit() },
    { name: "outcome: complete with an Emission and a queued outside-batch input", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, call: submit({ next: { step: "complete", result: { done: true } }, emissions: [{ emissionKey: "e", value: { output: true } }] }) },
    { name: "outcome: fail", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, call: submit({ next: { step: "fail", error: { reason: "x" } } }) },
    { name: "outcome: continue, ending a code and a protocol hold", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: (env) => { codeHold(env); protocolHold(env); }, call: submit() },
    { name: "outcome: exact replay", control: "submitOutcome", expect: "replayed", exit: ["submitOutcome", "replayed: true"], setup: (env) => answerOutcome(env), call: submit() },
    { name: "outcome: refused conflicting replay", control: "submitOutcome", expect: refused("duplicate_conflict"), exit: ["submitOutcome", "was already accepted with different content"], setup: (env) => answerOutcome(env), call: submit({ progress: { phase: "other" } }) },
    { name: "outcome: refused, the destination cannot be read", control: "submitOutcome", expect: "unnamed", exit: ["submitOutcome", "executionSeen.threw →"], setup: nothing, call: (env) => {
      const envelope = outcome(env);
      Object.defineProperty(envelope, "executionId", { get(): never { throw new Error("unreadable destination"); }, enumerable: true });
      const presented = grant(env);
      return () => env.kernel.submitOutcome(env.who, envelope, presented);
    } },
    { name: "outcome: refused, unknown Execution", control: "submitOutcome", expect: "unnamed", exit: ["submitOutcome", UNNAMED], setup: nothing, call: unseen("submitOutcome", "unknown") },
    { name: "outcome: refused, Execution hidden from the caller", control: "submitOutcome", expect: "unnamed", exit: ["submitOutcome", UNNAMED], setup: nothing, call: unseen("submitOutcome", "hidden") },
    { name: "outcome: refused after the Execution ended", control: "submitOutcome", expect: refused("terminal_destination"), exit: ["submitOutcome", "no further Outcome can be accepted for it"], setup: complete, call: submit({ activationId: "no-such-activation" }) },
    { name: "outcome: refused with no unresolved exchange", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", "intent === null && identityUsable →"], setup: (env) => answerOutcome(env), call: submit({ activationId: "no-such-activation" }) },
    { name: "outcome: refused with no unresolved exchange, identity unusable", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", `${UNUSABLE} it is not the unresolved exchange`], setup: (env) => answerOutcome(env), call: submit({ activationId: 42 }) },
    { name: "outcome: refused stale Activation", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", "intent.activation.activationId !== activationId →"], setup: nothing, call: submit({ activationId: "no-such-activation" }) },
    { name: "outcome: refused stale writer epoch", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", `${USABLE}: writer epoch`], setup: nothing, call: submit({ writerEpoch: 2 }) },
    { name: "outcome: refused stale writer epoch, identity unusable", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", `${UNUSABLE} writer epoch`], setup: nothing, call: submit({ activationId: 42, writerEpoch: 2 }) },
    { name: "outcome: refused stale base revision", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", `${USABLE}: base progress revision`], setup: nothing, call: submit({ baseProgressRevision: 99 }) },
    { name: "outcome: refused stale base revision, identity unusable", control: "submitOutcome", expect: refused("stale_exchange"), exit: ["submitOutcome", `${UNUSABLE} base progress revision`], setup: nothing, call: submit({ activationId: 42, baseProgressRevision: 99 }) },
    { name: "outcome: refused without the attempt's grant", control: "submitOutcome", expect: refused("unauthorized_submission"), exit: ["submitOutcome", `${USABLE} presents no submission authority`], setup: nothing, call: submit({}, true) },
    { name: "outcome: refused without the attempt's grant, identity unusable", control: "submitOutcome", expect: refused("unauthorized_submission"), exit: ["submitOutcome", `${UNUSABLE} the proposal presents no submission authority`], setup: nothing, call: submit({ activationId: 42 }, true) },
    { name: "outcome: refused over the Emission capacity", control: "submitOutcome", expect: refused("capacity_exhausted"), exit: ["submitOutcome", "`the Outcome for Activation ${diagnosticIdentity(activationId)} carries"], setup: nothing, emissionsPerOutcome: 1, call: submit({ emissions: [{ emissionKey: "a", value: 1 }, { emissionKey: "b", value: 2 }] }) },
    { name: "outcome: refused over the Emission capacity, identity unusable", control: "submitOutcome", expect: refused("capacity_exhausted"), exit: ["submitOutcome", `${UNUSABLE} the Outcome carries`], setup: nothing, emissionsPerOutcome: 1, call: submit({ activationId: 42, emissions: [{ emissionKey: "a", value: 1 }, { emissionKey: "b", value: 2 }] }) },
    { name: "outcome: refused malformed content", control: "submitOutcome", expect: refused("malformed_envelope"), exit: ["submitOutcome", `${USABLE} refused whole`], setup: nothing, call: submit({ progress: harness.rawBytes("1e400") }) },
    { name: "outcome: refused malformed content, identity unusable", control: "submitOutcome", expect: refused("malformed_envelope"), exit: ["submitOutcome", `${UNUSABLE} the Outcome is refused whole`], setup: nothing, call: submit({ activationId: 42 }) },
    // K1.3: the three registration outcomes of an `await`, and the one refusal its deadline adds.
    { name: "outcome: await, the wait stays live", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, clock: 0, call: submit({ next: { step: "await", wait: { subscriptions: [{ subscriptionClass: "s" }], deadline: 10 } } }) },
    { name: "outcome: await, a queued eligible input wakes it at registration", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: eligibleInput, call: submit({ next: { step: "await", wait: { subscriptions: [{ subscriptionClass: "s" }] } } }) },
    { name: "outcome: await, a due deadline mints its timeout at registration", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, clock: 10, call: submit({ next: { step: "await", wait: { subscriptions: [{ subscriptionClass: "s" }], deadline: 10 } } }) },
    { name: "outcome: refused, losing to an accepted cancellation (CX-6, indexed)", control: "submitOutcome", expect: refused("cancellation_terminal_conflict"), exit: ["submitOutcome", "this.#refuseLosing(record, activationId, capture.outcome)"], setup: cancel, losing: true, call: submit() },
    { name: "outcome: refused, losing to an accepted cancellation, identity unusable", control: "submitOutcome", expect: refused("cancellation_terminal_conflict"), exit: ["submitOutcome", "this.#refusal(\"cancellation_terminal_conflict\""], setup: cancel, call: submit({ activationId: 42 }) },
    { name: "outcome: refused, the clock gave no usable reading for a deadline", control: "submitOutcome", expect: refused("clock_unavailable"), exit: ["submitOutcome", "registers a wait whose deadline must be compared with the clock"], setup: nothing, clock: "throws", call: submit({ next: { step: "await", wait: { subscriptions: [{ subscriptionClass: "s" }], deadline: 10 } } }) },

    // -- K2.1 Effect mode, Outcome acceptance (design 02 § 1): intents iff the replay insert; nothing dispatchable before the exchange resolves --
    { name: "K2.1 accept: continue with two Effects", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, effectMode: {}, probe: ["p0", "p1"], call: submit({ effects: [eff("p0"), eff("p1")] }) },
    { name: "K2.1 accept: await bound to an Effect, the wait live", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: nothing, effectMode: {}, probe: ["p0"], clock: 0, call: submit({ effects: [eff("p0")], next: { step: "await", wait: { dependencies: [{ effect: "p0" }], deadline: 10 } } }) },
    { name: "K2.1 accept: await bound to an Effect, retired at registration", control: "submitOutcome", expect: "accepted", exit: ["submitOutcome", "return ok(this.#accept("], setup: eligibleInput, effectMode: {}, probe: ["p0"], call: submit({ effects: [eff("p0")], next: { step: "await", wait: { dependencies: [{ effect: "p0" }], subscriptions: [{ subscriptionClass: "s" }] } } }) },
    { name: "K2.1 refuse: more Effects than the declared limit", control: "submitOutcome", expect: refused("capacity_exhausted"), exit: ["submitOutcome", "`the Outcome for Activation ${diagnosticIdentity(activationId)} proposes"], setup: nothing, effectMode: { limit: 1 }, probe: ["p0", "p1"], call: submit({ effects: [eff("p0"), eff("p1")] }) },
    { name: "K2.1 refuse: more Effects than the declared limit, identity unusable", control: "submitOutcome", expect: refused("capacity_exhausted"), exit: ["submitOutcome", `${UNUSABLE} the Outcome proposes`], setup: nothing, effectMode: { limit: 1 }, call: submit({ activationId: 42, effects: [eff("p0"), eff("p1")] }) },
    { name: "K2.1 refuse: complete while an intent exists", control: "submitOutcome", expect: refused("malformed_envelope"), exit: ["submitOutcome", "its complete step is refused whole"], setup: intentThenNext, effectMode: {}, probe: ["p0"], call: completeLater },
    { name: "K2.1 refuse: a malformed Effect", control: "submitOutcome", expect: refused("malformed_envelope"), exit: ["submitOutcome", `${USABLE} refused whole`], setup: nothing, effectMode: {}, probe: ["p0", "p1"], call: submit({ effects: [eff("p0"), { ...eff("p1"), operation: undefined }] }) },
    { name: "K2.1 refuse: no grant, with a repeated proposal key", control: "submitOutcome", expect: refused("unauthorized_submission"), exit: ["submitOutcome", `${USABLE} presents no submission authority`], setup: nothing, effectMode: {}, probe: ["p0"], call: submit({ effects: [eff("p0"), eff("p0")] }, true) },

    // -- K2.1 Effect mode, the dispatcher (design 02 § 5): its own complete decisions (fault-oracle.ts, attemptDecisions) --
    { name: "K2.1 attempt: admitted and handed off", control: "attemptEffect", expect: "accepted", answer: "attempted", exit: ["#attemptEffect", "attempted"], setup: proposeInSetup("p0"), effectMode: {}, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.1 attempt: the adapter throws", control: "attemptEffect", expect: "accepted", answer: "attempted", exit: ["#attemptEffect", "attempted"], setup: proposeInSetup("p0"), effectMode: { adapter: "throw" }, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.1 attempt: the admission reenters the same Effect", control: "attemptEffect", expect: "accepted", answer: "attempted", exit: ["#attemptEffect", "attempted"], setup: proposeInSetup("p0"), effectMode: { admission: "reenter" }, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.1 attempt: withheld by the admission", control: "attemptEffect", expect: "accepted", answer: "withheld", exit: ["#attemptEffect", "withheld"], setup: proposeInSetup("p0"), effectMode: { admission: "deny" }, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.1 attempt: already attempted", control: "attemptEffect", expect: "accepted", answer: "already_attempted", exit: ["#attemptEffect", "already_attempted"], setup: (env) => { proposeInSetup("p0")(env); facade(env).attemptEffect({ executionId: env.executionId, effectId: effectIdOf(env, "p0") }); }, effectMode: {}, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.1 attempt: an unknown Effect", control: "attemptEffect", expect: "accepted", answer: "unknown_effect", exit: ["#attemptEffect", "unknown_effect"], setup: proposeInSetup("p0"), effectMode: {}, probe: ["p0"], call: attemptCall("nope") },
    { name: "K2.1 attempt: the Execution ended", control: "attemptEffect", expect: "accepted", answer: "execution_ended", exit: ["#attemptEffect", "execution_ended"], setup: (env) => { proposeInSetup("p0")(env); cancel(env); }, effectMode: {}, probe: ["p0"], call: attemptCall("p0") },

    // -- K2.2a (design A-01 §1.3): the operation-contract checks around the test admission ----------
    { name: "K2.2a attempt: refused, the input fails its contract", control: "attemptEffect", expect: "accepted", answer: "refused", exit: ["#attemptEffect", "refused"], setup: proposeInSetup("p0"), effectMode: { contract: "refuse" }, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.2a attempt: refused, an unknown operation", control: "attemptEffect", expect: "accepted", answer: "refused", exit: ["#attemptEffect", "refused"], setup: (env) => answerOutcome(env, { effects: [{ ...eff("p0"), operation: "unknown" }] }), effectMode: {}, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.2a attempt: an unusable contract answer", control: "attemptEffect", expect: "accepted", answer: "contract_unavailable", exit: ["#attemptEffect", "contract_unavailable"], setup: proposeInSetup("p0"), effectMode: { contract: "unusable" }, probe: ["p0"], call: attemptCall("p0") },
    { name: "K2.2a attempt: answered from the recorded refusal", control: "attemptEffect", expect: "accepted", answer: "refused", exit: ["#attemptEffect", "refused"], setup: (env) => { proposeInSetup("p0")(env); facade(env).attemptEffect({ executionId: env.executionId, effectId: effectIdOf(env, "p0") }); }, effectMode: { contract: "refuse" }, probe: ["p0"], call: attemptCall("p0") },
  ];

  /**
   * A fresh coordinator with one dispatched exchange (and, unless `bare`, an input accepted after the
   * reservation, so a terminal Outcome has an outside-batch Event to dispose), after the scenario's
   * setup. With `hook`, the scenario's safety callback is installed on the Driver.
   */
  const fresh = (scenario: Scenario, hook = true): Env => {
    const driver = scenario.unsafeDriver === true ? (harness.unsafeDriver() as unknown as ReturnType<typeof harness.recordingDriver>) : harness.recordingDriver();
    const reading = scenario.clock;
    const clock = reading === undefined ? undefined : { now: (): number => { if (reading === "throws") throw new Error("clock unavailable"); return reading; } };
    const options = {
      driver,
      ...(scenario.emissionsPerOutcome === undefined ? {} : { emissionsPerOutcome: scenario.emissionsPerOutcome }),
      ...(clock === undefined ? {} : { clock }),
    };
    const counts = { checked: 0, decided: 0, invoked: 0 };
    let effects: TestAdmissionModule.EffectTestFacade | null = null;
    let coordinator: Kernel;
    const mode = scenario.effectMode;
    if (mode === undefined) coordinator = new ExecutionCoordinator(options);
    else {
      // Counting test admission and adapter, with no built-in call of their own outside the Kernel's.
      const admission = effectModules.testAdmission.declareTestAdmission("k21.sweep", (view) => {
        counts.decided += 1;
        if (mode.admission === "deny") return "deny";
        if (mode.admission === "reenter" && effects !== null) effects.attemptEffect({ executionId: view.executionId, effectId: view.effectId });
        return "admit";
      });
      const adapter = {
        invoke(_request: unknown, report: { handedOff(): void }): undefined {
          counts.invoked += 1;
          if (mode.adapter === "throw") throw new Error("adapter failed");
          report.handedOff();
          return undefined;
        },
      };
      // K2.2a: a counting operation-contract port answering from the request alone (`mode.contract`).
      const contracts = {
        check(request: { readonly operation: string }): unknown {
          counts.checked += 1;
          if (mode.contract === "refuse") return { verdict: "invalid_input", contract: "sha256-sweep", issues: ["type exact "] };
          if (mode.contract === "unusable") return { verdict: "valid" };
          return request.operation === "unknown" ? { verdict: "unknown_operation" } : { verdict: "valid", contract: "sha256-sweep" };
        },
      };
      const made = effectModules.testAdmission.createTestEffectCoordinator(options, { admission, adapter, contracts: contracts as never, ...(mode.limit === undefined ? {} : { effectsPerOutcome: mode.limit }) });
      coordinator = made.coordinator;
      effects = made.effects;
    }
    const who = harness.caller("fault", "tenant-a");
    const { executionId } = harness.accepted(coordinator.createExecution(who, create()));
    const open = harness.accepted(coordinator.dispatch(who, executionId, { bound: 1 }));
    if (scenario.bare !== true) {
      harness.accepted(coordinator.submitInput(who, { destination: executionId, requestKey: "outside-batch", kind: "update", payload: bytes({ newer: true }) }));
    }
    const env: Env = { kernel: coordinator, driver, who, executionId, open, setupAnswer: null, effects, counts, later: null };
    scenario.setup(env);
    const decide = scenario.callback;
    if (decide !== undefined && hook) {
      const host = driver as { isSafeToReplace?: () => boolean };
      host.isSafeToReplace = () => {
        hooks.enterCallback();
        try {
          host.isSafeToReplace = () => true;
          decide(env);
        } finally {
          hooks.exitCallback();
        }
        return true;
      };
    }
    return env;
  };

  /**
   * The Execution's retained state as far as the boundary can show it: the whole view; the positions
   * the next refusal and the next accepted input receive (neither index is in the view); and what the
   * grant the Driver received at setup can still do (a `continue` Outcome for the setup exchange at its
   * first epoch, presented with that grant), since no grant is in the view either.
   */
  const observe = (env: Env, setupGrant: KernelModule.SubmissionGrant | undefined, probeKeys: readonly string[] = []): State => {
    const view = harness.accepted(env.kernel.inspect(env.who, env.executionId));
    const facadeOf = env.effects;
    const effectsBefore =
      facadeOf === null
        ? null
        : { view: harness.accepted(facadeOf.inspectEffects(env.who, env.executionId)) as unknown as EffectsState["view"], pending: facadeOf.pendingEffects(), calls: { ...env.counts } };
    const refusal = env.kernel.submitInput(env.who, { destination: env.executionId, requestKey: "probe-refusal", kind: 42 as never, payload: bytes(null) });
    if (refusal.ok) throw new Error("the refusal probe was accepted");
    const acceptance = ownerRefused(() => env.kernel.submitInput(env.who, { destination: env.executionId, requestKey: "probe-acceptance", kind: "probe", payload: bytes(null) }));
    let grantAnswer = "no setup grant";
    if (setupGrant !== undefined) {
      const answer = ownerRefused(() => env.kernel.submitOutcome(env.who, outcome(env, { progress: { probe: true } }), setupGrant));
      grantAnswer = typeof answer === "string" ? answer : answer.ok ? `accepted at ${answer.value.receipt.position}` : answer.error.classification;
    }
    // K2.1: the attempt probe runs last, so it changes nothing the probes above see.
    let effectsState: EffectsState | null = null;
    if (facadeOf !== null && effectsBefore !== null) {
      const probe: { answer: unknown; decided: number; invoked: number }[] = [];
      for (const key of probeKeys) {
        const before = { ...env.counts };
        const answer = facadeOf.attemptEffect({ executionId: env.executionId, effectId: effectIdOf(env, key) });
        probe.push({ answer, decided: env.counts.decided - before.decided, invoked: env.counts.invoked - before.invoked });
      }
      effectsState = { ...effectsBefore, probe };
    }
    return {
      view,
      nextRefusal: refusal.error.position,
      nextAcceptance: typeof acceptance === "string" ? acceptance : acceptance.ok ? acceptance.value.receipt.position : acceptance.error.classification,
      setupGrant: grantAnswer,
      effects: effectsState,
    };
  };

  /**
   * K1.3, L-28 (owner choice 06): a probe the state owner refuses, because the record a fault left
   * inside the Outcome apply window breaks the post-state predicate, is observed as that refusal and the
   * rule it names. Any other exception is not an observation.
   */
  const ownerRefused = <T>(probe: () => T): T | string => {
    try {
      return probe();
    } catch (error) {
      const named = error instanceof Error ? /^plan refused: .*\(([PT][0-9]), S[1-5]:/.exec(error.message) : null;
      if (named === null) throw error;
      return `owner refused (${named[1]})`;
    }
  };

  /** The grant the Driver received with the setup exchange's first attempt. */
  const setupGrantOf = (env: Env) => env.driver.submissions[0];

  /** The no-call baseline of a safety-callback scenario: the callback's own decision, with no outer call. */
  const callbackBaseline = (scenario: Scenario): State => {
    const env = fresh(scenario, false);
    const decide = scenario.callback;
    if (decide === undefined) throw new Error(`${scenario.name} has no safety callback`);
    (env.driver as { isSafeToReplace?: () => boolean }).isSafeToReplace = () => true;
    decide(env);
    return observe(env, setupGrantOf(env), scenario.probe);
  };

  /** The refusal a request naming no visible Execution receives, from a clean call. */
  const unnamedRefusal = (): KernelModule.RefusalRecord => {
    const coordinator = new ExecutionCoordinator({ driver: harness.recordingDriver() });
    return harness.refused(coordinator.inspect(harness.caller("fault", "tenant-a"), "no-such-execution"));
  };

  /** The failure reason the Kernel records when a Driver throws a non-string, from a clean call. */
  const deliveryFailure = (): string => {
    const coordinator = new ExecutionCoordinator({ driver: harness.throwingDriver() });
    const who = harness.caller("fault", "tenant-a");
    const { executionId } = harness.accepted(coordinator.createExecution(who, create()));
    harness.accepted(coordinator.dispatch(who, executionId, { bound: 1 }));
    const failure = harness.accepted(coordinator.inspect(who, executionId)).activation?.deliveries[0]?.failure;
    if (typeof failure !== "string") throw new Error("a throwing Driver left no failure reason");
    return failure;
  };

  return { SCENARIOS, fresh, observe, setupGrantOf, callbackBaseline, unnamedRefusal, deliveryFailure };
}
