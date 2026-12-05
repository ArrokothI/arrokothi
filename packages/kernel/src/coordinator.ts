/**
 * The target Kernel coordinator: create, accept input, dispatch, and accept Outcomes.
 *
 * K1.1 built the boundaries `creation.md` and `execution-cycle.md` own up to Outcome acceptance:
 *
 * - one atomic creation per Creation request ID, with the initial input;
 * - post-creation input ingress under the Input ID triple, including refusal of new ordinary
 *   input to a terminal destination;
 * - one atomic dispatch intent that reserves an exact batch and pins the exchange;
 * - ordinary redelivery of that same exchange;
 * - minimum inspection.
 *
 * K1.2 adds Outcome acceptance and what surrounds it:
 *
 * - `submitOutcome`: scope first, then the replay lookup (only a well-formed Activation identity
 *   addresses an accepted Outcome; a missing, malformed or unobservable one matches none and the
 *   proposal continues as fresh), then whole-envelope validation in canonical order — terminal
 *   fence, per-coordinate exchange currency (Activation identity, writer epoch, base revision;
 *   only Kernel state and well-formed coordinates decide an exchange refusal), submission
 *   authority, then content (a malformed identity is a content issue reported with the others) —
 *   then one atomic commit that acknowledges the whole batch, installs progress, records
 *   Emissions, the terminal result and the next state, and gives every Event still unacknowledged
 *   at a `complete` or `fail` its terminal disposition (`B-5`);
 * - `requestTakeover`: the authorized writer-epoch advance within one unresolved exchange;
 * - `recoverExecution`: the recovery hold for unavailable pinned code, and its clearing;
 * - `reportProtocolFailure`: the inspectable hold for a response that could not be classified
 *   (OA-6), never a silent retry.
 *
 * K1.3 adds waits, timers and cancellation:
 *
 * - `submitOutcome` registers an `await`'s wait in the Outcome decision (W-2): Event readiness when an
 *   eligible Event is already queued, its one timeout Event when the deadline is already due, else
 *   `WAITING`; after the replay lookup, a cancelled Execution's proposal loses (CX-6);
 * - `submitInput` wakes a live wait with an eligible input in its own decision (B-6 path B);
 * - `dispatch` refuses `WAITING`, and selects a wait-ended batch by the retired selector at reservation;
 * - `pendingTimers` and `fireTimer`: the host's entries for the deadlines the Kernel holds, resolved
 *   against an injected clock and current state;
 * - `cancelExecution`: one cancellation decision, shared with the Execution deadline's expiry, then a
 *   request to the Driver.
 *
 * K2.1 adds Effect intents, only for a coordinator the internal test factory (`test-admission.ts`)
 * switches into Effect mode; every coordinator the public entry builds stays in K1 mode and refuses an
 * Effect whole, as before. In Effect mode an accepted Outcome's intents and their provisional wait
 * bindings are retained in its replay record, so the commit's one replay-index insert installs them; a
 * host-pumped dispatcher on the internal facade attempts a committed intent once, behind the named test
 * admission, recording the attempt before the adapter runs (designs 01 and 02 of `work/K2.1/`).
 *
 * ## What this coordinator is not
 *
 * It is in memory and process-scoped. Nothing here survives process loss, and this packet makes no
 * durability, isolation, scheduling or Driver-fidelity claim. A persistent profile is K3's; the
 * dispatch intent is written before the Driver is called *because that is the accepted order*, not
 * because this implementation can recover it after a crash.
 *
 * ## Retention, published
 *
 * `creation.md` requires the exact expired-key policy to be published. This profile's policy is:
 * **no creation key and no Input ID ever expires while the coordinator lives, and nothing survives
 * it.** Deduplication is therefore exact for the coordinator's whole lifetime, and no expired-key
 * case exists here. A profile that does expire keys must publish its own policy before enabling
 * expiry, and must keep `evidence.md`'s rule that an expired idempotency key never silently becomes
 * another consequential request. The same holds for what K1.2 retains: accepted-Outcome records,
 * resolved exchanges, Emissions and terminal results are kept for the coordinator's lifetime, so an
 * exact Outcome replay is answered from its record for as long as the coordinator lives
 * (K1.2-DEC-12).
 *
  * ## One Outcome acceptance, one synchronous decision
  *
  * `execution-cycle.md` leaves the transaction mechanism open provided the atomicity is real. Here it
  * is one synchronous call on a single-threaded, in-memory coordinator: every caller-owned field is
  * observed first, every retained decision record the acceptance needs — receipt, Emissions, result,
  * dispositions, resolved exchange, Outcome decision, hold-ending history records, and the retained
  * accepted-Outcome wrapper for replay — is then built from Kernel data only, and only then is
  * accepted state mutated by inserting those prebuilt records, through load-time primitives that no
  * caller observation can have replaced. The apply phase constructs nothing retained; the only
  * post-mutation construction is the returned answer projection spreading the retained decision.
  * The Outcome-acceptance receipt's position is read from the owning Execution's index while building
  * and committed with the rest of the decision in the same synchronous run; no acceptance index
  * advances before the decision's records are complete. No caller code runs between the first check
  * of accepted state and the last mutation, so a reentrant call made from a getter during observation
  * is ordered entirely before this decision's checks (K1.2-DEC-10). This is atomicity within the
  * process, not durability.
  *
  * ## Recovery controls, the same way
  *
  * `recoverExecution`, `reportProtocolFailure` and `requestTakeover` follow the same discipline
  * (amendment 02; review 09 found them mutating the hold first and building its history afterwards).
  * Each observes its request, checks accepted state, then builds everything its decision retains or
  * returns — the new hold, the history record, for a takeover the receipt, Activation and grant, and
  * the answer — from Kernel data only. Only then does it apply the decision: prebuilt records are
  * appended first, and the rest are plain writes of fields the Kernel's records own. No caller code
  * runs and no caller-influenced read happens between the first mutation and the last. For entry,
  * update and declaration clear the apply step is one append followed by writes that call nothing, so
  * even an engine exception cannot separate a hold change from its history record.
  *
  * ## Plans and the state owner (COORD-REFACTOR-01)
  *
  * This class decides; it never writes accepted state. Every Execution record lives in `KernelState`
  * (`state.ts`), which this class reads through read-only readers and changes only by handing it one
  * plan (`plan.ts`) per decision: the decision's records and its answer, all built before `apply` runs.
  * A refusal that names a visible Execution is a plan too. Each plan names the Execution version it was
  * formed against, bound after the method's last caller, host or Driver callback, and the owner refuses a
  * plan whose Execution has changed since. Driver delivery runs after `apply`; a Driver report forms and
  * applies its own plan. The rules above about building before applying are therefore the owner's
  * commit order, and a decision whose build faults commits nothing (owner choice 01).
  */

import type { Activation, ActivationEvent, CancellationRequest, DeliverySettlement, ExecutionDriver, SubmissionGrant } from "./driver.ts";
import {
  ADAPTER_FAILURE_FALLBACK,
  admissionViewOf,
  attemptIdOf,
  effectIdOf,
  isDeclaredTestAdmission,
  requestOf,
  type ActionAttemptId,
  type ActionReport,
  type EffectAttemptAnswer,
  type EffectBinding,
  type EffectId,
  type EffectIntentRecord,
  type EffectKey,
  type EffectsView,
  type TestAdmission,
} from "./effect-dispatch.ts";
import {
  acceptActivationIdentity,
  acceptIdentityText,
  appendIssue,
  appendIssues,
  boundDiagnostic,
  diagnosticIdentity,
  explainDiagnosticIssues,
  explain,
  hostMember,
  located,
  observeField,
  observeOwn,
  type LocatedIssue,
} from "./envelope.ts";
import {
  captureAttempt,
  captureOutcome,
  captureRecovery,
  explainOutcomeIssues,
  listed,
  type CapturedOutcome,
  type EffectCaptureMode,
  type EffectReference,
  type OutcomeEnvelope,
  type ProtocolFailureReport,
  type RecoveryRequest,
  type TakeoverRequest,
} from "./outcome.ts";
import {
  creationRequestIdKey,
  inputIdKey,
  MISSING_SCOPE_SENTINEL,
  mayReachScope,
  mintReceipt,
  packIdentity,
  type AuthenticatedCaller,
  type CreationRequestId,
  type InputId,
  type Receipt,
} from "./identity.ts";
import type { CancellationView, EmissionView, ExecutionView, MailboxDisposition, RecoveryHistoryRecord, TerminalResultView } from "./inspection.ts";
import { isTerminal, type ExecutionState } from "./lifecycle.ts";
import { operationRequestOf, readContractAnswer, type ContractReading, type OperationCheckRequest } from "./operation-port.ts";
import { appendAllOwn, appendOwn, mapOwn, readAt } from "./own-array.ts";
import {
  holdsOf,
  QUEUED,
  type AcceptedOutcome,
  type ActionAttemptPlan,
  type ActionRefusalPlan,
  type CancellationDecision,
  type CancellationPlan,
  type ControlPlan,
  type CreationAccepted,
  type CreationPlan,
  type DispatchAccepted,
  type DispatchPlan,
  type EntryFacts,
  type ExpiryPlan,
  type HoldState,
  type InputAccepted,
  type InputPlan,
  type LiveWait,
  type LosingOutcomePlan,
  type OutcomeAccepted,
  type OutcomePlan,
  type Readiness,
  type RecoveryDecision,
  type RefusalPlan,
  type ResolvedFacts,
  type RetiredWait,
  type StoredHold,
  type TakeoverAccepted,
  type TakeoverPlan,
  type TimeoutFacts,
  type TimerDiscardPlan,
  type TimerFireAnswer,
  type TimerFireRecord,
  type WaitOutcome,
} from "./plan.ts";
import { UNKNOWN_DESTINATION_REASON, mintRefusal, type RefusalClassification, type RefusalRecord } from "./refusal.ts";
import { err, ok, type Result } from "./result.ts";
import { KernelState, type EntryReader, type ExchangeReader, type ExecutionReader } from "./state.ts";
import { isClock, readClock, type ClockHolder, type ClockReading, type KernelClock } from "./time.ts";
import { acceptCanonicalBytes, type CanonicalValue, type ValueIssue } from "./values.ts";
import { eligible, selectWaitEndedBatch, type AcceptedWait } from "./waits.ts";

/**
 * Load-time references used on paths that run after caller-owned state has been observed.
 *
 * K11-R5-STATE-01: a capture-time side effect (installed while `canonicalize` observes a hostile
 * value) can replace *any* mutable builtin or prototype method before the commit below runs in
 * the same tick — `Map.prototype.set`, `Object.freeze`, `Array.prototype.push/map/filter`, `Set`,
 * and the rest. The serializer sandbox (values.ts) does not cover these
 * because they are not serializer dependencies; yet they decide whether the accepted fact is
 * retained, whether a receipt has a decision behind it, whether an Event is queued, and whether
 * an Activation is actually immutable.
 *
 * The class-closing rule is therefore total, not a per-method blacklist: from the first caller
 * observation until the atomic decision is completely recorded — and on every replay, redelivery
 * and inspection projection of that decision — this module consults **no live global, no live
 * prototype method, no iteration protocol and no promise machinery**. Everything below comes from
 * these load-time references and index loops.
 *
 * K11-R6-STATE-02: *index assignment is not part of that answer.* The previous round replaced the
 * prototype methods with `list[list.length] = item`, on the reading that an index loop plus an
 * ordinary indexed write is an ambient-independent primitive. It is not. An indexed write into a
 * position the list does not own yet is `[[Set]]`, which walks the prototype chain, so an inherited
 * accessor at `Array.prototype["0"]` — installable from the very `options.bound` getter or payload
 * trap this boundary is observing — swallows the write and answers a later read from its own
 * getter. A captured `Array.prototype.push` performs the same `[[Set]]` and then raises `length`
 * anyway, so it is worse rather than better. Dispatch could accept a reserved batch the validated
 * bound did not name, ingress could return an accepted Event with nothing retained behind it, and a
 * freshly built view could describe something the Kernel never recorded.
 *
 * Every Kernel-owned list is therefore built and read as own data through
 * [`own-array.ts`](./own-array.ts), which owns that rule and explains it. Completeness is
 * verifiable mechanically, not by inspection alone: no `new Map/Set`, no
 * `.get/.set/.has/.push/.map/.filter/.slice`, no `for...of`, no array/object-iterator spread, no
 * bare `Object.freeze`/`Promise` and **no ordinary indexed assignment** remains anywhere in this
 * zone outside `own-array.ts`, and `boundary.test.ts` enforces the last two over the zone's
 * executable text. (Object *spread* of plain Kernel records copies own data with
 * `CreateDataPropertyOrThrow` rather than `[[Set]]`, and consults no iterator, so it is kept;
 * array literals are own data at construction for the same reason; Driver-supplied values and the
 * host-authenticated caller are trusted inputs, not caller observations, and are documented where
 * used. Delivery reporting creates no Promise and consults no Promise machinery.)
 *
 * K12C1-R9-HISTORY-01 (amendment 02): *reads are part of the rule too.* A read of a member an
 * object does not own walks the prototype chain just as a write does, so it can return whatever a
 * caller installed on `Object.prototype` — or run it. Review 09 found one: recovery history was built
 * from an options object whose optional `resultingEpoch` the Kernel read back after changing the
 * hold. The zone therefore reads no member its object may not own. Kernel records own every field
 * they declare, because each is built by one literal and only declared required members are read;
 * caller envelopes are read through `observeOwn`; an optional member of a trusted host object (the
 * caller's `controlScopes`, the options' limits, the Driver's `isSafeToReplace`) through `hostMember`,
 * which never answers from a built-in prototype. The evidence is at run time (contract revision 9):
 * the poisoned-prototype sweep runs the maintained scenarios with every member name the zone uses
 * installed as an accessor on the built-in prototypes, and no zone frame may reach one; the
 * fault-injection sweep checks the recovery-control commit order below. `ambient-reads.test.ts` and
 * `control-commits.test.ts` are static regression guards for accidental forms, with stated gaps.
 */
const PrimordialNumberIsInteger = Number.isInteger;
const PrimordialNumberIsSafeInteger = Number.isSafeInteger;
const PrimordialObjectFreeze = Object.freeze;
const PrimordialReflectApply = Reflect.apply;
/** `RangeError` for coordinator configuration misuse, from load time. */
const PrimordialRangeError = RangeError;
/** `Error` for an invariant no reachable state breaks, from load time. */
const PrimordialError = Error;


// -- Requests and accepted answers -------------------------------------------

/** The content of one input Event, independent of which boundary accepts it. */
export interface InputContent {
  readonly kind: string;
  readonly payload: Uint8Array;
  /**
   * The declared input-subscription class, when the producer declares one. An input subscription in a
   * live wait matches it by equality (K1.3, `waits.ts`); `kind` is never matched.
   *
   * Omitting it and passing `undefined` mean the same thing at this request envelope, which is an
   * ordinary TypeScript optional property rather than a boundary value. The content value the Kernel
   * builds and compares simply has no such member, and `values.md` rule 6 then makes "absent" and
   * "present as null" different content - so adding the member on a retry is a conflict.
   */
  readonly subscriptionClass?: string;
}

/**
 * One create request.
 *
 * There is no principal field. The authenticated caller is a separate argument, so no payload can
 * supply or change the namespace a creation key is scoped by.
 */
export interface CreateExecutionRequest {
  /** Caller-chosen text reused when retrying this one intended request. Not a content hash. */
  readonly creationKey: string;
  /** The authority scope the Execution is bound to. The caller must hold it. */
  readonly scope: string;
  readonly definitionRevision: string;
  readonly runtimeContractRevision: string;
  /** The progress codec pinned for this Execution's continuation data. */
  readonly progressCodec: string;
  /** Opaque application authority context, supplied to the Runtime as its execution view. */
  readonly authorityContext: Uint8Array;
  readonly initialInput: InputContent;
  /**
   * K1.3, owner decision 1: an optional Execution deadline, on the injected clock's scale (a safe
   * integer of at least 0). Part of creation's canonical content: an exact retry replays, and an added,
   * removed or changed deadline under the same key conflicts. Immutable after creation.
   *
   * Enforcement is fire-only (owner choice 01, D01-CHK-07): creation never reads the clock, so a
   * deadline already past creates a `READY` Execution; the host fires its timer (`pendingTimers`,
   * `fireTimer`), and the accepted fire cancels the Execution through the same decision as
   * `cancelExecution`. A decision accepted before that fire, an Outcome or a dispatch, may win. A
   * coordinator without a clock refuses the field as `deadline_unsupported`.
   */
  readonly executionDeadline?: number;
}

/** One post-creation input request. */
export interface SubmitInputRequest {
  readonly destination: string;
  /** The producer's request key: the third member of the Input ID triple. */
  readonly requestKey: string;
  readonly kind: string;
  readonly payload: Uint8Array;
  readonly subscriptionClass?: string;
}

export interface DispatchOptions {
  /** The implementation-owned batch bound. `B-1`: at least one. */
  readonly bound: number;
}

/**
 * Names one deadline the Kernel holds, for `fireTimer` (K1.3).
 *
 * A timer is identified by its Execution, its kind and its wait generation (`null` for the Execution
 * deadline). The key carries no deadline that matters: the Kernel's persisted deadline alone decides
 * due-ness, and `fireTimer` reads no member but these three. For a generation that expired at
 * registration, which `pendingTimers()` never lists, the key is formed from the accepted decision:
 * `{ executionId, kind: "wait_deadline", generation: answer.wait.generation }`.
 */
export type TimerKey =
  | { readonly executionId: string; readonly kind: "wait_deadline"; readonly generation: number }
  | { readonly executionId: string; readonly kind: "execution_deadline"; readonly generation: null };

/** One deadline the Kernel would honour now, as `pendingTimers()` lists it; it fires as its key. */
export type PendingTimer = TimerKey & { readonly deadline: number };

/** The fire answer, re-exported with the plans that carry it. */
export type { TimerFireAnswer, WaitOutcome } from "./plan.ts";

/** The accepted answers live with the plans that carry them (`plan.ts`); they are re-exported unchanged. */
export type { CreationAccepted, DispatchAccepted, InputAccepted, OutcomeAccepted, RecoveryDecision, TakeoverAccepted } from "./plan.ts";

export interface CoordinatorOptions {
  readonly driver: ExecutionDriver;
  /**
   * The declared maximum number of unacknowledged Events one Execution's mailbox may hold.
   *
   * `creation.md`: "Capacity limits refuse ingress before acknowledgment." Only an accepted Outcome
   * acknowledges an Event, so a mailbox at capacity stays at capacity until one does.
   */
  readonly mailboxCapacity?: number;
  /**
   * The declared maximum number of Emissions one Outcome may carry (K1.2-DEC-9).
   *
   * `output.md`: if capacity cannot retain newly promised output, refuse Outcome acceptance before
   * commit, never accept and then drop. This is an operational bound of the in-process binding, not
   * a semantic value limit: an over-limit Outcome is refused as `capacity_exhausted`, and its values
   * are not judged invalid. Default 256.
   */
  readonly emissionsPerOutcome?: number;
  /**
   * The host's clock (K1.3): the Kernel's only source of time (`time.ts`).
   *
   * A trusted host object like the Driver. Validated at construction: its own chain, never a built-in
   * prototype, must supply a callable `now`. Without a clock the coordinator honours no deadline: an
   * Outcome whose wait has a deadline is refused (`deadline_unsupported`). The Kernel has no scheduler:
   * a wait already due when it registers expires in that Outcome's decision (W-2), while a live wait's
   * deadline and the Execution deadline take effect only when the host calls `fireTimer` and the fire
   * is accepted.
   */
  readonly clock?: KernelClock;
}

const DEFAULT_MAILBOX_CAPACITY = 1_024;

const DEFAULT_EMISSIONS_PER_OUTCOME = 256;

/** The protocol-failure diagnostic used when the report carried none a person could read. */
const PROTOCOL_FAILURE_FALLBACK = "no readable diagnostic was supplied";

/**
 * Bounded total diagnostic for one delivery report (KC1-ARCH-1).
 *
 * The settlement reason is Driver-supplied data observed after caller-owned state has run in
 * the same tick, so reading it must invoke nothing: no `Error`/`message` property read, no
 * `String()` coercion, no `then` assimilation. A primitive string reason retains at most its
 * first 1,024 UTF-16 code units through the captured slice; every other value — objects,
 * string objects, numbers, accessors, revoked Proxies, thenables — collapses to the fixed
 * text. The retained string is a fresh primitive, so later caller mutation cannot alter
 * inspection. This limit is operational diagnostics, independent of canonical
 * boundary-value limits. The rule itself lives in `envelope.ts`, which K1.2's protocol-failure
 * report shares.
 */
const DELIVERY_FAILURE_FALLBACK = "Driver delivery failed";

const describeDeliveryFailure = (reason: unknown): string => boundDiagnostic(reason, DELIVERY_FAILURE_FALLBACK);

/**
 * Settles one delivery attempt from its first report: `delivered()`, `failed(reason)`, or a throwing
 * `deliver`, which is an implicit failure report.
 *
 * The report is a plan of its own, formed and applied in one synchronous run. A row that is no longer
 * pending has already been settled by an earlier report, which wins. Bounding the reason invokes nothing
 * (KC1-ARCH-1), so no other report can interleave between the check and the commit. A report whose plan
 * cannot be built changes nothing and leaves the row pending (owner choice 01).
 */
const settle = (
  state: KernelState,
  executionId: string,
  activationId: string,
  attempt: number,
  status: "delivered" | "failed",
  reason: unknown,
): void => {
  const basis = (state.find(executionId) as ExecutionReader).version;
  if (state.deliveryStatus(executionId, activationId, attempt) !== "pending") return;
  const failure = status === "failed" ? describeDeliveryFailure(reason) : null;
  state.apply(PrimordialObjectFreeze({ kind: "settlement", executionId, basis, activationId, attempt, status, failure }));
};

/**
 * K2.1: settles one action attempt from its first report: `handedOff()`, `failed(reason)`, or a throwing
 * `invoke`, which is an implicit failure. The capability names its exact attempt, so a report can settle
 * only that row, never another Effect's pending attempt, even after the Execution ended (design 02 § 6).
 * Bounding the reason invokes nothing; a report whose plan cannot be built changes nothing.
 */
const reportAttempt = (
  state: KernelState,
  executionId: string,
  effectId: EffectId,
  attemptId: ActionAttemptId,
  handoff: "handed_off" | "failed",
  reason: unknown,
): void => {
  const basis = (state.find(executionId) as ExecutionReader).version;
  if ((state.find(executionId) as ExecutionReader).attemptHandoff(attemptId) !== "pending") return;
  const failure = handoff === "failed" ? boundDiagnostic(reason, ADAPTER_FAILURE_FALLBACK) : null;
  state.apply(PrimordialObjectFreeze({ kind: "action_report", executionId, basis, attemptId, effectId, handoff, failure }));
};

/** A trusted adapter as installation reads it: `invoke` is resolved on its own chain (`hostMember`). */
interface AdapterHolder {
  readonly invoke?: unknown;
}

/** K2.2a: an operation-contract port as installation reads it: `check` is resolved on its own chain. */
interface ContractsHolder {
  readonly check?: unknown;
}

/** K2.1: a coordinator's Effect mode, installed once by the internal test factory. */
interface EffectMode {
  readonly admission: TestAdmission;
  readonly adapter: AdapterHolder;
  /** K2.2a: the operation-contract port, and its `check`, resolved on its own chain at installation. */
  readonly contracts: ContractsHolder;
  readonly check: (...args: never[]) => unknown;
  /** The adapter's `invoke`, resolved on its own chain at installation. */
  readonly invoke: (...args: never[]) => unknown;
  readonly limit: number;
  /** Effects whose admission callback is running (design 02 § 5): a call guard, not accepted state. */
  readonly guard: AdmissionGuard;
}

/**
 * One running admission callback, linked to the one it runs inside. The guard is pushed and popped by
 * plain writes only, so no intercepted built-in can fault between them and leave it set: it is cleared
 * on every exit (design 02 § 5).
 */
interface AdmissionFrame {
  readonly key: string;
  readonly previous: AdmissionFrame | null;
}

interface AdmissionGuard {
  top: AdmissionFrame | null;
}

/** K2.1: what the internal test factory reaches the coordinator's private Effect machinery through. */
export interface EffectAccess {
  readonly install: (coordinator: ExecutionCoordinator, admission: TestAdmission, adapter: AdapterHolder, contracts: ContractsHolder, limit: number) => void;
  readonly inspect: (coordinator: ExecutionCoordinator, caller: AuthenticatedCaller, executionId: string) => Result<EffectsView, RefusalRecord>;
  readonly pending: (coordinator: ExecutionCoordinator) => EffectKey[];
  readonly attempt: (coordinator: ExecutionCoordinator, key: EffectKey) => EffectAttemptAnswer;
}

let effectAccess: EffectAccess | null = null;

/** K2.1: the internal installer and facade access. `index.ts` does not re-export it. */
export const effectModeAccess = (): EffectAccess => {
  if (effectAccess === null) throw new PrimordialError("Effect mode access is not initialized");
  return effectAccess;
};

const NO_INTENTS: readonly EffectIntentRecord[] = PrimordialObjectFreeze([] as EffectIntentRecord[]);
const NO_BINDINGS: readonly EffectBinding[] = PrimordialObjectFreeze([] as EffectBinding[]);
const UNKNOWN_EFFECT: EffectAttemptAnswer = PrimordialObjectFreeze({ attempted: false as const, reason: "unknown_effect" as const });
const REFUSED: EffectAttemptAnswer = PrimordialObjectFreeze({ attempted: false as const, reason: "refused" as const });
const CONTRACT_UNAVAILABLE: EffectAttemptAnswer = PrimordialObjectFreeze({ attempted: false as const, reason: "contract_unavailable" as const });
const UNUSABLE_CONTRACT: ContractReading = PrimordialObjectFreeze({ kind: "unusable" as const });

/**
 * K1.2-DEC-14: whether the caller holds control power over `scope`.
 *
 * `evidence.md`: inspection privilege does not grant re-execution or settlement privilege. Control
 * is a separate power from visibility (`authority.md`: send, inspect, cancel, delegate, read, write
 * and impersonate are separate powers). The host supplies both lists as trusted authentication
 * context; the Kernel enforces the distinction.
 *
 * Full scan with no early exit, mirroring `mayReachScope`: work depends only on the list length,
 * never on where a match sits: callers with and without control authority cost the same number
 * of comparisons for the same list length.
 */
const mayControlScope = (caller: AuthenticatedCaller, scope: string): boolean => {
  // `controlScopes` is optional, so an ordinary read of a caller that has none reached
  // `Object.prototype`: residue pollution left by an earlier observation granted control power the
  // host never gave (amendment 02). `hostMember` answers from the caller's own chain only.
  const controls = hostMember(caller, "controlScopes") as readonly string[] | undefined;
  if (controls === undefined) return false;
  let allowed = false;
  for (let index = 0; index < controls.length; index += 1) {
    if (controls[index] === scope) allowed = true;
  }
  return allowed;
};

/**
 * K1.3: whether the caller holds cancel power over `scope` (`cancelScopes`; design check 01 Q1).
 *
 * `authority.md` lists cancel as a separate power. Visibility, `controlScopes` (the three exchange
 * controls) and a submission grant each authorize something else, and none of them cancels. Read
 * through `hostMember` like `controlScopes`, with the same full scan.
 */
const mayCancelScope = (caller: AuthenticatedCaller, scope: string): boolean => {
  const cancels = hostMember(caller, "cancelScopes") as readonly string[] | undefined;
  if (cancels === undefined) return false;
  let allowed = false;
  for (let index = 0; index < cancels.length; index += 1) {
    if (cancels[index] === scope) allowed = true;
  }
  return allowed;
};

/** The exact CX-6 reason, which the K0.2 fixture compares verbatim. */
const CANCELLATION_CONFLICT_REASON = "cancellation accepted before Outcome acceptance";

/** One cancellation's records, built from Kernel data for either cause (design 01 § 9). */
interface CancellationFacts {
  readonly endAt: readonly number[];
  readonly ending: MailboxDisposition;
  readonly record: CancellationView;
  readonly retired: RetiredWait | null;
  readonly history: readonly RecoveryHistoryRecord[];
  readonly request: CancellationRequest;
}

/**
 * The one cancellation decision both causes make (lifecycle § Cancellation order; CX-6, B-5).
 *
 * Every queued Event, the open exchange's reserved batch and any queued timeout included, gets the
 * B-5 terminal disposition; nothing is acknowledged. The open exchange ends unacknowledged and is named
 * in the record. A live wait retires as `cancellation`; readiness is discarded with the state. Each
 * hold on the open exchange contributes an `ended_by_cancellation` record. The record takes the next
 * acceptance position, with no receipt. Reads Kernel state only.
 */
function cancellationOf(record: ExecutionReader, cause: "explicit" | "execution_deadline", actorNamespace: string, actorScope: string): CancellationFacts {
  const endAt: number[] = [];
  const ended: string[] = [];
  for (let index = 0; index < record.mailboxLength; index += 1) {
    const entry = record.entryAt(index);
    if (entry.disposition.kind !== "queued") continue;
    appendOwn(endAt, index);
    appendOwn(ended, entry.eventId);
  }
  const ending: MailboxDisposition = PrimordialObjectFreeze({
    kind: "terminal" as const,
    reason:
      cause === "explicit"
        ? "Execution ended as CANCELLED before this Event was acknowledged"
        : "Execution ended as CANCELLED (its Execution deadline expired) before this Event was acknowledged",
  });
  const exchange = record.activation;
  const live = record.wait;
  const retired: RetiredWait | null =
    live === null
      ? null
      : PrimordialObjectFreeze({
          generation: live.generation,
          registeredBy: live.registeredBy,
          declaration: live.declaration,
          deadline: live.deadline,
          retiredBy: "cancellation" as const,
          endingEventId: null,
        });
  const history: RecoveryHistoryRecord[] = [];
  const authority = cause === "explicit" ? ("cancellation" as const) : ("execution_deadline" as const);
  // Code hold first, as inspection lists them (K1.2-DEC-18).
  const endHold = (hold: StoredHold | null): void => {
    if (exchange === null || hold === null) return;
    appendOwn(
      history,
      PrimordialObjectFreeze({
        activationId: exchange.activation.activationId,
        writerEpoch: exchange.activation.writerEpoch,
        cause: hold.cause,
        transition: "ended_by_cancellation" as const,
        authority,
        reason: `the Execution was cancelled, ending the exchange and the hold that had reported: ${hold.reason}`,
        actorNamespace,
        actorScope,
      }),
    );
  };
  if (exchange !== null) {
    endHold(exchange.codeHold);
    endHold(exchange.protocolFailureHold);
  }
  const endedExchange =
    exchange === null
      ? null
      : PrimordialObjectFreeze({
          activationId: exchange.activation.activationId,
          writerEpoch: exchange.activation.writerEpoch,
          baseProgressRevision: exchange.activation.baseProgressRevision,
          batch: exchange.batch,
          dispatchReceipt: exchange.receipt,
        });
  const facts: CancellationView = PrimordialObjectFreeze({
    cause,
    actorNamespace,
    actorScope,
    position: record.nextAcceptancePosition,
    endedExchange,
    retiredGeneration: live === null ? null : live.generation,
    terminalDispositions: PrimordialObjectFreeze(ended),
  });
  const request: CancellationRequest = PrimordialObjectFreeze({
    executionId: record.executionId,
    cause,
    attempt: exchange === null ? null : PrimordialObjectFreeze({ activationId: exchange.activation.activationId, writerEpoch: exchange.activation.writerEpoch }),
  });
  return PrimordialObjectFreeze({ endAt: PrimordialObjectFreeze(endAt), ending, record: facts, retired, history: PrimordialObjectFreeze(history), request });
}

/**
 * Reads back an exchange's code hold with the full union type.
 *
 * A hold check earlier in the same call narrows `exchange.codeHold` to null for the rest of that
 * flow, but a Driver/host callback in between may have replaced it synchronously. Reading through
 * this helper restores the full `StoredHold | null` union so post-callback revalidation honors a
 * newly established hold (K1.2-DEC-19) instead of acting on the earlier observation.
 */
const currentHoldOf = (exchange: ExchangeReader): StoredHold | null => exchange.codeHold;

/**
 * Reads back an Execution's unresolved exchange with the full union type, for the same reason: an
 * earlier check narrows `record.activation` to `null`, but the reader is live and `apply` has just
 * installed the exchange that check found absent.
 */
const exchangeOf = (record: ExecutionReader): ExchangeReader | null => record.activation;

/**
 * Mints one attempt-bound submission grant (K1.2-DEC-20).
 *
 * One grant per writer-epoch attempt, frozen at mint. The Kernel hands it to the Driver with the
 * Activation and requires that same reference back on `submitOutcome`; identity comparison makes a
 * forged look-alike, however faithfully copied from inspection, fail. Grants carry the attempt
 * coordinates as readable fields for Driver/test routing, but those fields authorize nothing — only
 * reference identity against the exchange's current grant does.
 */
const mintSubmission = (executionId: string, activationId: string, writerEpoch: number): SubmissionGrant =>
  PrimordialObjectFreeze({ executionId, activationId, writerEpoch });

/**
 * The ID of a wait generation's one timeout Event: a pure function of the Execution and generation,
 * so a second timeout for one generation would collide by construction (W-9). The generation is
 * packed as decimal text: `packIdentity` takes text only.
 */
const timeoutEventIdOf = (executionId: string, generation: number): string => `timeout-${packIdentity([executionId, `${generation}`])}`;

/**
 * K1.2-DEC-18: the history record of one accepted control decision that enters, updates or clears
 * a hold by declaration, built from Kernel-owned data.
 *
 * Every field arrives as a positional argument and is installed by the literal, so the frozen record
 * owns exactly the fields it declares and building it reads no member of anything. K12C1-R9-HISTORY-01:
 * the previous helper took an options object whose type declared `resultingEpoch?` and read that field
 * back. Entry, update and declaration-clear callers omitted it, so the read reached `Object.prototype`,
 * where a getter on the control request could have installed a number, a caller-owned object or a
 * throwing accessor — after the hold had already changed. A takeover clear is the one decision with a
 * resulting epoch, and it has its own builder below. The authority is always `control`: only the three
 * control commands, which checked control power, reach these builders.
 */
const holdHistoryRecord = (
  activationId: string,
  writerEpoch: number,
  cause: RecoveryHistoryRecord["cause"],
  transition: "entered" | "updated" | "cleared_by_declaration",
  reason: string,
  actorNamespace: string,
  actorScope: string,
): RecoveryHistoryRecord =>
  PrimordialObjectFreeze({ activationId, writerEpoch, cause, transition, reason, authority: "control" as const, actorNamespace, actorScope });

/** K1.2-DEC-18: a takeover's `cleared_by_takeover` record, the only one that owns `resultingEpoch`. */
const takeoverHistoryRecord = (
  activationId: string,
  supersededEpoch: number,
  reason: string,
  actorNamespace: string,
  actorScope: string,
  resultingEpoch: number,
): RecoveryHistoryRecord =>
  PrimordialObjectFreeze({
    activationId,
    writerEpoch: supersededEpoch,
    cause: "protocol_failure" as const,
    transition: "cleared_by_takeover" as const,
    reason,
    authority: "control" as const,
    actorNamespace,
    actorScope,
    resultingEpoch,
  });

/**
 * One recovery-control decision's holds and history record, planned before anything changes
 * (amendment 02).
 *
 * `recoverExecution` and `reportProtocolFailure` plan the exchange's holds after the decision and
 * the one history record that explains the change, from Kernel data only, and build their answer
 * from the plan. Only then does the state owner apply it, appending the record before writing the
 * holds (`KernelState`'s control arm).
 */
interface ControlCommit extends HoldState {
  readonly history: RecoveryHistoryRecord;
}

/** What one timer fire resolved to, before it is recorded: an expiry carries its decision's records. */
interface ResolvedFire {
  readonly result: TimerFireRecord["result"];
  readonly reason: string;
  readonly timeoutEventId: string | null;
  readonly expiry: { readonly timeout: TimeoutFacts; readonly retired: RetiredWait; readonly readiness: Readiness } | null;
}

/**
 * Resolves a fire of the Execution deadline against current state and one reading (design 01 § 7):
 * no deadline or another terminal state is `stale`; a cancellation this deadline already made is
 * `duplicate`; a nonterminal Execution is `clock_unavailable`, `not_due`, or `cancelled` once the
 * reading reaches the deadline. Enforcement is fire-only (owner choice 01): nothing else expires it.
 */
function resolveExecutionFire(record: ExecutionReader, reading: ClockReading): ResolvedFire {
  const deadline = record.executionDeadline;
  if (deadline === null) return discarded("stale", "this Execution has no Execution deadline", null);
  if (isTerminal(record.state)) {
    const cancelled = record.cancellation;
    if (cancelled !== null && cancelled.cause === "execution_deadline") return discarded("duplicate", "the Execution deadline already cancelled this Execution", null);
    return discarded("stale", `the Execution already ended as ${record.state}`, null);
  }
  if (!reading.usable) return discarded("clock_unavailable", "the clock gave no usable reading", null);
  if (reading.now < deadline) return discarded("not_due", `Execution deadline ${deadline} is after the reading ${reading.now}`, null);
  return PrimordialObjectFreeze({ result: "cancelled" as const, reason: `Execution deadline ${deadline} reached at reading ${reading.now}`, timeoutEventId: null, expiry: null });
}

/** A fire with no logical change. */
const discarded = (result: Exclude<TimerFireRecord["result"], "expired" | "cancelled">, reason: string, timeoutEventId: string | null): ResolvedFire =>
  PrimordialObjectFreeze({ result, reason, timeoutEventId, expiry: null });

/**
 * Resolves a fire of wait generation `named` against the Execution's current state and one reading
 * (design 01 § 7, addendum 01 § A5). The first matching rule decides; only the live generation of a
 * `WAITING` Execution whose deadline the reading has reached expires. Reads Kernel state only.
 */
function resolveWaitFire(record: ExecutionReader, named: number, reading: ClockReading): ResolvedFire {
  if (named > record.registrations) return discarded("stale", "generation never issued", null);
  const live = record.wait;
  const isLive = live !== null && live.generation === named;
  const retired = isLive ? null : record.retiredWait(named);
  const deadline = live !== null && isLive ? live.deadline : retired === null ? null : retired.deadline;
  if (deadline === null) return discarded("stale", "generation had no deadline", null);
  if (retired !== null && retired.retiredBy === "deadline") {
    return discarded("duplicate", "generation already expired; its one timeout Event stands", retired.endingEventId);
  }
  if (live === null || !isLive || record.state !== "WAITING") {
    return discarded("stale", retired !== null && retired.retiredBy === "event" ? "generation already ended by an eligible Event" : "generation already ended by cancellation", null);
  }
  if (!reading.usable) return discarded("clock_unavailable", "the clock gave no usable reading", null);
  if (reading.now < deadline) return discarded("not_due", `deadline ${deadline} is after the reading ${reading.now}`, null);
  const timeoutEventId = timeoutEventIdOf(record.executionId, named);
  const timeout: TimeoutFacts = PrimordialObjectFreeze({
    eventId: timeoutEventId,
    destination: record.executionId,
    generation: named,
    deadline,
    acceptancePosition: record.nextAcceptancePosition,
  });
  const retiredNow: RetiredWait = PrimordialObjectFreeze({
    generation: named,
    registeredBy: live.registeredBy,
    declaration: live.declaration,
    deadline,
    retiredBy: "deadline" as const,
    endingEventId: timeoutEventId,
  });
  const readiness: Readiness = PrimordialObjectFreeze({ species: "deadline" as const, generation: named, selector: live.declaration, timeoutEventId });
  return PrimordialObjectFreeze({
    result: "expired" as const,
    reason: `deadline ${deadline} reached at reading ${reading.now}`,
    timeoutEventId,
    expiry: PrimordialObjectFreeze({ timeout, retired: retiredNow, readiness }),
  });
}

// -- Accepting content -------------------------------------------------------

/**
 * One request's content, validated root by root and reduced to a comparable identity.
 *
 * **Each field is its own boundary-value root.** `values.md` is explicit that a root is measured
 * independently and that "the enclosing envelope is not an extra aggregate size root", so the
 * payload is checked against the four limits on its own rather than inside a wrapper object. Packing
 * the fields into one object first would have made a payload of exactly 1 MiB, or of exactly depth
 * 32, fail the limit it is supposed to pass.
 *
 * Identity is then the injective packing of the parts, not the canonical form of a wrapper: equal
 * identity means equal kind, equal logical payload and the same presence and value of a subscription
 * class. Absent and present are separate parts, so a retry that adds `subscriptionClass` conflicts
 * rather than silently matching - `values.md` rule 6 makes those different content.
 */
interface AcceptedInput {
  readonly kind: string;
  readonly payload: CanonicalValue;
  readonly subscriptionClass: string | null;
  readonly identity: string;
}

function acceptInputContent(content: InputContent, prefix: string): Result<AcceptedInput, ValueIssue[]> {
  const issues: ValueIssue[] = [];
  // The request envelope is caller-owned state: observe each field once and reuse that same
  // observation for validation, retention and identity. Re-reading `content.kind` for validation
  // and again for packing would let a shifting envelope validate as one kind and bind as another.
  const kindField = observeField(content, "kind", `${prefix}kind`, issues);
  const payloadField = observeField(content, "payload", `${prefix}payload`, issues);
  const payload = payloadField.ok ? acceptCanonicalBytes(payloadField.observed) : null;
  const subscriptionField = observeField(content, "subscriptionClass", `${prefix}subscriptionClass`, issues);
  if (!kindField.ok || !payloadField.ok || payload === null || !subscriptionField.ok) return err(issues);
  const kindObserved: unknown = kindField.observed;
  const subscriptionObserved: unknown = subscriptionField.observed;
  const hasSubscription = subscriptionObserved !== undefined;
  // `kind` and `subscriptionClass` are packed into this input's content identity, so they are held
  // to the identity-text rule rather than only to the boundary-value rules.
  const kindOk = acceptIdentityText(kindObserved, `${prefix}kind`, issues);
  if (!payload.ok) appendIssues(issues, located(payload.issues, `${prefix}payload`));

  let subscriptionClass: string | null = null;
  if (hasSubscription) {
    if (acceptIdentityText(subscriptionObserved, `${prefix}subscriptionClass`, issues)) {
      subscriptionClass = subscriptionObserved as string;
    }
  }

  if (!kindOk || !payload.ok || issues.length > 0) return err(issues);
  const kind = kindObserved as string;
  return ok({
    kind,
    payload: payload.value,
    subscriptionClass,
    identity: packIdentity([
      kind,
      payload.value.canonical,
      subscriptionClass === null ? "absent" : "present",
      subscriptionClass ?? "",
    ]),
  });
}

/** The complete creation content a Creation request ID binds. */
interface AcceptedCreation {
  readonly scope: string;
  readonly definitionRevision: string;
  readonly runtimeContractRevision: string;
  readonly progressCodec: string;
  readonly authorityContext: CanonicalValue;
  readonly initialInput: AcceptedInput;
  readonly executionDeadline: number | null;
  readonly identity: string;
}

function acceptCreationContent(
  request: CreateExecutionRequest,
  validatedScope: string,
  deadlineSupported: boolean,
): Result<AcceptedCreation, ValueIssue[]> {
  const issues: ValueIssue[] = [];
  // Each of these is packed into the creation content identity, so each is identity text.
  // Observed once: `request.scope` itself is the caller-supplied `validatedScope` (checked before
  // authorization in `createExecution` and reused here so auth and binding cannot see two scopes).
  const definitionField = observeField(request, "definitionRevision", "definitionRevision", issues);
  const runtimeField = observeField(request, "runtimeContractRevision", "runtimeContractRevision", issues);
  const codecField = observeField(request, "progressCodec", "progressCodec", issues);
  if (!definitionField.ok || !runtimeField.ok || !codecField.ok) return err(issues);
  const definitionObserved: unknown = definitionField.observed;
  const runtimeObserved: unknown = runtimeField.observed;
  const codecObserved: unknown = codecField.observed;
  const scalars: [string, unknown][] = [
    ["definitionRevision", definitionObserved],
    ["runtimeContractRevision", runtimeObserved],
    ["progressCodec", codecObserved],
  ];
  let scalarsOk = true;
  // Index loop, not destructuring iteration: `for...of` consults the ambient `Symbol.iterator`.
  for (let scalarIndex = 0; scalarIndex < scalars.length; scalarIndex += 1) {
    // `scalars` is complete at its literal construction above, so this is an own read; array
    // literals install their elements with `CreateDataPropertyOrThrow`, never `[[Set]]`.
    const scalar = scalars[scalarIndex] as [string, unknown];
    if (!acceptIdentityText(scalar[1], scalar[0], issues)) scalarsOk = false;
  }
  const authorityField = observeField(request, "authorityContext", "authorityContext", issues);
  const authorityContext = authorityField.ok ? acceptCanonicalBytes(authorityField.observed) : null;
  const initialField = observeField(request, "initialInput", "initialInput", issues);
  if (!authorityField.ok || authorityContext === null || !initialField.ok) return err(issues);
  const initialObserved: unknown = initialField.observed;
  if (!authorityContext.ok) appendIssues(issues, located(authorityContext.issues, "authorityContext"));
  const initialInput =
    initialObserved !== undefined && initialObserved !== null && typeof initialObserved === "object"
      ? acceptInputContent(initialObserved as InputContent, "initialInput.")
      : (() => {
          appendIssue(issues, { path: "initialInput", code: "unsupported_form", message: "expected input content" });
          return err([] as ValueIssue[]) as Result<AcceptedInput, ValueIssue[]>;
        })();
  if (!initialInput.ok) appendIssues(issues, initialInput.error);
  // K1.3: the optional Execution deadline, observed once like every other creation field.
  const deadlineField = observeField(request, "executionDeadline", "executionDeadline", issues);
  const deadlineObserved: unknown = deadlineField.observed;
  let executionDeadline: number | null = null;
  if (deadlineField.ok && deadlineObserved !== undefined) {
    if (typeof deadlineObserved !== "number" || !PrimordialNumberIsSafeInteger(deadlineObserved) || deadlineObserved < 0) {
      appendIssue(issues, { path: "executionDeadline", code: "unsupported_form", message: "expected a safe integer of at least 0" });
    } else if (!deadlineSupported) {
      appendIssue(issues, { path: "executionDeadline", code: "deadline_unsupported", message: "this coordinator has no clock, so it cannot honour an Execution deadline" });
    } else {
      executionDeadline = deadlineObserved;
    }
  }

  if (!scalarsOk || !authorityContext.ok || !initialInput.ok || !deadlineField.ok || issues.length > 0) return err(issues);
  const definitionRevision = definitionObserved as string;
  const runtimeContractRevision = runtimeObserved as string;
  const progressCodec = codecObserved as string;
  return ok({
    scope: validatedScope,
    definitionRevision,
    runtimeContractRevision,
    progressCodec,
    authorityContext: authorityContext.value,
    initialInput: initialInput.value,
    executionDeadline,
    // A seventh part only when a deadline is present, so every identity without one is unchanged. Part
    // counts are part of the length-prefixed packing, so six and seven parts never collide.
    identity:
      executionDeadline === null
        ? packIdentity([validatedScope, definitionRevision, runtimeContractRevision, progressCodec, authorityContext.value.canonical, initialInput.value.identity])
        : packIdentity([
            validatedScope,
            definitionRevision,
            runtimeContractRevision,
            progressCodec,
            authorityContext.value.canonical,
            initialInput.value.identity,
            `${executionDeadline}`,
          ]),
  });
}

// -- The coordinator ---------------------------------------------------------

export class ExecutionCoordinator {
  readonly #driver: ExecutionDriver;
  readonly #mailboxCapacity: number;
  readonly #emissionsPerOutcome: number;
  /** The host's clock, or `null`: then no deadline is honoured (K1.3). */
  readonly #clock: ClockHolder | null;
  /** Every Execution record: read through readers, changed only by `apply` (COORD-REFACTOR-01). */
  readonly #state = new KernelState();
  /** K2.1: `null` is K1 mode, the only mode the public constructor makes. */
  #effects: EffectMode | null = null;

  // K2.1: the private Effect machinery is reached only through this accessor, which `index.ts` does not
  // re-export; it adds no prototype or static property (owner choice 01, decision 4).
  static {
    effectAccess = PrimordialObjectFreeze({
      install: (coordinator: ExecutionCoordinator, admission: TestAdmission, adapter: AdapterHolder, contracts: ContractsHolder, limit: number): void => {
        coordinator.#installEffects(admission, adapter, contracts, limit);
      },
      inspect: (coordinator: ExecutionCoordinator, caller: AuthenticatedCaller, executionId: string): Result<EffectsView, RefusalRecord> =>
        coordinator.#inspectEffects(caller, executionId),
      pending: (coordinator: ExecutionCoordinator): EffectKey[] => coordinator.#pendingEffects(),
      attempt: (coordinator: ExecutionCoordinator, key: EffectKey): EffectAttemptAnswer => coordinator.#attemptEffect(key),
    });
  }
  // K11-R12-ID-01: there is deliberately no coordinator-wide acceptance counter, execution
  // counter or event counter here. A single mutable sequence shared across Executions, callers
  // and boundaries turns one principal's own receipt into an oracle for decisions taken in
  // scopes it cannot observe: every accepted boundary and every refusal used to increment one
  // `#acceptancePosition`, and the resulting number was exposed as `Receipt.position` and
  // embedded in `Receipt.token`. Ordering therefore lives on the owning Execution record
  // (`nextAcceptancePosition`/`nextRefusalPosition` in `state-records.ts`), Execution and Event identities are
  // pure functions of the request identity that named them, and receipt tokens name the owning
  // Execution plus its own acceptance index. Nothing one Execution's evidence exposes advances
  // when an unrelated Execution is accepted or refused.

  constructor(options: CoordinatorOptions) {
    // Both limits are optional options, read through `hostMember`: an ordinary read of an omitted
    // one reached `Object.prototype`, where residue pollution declared a limit nobody configured
    // (amendment 02). A declared limit is published by the host, never discovered in ambient state.
    const capacity = hostMember(options, "mailboxCapacity") ?? DEFAULT_MAILBOX_CAPACITY;
    if (!PrimordialNumberIsInteger(capacity) || (capacity as number) < 1) {
      // A configuration error, not a protocol refusal: creation accepts its initial input as part of
      // one atomic decision, so a capacity below one would declare a limit the first Execution
      // necessarily breaks.
      throw new PrimordialRangeError(`mailboxCapacity must be an integer of at least 1, received ${typeof capacity === "number" ? `${capacity}` : typeof capacity}`);
    }
    const emissionLimit = hostMember(options, "emissionsPerOutcome") ?? DEFAULT_EMISSIONS_PER_OUTCOME;
    if (!PrimordialNumberIsInteger(emissionLimit) || (emissionLimit as number) < 1) {
      // A configuration error for the same reason: a declared limit is published, not discovered.
      throw new PrimordialRangeError(
        `emissionsPerOutcome must be an integer of at least 1, received ${typeof emissionLimit === "number" ? `${emissionLimit}` : typeof emissionLimit}`,
      );
    }
    // Optional like the limits, so read through `hostMember`: a clock only ambient state supplies is no
    // clock. A supplied clock is checked here once, as configuration; its readings are checked per call.
    const clock = hostMember(options, "clock");
    const holder: ClockHolder | null = clock !== null && typeof clock === "object" ? clock : null;
    if (clock !== undefined && (holder === null || !isClock(holder))) {
      throw new PrimordialRangeError("clock must be an object whose own chain supplies a callable now()");
    }
    this.#driver = options.driver;
    this.#mailboxCapacity = capacity as number;
    this.#emissionsPerOutcome = emissionLimit as number;
    this.#clock = holder;
  }

  /**
   * Creates one Execution, or returns the one this Creation request ID already named.
   *
   * The three lost-response rows in `creation.md` are one lookup: nothing committed commits now; a
   * committed-then-lost response returns the already-created Execution and its retained decision;
   * a caller repeating a response it already saw gets that same answer again. Changing the content
   * under a key is a conflict rather than an update, and a second intentional run needs a fresh key
   * even when its content is identical.
   *
   * Validation runs before the key lookup on purpose. An invalid request cannot be a replay of an
   * accepted one - accepted content is always valid - so reporting exactly why it is invalid is
   * strictly more informative than reporting a conflict.
   */
  createExecution(caller: AuthenticatedCaller, request: CreateExecutionRequest): Result<CreationAccepted, RefusalRecord> {
    // K11-R3-ID-03: contract revision 4 requires every request-naming field, including `scope`,
    // to be text before it is packed into an identity. A non-text or malformed-Unicode scope is
    // `malformed_value` naming `scope`, even when the caller is also unauthorized for it — so scope
    // text validation precedes authorization. Only scope moves before auth: the remaining identity
    // fields stay after auth so an unauthorized caller receives no field-validity oracle beyond the
    // scope it named. Authorization still precedes the key lookup, following
    // `execution-cycle.md`'s acceptance step 1: scope access before inspecting or disclosing
    // anything. A caller whose scope was revoked after it created an Execution is refused here
    // rather than handed back the retained decision. The envelope is caller-owned state, so `scope`
    // is observed once here and that same observation is reused for validation, authorization,
    // binding and the record below — never re-read.
    const scopeIssues: ValueIssue[] = [];
    const scopeField = observeField(request, "scope", "scope", scopeIssues);
    if (!scopeField.ok) {
      return err(this.#refusal("malformed_value", `creation content is not an acceptable boundary value: ${explain(scopeIssues)}`, null));
    }
    const scopeObserved: unknown = scopeField.observed;
    if (!acceptIdentityText(scopeObserved, "scope", scopeIssues)) {
      return err(this.#refusal("malformed_value", `creation content is not an acceptable boundary value: ${explain(scopeIssues)}`, null));
    }
    const scope = scopeObserved as string;
    if (!mayReachScope(caller, scope)) {
      return err(this.#refusal("unauthorized_scope", `caller cannot create an Execution in authority scope "${scope}"`, null));
    }

    // The creation key is not content — it never joins the content identity — but it is the text
    // the Creation request ID is packed from, so it is held to the same identity-text rule. Both are
    // checked before either is reported, so one call names every reason the request was refused.
    // Observed once and reused for the lookup/binding below for the same single-observation reason.
    const keyIssues: ValueIssue[] = [];
    const creationKeyField = observeField(request, "creationKey", "creationKey", keyIssues);
    const keyOk = creationKeyField.ok && acceptIdentityText(creationKeyField.observed, "creationKey", keyIssues);
    const content = acceptCreationContent(request, scope, this.#clock !== null);
    if (!keyOk || !content.ok) {
      // No spread: spread iteration consults the ambient `Symbol.iterator`, which content
      // observation in the same tick may have replaced.
      const issues: ValueIssue[] = [];
      appendIssues(issues, keyIssues);
      if (!content.ok) appendIssues(issues, content.error);
      return err(this.#refusal("malformed_value", `creation content is not an acceptable boundary value: ${explain(issues)}`, null));
    }
    const creationKeyText = creationKeyField.observed as string;

    const creationRequestId: CreationRequestId = PrimordialObjectFreeze({
      producerNamespace: caller.namespace,
      scope,
      requestKey: creationKeyText,
    });
    const existing = this.#state.findCreation(creationRequestIdKey(creationRequestId));
    if (existing !== null) {
      if (existing.creationIdentity === content.value.identity) {
        return ok({
          executionId: existing.executionId,
          receipt: existing.creationReceipt,
          replayed: true,
          initialEventId: existing.initialEventId,
        });
      }
      return err(
        this.#refusal(
          "duplicate_conflict",
          `creation key "${creationKeyText}" already names Execution ${existing.executionId} with different content; a second intentional run needs a fresh key`,
          existing,
        ),
      );
    }

    // K11-R15-ID-01: the initial Event is accepted by the creation boundary, not by ingress, so
    // its identity lives in the creation-key domain rather than in the post-creation Input-ID
    // domain. Indexing it under `(namespace, executionId, creationKeyText)` would plant a row that
    // `submitInput` constructs for every later ingress request: the creating producer could never
    // reuse its own creation-key text as a genuine ingress key (equal content replaying a
    // creation-boundary receipt through the ingress boundary, different content refused as a
    // conflict for input it never submitted). The Creation request ID and the Input ID
    // triple are two different scoping constructs in `identity.md`; nothing reserves the
    // creation-key text inside the producer's ingress key space. `byInputId` therefore indexes
    // post-creation ingress entries only, and the initial Event ID derives from the Creation request ID
    // under a prefix no ingress Event ID can carry. Creation retry still resolves through
    // `byCreationRequestId`; the triple on the entry below is retained creation provenance for
    // inspection, not an ingress address.
    //
    // K11-R12-ID-01: both identities remain pure functions of the request identity that named
    // them — the Creation request ID for the Execution and its initial Event — so neither
    // encodes how many unrelated Executions or Events already exist. Creation is always this
    // Execution's first acceptance, hence position 1; the record below continues its own index
    // at 2.
    const executionId = `execution-${creationRequestIdKey(creationRequestId)}`;
    const receipt = mintReceipt("creation", 1, executionId);
    const initialInputId: InputId = PrimordialObjectFreeze({
      producerNamespace: caller.namespace,
      destination: executionId,
      requestKey: creationKeyText,
    });
    const eventId = `event-creation-${creationRequestIdKey(creationRequestId)}`;

    // Accepted content is immutable, so what is retained is the sealed copy validation made, never
    // the caller's own object. An application that keeps editing the value it passed in cannot change
    // what the Kernel accepted, and an observer cannot edit it through an inspection view.
    const initial = content.value.initialInput;

    const entry: EntryFacts = PrimordialObjectFreeze({
      eventId,
      inputId: initialInputId,
      contentIdentity: initial.identity,
      kind: initial.kind,
      payload: initial.payload,
      subscriptionClass: initial.subscriptionClass,
      acceptancePosition: 1,
      // The initial input is accepted by the creation boundary, in the same atomic decision, so it
      // carries that boundary's receipt rather than minting a second one for the same decision.
      receipt,
    });

    // The whole decision is one plan; the state owner publishes the record under both keys with
    // load-time primitives (K11-R5-STATE-01). The initial Event is deliberately *not* indexed in the
    // post-creation ingress domain (K11-R15-ID-01 above). There is no record yet, so the basis is 0.
    const answer = ok({ executionId, receipt, replayed: false, initialEventId: eventId });
    const plan: CreationPlan = PrimordialObjectFreeze({
      kind: "creation",
      executionId,
      basis: 0,
      creationRequestId,
      scope: content.value.scope,
      definitionRevision: content.value.definitionRevision,
      runtimeContractRevision: content.value.runtimeContractRevision,
      progressCodec: content.value.progressCodec,
      authorityContext: content.value.authorityContext,
      executionDeadline: content.value.executionDeadline,
      creationIdentity: content.value.identity,
      receipt,
      initial: entry,
      answer,
    });
    this.#state.apply(plan);
    return answer;
  }

  /**
   * Accepts one post-creation input under its Input ID triple.
   *
   * The order of the checks is the contract, not a convenience:
   *
   * 1. Resolve the destination for this caller. An Execution outside the caller's scope answers
   *    exactly as one that does not exist, so a refusal cannot be used to discover it.
   * 2. Validate the content, for the same reason creation validates first.
   * 3. Look up the Input ID. An exact replay returns the recorded disposition without creating a
   *    second Event; different content under that identity is a conflict that mutates nothing. This
   *    lookup precedes the terminal check deliberately: `creation.md` refuses *new ordinary input*
   *    to a terminal Execution, and a replay of input accepted before it ended is not new.
   * 4. Refuse new ordinary input to a terminal Execution. This is a third answer: not a queued
   *    Event, and not a `B-5` terminal disposition.
   * 5. Refuse before any acknowledgment when the mailbox is at its declared capacity.
   */
  submitInput(caller: AuthenticatedCaller, request: SubmitInputRequest): Result<InputAccepted, RefusalRecord> {
    // Total destination observation (K11-R16-ID-01), from the envelope's own data only
    // (R3-BLOCKING): the envelope is caller-owned, so reading it can throw, and a prototype above
    // it must not answer a missing destination. An unreadable destination matches no minted
    // Execution ID and is answered exactly as a missing one, disclosing nothing.
    const destinationSeen = observeOwn(request, "destination");
    if (destinationSeen.threw) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const record = this.#visible(caller, destinationSeen.observed as string);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));

    // The producer request key is the third member of the Input ID triple, so it is identity text
    // for the same reason the creation key is. `destination` needs no such check: a non-text
    // destination simply matches no minted Execution ID and has already been answered above as an
    // unknown destination, which discloses nothing. Observed once and reused below so validation
    // and binding cannot see two keys.
    const keyIssues: ValueIssue[] = [];
    const requestKeyField = observeField(request, "requestKey", "requestKey", keyIssues);
    const keyOk = requestKeyField.ok && acceptIdentityText(requestKeyField.observed, "requestKey", keyIssues);
    const content = acceptInputContent(request, "");
    // The last caller observation is above: the decision below is planned against this version.
    const basis = record.version;
    if (!keyOk || !content.ok) {
      const issues: ValueIssue[] = [];
      appendIssues(issues, keyIssues);
      if (!content.ok) appendIssues(issues, content.error);
      return err(this.#refusal("malformed_value", `input content is not an acceptable boundary value: ${explain(issues)}`, record));
    }
    const requestKey = requestKeyField.observed as string;

    const inputId: InputId = PrimordialObjectFreeze({
      producerNamespace: caller.namespace,
      destination: record.executionId,
      requestKey,
    });
    const existing = record.inputEntry(inputIdKey(inputId));
    if (existing !== null) {
      if (existing.contentIdentity === content.value.identity) {
        return ok({
          eventId: existing.eventId,
          // Only ingress entries are indexed by Input ID, and each carries its receipt.
          receipt: existing.receipt as Receipt,
          replayed: true,
          acceptancePosition: existing.acceptancePosition,
          disposition: existing.disposition,
        });
      }
      return err(
        this.#refusal(
          "duplicate_conflict",
          `input key "${requestKey}" from this producer already names Event ${existing.eventId} with different content; input identity is immutable`,
          record,
        ),
      );
    }

    if (isTerminal(record.state)) {
      return err(
        this.#refusal(
          "terminal_destination",
          `Execution ${record.executionId} ended as ${record.state}; new ordinary input is refused rather than queued`,
          record,
        ),
      );
    }

    // Counted with an index loop: content observation above runs caller traps in the same tick,
    // which can replace `Array.prototype.filter` before this line runs.
    let unacknowledged = 0;
    for (let index = 0; index < record.mailboxLength; index += 1) {
      if (record.entryAt(index).disposition.kind === "queued") unacknowledged += 1;
    }
    if (unacknowledged >= this.#mailboxCapacity) {
      return err(
        this.#refusal(
          "capacity_exhausted",
          `Execution ${record.executionId} already holds ${unacknowledged} unacknowledged Events, at the declared capacity of ${this.#mailboxCapacity}`,
          record,
        ),
      );
    }

    const eventId = `event-${inputIdKey(inputId)}`;
    // B-6 path B: an eligible input accepted while `WAITING` retires the live generation in this same
    // decision and records Event readiness. Only this entry needs testing: every Event queued at
    // registration was tested then, every later one by its own ingress decision, entries and selectors
    // are immutable, and nothing but a terminal decision changes a disposition while `WAITING`. An
    // input accepted in `READY` or `RUNNING` creates no readiness (B-8).
    const live: LiveWait | null = record.state === "WAITING" ? record.wait : null;
    const wakes = live !== null && eligible(live.declaration, { sourceCategory: "application_input", subscriptionClass: content.value.subscriptionClass });
    const woken: RetiredWait | null =
      live === null || !wakes
        ? null
        : PrimordialObjectFreeze({
            generation: live.generation,
            registeredBy: live.registeredBy,
            declaration: live.declaration,
            deadline: live.deadline,
            retiredBy: "event" as const,
            endingEventId: eventId,
          });
    const readiness: Readiness | null =
      live === null || !wakes ? null : PrimordialObjectFreeze({ species: "event" as const, generation: live.generation, selector: live.declaration, timeoutEventId: null });
    // The receipt's position is read here and consumed by the commit with the rest of the decision:
    // a build that faults consumes no position (owner choice 01).
    const position = record.nextAcceptancePosition;
    const receipt = mintReceipt("input_ingress", position, record.executionId);
    const entry: EntryFacts = PrimordialObjectFreeze({
      eventId,
      inputId,
      contentIdentity: content.value.identity,
      kind: content.value.kind,
      payload: content.value.payload,
      subscriptionClass: content.value.subscriptionClass,
      // One accepted decision carries one acceptance number: the mailbox entry shares the
      // receipt's position rather than consuming a second one.
      acceptancePosition: receipt.position,
      receipt,
    });
    // The state owner installs the entry and the receipt as own data (`appendOwn`, never `.push` or
    // an indexed write): payload capture above ran caller traps in this tick that may have installed
    // an inherited accessor at exactly the next index name, and a swallowed write would return an
    // accepted Event ID and receipt with nothing behind them (K11-R6-STATE-02).
    const answer = ok({
      eventId,
      receipt,
      replayed: false,
      acceptancePosition: entry.acceptancePosition,
      disposition: QUEUED,
    });
    const plan: InputPlan = PrimordialObjectFreeze({ kind: "input", executionId: record.executionId, basis, entry, woken, readiness, answer });
    this.#state.apply(plan);
    return answer;
  }

  /**
   * Accepts one dispatch intent and hands the Activation to the Driver without waiting for it.
   *
   * The intent - the pinned exchange, the reserved batch and the current attempt - is recorded as
   * one decision *before* anything is sent, so it is reconstructible even if the send is lost. The
   * reservation pins the batch and acknowledges none of it: those Events stay unacknowledged and
   * keep their own dispositions, which is what makes "reservation is not acknowledgment" observable
   * rather than asserted.
   *
   * `deliver` is called with a fresh reporting capability and the Kernel does not wait for a
   * report. A Driver that never reports holds up nothing: another Execution on this same
   * coordinator dispatches while the first exchange is unresolved.
   */
  dispatch(caller: AuthenticatedCaller, executionId: string, options: DispatchOptions): Result<DispatchAccepted, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));

    // K11-R4-DISP-01: `options` is caller-owned JavaScript state. The bound is observed exactly
    // once into a local; validation, refusal reporting and batch selection all use that one
    // observation. Reading `options.bound` three times lets a shifting getter validate as `1`
    // and select as `0`, accepting a request under one value and committing under another.
    // The integer test itself is the load-time reference: the observation (a getter) can replace
    // the global before validation runs in the same tick. A non-object envelope has no bound to
    // observe and is refused the same way, rather than throwing a `TypeError` out of the boundary.
    // K11-R16-ID-01: the read itself can also throw (a revoked envelope, a throwing `bound`
    // getter). That failure is an invalid bound, reported without stringifying caller state.
    // R3-BLOCKING: the read is own-only, so ambient `Object.prototype`/`Array.prototype` state
    // cannot answer a missing bound, and an array envelope (`[]`) owns none.
    let boundObserved: unknown = undefined;
    let boundUninspectable = false;
    if (options !== null && typeof options === "object") {
      const seen = observeOwn(options, "bound");
      if (seen.threw) boundUninspectable = true;
      else boundObserved = seen.observed;
    }
    // The last caller observation is above: the decision below is planned against this version.
    const basis = record.version;
    if (!PrimordialNumberIsInteger(boundObserved) || (boundObserved as number) < 1) {
      // Only numbers are interpolated: anything else failing validation may be an object whose
      // `toString` trap throws, and the refusal reason must not invoke it.
      const received = boundUninspectable ? "an uninspectable value" : typeof boundObserved === "number" ? `${boundObserved}` : typeof boundObserved;
      return err(
        this.#refusal(
          "invalid_batch_bound",
          `batch bound must be an integer of at least 1, received ${received}; a Runtime dispatched with an unbounded-below batch cannot be told why it was activated`,
          record,
        ),
      );
    }
    const bound = boundObserved as number;
    if (isTerminal(record.state)) {
      return err(this.#refusal("terminal_destination", `Execution ${record.executionId} ended as ${record.state} and is not dispatched`, record));
    }
    if (record.activation !== null) {
      return err(
        this.#refusal(
          "exchange_unresolved",
          `Activation ${record.activation.activation.activationId} is still unresolved; one Execution has at most one Activation authorized to commit`,
          record,
        ),
      );
    }
    if (record.state === "WAITING") {
      return err(
        this.#refusal(
          "not_ready",
          `Execution ${record.executionId} is WAITING; nothing is selected or dispatched until an eligible Event or its deadline ends the wait`,
          record,
        ),
      );
    }

    // The batch is the acceptance-order prefix of exactly the validated length: the same `bound`
    // observation that passed validation selects, with no second read of the envelope. The state
    // owner builds the prefix with an index loop rather than `filter`/`slice`, so a getter side
    // effect that replaced an `Array.prototype` method before selection runs cannot change which
    // Events the validated bound names, and installs each selected entry as the list's own data
    // (`appendOwn`), never with `selected[selected.length] = entry`.
    //
    // K11-R6-STATE-02: that last part is the whole counterexample, and it needs no payload at all.
    // A `bound` getter that returns `1` and installs an inherited setter at `Array.prototype["0"]`
    // leaves an ordinary write with nowhere to land: the setter runs, no element is created, and the
    // Kernel accepts a dispatch intent whose reserved batch is empty while a queued Event was
    // available under a validated bound of one. `appendOwn` is `[[DefineOwnProperty]]`, so the
    // accessor is not on the path.
    //
    // The intent is frozen through the load-time reference and its member arrays are built with
    // index loops: a capture-time (or bound-getter) side effect may have replaced live
    // `Object.freeze`/`Array.prototype.map` before these lines run, which would hand the Driver a
    // mutable exchange whose later mutation reappears on redelivery (K11-R5-STATE-01).
    //
    // Wait-ended readiness selects differently (`waits.md` § Selecting): from the Events queued *at
    // this reservation*, by the retired selector, mandatory member first (`waits.ts`). The selector is
    // evaluated here, never at the wake, so an eligible arrival since then is a candidate.
    const readiness = record.readiness;
    let carriedEvents: ActivationEvent[];
    if (readiness === null) {
      carriedEvents = record.queuedEvents(bound);
    } else {
      const queued: EntryReader[] = [];
      const queuedAt: number[] = [];
      for (let index = 0; index < record.mailboxLength; index += 1) {
        const entry = record.entryAt(index);
        if (entry.disposition.kind !== "queued") continue;
        appendOwn(queued, entry);
        appendOwn(queuedAt, index);
      }
      const positions = selectWaitEndedBatch(queued, readiness, bound);
      if (positions === null) {
        throw new PrimordialError(`invariant: the mandatory member of Execution ${record.executionId}'s wait-ended batch is not queued`);
      }
      carriedEvents = mapOwn(positions, (position: number) => record.activationEventAt(readAt(queuedAt, position) as number));
    }
    const batchIds: string[] = mapOwn(carriedEvents, (event: ActivationEvent) => event.eventId);
    // The Activation count and the receipt's position are read here and consumed by the commit:
    // a build that faults consumes neither (owner choice 01).
    const activationsMinted = record.activationsMinted + 1;
    const activationId = `${record.executionId}/activation-${activationsMinted}`;
    const position = record.nextAcceptancePosition;
    const receipt = mintReceipt("dispatch_intent", position, record.executionId);
    const activation: Activation = PrimordialObjectFreeze({
      executionId: record.executionId,
      activationId,
      // A new exchange starts its own attempt ordering at 1. `identity.md` leaves whether the
      // counter resets across Activations to the implementation; this binding restarts it
      // (K1.1-DEC-2, carried as K1.2-DEC-5). Only an advance within one unresolved exchange is
      // constrained, and only an accepted takeover (`requestTakeover`) makes one.
      writerEpoch: 1,
      baseProgressRevision: record.progressRevision,
      runtimeContractRevision: record.runtimeContractRevision,
      definitionRevision: record.definitionRevision,
      progressCodec: record.progressCodec,
      acceptedProgress: record.acceptedProgress,
      events: PrimordialObjectFreeze(carriedEvents),
      executionView: record.authorityContext,
    });
    // One submission grant for this exchange's first attempt (K1.2-DEC-20): handed to the Driver
    // with the Activation and required back on `submitOutcome`. Redelivery reuses it; only a
    // takeover replaces it.
    const submission = mintSubmission(record.executionId, activationId, 1);
    const batch = PrimordialObjectFreeze(batchIds);
    const answer = ok({
      activationId,
      writerEpoch: activation.writerEpoch,
      baseProgressRevision: activation.baseProgressRevision,
      batch,
      receipt,
      redelivered: false,
    });
    const plan: DispatchPlan = PrimordialObjectFreeze({
      kind: "dispatch",
      executionId: record.executionId,
      basis,
      activationsMinted,
      receipt,
      activation,
      submission,
      batch,
      answer,
    });
    this.#state.apply(plan);
    this.#deliver(exchangeOf(record) as ExchangeReader);
    return answer;
  }

  /**
   * Re-sends the unresolved exchange unchanged.
   *
   * `execution-cycle.md`'s retry-versus-takeover table: an ordinary delivery retry keeps the same
   * Activation ID, the same writer epoch and the same pinned semantic input. Nothing is re-selected:
   * "New mailbox arrivals cannot replace the batch under an existing Activation ID", so an Event
   * accepted after reservation stays queued and out of this batch until the exchange resolves.
   *
   * No accepted state changes, so this mints no new receipt: it returns the dispatch intent's.
   */
  redeliver(caller: AuthenticatedCaller, executionId: string): Result<DispatchAccepted, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));

    const intent = record.activation;
    if (intent === null) {
      return err(
        this.#refusal(
          "no_unresolved_exchange",
          `Execution ${record.executionId} has no unresolved Activation to redeliver`,
          record,
        ),
      );
    }
    // A recovery-held exchange "cannot safely continue" (`state.md`), and resending it is
    // continuing it. The hold is lifted by its own recovery decision, never by a resend (OA-6:
    // never a silent retry).
    const hold = intent.codeHold ?? intent.protocolFailureHold;
    if (hold !== null) {
      return err(
        this.#refusal(
          "recovery_held",
          `Activation ${diagnosticIdentity(intent.activation.activationId)} is recovery-held and is not redelivered: ${hold.reason}`,
          record,
        ),
      );
    }

    // The answer describes the attempt this call resent. Built before the Driver runs: a Driver that
    // reenters with a takeover replaces the exchange's current attempt, and reading it back
    // afterwards would report an attempt this call never delivered.
    const resent = intent.activation;
    const receipt = intent.receipt;
    const answer = ok({
      activationId: resent.activationId,
      writerEpoch: resent.writerEpoch,
      baseProgressRevision: resent.baseProgressRevision,
      batch: intent.batch,
      receipt,
      redelivered: true,
    });
    this.#deliver(intent);
    return answer;
  }

  /** A complete, freshly built snapshot. Reading acknowledges nothing and mutates nothing. */
  inspect(caller: AuthenticatedCaller, executionId: string): Result<ExecutionView, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    return ok(record.inspection());
  }

  /**
   * Execution IDs this caller may see, in creation order.
   *
   * Scoped like every other read: an Execution outside the caller's authority scope is absent here
   * for the same reason `inspect` refuses it. Each record costs one full `mayReachScope` scan, so
   * per-record work is uniform and reveals nothing about any specific hidden ID beyond the visible
   * list itself. Total work is necessarily linear in the number of Executions — listing must look
   * at each record to decide visibility — so this method does not claim timing independence from
   * corpus size. What it does not do is branch on the content of any particular hidden record or
   * reveal a hidden ID through its shape: the returned list contains exactly the visible IDs.
   */
  visibleExecutions(caller: AuthenticatedCaller): readonly string[] {
    return this.#state.visibleExecutionIds(caller);
  }

  // -- Outcome acceptance (K1.2) ---------------------------------------------

  /**
   * Accepts one Runtime proposal whole, returns the decision already made for it, or refuses it whole.
   *
   * `execution-cycle.md` fixes the order, and each step is here for a reason it states:
   *
   * 1. **Authenticate and scope** before anything else is read (OA-1). `executionId` is the one field
   *    read first, because scoping needs it; a hidden Execution answers exactly as a missing one.
   *    The caller must still reach the Execution's scope: the submission grant below is an additional
   *    requirement, never a substitute for visibility.
   * 2. **Look for an already accepted Outcome** under this Activation ID, before fresh validation
   *    (OA-2). An exact duplicate returns the original decision and receipt, with no mutation, even
   *    after the exchange resolved, the next one started or the Execution ended. Any other content
   *    under that identity is a conflict, never a merge. Neither path accepts anything, so neither
   *    requires the submission grant; both answer from retained evidence the caller could inspect.
   * 3. **Validate the whole envelope** (OA-3): not terminal; the Activation, writer epoch and base
   *    revision the envelope names are the unresolved exchange's own; then the attempt's submission
   *    grant (K1.2-DEC-20); then the content. Any failure refuses the whole proposal and leaves the
   *    exchange open for a corrected one (K1.2-DEC-2). Stale/terminal currency keeps its existing
   *    refusal vocabulary, so takeover fencing is unchanged: only a proposal that is current yet
   *    grant-less is refused as `unauthorized_submission`.
   * 4. **Commit** everything in one decision (OA-4): acknowledge the whole batch, install progress,
   *    record Emissions, the terminal result and the next state, and give each Event still
   *    unacknowledged at `complete` or `fail` its terminal disposition (`B-5`).
   * 5. **Return** the receipt.
   *
   * An Outcome is a proposal from the Runtime answering the Activation the Driver delivered — never
   * from bare inspection. The submission grant handed to the Driver with the current attempt must be
   * presented back here by reference identity; inspected coordinates alone authorize nothing.
   *
   * Every caller observation happens before step 2's lookup, so a getter that reenters the Kernel
   * is ordered before this decision's checks rather than inside them (K1.2-DEC-10). A refusal is
   * recorded and returned; the Kernel never redelivers or retries on its own (OA-5).
   */
  submitOutcome(
    caller: AuthenticatedCaller,
    envelope: OutcomeEnvelope,
    submission: SubmissionGrant,
  ): Result<OutcomeAccepted, RefusalRecord> {
    const executionSeen = observeOwn(envelope, "executionId");
    if (executionSeen.threw) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const record = this.#visible(caller, executionSeen.observed as string);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));

    // Single Activation-identity observation, before capture and the replay lookup (DEC-10).
    // Only its well-formedness is classified here; a missing, malformed or unobservable identity
    // never addresses an accepted Outcome and never establishes staleness (decision-02).
    const idIssues: LocatedIssue[] = [];
    const activationField = observeField(envelope, "activationId", "activationId", idIssues);
    const identityUsable = activationField.ok && acceptActivationIdentity(activationField.observed, "activationId", idIssues);
    const activationId = activationField.observed as string;
    // Content is captured before the lookup: an exact duplicate is equal captured content, and
    // nothing after this line reads the caller's envelope again. Capture stays eager before
    // authority (DEC-10); it may compute content diagnostics, but on a refusal reached before
    // submission authority succeeds they neither decide the refusal nor are returned or retained
    // (K12-R13-DOC-01).
    const effects = this.#effects;
    // K2.1: a fresh holder capture writes the Effect over-capacity into (Effect mode only).
    const effectCapture: EffectCaptureMode | null = effects === null ? null : { limit: effects.limit, overCapacity: null };
    const capture = captureOutcome(envelope as object, this.#emissionsPerOutcome, this.#clock !== null, effectCapture);
    const effectsOverCapacity = effectCapture === null ? null : effectCapture.overCapacity;
    // W-2 step 3's one accepted-time observation (CL-3), read only for a complete `await` whose wait has
    // a deadline, and read here: after capture, before the replay lookup and every state check, so a
    // clock that reenters the coordinator is ordered before this decision like a caller getter
    // (K1.2-DEC-10). The reading decides only step 3. An unusable one refuses the Outcome only when
    // registration reaches step 3; it never overrides a replay, the fences or an eligible Event.
    const awaited: AcceptedWait | null = capture.outcome !== null && capture.outcome.next.step === "await" ? capture.outcome.next.wait : null;
    const reading: ClockReading | null = awaited !== null && awaited.deadline !== null ? readClock(this.#clock) : null;
    // The last caller, host or clock callback is above: the decision below is planned against this version.
    const basis = record.version;

    // Canonical step 2 (execution-cycle.md#outcome-acceptance, DEC-3, decision-02): only a
    // well-formed Activation identity addresses an accepted Outcome. A missing, malformed or
    // unobservable identity matches none, so the proposal proceeds as fresh — never a replay
    // and never a `duplicate_conflict`. A well-formed identity keeps the existing behavior.
    if (identityUsable) {
      const already = record.acceptedOutcome(activationId);
      if (already !== null) {
        if (capture.outcome !== null && capture.outcome.identity === already.identity) {
          return ok({ ...already.decision, replayed: true });
        }
        return err(
          this.#refusal(
            "duplicate_conflict",
            `an Outcome for Activation ${diagnosticIdentity(activationId)} was already accepted with different content; an accepted Outcome is never replaced, merged or patched`,
            record,
          ),
        );
      }
    }

    // CX-6: after the replay lookup (an Outcome accepted before the cancellation still replays) and
    // before every other check, a cancelled Execution's proposal loses whatever its step, epoch, grant
    // or content. A well-formed proposal is indexed by Activation and content identity, so its exact
    // retry gets the same refusal; one with no usable identity or content has nothing to index.
    if (record.state === "CANCELLED") {
      if (identityUsable && capture.outcome !== null) return err(this.#refuseLosing(record, activationId, capture.outcome));
      return err(this.#refusal("cancellation_terminal_conflict", CANCELLATION_CONFLICT_REASON, record));
    }
    if (isTerminal(record.state)) {
      return err(
        this.#refusal(
          "terminal_destination",
          `Execution ${diagnosticIdentity(record.executionId)} ended as ${record.state}; no further Outcome can be accepted for it`,
          record,
        ),
      );
    }
    const intent = record.activation;
    if (intent === null) {
      // No unresolved exchange: refused as `stale_exchange` whatever the identity's shape.
      // A malformed value is never rendered before the content group (decision-02 disclosure).
      if (identityUsable) {
        return err(
          this.#refusal(
            "stale_exchange",
            `Activation ${diagnosticIdentity(activationId)} is not the unresolved exchange of Execution ${diagnosticIdentity(record.executionId)}; an Outcome can answer only the exchange that is open`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "stale_exchange",
          `The proposal's Activation identity was not usable; it is not the unresolved exchange of Execution ${diagnosticIdentity(record.executionId)}; an Outcome can answer only the exchange that is open`,
          record,
        ),
      );
    }
    if (identityUsable && intent.activation.activationId !== activationId) {
      return err(
        this.#refusal(
          "stale_exchange",
          `Activation ${diagnosticIdentity(activationId)} is not the unresolved exchange of Execution ${diagnosticIdentity(record.executionId)}; an Outcome can answer only the exchange that is open`,
          record,
        ),
      );
    }
    // Canonical step 3 (execution-cycle.md#outcome-acceptance, DEC-2, DEC-20, decision-02):
    // exchange currency, then submission authority, then content. Only Kernel state and
    // well-formed coordinates decide an exchange refusal. The Activation identity, writer epoch
    // and base progress revision are each checked independently: when no exchange is unresolved,
    // or a well-formed coordinate does not match the unresolved exchange, the whole proposal is
    // refused as `stale_exchange`, even when another coordinate is missing or malformed and
    // whatever submission authority or content the proposal carries. A missing, malformed or
    // unobservable coordinate never establishes staleness and never prevents another well-formed
    // coordinate from establishing it; it is a content-group refusal after submission authority
    // succeeds (K12-R11-ORDER-01, K12-R9-ORDER-01). A malformed identity skips the replay lookup
    // above and the wrong-Activation comparison here, but never skips the terminal fence, the
    // per-coordinate epoch/base checks, or the grant check below.
    const currentEpoch = intent.activation.writerEpoch;
    const epochForCurrency = capture.epochForCurrency;
    if (epochForCurrency !== null && epochForCurrency !== currentEpoch) {
      if (identityUsable) {
        return err(
          this.#refusal(
            "stale_exchange",
            epochForCurrency < currentEpoch
              ? `Outcome for Activation ${diagnosticIdentity(activationId)}: writer epoch ${epochForCurrency} was superseded by epoch ${currentEpoch}; the superseded attempt commits nothing`
              : `Outcome for Activation ${diagnosticIdentity(activationId)}: writer epoch ${epochForCurrency} has not been issued; the current epoch is ${currentEpoch}`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "stale_exchange",
          epochForCurrency < currentEpoch
            ? `The proposal's Activation identity was not usable; writer epoch ${epochForCurrency} was superseded by epoch ${currentEpoch}; the superseded attempt commits nothing`
            : `The proposal's Activation identity was not usable; writer epoch ${epochForCurrency} has not been issued; the current epoch is ${currentEpoch}`,
          record,
        ),
      );
    }
    const baseForCurrency = capture.baseForCurrency;
    if (baseForCurrency !== null && baseForCurrency !== intent.activation.baseProgressRevision) {
      if (identityUsable) {
        return err(
          this.#refusal(
            "stale_exchange",
            `Outcome for Activation ${diagnosticIdentity(activationId)}: base progress revision ${baseForCurrency} does not match the revision ${intent.activation.baseProgressRevision} this exchange was pinned at`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "stale_exchange",
          `The proposal's Activation identity was not usable; base progress revision ${baseForCurrency} does not match the revision ${intent.activation.baseProgressRevision} this exchange was pinned at`,
          record,
        ),
      );
    }
    // K1.2-DEC-20: attempt-bound submission authority, checked after currency so takeover fencing
    // keeps its stale/terminal vocabulary, and before content (including a malformed identity) so
    // content diagnostics decide a refusal only for the attempt entitled to make it. The grant is
    // compared by reference identity against the exchange's current grant: a forged look-alike, a
    // grant retired by takeover, or no grant at all fails this check. Inspection visibility alone
    // therefore cannot speak as the attempt.
    if (submission !== intent.submission) {
      if (identityUsable) {
        return err(
          this.#refusal(
            "unauthorized_submission",
            `Outcome for Activation ${diagnosticIdentity(activationId)} presents no submission authority for the current attempt at writer epoch ${currentEpoch}; an inspected Activation does not authorize answering it`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "unauthorized_submission",
          `The proposal's Activation identity was not usable; the proposal presents no submission authority for the current attempt at writer epoch ${currentEpoch}; an inspected Activation does not authorize answering it`,
          record,
        ),
      );
    }
    if (capture.overCapacity !== null) {
      if (identityUsable) {
        return err(
          this.#refusal(
            "capacity_exhausted",
            `the Outcome for Activation ${diagnosticIdentity(activationId)} carries ${capture.overCapacity.count} Emissions, above the declared limit of ${capture.overCapacity.limit} per Outcome; nothing of it was accepted`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "capacity_exhausted",
          `The proposal's Activation identity was not usable; the Outcome carries ${capture.overCapacity.count} Emissions, above the declared limit of ${capture.overCapacity.limit} per Outcome; nothing of it was accepted`,
          record,
        ),
      );
    }
    if (effectsOverCapacity !== null) {
      if (identityUsable) {
        return err(
          this.#refusal(
            "capacity_exhausted",
            `the Outcome for Activation ${diagnosticIdentity(activationId)} proposes ${effectsOverCapacity.count} Effects, above the declared limit of ${effectsOverCapacity.limit} per Outcome; nothing of it was accepted`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "capacity_exhausted",
          `The proposal's Activation identity was not usable; the Outcome proposes ${effectsOverCapacity.count} Effects, above the declared limit of ${effectsOverCapacity.limit} per Outcome; nothing of it was accepted`,
          record,
        ),
      );
    }
    // Canonical step 3 content group (decision-02): a missing, malformed or unobservable
    // Activation identity is a content issue, reported together with every other content issue in
    // one `malformed_envelope`. The content group's existing internal order (the Emission-capacity
    // refusal above before `malformed_envelope`) is unchanged.
    if (!identityUsable || capture.outcome === null) {
      const combined: LocatedIssue[] = [];
      appendAllOwn(combined, idIssues);
      appendAllOwn(combined, capture.issues);
      if (identityUsable) {
        return err(
          this.#refusal("malformed_envelope", `Outcome for Activation ${diagnosticIdentity(activationId)} refused whole: ${explainOutcomeIssues(combined)}`, record),
        );
      }
      return err(
        this.#refusal(
          "malformed_envelope",
          `The proposal's Activation identity was not usable; the Outcome is refused whole: ${explainOutcomeIssues(combined)}`,
          record,
        ),
      );
    }
    // K2.1, owner choice 01 decision 7: in Effect mode `complete` is refused while any intent exists.
    // Nothing in K2.1 can give an intent a known disposition, so lifecycle's completion accounting check
    // finds every one outstanding. Temporary: K2.3 replaces it with the disposition check.
    if (effects !== null && capture.outcome.next.step === "complete" && record.intentCount > 0) {
      const obligation: LocatedIssue[] = [];
      appendIssue(obligation, {
        path: "next",
        code: "completion_obligations_outstanding",
        message: `this Execution owns ${record.intentCount} accepted Effect intents with no known disposition; complete is refused`,
      });
      return err(
        this.#refusal("malformed_envelope", `Outcome for Activation ${diagnosticIdentity(activationId)}: its complete step is refused whole: ${explainOutcomeIssues(obligation)}`, record),
      );
    }
    // W-2 step 3 is reached only when no queued Event outside the batch is eligible (step 2 wins the
    // tie); only then does the reading matter, and an unusable one refuses the whole Outcome.
    if (
      awaited !== null &&
      awaited.deadline !== null &&
      (reading === null || !reading.usable) &&
      this.#firstEligibleOutside(record, intent.batch, awaited) === null
    ) {
      return err(
        this.#refusal(
          "clock_unavailable",
          `Outcome for Activation ${diagnosticIdentity(activationId)} registers a wait whose deadline must be compared with the clock, and the clock gave no usable reading; nothing of it was accepted`,
          record,
        ),
      );
    }
    // Completion accounting (`lifecycle.md#completion-is-an-accounting-check`, WS CX-3) is part of
    // this validation. Its first half - a `complete` proposes no new Effect - is CX-3's own rule: K1
    // mode refuses every Effect earlier (EF-1/EF-2), and Effect mode refuses `terminal_step_proposes_effects`
    // in capture. Its second half - every owned action and child has a known disposition - is the
    // Effect-mode `completion_obligations_outstanding` refusal above, conservatively for any intent
    // (owner choice 01, decision 7); K1 mode holds no obligation record. K2.3 replaces it with the
    // disposition check.
    return ok(this.#accept(record, intent, capture.outcome, caller, reading, basis));
  }

  /**
   * Authorizes a replacement attempt at the same unresolved exchange (ID-3, ID-4).
   *
   * The request names the Activation and the epoch it supersedes; only when both are current does
   * one accepted decision advance the epoch by one, keep the Activation ID and the pinned input, and
   * re-record the dispatch intent's current attempt with its receipt. The superseded attempt is fenced
   * the moment this returns: there is no window in which its Outcome is still acceptable. The same
   * exchange is then delivered at the new epoch through a fresh capability.
   *
   * K1.2-DEC-14: the caller must hold control power over the Execution's scope, distinct from
   * inspection visibility. A principal lacking that control authority is refused by this command
   * as `unauthorized_control` with no control-state mutation. A submission grant does not authorize
   * this takeover command.
   *
   * K1.2-DEC-15: the Driver owns the safe-replacement prerequisite. The Kernel rejects every later
   * write from the superseded attempt, but Kernel fencing does not itself stop or exclude superseded
   * native work; the Driver must either exclude that attempt's native work or refuse the takeover.
   * The Kernel advances the epoch only when the Driver's `isSafeToReplace` returns exactly `true`
   * for the current attempt; absent, denied, or throwing means the takeover is refused as
   * `unsafe_replacement` rather than assumed. The Kernel never infers safety from a lease or silence.
   *
   * K1.2-DEC-19: the safety callback is trusted same-process Driver/host code that can synchronously
   * reenter this coordinator (nested takeover, Outcome submission, recovery declaration). State
   * observed before the callback is therefore re-established immediately before commit — same
   * unresolved exchange, same current writer epoch, no terminal state, no code hold — with no
   * further reentrant code between that final validation and the mutations below. An exchange that
   * resolved, advanced, ended, or became held during the callback makes this request refuse
   * (`stale_exchange`, `no_unresolved_exchange`, `terminal_destination`, or `recovery_held`) instead
   * of minting an orphan receipt, delivering another attempt, or overwriting accepted evidence.
   */
  requestTakeover(caller: AuthenticatedCaller, executionId: string, request: TakeoverRequest): Result<TakeoverAccepted, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const control = this.#requireControl(caller, record);
    if (control !== null) return err(control);

    const issues: LocatedIssue[] = [];
    const named = captureAttempt(request, issues);
    if (named === null) {
      return err(this.#refusal("malformed_value", `takeover request is not acceptable: ${explainDiagnosticIssues(issues, false)}`, record));
    }
    const intent = this.#openExchange(record, named.activationId, "take over");
    if (!intent.ok) return intent;
    const exchange = intent.value;
    const currentEpoch = exchange.activation.writerEpoch;
    if (named.writerEpoch !== currentEpoch) {
      return err(
        this.#refusal(
          "stale_exchange",
          `writer epoch ${named.writerEpoch} is not the current epoch ${currentEpoch} of Activation ${diagnosticIdentity(named.activationId)}; a takeover names the attempt it supersedes and advances past it once`,
          record,
        ),
      );
    }
    if (exchange.codeHold !== null) {
      return err(
        this.#refusal(
          "recovery_held",
          `Activation ${diagnosticIdentity(named.activationId)} cannot be taken over while its pinned code is unavailable: ${exchange.codeHold.reason}`,
          record,
        ),
      );
    }
    let safe = false;
    try {
      // `isSafeToReplace` is an optional Driver member. The request observed above may have
      // installed an inherited one on `Object.prototype`, and an ordinary read of a Driver without it
      // answered from there: a safety the Driver never established (amendment 02). `hostMember`
      // resolves the Driver's own member, including one its class supplies, and nothing ambient.
      const establish = hostMember(this.#driver, "isSafeToReplace");
      safe = typeof establish === "function" && PrimordialReflectApply(establish, this.#driver, [exchange.activation]) === true;
    } catch {
      safe = false;
    }
    if (!safe) {
      return err(
        this.#refusal(
          "unsafe_replacement",
          `Activation ${diagnosticIdentity(named.activationId)} cannot be taken over at writer epoch ${currentEpoch}: the Driver did not establish that native continuation is exclusive or otherwise safe to replace; Kernel fencing alone does not stop superseded native work`,
          record,
        ),
      );
    }
    // The safety callback is this method's last callback: the decision below, revalidation included,
    // is planned against this version, and the owner refuses the plan if anything changes after it.
    const basis = record.version;

    // -- K1.2-DEC-19 revalidation: the safety callback above can synchronously reenter this
    // coordinator and replace what was checked (nested takeover advancing the epoch, an Outcome
    // resolving the exchange, a recovery declaration holding it). Re-establish that the same
    // unresolved exchange at the same current epoch still governs, before minting anything. No
    // Driver/host code runs between this block and the commit below.
    if (isTerminal(record.state)) {
      return err(
        this.#refusal(
          "terminal_destination",
          `Execution ${diagnosticIdentity(record.executionId)} ended as ${record.state}; there is no exchange to take over`,
          record,
        ),
      );
    }
    // Readers are fresh windows, so the exchange is compared by its Activation ID: an exchange keeps
    // its ID across takeovers, and a new exchange always has a new one.
    const current = record.activation;
    if (current === null || current.activation.activationId !== exchange.activation.activationId) {
      if (current === null) {
        return err(
          this.#refusal(
            "no_unresolved_exchange",
            `Activation ${diagnosticIdentity(named.activationId)} resolved while establishing safe replacement; there is no unresolved exchange to take over`,
            record,
          ),
        );
      }
      return err(
        this.#refusal(
          "stale_exchange",
          `Activation ${diagnosticIdentity(named.activationId)} is not the unresolved exchange of Execution ${diagnosticIdentity(record.executionId)}`,
          record,
        ),
      );
    }
    if (exchange.activation.writerEpoch !== currentEpoch) {
      return err(
        this.#refusal(
          "stale_exchange",
          `writer epoch ${named.writerEpoch} is not the current epoch ${exchange.activation.writerEpoch} of Activation ${diagnosticIdentity(named.activationId)}; a takeover names the attempt it supersedes and advances past it once`,
          record,
        ),
      );
    }
    // The pre-callback hold check above narrows `exchange.codeHold` to null for the rest of this
    // flow, but the callback may have replaced it synchronously. Read it back through a helper
    // whose declared return type restores the full union, so a hold established during the callback
    // is honored rather than acted on from the earlier no-hold observation.
    const postCallbackHold: StoredHold | null = currentHoldOf(exchange);
    if (postCallbackHold !== null) {
      return err(
        this.#refusal(
          "recovery_held",
          `Activation ${diagnosticIdentity(named.activationId)} cannot be taken over while its pinned code is unavailable: ${postCallbackHold.reason}`,
          record,
        ),
      );
    }

    // -- The decision, built whole before anything changes (amendment 02). The receipt's position is
    // read here and committed below with the rest of the decision, as Outcome acceptance does, so no
    // acceptance index advances before the decision's records and answer exist.
    const writerEpoch = currentEpoch + 1;
    const position = record.nextAcceptancePosition;
    const receipt = mintReceipt("dispatch_intent", position, record.executionId);
    // Same exchange, same pinned input, next attempt: a copy of the frozen Kernel-built Activation
    // with only the epoch changed. Object spread copies own data and consults no prototype.
    const activation: Activation = PrimordialObjectFreeze({ ...exchange.activation, writerEpoch });
    // A fresh submission grant for the new attempt (K1.2-DEC-20): the superseded attempt's grant is
    // retired with it, so the old attempt cannot regain proposal power.
    const submission = mintSubmission(record.executionId, named.activationId, writerEpoch);
    // The failed response came from the superseded attempt; replacing the attempt is the recovery
    // decision OA-6 asks for (K1.2-DEC-7). A code hold is never cleared this way: it refused above.
    const clearedHold: StoredHold | null = exchange.protocolFailureHold;
    const cleared =
      clearedHold === null
        ? null
        : takeoverHistoryRecord(
            named.activationId,
            currentEpoch,
            `takeover to writer epoch ${writerEpoch} cleared the protocol-failure hold: ${clearedHold.reason}`,
            caller.namespace,
            record.scope,
            writerEpoch,
          );
    const answer = ok({
      activationId: named.activationId,
      supersededEpoch: currentEpoch,
      writerEpoch,
      baseProgressRevision: activation.baseProgressRevision,
      batch: exchange.batch,
      receipt,
    });

    // -- The decision, applied by the state owner: the prebuilt records are appended first, then plain
    // writes of fields the records own. The Driver is handed the new attempt only after the whole
    // decision is recorded.
    const plan: TakeoverPlan = PrimordialObjectFreeze({
      kind: "takeover",
      executionId: record.executionId,
      basis,
      receipt,
      cleared,
      activation,
      submission,
      answer,
    });
    this.#state.apply(plan);
    this.#deliver(exchange);
    return answer;
  }

  /**
   * Checks the unresolved exchange's pinned code against what the deployment can run now.
   *
   * The request names the exchange and declares the available Definition revisions, Runtime contract
   * revisions and progress codecs; the Kernel infers none of them (K1.2-DEC-7). When a pin is
   * missing, the exchange is **recovery-held**: still `RUNNING`, with its Activation, batch, progress
   * and revision intact, and a reason naming what is missing. Nothing fresh is presented as restored
   * (PC-5). When every pin is available the code hold clears, and the exchange continues as it was -
   * redelivered or answered - without any new revision. This is exchange handling on an in-memory
   * coordinator, not K3 process-fault recovery, and it claims no persistence.
   *
   * K1.2-DEC-14: declaring availability requires control authority in addition to visibility. A
   * caller lacking it is refused by this command as `unauthorized_control` and changes no hold.
   * Separately, an accepted Outcome bearing the current attempt grant may end the hold (DEC-20).
   *
   * K1.2-DEC-18: each accepted decision that enters, updates, or clears the code hold appends one
   * immutable record to the Execution's recovery history, which survives the hold clearing, the
   * exchange resolving, and the Execution ending. Idempotent duplicates append nothing. The hold,
   * its record and the answer are built before anything changes, then applied together by the
   * state owner (amendment 02).
   */
  recoverExecution(caller: AuthenticatedCaller, executionId: string, request: RecoveryRequest): Result<RecoveryDecision, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const control = this.#requireControl(caller, record);
    if (control !== null) return err(control);

    const issues: LocatedIssue[] = [];
    const captured = captureRecovery(request, issues);
    // The last caller observation is above: the decision below is planned against this version.
    const basis = record.version;
    if (captured === null) {
      return err(this.#refusal("malformed_value", `recovery request is not acceptable: ${explainDiagnosticIssues(issues, false)}`, record));
    }
    const intent = this.#openExchange(record, captured.activationId, "recover");
    if (!intent.ok) return intent;
    const exchange = intent.value;
    const pinned = exchange.activation;

    let missing = "";
    const note = (what: string, value: string): void => {
      missing += `${missing === "" ? "" : "; "}pinned ${what} ${diagnosticIdentity(value)} is unavailable`;
    };
    if (!listed(captured.available.definitionRevisions, pinned.definitionRevision)) note("Definition revision", pinned.definitionRevision);
    if (!listed(captured.available.runtimeContractRevisions, pinned.runtimeContractRevision)) note("Runtime contract revision", pinned.runtimeContractRevision);
    if (!listed(captured.available.progressCodecs, pinned.progressCodec)) note("progress codec", pinned.progressCodec);

    // The whole decision - the holds after it, the history record explaining it, and the answer -
    // is planned from Kernel data before anything changes (amendment 02); the state owner then
    // applies it with one append and two plain writes. A request that changes nothing appends nothing.
    let commit: ControlCommit | null = null;
    if (missing === "") {
      if (exchange.codeHold !== null) {
        const cleared = exchange.codeHold;
        commit = {
          codeHold: null,
          protocolFailureHold: exchange.protocolFailureHold,
          history: holdHistoryRecord(
            pinned.activationId,
            pinned.writerEpoch,
            "pinned_code_unavailable",
            "cleared_by_declaration",
            `compatible code declared available; cleared hold that had reported: ${cleared.reason}`,
            caller.namespace,
            record.scope,
          ),
        };
      }
    } else if (exchange.codeHold === null || exchange.codeHold.reason !== missing) {
      const transition = exchange.codeHold === null ? ("entered" as const) : ("updated" as const);
      const hold: StoredHold = PrimordialObjectFreeze({
        cause: "pinned_code_unavailable" as const,
        reason: missing,
        activationId: pinned.activationId,
        writerEpoch: pinned.writerEpoch,
      });
      commit = {
        codeHold: hold,
        protocolFailureHold: exchange.protocolFailureHold,
        history: holdHistoryRecord(pinned.activationId, pinned.writerEpoch, "pinned_code_unavailable", transition, missing, caller.namespace, record.scope),
      };
    }
    if (commit === null) {
      return ok({ activationId: pinned.activationId, writerEpoch: pinned.writerEpoch, recoveryHolds: holdsOf(exchange), changed: false });
    }
    const answer = ok({ activationId: pinned.activationId, writerEpoch: pinned.writerEpoch, recoveryHolds: holdsOf(commit), changed: true });
    const plan: ControlPlan = PrimordialObjectFreeze({
      kind: "control",
      executionId: record.executionId,
      basis,
      history: commit.history,
      codeHold: commit.codeHold,
      protocolFailureHold: commit.protocolFailureHold,
      answer,
    });
    this.#state.apply(plan);
    return answer;
  }

  /**
   * Holds the unresolved exchange because its current attempt's response could not be classified.
   *
   * OA-6: such a response "ends or holds the exchange under an explicit, inspectable recovery
   * decision" and is "never an infinite silent retry". This binding holds (K1.2-DEC-8): lifecycle
   * transitions come only from accepted decisions, and none has been accepted. The hold names the
   * attempt and carries a bounded diagnostic; state, progress, epoch, batch and receipts are
   * untouched, and redelivery is refused while it stands. An authorized takeover, or a valid Outcome
   * from the current attempt, is what ends it.
   *
   * K1.2-DEC-14: reporting requires control authority in addition to visibility. A caller lacking
   * it is refused by this command as `unauthorized_control` and enters no hold. A submission grant
   * authorizes the separate Outcome path (DEC-20), not this control command.
   *
   * K1.2-DEC-18: the accepted report appends one immutable record to the Execution's recovery
   * history. A repeated report while the hold stands changes nothing and appends nothing. As for a
   * recovery declaration, the hold, its record and the answer are built first and applied together.
   */
  reportProtocolFailure(caller: AuthenticatedCaller, executionId: string, report: ProtocolFailureReport): Result<RecoveryDecision, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const control = this.#requireControl(caller, record);
    if (control !== null) return err(control);

    const issues: LocatedIssue[] = [];
    const named = captureAttempt(report, issues);
    const diagnosticSeen = observeOwn(report, "diagnostic");
    const diagnostic = diagnosticSeen.threw ? PROTOCOL_FAILURE_FALLBACK : boundDiagnostic(diagnosticSeen.observed, PROTOCOL_FAILURE_FALLBACK);
    // The last caller observation is above: the decision below is planned against this version.
    const basis = record.version;
    if (named === null) {
      return err(this.#refusal("malformed_value", `protocol-failure report is not acceptable: ${explainDiagnosticIssues(issues, false)}`, record));
    }
    const intent = this.#openExchange(record, named.activationId, "hold");
    if (!intent.ok) return intent;
    const exchange = intent.value;
    const currentEpoch = exchange.activation.writerEpoch;
    if (named.writerEpoch !== currentEpoch) {
      return err(
        this.#refusal(
          "stale_exchange",
          `writer epoch ${named.writerEpoch} is not the current epoch ${currentEpoch} of Activation ${diagnosticIdentity(named.activationId)}; a superseded attempt cannot hold the exchange`,
          record,
        ),
      );
    }
    if (exchange.protocolFailureHold !== null) {
      return ok({ activationId: named.activationId, writerEpoch: currentEpoch, recoveryHolds: holdsOf(exchange), changed: false });
    }
    const reason = `the response of the attempt at writer epoch ${currentEpoch} could not be classified as an Outcome: ${diagnostic}`;
    // Planned whole from Kernel data, answer included, then applied (amendment 02).
    const hold: StoredHold = PrimordialObjectFreeze({
      cause: "protocol_failure" as const,
      reason,
      activationId: named.activationId,
      writerEpoch: currentEpoch,
    });
    const commit: ControlCommit = {
      codeHold: exchange.codeHold,
      protocolFailureHold: hold,
      history: holdHistoryRecord(named.activationId, currentEpoch, "protocol_failure", "entered", reason, caller.namespace, record.scope),
    };
    const answer = ok({ activationId: named.activationId, writerEpoch: currentEpoch, recoveryHolds: holdsOf(commit), changed: true });
    const plan: ControlPlan = PrimordialObjectFreeze({
      kind: "control",
      executionId: record.executionId,
      basis,
      history: commit.history,
      codeHold: commit.codeHold,
      protocolFailureHold: commit.protocolFailureHold,
      answer,
    });
    this.#state.apply(plan);
    return answer;
  }

  // -- Timers (K1.3) -----------------------------------------------------------

  /**
   * Every deadline the Kernel would honour now, for the host's scheduler (K1.3).
   *
   * One entry per `WAITING` Execution whose live wait has a deadline, and one per nonterminal Execution
   * with an Execution deadline, in creation order. A retired
   * generation and a terminal Execution are never listed, so a pending timer can never keep an ended
   * Execution alive. A generation that expired at registration is not listed either: its key comes from
   * the accepted decision (`TimerKey`). This is a host entry of the trusted in-process binding, not a
   * tenant-facing read: it takes no caller, as a fire carries no authority of its own.
   */
  pendingTimers(): PendingTimer[] {
    const timers: PendingTimer[] = [];
    const ids = this.#state.executionIds();
    for (let index = 0; index < ids.length; index += 1) {
      const record = this.#state.find(readAt(ids, index) as string) as ExecutionReader;
      const live = record.wait;
      if (record.state === "WAITING" && live !== null && live.deadline !== null) {
        appendOwn(
          timers,
          PrimordialObjectFreeze({ executionId: record.executionId, kind: "wait_deadline" as const, generation: live.generation, deadline: live.deadline }),
        );
      }
      const executionDeadline = record.executionDeadline;
      if (!isTerminal(record.state) && executionDeadline !== null) {
        appendOwn(timers, PrimordialObjectFreeze({ executionId: record.executionId, kind: "execution_deadline" as const, generation: null, deadline: executionDeadline }));
      }
    }
    return timers;
  }

  /**
   * "Time may have passed for this timer": a hint the Kernel resolves against its own clock and state.
   *
   * The host calls this when it believes a listed deadline is due; it decides nothing by itself. The key
   * is observed once, own fields only, and only its `executionId`, `kind` and `generation` are read. A
   * malformed key, or one naming no Execution, answers `unknown` and records nothing. Otherwise the clock
   * is read once (an absent clock is an unusable reading), then the basis, and the first matching rule
   * decides (design 01 § 7, addendum 01 § A5):
   *
   * - a generation never issued, or issued without a deadline: `stale`;
   * - a generation that already expired: `duplicate`, naming its one timeout Event (W-9);
   * - the live generation of a `WAITING` Execution: `clock_unavailable`, `not_due`, or `expired`, which
   *   mints its one timeout Event at the next acceptance position, retires the generation, records
   *   deadline readiness and makes the Execution `READY`;
   * - anything else (ended by an Event or by cancellation, superseded): `stale`.
   *
   * Every answer but `unknown` and `expired` is recorded as a fire with no logical change. An Event
   * accepted before the fire wins even after the deadline instant: acceptance order decides (W-9 case 4).
   * Timeout acceptance mints no receipt.
   */
  fireTimer(key: TimerKey): TimerFireAnswer {
    const executionSeen = observeOwn(key, "executionId");
    const kindSeen = observeOwn(key, "kind");
    const generationSeen = observeOwn(key, "generation");
    const executionId: unknown = executionSeen.observed;
    const kind: unknown = kindSeen.observed;
    const generation: unknown = generationSeen.observed;
    const wellFormed =
      !executionSeen.threw &&
      !kindSeen.threw &&
      !generationSeen.threw &&
      typeof executionId === "string" &&
      ((kind === "wait_deadline" && typeof generation === "number" && PrimordialNumberIsSafeInteger(generation) && generation >= 1) ||
        (kind === "execution_deadline" && generation === null));
    if (!wellFormed) return { result: "unknown", reason: "malformed timer key", timeoutEventId: null };
    const record = this.#state.find(executionId as string);
    if (record === null) return { result: "unknown", reason: "no such Execution", timeoutEventId: null };
    const reading = readClock(this.#clock);
    // The clock is this method's last callback: the decision below is planned against this version.
    const basis = record.version;
    const timer = kind === "wait_deadline" ? ("wait_deadline" as const) : ("execution_deadline" as const);
    const named = kind === "wait_deadline" ? (generation as number) : null;
    const resolved = named === null ? resolveExecutionFire(record, reading) : resolveWaitFire(record, named, reading);
    const fire: TimerFireRecord = PrimordialObjectFreeze({
      timer,
      generation: named,
      observedAt: reading.usable ? reading.now : null,
      result: resolved.result,
      reason: resolved.reason,
      timeoutEventId: resolved.timeoutEventId,
    });
    const answer: TimerFireAnswer = { result: resolved.result, reason: resolved.reason, timeoutEventId: resolved.timeoutEventId };
    const expiry = resolved.expiry;
    // An expired Execution deadline cancels through the same decision as `cancelExecution`, with the
    // creating producer and the Execution's scope as the actor: the authority that set the deadline.
    const cancellation = resolved.result === "cancelled" ? cancellationOf(record, "execution_deadline", record.creatorNamespace, record.scope) : null;
    const plan: ExpiryPlan | TimerDiscardPlan | CancellationPlan =
      expiry !== null
        ? PrimordialObjectFreeze({
            kind: "expiry" as const,
            executionId: record.executionId,
            basis,
            timeout: expiry.timeout,
            retired: expiry.retired,
            readiness: expiry.readiness,
            fire,
            answer,
          })
        : cancellation !== null
          ? PrimordialObjectFreeze({
              kind: "cancellation" as const,
              executionId: record.executionId,
              basis,
              endAt: cancellation.endAt,
              ending: cancellation.ending,
              record: cancellation.record,
              retired: cancellation.retired,
              history: cancellation.history,
              fire,
              answer,
            })
          : PrimordialObjectFreeze({ kind: "timer_discard" as const, executionId: record.executionId, basis, fire, answer });
    this.#state.apply(plan);
    this.#requestCancellation(cancellation === null ? null : cancellation.request);
    return answer;
  }

  // -- Cancellation (K1.3) ----------------------------------------------------

  /**
   * Cancels one Execution, or reports that it had already ended (`lifecycle.md` § Cancellation order).
   *
   * 1. **Visibility**: an Execution the caller cannot see answers `unknown_destination`, identically to
   *    a missing one.
   * 2. **Cancel power**: the Execution's scope must be in the caller's `cancelScopes`, else a scoped
   *    `unauthorized_control` naming the Execution, with nothing changed.
   * 3. **Terminal**: `COMPLETED` or `FAILED` reports its result and `CANCELLED` its cancellation, with
   *    `changed: false` and nothing changed (CX-2).
   * 4. **One cancellation decision** (`cancellationOf`): every unprocessed Event terminal-disposed, any
   *    open exchange ended unacknowledged, any wait retired and readiness discarded, `CANCELLED`, at the
   *    next acceptance position with no receipt. Request acceptance and the terminal transition are one
   *    decision, so nothing can defer the fence.
   * 5. **After it commits**, the Driver is asked to cancel the native work (`requestCancellation`):
   *    never awaited, nothing observed, a throw contained (owner choice 01).
   *
   * An Outcome accepted before this decision stands (CX-2): a `COMPLETED` Execution is reported, never
   * reopened. One accepted after it loses (`submitOutcome`, CX-6).
   */
  cancelExecution(caller: AuthenticatedCaller, executionId: string): Result<CancellationDecision, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    const power = this.#requireCancel(caller, record);
    if (power !== null) return err(power);
    // The cancel-power read may run a host getter: the decision below is planned against this version.
    const basis = record.version;
    if (isTerminal(record.state)) {
      return ok({ changed: false, state: record.state, cancellation: record.cancellation, result: record.result });
    }
    const facts = cancellationOf(record, "explicit", caller.namespace, record.scope);
    const request = facts.request;
    const answer = ok({ changed: true, state: "CANCELLED" as const, cancellation: facts.record, result: null });
    const plan: CancellationPlan = PrimordialObjectFreeze({
      kind: "cancellation",
      executionId: record.executionId,
      basis,
      endAt: facts.endAt,
      ending: facts.ending,
      record: facts.record,
      retired: facts.retired,
      history: facts.history,
      fire: null,
      answer,
    });
    this.#state.apply(plan);
    this.#requestCancellation(request);
    return answer;
  }

  // -- Internals -------------------------------------------------------------

  /**
   * The unresolved exchange a control names, or the recorded refusal saying why there is none.
   *
   * A control acts only on the exchange it names (PLAN-01): a request decided against one exchange
   * must never land on the next one.
   */
  #openExchange(record: ExecutionReader, activationId: string, verb: string): Result<ExchangeReader, RefusalRecord> {
    if (isTerminal(record.state)) {
      return err(
        this.#refusal("terminal_destination", `Execution ${diagnosticIdentity(record.executionId)} ended as ${record.state}; there is no exchange to ${verb}`, record),
      );
    }
    const intent = record.activation;
    if (intent === null) {
      return err(this.#refusal("no_unresolved_exchange", `Execution ${diagnosticIdentity(record.executionId)} has no unresolved Activation to ${verb}`, record));
    }
    if (intent.activation.activationId !== activationId) {
      return err(
        this.#refusal(
          "stale_exchange",
          `Activation ${diagnosticIdentity(activationId)} is not the unresolved exchange of Execution ${diagnosticIdentity(record.executionId)}`,
          record,
        ),
      );
    }
    return ok(intent);
  }

  /**
   * Plans one validated Outcome as one decision (OA-4), retained for replay, and has the state owner
   * apply it.
   *
   * K1.2-DEC-10: every caller-owned field was observed before this runs. The complete
   * construction inventory of this method is:
   *
   * - retained decision records, built first from Kernel data only: the receipt (position read,
   *   not yet committed), the per-Emission records and IDs, the terminal result, the
   *   acknowledgment/terminal dispositions, the acknowledged/ended ID lists, the resolved
   *   exchange's facts, the Outcome decision, any hold-ending history records, and the retained
   *   accepted-Outcome wrapper binding the captured identity to the decision;
   * - transient planning allocations, not semantic records: the acknowledge/end position lists,
   *   the batch-membership closure, loop indices;
   * - the answer, `{ ...decision, replayed: false }`, a fresh object spreading the retained
   *   decision for the caller, which is not retained state;
   * - the plan holding all of the above.
   *
   * The owner's commit (`KernelState`'s Outcome arm) is the acceptance-index advance, disposition
   * installs, progress/revision install, Emission/result/exchange/accepted-outcome/receipt/history
   * insertions, and the exchange resolution with the next state, in one synchronous pass through
   * load-time primitives, every inserted record prebuilt. No acceptance index advances before the
   * records are complete. Nothing here reads the caller's envelope - `outcome` is the capture - and
   * nothing here reads the Runtime's progress: acknowledgment is the whole reserved batch because
   * acceptance says so (`B-3`), not because progress was parsed for what it handled (R5-j6-2).
   *
   * K1.2-DEC-18: when the resolved exchange carried holds, each hold contributes one
   * `ended_by_outcome` record built with the other decision records before any mutation, so the
   * history still explains the hold after it disappears.
   */
  #accept(
    record: ExecutionReader,
    intent: ExchangeReader,
    outcome: CapturedOutcome,
    caller: AuthenticatedCaller,
    reading: ClockReading | null,
    basis: number,
  ): OutcomeAccepted {
    const activationId = intent.activation.activationId;
    const acceptancePosition = record.nextAcceptancePosition;
    const receipt = mintReceipt("outcome_acceptance", acceptancePosition, record.executionId);
    const progressRevision = record.progressRevision + 1;
    const step = outcome.next.step;

    // W-2, inside this one decision (`waits.md` § Registering a wait): 1. the whole batch is
    // acknowledged below; 2. generation g is created and every queued Event outside the batch is
    // tested, and an eligible one retires g at once with Event readiness; 3. otherwise a due deadline
    // (`now >= deadline`) retires g with its one timeout Event at this decision's acceptance position
    // and deadline readiness; 4. otherwise g is live and the Execution `WAITING`. The current batch
    // cannot wake its own wait, and an eligible Event wins over a due deadline.
    let registrations = record.registrations;
    let liveWait: LiveWait | null = null;
    let retired: RetiredWait | null = null;
    let readiness: Readiness | null = null;
    let timeout: TimeoutFacts | null = null;
    let waitOutcome: WaitOutcome | null = null;
    let nextState: ExecutionState = step === "continue" ? "READY" : step === "complete" ? "COMPLETED" : "FAILED";
    if (outcome.next.step === "await") {
      const captured = outcome.next.wait;
      const declaration: AcceptedWait = PrimordialObjectFreeze({
        dependencies: captured.dependencies,
        subscriptions: captured.subscriptions,
        deadline: captured.deadline,
      });
      const generation = record.registrations + 1;
      registrations = generation;
      const woke = this.#firstEligibleOutside(record, intent.batch, declaration);
      const deadline = declaration.deadline;
      if (woke !== null) {
        retired = PrimordialObjectFreeze({ generation, registeredBy: activationId, declaration, deadline, retiredBy: "event" as const, endingEventId: woke });
        readiness = PrimordialObjectFreeze({ species: "event" as const, generation, selector: declaration, timeoutEventId: null });
        waitOutcome = PrimordialObjectFreeze({ generation, result: "woken" as const, timeoutEventId: null });
        nextState = "READY";
      } else if (deadline !== null && reading !== null && reading.usable && reading.now >= deadline) {
        const timeoutEventId = timeoutEventIdOf(record.executionId, generation);
        timeout = PrimordialObjectFreeze({ eventId: timeoutEventId, destination: record.executionId, generation, deadline, acceptancePosition });
        retired = PrimordialObjectFreeze({ generation, registeredBy: activationId, declaration, deadline, retiredBy: "deadline" as const, endingEventId: timeoutEventId });
        readiness = PrimordialObjectFreeze({ species: "deadline" as const, generation, selector: declaration, timeoutEventId });
        waitOutcome = PrimordialObjectFreeze({ generation, result: "expired" as const, timeoutEventId });
        nextState = "READY";
      } else {
        liveWait = PrimordialObjectFreeze({ generation, registeredBy: activationId, declaration, deadline });
        waitOutcome = PrimordialObjectFreeze({ generation, result: "waiting" as const, timeoutEventId: null });
        nextState = "WAITING";
      }
    }

    const emissionRecords: EmissionView[] = [];
    const emissionIds: string[] = [];
    for (let index = 0; index < outcome.emissions.length; index += 1) {
      const emission = readAt(outcome.emissions, index) as CapturedOutcome["emissions"][number];
      // K1.2-DEC-4: a pure function of accepted identities, so a replay cannot mint another.
      const emissionId = `emission-${packIdentity([record.executionId, activationId, emission.emissionKey])}`;
      appendOwn(emissionIds, emissionId);
      appendOwn(
        emissionRecords,
        PrimordialObjectFreeze({ emissionId, emissionKey: emission.emissionKey, activationId, value: emission.value.value, receipt }),
      );
    }

    let result: TerminalResultView | null = null;
    if (outcome.next.step === "complete" || outcome.next.step === "fail") {
      result = PrimordialObjectFreeze({
        resultId: `result-${packIdentity([record.executionId, activationId])}`,
        kind: outcome.next.step === "complete" ? ("completed" as const) : ("failed" as const),
        value: outcome.next.step === "complete" ? outcome.next.result.value : outcome.next.error.value,
        activationId,
        receipt,
      });
    }

    // Which entries this decision disposes, planned before any is changed. The reserved batch is
    // acknowledged whole; at a terminal step, every Event still unacknowledged after that receives a
    // terminal disposition in the same decision (`B-5`) - never an acknowledgment, never a deletion.
    const batch = intent.batch;
    const inBatch = (eventId: string): boolean => {
      for (let index = 0; index < batch.length; index += 1) {
        if ((readAt(batch, index) as string) === eventId) return true;
      }
      return false;
    };
    const acknowledgeAt: number[] = [];
    const endAt: number[] = [];
    const acknowledgedIds: string[] = [];
    const endedIds: string[] = [];
    for (let index = 0; index < record.mailboxLength; index += 1) {
      const entry = record.entryAt(index);
      if (entry.disposition.kind !== "queued") continue;
      if (inBatch(entry.eventId)) {
        appendOwn(acknowledgeAt, index);
        appendOwn(acknowledgedIds, entry.eventId);
      } else if (isTerminal(nextState)) {
        appendOwn(endAt, index);
        appendOwn(endedIds, entry.eventId);
      }
    }
    const acknowledgment: MailboxDisposition = PrimordialObjectFreeze({ kind: "acknowledged" as const, activationId });
    const ending: MailboxDisposition = PrimordialObjectFreeze({
      kind: "terminal" as const,
      reason: `Execution ended as ${nextState} before this Event was acknowledged`,
    });

    const resolved: ResolvedFacts = PrimordialObjectFreeze({
      activationId,
      writerEpoch: intent.activation.writerEpoch,
      baseProgressRevision: intent.activation.baseProgressRevision,
      batch,
      dispatchReceipt: intent.receipt,
      outcomeReceipt: receipt,
    });
    const decision: Omit<OutcomeAccepted, "replayed"> = PrimordialObjectFreeze({
      receipt,
      activationId,
      nextState,
      progressRevision,
      acknowledged: PrimordialObjectFreeze(acknowledgedIds),
      emissionIds: PrimordialObjectFreeze(emissionIds),
      resultId: result === null ? null : result.resultId,
      terminalDispositions: PrimordialObjectFreeze(endedIds),
      wait: waitOutcome,
    });

    // The hold-ending history records are decision records too (K1.2-DEC-18): frozen here from
    // pre-mutation state alongside everything else, so the owner's commit only appends prebuilt
    // records and constructs nothing after mutation has started.
    const historyToAppend: RecoveryHistoryRecord[] = [];
    if (intent.codeHold !== null) {
      appendOwn(
        historyToAppend,
        PrimordialObjectFreeze({
          activationId,
          writerEpoch: intent.activation.writerEpoch,
          cause: "pinned_code_unavailable" as const,
          transition: "ended_by_outcome" as const,
          authority: "attempt_submission" as const,
          reason: `accepted Outcome at writer epoch ${intent.activation.writerEpoch} resolved the exchange and ended the code hold that had reported: ${intent.codeHold.reason}`,
          actorNamespace: caller.namespace,
          actorScope: record.scope,
        }),
      );
    }
    if (intent.protocolFailureHold !== null) {
      appendOwn(
        historyToAppend,
        PrimordialObjectFreeze({
          activationId,
          writerEpoch: intent.activation.writerEpoch,
          cause: "protocol_failure" as const,
          transition: "ended_by_outcome" as const,
          authority: "attempt_submission" as const,
          reason: `accepted Outcome at writer epoch ${intent.activation.writerEpoch} resolved the exchange and ended the protocol-failure hold that had reported: ${intent.protocolFailureHold.reason}`,
          actorNamespace: caller.namespace,
          actorScope: record.scope,
        }),
      );
    }

    // K2.1: the intents and their provisional bindings are decision records too, built from the capture
    // and Kernel identities only. They are retained in the replay record, so the commit's one replay-index
    // insert installs them with it and adds no statement to the commit (design 02 § 1, § 2).
    let intents: readonly EffectIntentRecord[] = NO_INTENTS;
    let bindings: readonly EffectBinding[] = NO_BINDINGS;
    if (outcome.effects.length > 0) {
      const built: EffectIntentRecord[] = [];
      for (let index = 0; index < outcome.effects.length; index += 1) {
        const effect = readAt(outcome.effects, index) as CapturedOutcome["effects"][number];
        appendOwn(
          built,
          PrimordialObjectFreeze({
            effectId: effectIdOf(record.executionId, activationId, effect.proposalKey),
            proposalKey: effect.proposalKey,
            activationId,
            family: "operation" as const,
            operation: effect.operation,
            operationRevision: effect.operationRevision,
            input: effect.input.value,
            inputText: effect.input.canonical,
            receipt,
          }),
        );
      }
      intents = PrimordialObjectFreeze(built);
      if (outcome.next.step === "await") {
        const references = outcome.next.wait.effectReferences;
        const bound: EffectBinding[] = [];
        for (let index = 0; index < references.length; index += 1) {
          const reference = readAt(references, index) as EffectReference;
          appendOwn(
            bound,
            PrimordialObjectFreeze({
              generation: registrations,
              dependencyIndex: reference.dependencyIndex,
              proposalKey: reference.proposalKey,
              effectId: effectIdOf(record.executionId, activationId, reference.proposalKey),
            }),
          );
        }
        bindings = PrimordialObjectFreeze(bound);
      }
    }

    // The replay index entry is itself a retained decision record (OA-2: the exact replay answers
    // from it; K1.2-DEC-12 retains accepted-Outcome records): frozen here with the other decision
    // records, so the owner only inserts the prebuilt wrapper.
    const stored: AcceptedOutcome = PrimordialObjectFreeze({ identity: outcome.identity, decision, content: outcome, intents, bindings });

    const answer = { ...decision, replayed: false };
    const plan: OutcomePlan = PrimordialObjectFreeze({
      kind: "outcome",
      executionId: record.executionId,
      basis,
      receipt,
      acknowledgeAt: PrimordialObjectFreeze(acknowledgeAt),
      endAt: PrimordialObjectFreeze(endAt),
      acknowledgment,
      ending,
      progressRevision,
      emissions: PrimordialObjectFreeze(emissionRecords),
      result,
      resolved,
      stored,
      history: PrimordialObjectFreeze(historyToAppend),
      registrations,
      liveWait,
      retired,
      readiness,
      timeout,
      nextState,
      answer,
    });
    this.#state.apply(plan);
    return answer;
  }

  /**
   * The earliest queued Event outside `batch` that is eligible under `wait`, or `null` (W-2 step 2).
   *
   * The batch is excluded because step 1 acknowledges it in the same decision: an Outcome's own batch
   * cannot wake the wait it registers.
   */
  #firstEligibleOutside(record: ExecutionReader, batch: readonly string[], wait: AcceptedWait): string | null {
    for (let index = 0; index < record.mailboxLength; index += 1) {
      const entry = record.entryAt(index);
      if (entry.disposition.kind !== "queued") continue;
      let reserved = false;
      for (let position = 0; position < batch.length; position += 1) {
        if ((readAt(batch, position) as string) === entry.eventId) reserved = true;
      }
      if (!reserved && eligible(wait, entry)) return entry.eventId;
    }
    return null;
  }

  /**
   * The record this caller may act on, or `null`.
   *
   * One lookup answers both "does it exist?" and "may this caller see it?", because the caller must
   * not be able to tell those apart.
   *
   * `identity.md` requires refusal shape *and timing* to not distinguish a hidden record from a
   * missing one. The previous implementation returned early for a missing ID without touching
   * `caller.scopes`, while a hidden ID paid for a scope search — a different control-path cost
   * for the same caller. This version always performs the same work: one map lookup plus one
   * full scope scan over `caller.scopes.length` comparisons. A missing ID scans for a sentinel
   * scope that names no Execution, so it costs the same number of comparisons as the hidden
   * case and answers identically. `mayReachScope` itself scans without early exit, so work does
   * not depend on where a match sits either.
   *
   * This normalizes application-level lookup work. It does not claim cryptographic constant-time
   * string or hash-table behavior, which JavaScript does not provide; see `identity.ts`.
   */
  #visible(caller: AuthenticatedCaller, executionId: string): ExecutionReader | null {
    const record = this.#state.find(executionId);
    const targetScope = record !== null ? record.scope : MISSING_SCOPE_SENTINEL;
    if (!mayReachScope(caller, targetScope)) return null;
    return record;
  }

  /**
   * K1.2-DEC-14: the control power check, after visibility.
   *
   * Visibility (`#visible`) answers "does it exist for this caller?" identically for hidden and
   * missing. Only after that does this helper check authority for the three explicit commands:
   * takeover, recovery declaration and protocol-failure report. A visible caller without the
   * Execution's scope in `controlScopes` is refused as `unauthorized_control`, with the Execution
   * named and no control-state mutation through those commands. This does not gate Outcome
   * submission: visibility plus the separate current-attempt `SubmissionGrant` can authorize a
   * valid Outcome whose acceptance resolves the exchange and ends its holds (K1.2-DEC-20).
   */
  #requireControl(caller: AuthenticatedCaller, record: ExecutionReader): RefusalRecord | null {
    if (mayControlScope(caller, record.scope)) return null;
    return this.#refusal(
      "unauthorized_control",
      `caller may inspect Execution ${diagnosticIdentity(record.executionId)} but holds no control power over its scope; takeover, recovery declarations and protocol-failure reports require control authority distinct from inspection`,
      record,
    );
  }

  /**
   * K1.3: the cancel power check, after visibility. A visible caller without the Execution's scope in
   * `cancelScopes` is refused as `unauthorized_control`, with the Execution named and nothing changed.
   */
  #requireCancel(caller: AuthenticatedCaller, record: ExecutionReader): RefusalRecord | null {
    if (mayCancelScope(caller, record.scope)) return null;
    return this.#refusal(
      "unauthorized_control",
      `caller may inspect Execution ${diagnosticIdentity(record.executionId)} but holds no cancel power over its scope; cancellation requires cancel authority distinct from inspection, exchange control and Outcome submission`,
      record,
    );
  }

  /**
   * CX-6: refuses one well-formed proposal that lost to the cancellation, and indexes it.
   *
   * The key packs the Activation ID with the captured content identity, which already packs the writer
   * epoch and base revision: an exact retry, even as a fresh equal object, returns the retained refusal;
   * any other proposal, however similar, is a new losing record. Nothing of the proposal is installed.
   */
  #refuseLosing(record: ExecutionReader, activationId: string, outcome: CapturedOutcome): RefusalRecord {
    // Called after the proposal's last observation: the decision below is planned against this version.
    const basis = record.version;
    const key = packIdentity([activationId, outcome.identity]);
    const retained = record.losingRefusal(key);
    if (retained !== null) return retained;
    const refusal = mintRefusal("cancellation_terminal_conflict", CANCELLATION_CONFLICT_REASON, record.nextRefusalPosition, record.executionId);
    const losing = PrimordialObjectFreeze({ activationId, writerEpoch: outcome.writerEpoch, baseProgressRevision: outcome.baseProgressRevision, refusal });
    const plan: LosingOutcomePlan = PrimordialObjectFreeze({ kind: "losing_outcome", executionId: record.executionId, basis, key, losing, refusal });
    this.#state.apply(plan);
    return refusal;
  }

  /**
   * Asks the Driver to cancel native work, after a cancellation committed (owner choice 01).
   *
   * Resolved on the Driver's own chain through `hostMember`; called once with the load-time
   * `Reflect.apply`. Its return value is never read, so no thenable is consulted, and a throw from the
   * lookup or the call is contained: the cancellation is already committed and cannot change. A Driver
   * without the member receives no request. `null` means no cancellation was decided.
   */
  #requestCancellation(request: CancellationRequest | null): void {
    if (request === null) return;
    try {
      const ask = hostMember(this.#driver, "requestCancellation");
      if (typeof ask === "function") PrimordialReflectApply(ask, this.#driver, [request]);
    } catch {
      // Contained: the Driver owns its failures, and the committed decision stands.
    }
  }

  /**
   * Records one refusal and returns that same retained record.
   *
   * The caller's copy and the Execution's retained copy are deliberately the same object: a refusal
   * is retained evidence, and `mintRefusal` freezes it, so sharing the reference is safe and keeps
   * "what was returned" and "what was recorded" the same fact rather than two that could drift.
   * A refusal naming an Execution is a plan like any other decision, and the caller exits with it.
   */
  #refusal(classification: RefusalClassification, reason: string, record: ExecutionReader | null): RefusalRecord {
    // K11-R12-ID-01: a refusal advances only the owning Execution's own refusal index, and a
    // refusal that names no Execution advances nothing at all — it carries position 0. Either
    // way no caller-visible sequence moves for activity outside the caller's visible domain.
    if (record === null) return mintRefusal(classification, reason, 0, null);
    // Built, then appended, then the index advanced (SELF-R8-REFUSAL-01, found by the fault sweep):
    // advancing first let an exception while minting or appending consume a position with no
    // retained refusal behind it, so the next refusal skipped one. The owner's refusal arm keeps
    // that order.
    const basis = record.version;
    const position = record.nextRefusalPosition;
    const refusal = mintRefusal(classification, reason, position, record.executionId);
    const plan: RefusalPlan = PrimordialObjectFreeze({ kind: "refusal", executionId: record.executionId, basis, refusal });
    this.#state.apply(plan);
    return refusal;
  }

  // -- K2.1 Effect mode: reached only through `effectModeAccess` ---------------------------------

  /**
   * Installs Effect mode once, from the internal test factory's validated configuration. K2.2a: the
   * operation-contract port is required, with no default and no permissive catalog; its `check` is
   * read once here, like the adapter's `invoke`.
   */
  #installEffects(admission: TestAdmission, adapter: AdapterHolder, contracts: ContractsHolder, limit: number): void {
    if (this.#effects !== null) throw new PrimordialRangeError("Effect mode is already installed on this coordinator");
    if (!isDeclaredTestAdmission(admission)) throw new PrimordialRangeError("Effect mode accepts only an admission made by declareTestAdmission");
    if (!PrimordialNumberIsInteger(limit) || limit < 1) throw new PrimordialRangeError("effectsPerOutcome must be an integer of at least 1");
    const invoke = adapter !== null && typeof adapter === "object" ? hostMember(adapter, "invoke") : undefined;
    if (typeof invoke !== "function") throw new PrimordialRangeError("adapter must be an object whose own chain supplies a callable invoke()");
    const check = contracts !== null && typeof contracts === "object" ? hostMember(contracts, "check") : undefined;
    if (typeof check !== "function") throw new PrimordialRangeError("contracts must be an object whose own chain supplies a callable check()");
    this.#effects = PrimordialObjectFreeze({
      admission,
      adapter,
      invoke: invoke as (...args: never[]) => unknown,
      contracts,
      check: check as (...args: never[]) => unknown,
      limit,
      guard: { top: null },
    });
  }

  /** The caller's view of one Execution's intents, bindings and attempts, scoped exactly like `inspect`. */
  #inspectEffects(caller: AuthenticatedCaller, executionId: string): Result<EffectsView, RefusalRecord> {
    const record = this.#visible(caller, executionId);
    if (record === null) return err(this.#refusal("unknown_destination", UNKNOWN_DESTINATION_REASON, null));
    return ok(record.effectsView());
  }

  /**
   * The committed intents no attempt has claimed, in Execution creation order and then acceptance order.
   * A host entry like `pendingTimers`: it takes no caller.
   */
  #pendingEffects(): EffectKey[] {
    const pending: EffectKey[] = [];
    const ids = this.#state.executionIds();
    for (let index = 0; index < ids.length; index += 1) {
      const record = this.#state.find(readAt(ids, index) as string) as ExecutionReader;
      const effectIds = record.pendingIntents();
      for (let position = 0; position < effectIds.length; position += 1) {
        appendOwn(pending, PrimordialObjectFreeze({ executionId: record.executionId, effectId: readAt(effectIds, position) as string }));
      }
    }
    return pending;
  }

  /** The first reason one Effect cannot be attempted now, in design 02 § 5's order, or `null`. */
  #attemptBlocked(executionId: string, effectId: string): EffectAttemptAnswer | null {
    const record = this.#state.find(executionId);
    if (record === null) return UNKNOWN_EFFECT;
    const intent = record.intent(effectId);
    if (intent === null) return UNKNOWN_EFFECT;
    if (isTerminal(record.state)) return PrimordialObjectFreeze({ attempted: false as const, reason: "execution_ended" as const });
    if (!record.committed(intent)) return PrimordialObjectFreeze({ attempted: false as const, reason: "not_committed" as const });
    if (record.attempted(effectId)) return PrimordialObjectFreeze({ attempted: false as const, reason: "already_attempted" as const });
    // K2.2a: answered from the recorded refusal, with no port call.
    if (record.refused(effectId)) return REFUSED;
    return null;
  }

  /**
   * Attempts one committed intent once (design 02 § 5; K2.2a design A-01 §1.3). The key is observed
   * once, own fields only. The answer order is: `unknown_effect`, `execution_ended`, `not_committed`,
   * `already_attempted`, `refused` (answered from the recorded refusal), `admission_in_progress`, then
   * three foreign calls under the per-Effect in-flight guard (`AdmissionGuard`), which stays pushed until
   * the last answer has been observed and is cleared on every exit:
   * 1. contract check 1: an unusable answer is `contract_unavailable` and records nothing; a refusal
   *    verdict is recorded and never calls the test hook;
   * 2. on `valid`, the test admission: anything but an exact `"admit"` is `withheld`;
   * 3. contract check 2: unusable, or `valid` with another contract, is `contract_unavailable`; a
   *    refusal verdict is recorded.
   * Then one commit: every check is repeated (K1.2-DEC-19) and exactly one plan is applied, the
   * refusal or the attempt carrying check 2's contract, which is applied before the adapter runs.
   */
  #attemptEffect(key: EffectKey): EffectAttemptAnswer {
    const mode = this.#effects as EffectMode;
    const executionSeen = observeOwn(key, "executionId");
    const effectSeen = observeOwn(key, "effectId");
    const executionId: unknown = executionSeen.observed;
    const effectId: unknown = effectSeen.observed;
    if (executionSeen.threw || effectSeen.threw || typeof executionId !== "string" || typeof effectId !== "string") return UNKNOWN_EFFECT;
    const blocked = this.#attemptBlocked(executionId, effectId);
    if (blocked !== null) return blocked;
    const guardKey = packIdentity([executionId, effectId]);
    for (let frame = mode.guard.top; frame !== null; frame = frame.previous) {
      if (frame.key === guardKey) return PrimordialObjectFreeze({ attempted: false as const, reason: "admission_in_progress" as const });
    }
    const intent = (this.#state.find(executionId) as ExecutionReader).intent(effectId) as EffectIntentRecord;
    const view = admissionViewOf(executionId, intent);
    const request = operationRequestOf(intent);
    let first: ContractReading = UNUSABLE_CONTRACT;
    let decision: unknown;
    let second: ContractReading = UNUSABLE_CONTRACT;
    const frame: AdmissionFrame = { key: guardKey, previous: mode.guard.top };
    mode.guard.top = frame;
    try {
      first = this.#checkContract(mode, request);
      if (first.kind === "valid") {
        try {
          decision = PrimordialReflectApply(mode.admission.decide, undefined, [view]);
        } catch {
          decision = undefined;
        }
        if (decision === "admit") second = this.#checkContract(mode, request);
      }
    } finally {
      mode.guard.top = frame.previous;
    }
    if (first.kind === "unusable") return CONTRACT_UNAVAILABLE;
    if (first.kind === "refusal") return this.#recordRefusal(executionId, effectId, first);
    if (decision !== "admit") return PrimordialObjectFreeze({ attempted: false as const, reason: "withheld" as const });
    if (second.kind === "unusable") return CONTRACT_UNAVAILABLE;
    if (second.kind === "refusal") return this.#recordRefusal(executionId, effectId, second);
    if (second.contract !== first.contract) return CONTRACT_UNAVAILABLE;
    const recorded = this.#recordAttempt(mode, executionId, effectId, second.contract);
    if (!recorded.attempted) return recorded;
    return PrimordialObjectFreeze({ attempted: true as const, attemptId: recorded.attemptId, handoff: (this.#state.find(executionId) as ExecutionReader).attemptHandoff(recorded.attemptId) ?? "pending" });
  }

  /**
   * K2.2a: one call of the operation-contract port with the frozen request, observed once. A throw or an
   * answer outside the declared shapes is unusable (`operation-port.ts`).
   */
  #checkContract(mode: EffectMode, request: OperationCheckRequest): ContractReading {
    let answer: unknown;
    try {
      answer = PrimordialReflectApply(mode.check, mode.contracts, [request]);
    } catch {
      return UNUSABLE_CONTRACT;
    }
    return readContractAnswer(answer);
  }

  /**
   * K2.2a: after a refusal verdict: re-establishes every check (K1.2-DEC-19) and records the permanent
   * refusal. A check that now fails records nothing and is the answer.
   */
  #recordRefusal(executionId: string, effectId: string, reading: ContractReading & { readonly kind: "refusal" }): EffectAttemptAnswer {
    const basis = (this.#state.find(executionId) as ExecutionReader).version;
    const recheck = this.#attemptBlocked(executionId, effectId);
    if (recheck !== null) return recheck;
    const intent = (this.#state.find(executionId) as ExecutionReader).intent(effectId) as EffectIntentRecord;
    const plan: ActionRefusalPlan = PrimordialObjectFreeze({
      kind: "action_refusal",
      executionId,
      basis,
      effectId: intent.effectId,
      verdict: reading.verdict,
      contract: reading.contract,
      issues: reading.issues,
    });
    const answer: EffectAttemptAnswer = PrimordialObjectFreeze({ attempted: false as const, reason: "refused" as const });
    this.#state.apply(plan);
    return answer;
  }

  /**
   * After the admission callback admitted and check 2 answered `valid`: re-establishes every check
   * (K1.2-DEC-19), records the attempt with check 2's contract and only then hands the exact request to
   * the adapter. A check that now fails records nothing.
   */
  #recordAttempt(mode: EffectMode, executionId: string, effectId: string, contract: string): EffectAttemptAnswer {
    const basis = (this.#state.find(executionId) as ExecutionReader).version;
    const recheck = this.#attemptBlocked(executionId, effectId);
    if (recheck !== null) return recheck;
    const intent = (this.#state.find(executionId) as ExecutionReader).intent(effectId) as EffectIntentRecord;
    const attemptId = attemptIdOf(intent.effectId, 1);
    const plan: ActionAttemptPlan = PrimordialObjectFreeze({
      kind: "action_attempt",
      executionId,
      basis,
      attemptId,
      effectId: intent.effectId,
      ordinal: 1,
      admittedBy: mode.admission.name,
      contract,
    });
    const answer: EffectAttemptAnswer = PrimordialObjectFreeze({ attempted: true as const, attemptId, handoff: "pending" as const });
    this.#state.apply(plan);
    this.#invokeAdapter(mode, executionId, intent, attemptId);
    return answer;
  }

  /**
   * Hands one recorded attempt's exact request to the adapter with a fresh capability bound to that
   * attempt, like `#deliver`. The return value is never read; a synchronous throw is an implicit failure.
   */
  #invokeAdapter(mode: EffectMode, executionId: string, intent: EffectIntentRecord, attemptId: ActionAttemptId): void {
    const state = this.#state;
    const effectId = intent.effectId;
    const report: ActionReport = PrimordialObjectFreeze({
      handedOff(): void {
        reportAttempt(state, executionId, effectId, attemptId, "handed_off", null);
      },
      failed(reason: unknown): void {
        reportAttempt(state, executionId, effectId, attemptId, "failed", reason);
      },
    });
    try {
      PrimordialReflectApply(mode.invoke, mode.adapter, [requestOf(executionId, intent, attemptId), report]);
    } catch (error) {
      reportAttempt(state, executionId, effectId, attemptId, "failed", error);
    }
  }

  /**
   * Hands an Activation to the Driver with a Kernel-owned reporting capability.
   *
   * The attempt is recorded before the Driver is invoked, and a fresh frozen capability
   * bound to that exact attempt is supplied, together with the attempt's submission grant
   * (K1.2-DEC-20): the Driver presents that grant back when the Runtime answers, which is what
   * authorizes the proposal as the current attempt's. Only an explicit `delivered()`/`failed()`
   * report settles the attempt; returning normally leaves it `pending` and the return
   * value is never read, classified, or subscribed to. A synchronous throw is an implicit
   * failure report through the same first-report rule: a report followed by a throw keeps
   * the report, and a throw followed by a late report keeps the failure. Nothing here
   * changes accepted state: the intent stands, the Execution stays `RUNNING`, and the same
   * exchange can be redelivered with a new capability for the new attempt (KC1-ARCH-1).
   */
  #deliver(intent: ExchangeReader): void {
    // Reader reads only before the attempt is recorded: none calls anything a fault can interrupt.
    const basis = intent.execution.version;
    const executionId = intent.activation.executionId;
    const activationId = intent.activation.activationId;
    const writerEpoch = intent.activation.writerEpoch;
    const attempt = intent.deliveryCount + 1;
    this.#state.apply(PrimordialObjectFreeze({ kind: "delivery", executionId, basis, activationId, writerEpoch, attempt }));
    const state = this.#state;
    // The first report wins, including reentrant reports issued during delivery. Each method names
    // only its own attempt, so a late report can settle only its original retained row — never a
    // newer attempt, the current exchange, or logical state.
    const settlement: DeliverySettlement = PrimordialObjectFreeze({
      delivered(): void {
        settle(state, executionId, activationId, attempt, "delivered", null);
      },
      failed(reason: unknown): void {
        settle(state, executionId, activationId, attempt, "failed", reason);
      },
    });
    try {
      // The return value is intentionally ignored: no observation, no assimilation, no
      // Promise creation, and no constructor/species sanitization on this path. The submission
      // grant travels as a Kernel-created reference the Driver holds and presents back; reading
      // it here passes the reference, never caller-owned content.
      this.#driver.deliver(intent.activation, settlement, intent.submission);
    } catch (error) {
      settle(state, executionId, activationId, attempt, "failed", error);
    }
  }
}
