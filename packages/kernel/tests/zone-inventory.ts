/**
 * The reasoned inventory the zone analysis is checked against (correction DEC-8/DEC-9, contract
 * revision 8). Every site `zone-analysis.ts` reports must appear here with its reason, at its exact
 * count; a new site fails until it is classified or removed. `ambient-reads.test.ts` and
 * `control-commits.test.ts` both read this file.
 */

import type { AccessKind, AccessMode } from "./zone-analysis.ts";

export interface InventoryEntry {
  readonly file: string;
  readonly kind: AccessKind;
  readonly mode: AccessMode;
  readonly text: string;
  readonly count: number;
  readonly reason: string;
  /** A receiver whose `hasOwnValue(...)` check must precede the read in its function. */
  readonly guard?: string;
  /** The index read sits in a `for (let i = n; i < X.length; i += 1)` loop that leaves `i` and `X` unchanged. */
  readonly bounded?: true;
  /** The read may run caller code (an own accessor or a Proxy trap): the effect analysis treats it as foreign. */
  readonly getter?: true;
}

const DESCRIPTOR = "engine-built property descriptor; `value` is read only after `hasOwnValue` proves the descriptor owns it";
const KERNEL_LIST = "a Kernel-built dense list (appendOwn/literal), read below its own length";
const STRING = "a string, read below its own length: an own character position, no prototype consulted";

export const ACCESS_INVENTORY: readonly InventoryEntry[] = [
  { file: "own-array.ts", kind: "dynamic", mode: "write", text: "bytes[index]", count: 1, reason: "writeByte: owned Uint8Array integer-indexed storage has no inherited setter fallback; encoder supplies in-range offsets" },
  { file: "canonical-bytes.ts", kind: "optional", mode: "read", text: 'Object.getOwnPropertyDescriptor(PrimordialTypedArrayPrototype, "length")!.get', count: 1, reason: "trusted load-time capture of the native typed-array length getter, an own accessor" },
  { file: "canonical-bytes.ts", kind: "optional", mode: "read", text: 'Object.getOwnPropertyDescriptor(PrimordialTypedArrayPrototype, "buffer")!.get', count: 1, reason: "trusted load-time capture of the native typed-array buffer getter, an own accessor" },
  { file: "canonical-bytes.ts", kind: "dynamic", mode: "read", text: "bytes[index]", count: 2, reason: "decodeUtf8 reads its owned typed view within a native-length check; continuation length is checked before the inner loop" },
  { file: "canonical-bytes.ts", kind: "index", mode: "read", text: "keys[index]", count: 1, bounded: true, reason: "Object.keys of the owned parse yields a dense own-data list; captured sort preserves it" },
  { file: "canonical-bytes.ts", kind: "dynamic", mode: "read", text: "(value as { readonly [key: string]: BoundaryValue })[key]", count: 1, reason: "encoder consumes only frozen parse-owned records and a key from Object.keys of that same record" },
  { file: "envelope.ts", kind: "spread", mode: "read", text: "...problem", count: 1, reason: "identityTextIssue returns a frozen own-data issue made by the core" },
  // coordinator.ts
  { file: "coordinator.ts", kind: "assertion", mode: "introduce", text: "initialObserved as InputContent", count: 1, reason: "an observed caller value already checked to be a non-null object; acceptInputContent reads it only through observeField (its parameter is an envelope seed below)" },
  { file: "coordinator.ts", kind: "index", mode: "read", text: "controls[index]", count: 1, bounded: true, reason: "the trusted host's controlScopes list (DEC-8 host contract), read below its own length" },
  { file: "coordinator.ts", kind: "index", mode: "read", text: "cancels[index]", count: 1, bounded: true, reason: "the trusted host's cancelScopes list (K1.3, the same host contract as controlScopes), read below its own length" },
  { file: "coordinator.ts", kind: "index", mode: "read", text: "scalars[scalarIndex]", count: 1, bounded: true, reason: KERNEL_LIST },
  { file: "coordinator.ts", kind: "spread", mode: "read", text: "...already.decision", count: 1, reason: "the frozen Kernel-built decision retained for replay" },
  { file: "coordinator.ts", kind: "spread", mode: "read", text: "...decision", count: 1, reason: "#accept's frozen Kernel-built decision" },
  { file: "coordinator.ts", kind: "spread", mode: "read", text: "...exchange.activation", count: 1, reason: "the frozen Kernel-built Activation (takeover copies it with a new epoch)" },
  // state.ts (COORD-REFACTOR-01: the view projections moved here with the records they read)
  { file: "state.ts", kind: "spread", mode: "read", text: "...base", count: 1, reason: "a view literal built immediately above" },
  { file: "state.ts", kind: "spread", mode: "read", text: "...(entry.inputId as InputId)", count: 1, reason: "the frozen Kernel copy of an accepted Input ID; application input always owns one (K1.3 makes the field nullable for timeouts)" },
  // envelope.ts
  { file: "envelope.ts", kind: "dynamic", mode: "read", text: "(holder as Record<string, unknown>)[key]", count: 1, getter: true, reason: "observeOwn: the single own observation, reached only after the holder's own descriptor was found" },
  { file: "envelope.ts", kind: "envelope", mode: "read", text: "(holder as Record<string, unknown>)[key]", count: 1, reason: "the same observation: the one member access the envelope rule permits on a caller-owned value" },
  { file: "envelope.ts", kind: "index", mode: "read", text: "issue.path[0]", count: 1, reason: "first code unit of a Kernel-built path, read only when the path is non-empty" },
  { file: "envelope.ts", kind: "index", mode: "read", text: "projected.path[0]", count: 1, reason: "first code unit of a projected path, read only when it is not empty" },
  { file: "envelope.ts", kind: "index", mode: "read", text: "text[index]", count: 2, bounded: true, reason: STRING },
  { file: "envelope.ts", kind: "optional", mode: "read", text: 'PrimordialGetOwnPropertyDescriptor(issue, "occurrences")?.value', count: 3, reason: "descriptor of a Kernel-built issue's own data field (or none): a data descriptor owns `value`" },
  { file: "envelope.ts", kind: "optional", mode: "read", text: 'PrimordialGetOwnPropertyDescriptor(issue, "root")?.value', count: 1, reason: "same: Kernel-built issue, data field" },
  { file: "envelope.ts", kind: "spread", mode: "read", text: "...issue", count: 1, reason: "a Kernel-built issue record" },
  // identity.ts
  { file: "identity.ts", kind: "dynamic", mode: "read", text: "BOUNDARY_PREFIX[boundary]", count: 1, reason: "module-private literal owning every ReceiptBoundary key; `boundary` is always a Kernel literal" },
  { file: "identity.ts", kind: "index", mode: "read", text: "caller.scopes[index]", count: 1, bounded: true, reason: "the trusted host's scopes list (host contract), read below its own length" },
  { file: "identity.ts", kind: "index", mode: "read", text: "parts[index]", count: 1, bounded: true, reason: "a Kernel array literal of identity parts, read below its length" },
  // lifecycle.ts
  { file: "lifecycle.ts", kind: "index", mode: "read", text: "TERMINAL_STATES[index]", count: 1, bounded: true, reason: "a module-private frozen literal, read below its length" },
  // outcome.ts
  { file: "outcome.ts", kind: "index", mode: "read", text: "allowed[position]", count: 1, bounded: true, reason: "a Kernel literal list of known field names, read below its length" },
  { file: "outcome.ts", kind: "index", mode: "read", text: "key[index]", count: 2, bounded: true, reason: STRING },
  { file: "outcome.ts", kind: "index", mode: "read", text: "keys[index]", count: 1, bounded: true, reason: "the engine-built own-keys list, read below its length" },
  // own-array.ts
  { file: "own-array.ts", kind: "assertion", mode: "introduce", text: "PrimordialObjectCreate(null) as { value: unknown; writable: boolean; enumerable: boolean; configurable: boolean; }", count: 1, reason: "the null-prototype descriptor under construction in defineData" },
  { file: "own-array.ts", kind: "assertion", mode: "introduce", text: "PrimordialObjectCreate(null) as { value?: unknown; writable?: unknown; enumerable?: unknown; configurable?: unknown; get?: unknown; set?: unknown; }", count: 1, reason: "the null-prototype descriptor under construction in restoreDescriptor" },
  { file: "own-array.ts", kind: "dynamic", mode: "delete", text: "(holder as Record<string | symbol, unknown>)[key]", count: 1, reason: "restoreDescriptor removing a slot that did not exist when saved: [[Delete]] of an own property, no prototype consulted" },
  { file: "own-array.ts", kind: "optional", mode: "read", text: "(fieldDescriptor as { readonly value?: unknown }).value", count: 1, guard: "fieldDescriptor", reason: DESCRIPTOR },
  { file: "own-array.ts", kind: "optional", mode: "read", text: "descriptor.value", count: 1, guard: "descriptor", reason: "readAt: " + DESCRIPTOR },
  ...(["value", "writable", "enumerable", "configurable", "get", "set"] as const).map((field): InventoryEntry => ({
    file: "own-array.ts", kind: "optional", mode: "write", text: `safe.${field}`, count: 1, reason: "a null-prototype descriptor under construction: no chain to consult",
  })),

];

/**
 * Parameters that receive caller-owned envelopes although they are not public-method parameters,
 * because an inventoried assertion hands them one: `name#index`.
 */
export const EXTRA_ENVELOPE_PARAMETERS: readonly string[] = ["acceptInputContent#0"];

/** Calls into code outside the zone, by `foreignCallKey`. Each may run arbitrary code and reenter. */
export const FOREIGN_CALLS: ReadonlyMap<string, string> = new Map([
  ["#deliver this.#driver.deliver(intent.activation, settlement, intent.submission)", "the Driver's delivery of the frozen Activation, a fresh settlement capability and the frozen grant, after the decision is recorded (post-commit)"],
  ["hostMember PrimordialReflectApply(getter, holder, [])", "a trusted host object's own accessor for an optional member, with the host as receiver"],
  ["requestTakeover PrimordialReflectApply(establish, this.#driver, [exchange.activation])", "the Driver's safe-replacement callback on the frozen current Activation; K1.2-DEC-19 revalidates after it"],
  ["#requestCancellation PrimordialReflectApply(ask, this.#driver, [request])", "the Driver's cancellation request (owner choice 01), after the cancellation is recorded (post-commit); its return value is never read"],
  ["readClock PrimordialReflectApply(now, clock, [])", "the host clock's `now`, resolved on its own chain (K1.3): a trusted host callback that may reenter, read before the basis of every plan it informs"],
  // K2.1 (design 02 § 5): the named test admission's callback, under the per-Effect in-flight guard;
  // `#recordAttempt` re-establishes every check and binds its basis after it.
  ["#attemptEffect PrimordialReflectApply(mode.admission.decide, undefined, [view])", "the declared test admission's decision on a frozen Kernel-built intent view; it may reenter, and nothing is recorded until #recordAttempt revalidates after it"],
  ["#invokeAdapter PrimordialReflectApply(mode.invoke, mode.adapter, [requestOf(executionId, intent, attemptId), report])", "the trusted adapter's invoke with the frozen request and a fresh report capability, after the attempt is recorded (post-commit); its return value is never read"],
  // K2.2a (design A-01 §1.3): the operation-contract port's `check`, read once at installation, called
  // twice per attempt under the per-Effect guard; its answer is observed once by readContractAnswer and
  // nothing is recorded until #recordRefusal or #recordAttempt revalidates after it.
  ["#checkContract PrimordialReflectApply(mode.check, mode.contracts, [request])", "the trusted operation-contract port's check on a frozen Kernel-built request; it may reenter, a throw is unusable, and nothing is recorded until the commit revalidates after it"],
  // The internal test factory reaches the coordinator's private Effect machinery through the frozen
  // accessor its static block built. The analysis cannot resolve a call through that record, so it is
  // treated conservatively as foreign; the callees are the coordinator's own methods.
  ["createTestEffectCoordinator access.install(coordinator, configuration.admission, configuration.adapter, configuration.contracts, limit as number)", "the coordinator's own #installEffects, through its static accessor"],
  ["createTestEffectCoordinator access.inspect(coordinator, caller, executionId)", "the coordinator's own #inspectEffects, through its static accessor"],
  ["createTestEffectCoordinator access.pending(coordinator)", "the coordinator's own #pendingEffects, through its static accessor"],
  ["createTestEffectCoordinator access.attempt(coordinator, key)", "the coordinator's own #attemptEffect, through its static accessor"],
]);

/**
 * Functions whose effect summary is declared rather than derived. The serializer environment installs
 * load-time primordials over built-in slots and restores every saved slot in `finally`, so it changes
 * no pre-existing object on normal or exceptional exit; it runs the dependency (foreign) and the
 * work callback it is given.
 */
export const EFFECT_OVERRIDES: ReadonlyMap<string, { readonly foreign: boolean; readonly mutates: boolean; readonly callsParameters: readonly number[]; readonly reason: string }> = new Map([
]);

/**
 * K2.1: coordinator writes that change no accepted state, which the conservative effect analysis cannot
 * tell apart from accepted state (`mutationsOutsideHandOver`). Keyed by its report text; each must stay
 * exactly as written, so any other write is still reported.
 */
export const OPERATIONAL_MUTATIONS: ReadonlyMap<string, string> = new Map([
  [
    "#installEffects: this.#effects = PrimordialObjectFreeze({ admission, adapter, invoke: invoke as (...args: never[]) =>",
    "installs the coordinator's Effect mode once, at test construction, before any Execution exists; configuration, not accepted state",
  ],
  [
    "#attemptEffect: mode.guard.top = frame",
    "pushes the per-Effect admission-callback guard frame (design 02 § 5): a call-stack guard, never accepted state or inspected",
  ],
  [
    "#attemptEffect: mode.guard.top = frame.previous",
    "pops that frame in `finally` on every exit; a plain write, so no intercepted operation can leave the guard set",
  ],
  [
    "<module>: coordinator.#inspectEffects(caller, executionId)",
    "the static accessor's delegation to #inspectEffects, whose only write is its unknown-destination refusal exit",
  ],
]);

export const getterReads = (): Set<string> =>
  new Set(ACCESS_INVENTORY.filter((entry) => entry.getter === true).map((entry) => `${entry.file} ${entry.text}`));

/**
 * The fields whose writers are fixed (DEC-9), with the element type of the list a field holds when
 * it holds one, and the only functions allowed to write or mutate it.
 */
export const WRITE_SITES: ReadonlyMap<string, { readonly element?: string; readonly owners: readonly string[] }> = new Map([
  ["codeHold", { owners: ["applyControlCommit"] }],
  ["protocolFailureHold", { owners: ["applyControlCommit", "requestTakeover"] }],
  ["nextAcceptancePosition", { owners: ["#accept", "#mint", "requestTakeover"] }],
  ["recoveryHistory", { element: "RecoveryHistoryRecord", owners: ["#accept", "applyControlCommit", "requestTakeover"] }],
  ["receipts", { element: "Receipt", owners: ["#accept", "dispatch", "requestTakeover", "submitInput"] }],
]);
