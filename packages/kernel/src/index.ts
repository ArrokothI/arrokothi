/**
 * `@arrokothi/kernel` - the target Kernel.
 *
 * This package is the enforced location for Kernel work under the target
 * [Activation/Outcome protocol](../../../mental-model/mechanisms/execution-cycle.md). K1.0 created it
 * as a refusal-only landing zone. K1.1 implemented its first protocol boundaries: atomic creation
 * with initial input, post-creation input ingress under the Input ID triple, batch reservation and
 * asynchronous Driver dispatch, ordinary redelivery, and the inspection that makes those facts
 * observable. K1.2 adds Outcome acceptance: replay and conflict, whole-envelope validation, the
 * atomic commit of acknowledgment, progress, Emissions and the next step, `continue`/`complete`/
 * `fail` with the terminal disposition of unprocessed input, authorized takeover, and the
 * inspectable recovery holds for unavailable pinned code and for unclassifiable responses.
 *
 * K1.3 adds waits and their deadlines: `await` registration, wake by an eligible input, the host's
 * timer entries (`pendingTimers`, `fireTimer`) over an injected clock, wait-ended batch selection, and
 * out-of-band cancellation (`cancelExecution`, and the Execution deadline set at creation) with the
 * CX-6 fence for losing Outcomes and an optional Driver cancellation request.
 *
 * **It is not a working Kernel yet.** K2.1 adds Effect intents only behind an internal test factory
 * (`test-admission.ts`), which this entry does not export: a coordinator built here refuses an Outcome
 * proposing an Effect whole until K2.3. K2.2a puts the operation contract around the factory's test
 * admission (`operation-port.ts`, also not exported); K2.2b replaces the test admission with production
 * admission. The legacy bridge, the SDK host
 * entry and the E1 gate are K1.4's. A surface a later packet owns refuses by name rather than answering
 * with a no-op. The boundary this package is held to is recorded in
 * `docs/development/kernel-ownership.md` and enforced by
 * `tests/conformance/architecture/kernel-landing-zone.test.ts`: nothing here may import
 * `@arrokothi/core`, any provider or Runtime integration, or the SDK. External reach is `node:`
 * builtins only. BINDING-01 moves live-object capture and its JCS dependency to SDK internal code.
 *
 * The current, supported, explicitly legacy implementation remains `@arrokothi/core`. Nothing here
 * replaces it, and no existing consumer is routed through this package.
 */

export { UnsupportedKernelSurfaceError, refuseUnsupportedSurface } from "./unsupported.ts";

export { ExecutionCoordinator } from "./coordinator.ts";
export type {
  CoordinatorOptions,
  CreateExecutionRequest,
  CreationAccepted,
  DispatchAccepted,
  DispatchOptions,
  InputAccepted,
  InputContent,
  OutcomeAccepted,
  PendingTimer,
  RecoveryDecision,
  SubmitInputRequest,
  TakeoverAccepted,
  TimerFireAnswer,
  TimerKey,
  WaitOutcome,
} from "./coordinator.ts";

export type { KernelClock } from "./time.ts";
export type { AcceptedAlternative, AcceptedSubscription, AcceptedWait, DependencyAlternative, InputSubscription, SourceCategory, WaitDeclaration } from "./waits.ts";

export type {
  CodeAvailability,
  EmissionProposal,
  OutcomeEnvelope,
  OutcomeNext,
  ProtocolFailureReport,
  RecoveryRequest,
  TakeoverRequest,
} from "./outcome.ts";

export type {
  Activation,
  ActivationEvent,
  DeliverySettlement,
  ExecutionDriver,
  InputActivationEvent,
  SubmissionGrant,
  TimeoutActivationEvent,
} from "./driver.ts";

export { creationRequestIdKey, inputIdKey, mayReachScope, mintReceipt } from "./identity.ts";
export type { AuthenticatedCaller, CreationRequestId, InputId, Receipt, ReceiptBoundary } from "./identity.ts";

export type {
  ActivationView,
  DeliveryAttemptView,
  EmissionView,
  ExchangeView,
  ExecutionView,
  InputMailboxEntryView,
  MailboxDisposition,
  MailboxEntryView,
  ReadinessView,
  RecoveryHistoryRecord,
  RecoveryHoldView,
  RetiredWaitView,
  TerminalResultView,
  TimeoutMailboxEntryView,
  TimerFireResult,
  TimerFireView,
  WaitView,
} from "./inspection.ts";

export { TERMINAL_STATES, isTerminal } from "./lifecycle.ts";
export type { ExecutionState } from "./lifecycle.ts";

export { UNKNOWN_DESTINATION_REASON } from "./refusal.ts";
export type { RefusalClassification, RefusalRecord } from "./refusal.ts";

export { err, ok } from "./result.ts";
export type { Err, Ok, Result } from "./result.ts";

export { BOUNDARY_LIMITS, validateCanonicalBytes } from "./values.ts";
export type { BoundaryValue, ValueIssue, ValueIssueCode } from "./values.ts";
