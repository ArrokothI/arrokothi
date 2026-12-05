/**
 * K2.2a: the operation-contract port (design A-01 §1.1, unchanged in designs A-02 and A-03).
 *
 * Internal: `index.ts` re-exports nothing from this module, and only the internal test factory
 * (`test-admission.ts`) installs a port. The Kernel package keeps zero dependencies: the catalog that
 * implements the port (`@arrokothi/operation-contract`) satisfies it structurally, and only tests wire
 * the two, as K2.1's tests wire the adapter.
 *
 * - **Synchronous**, like K2.1's dispatch: validation is local and bounded.
 * - **Read like the adapter.** `check` is read once at installation. Each answer is observed once,
 *   own data fields only: `contract` must be identity text, and `issues` at most 8 identity-text
 *   entries of at most 512 scalar values. A throw, a Proxy, an accessor, or any other shape is
 *   *unusable*, which admission answers as `contract_unavailable` and records nothing.
 * - **Verdict only.** The Kernel never reads a value, default or normalized input from the port: the
 *   adapter still receives the intent's own input, so a validator cannot mutate, default or coerce
 *   what is sent. `contract` is the catalog's revision digest, recorded but not computed here.
 */

import { identityTextIssue, isProxyValue } from "./canonical-bytes.ts";
import type { EffectIntentRecord } from "./effect-dispatch.ts";
import { appendOwn, descriptorValue, isDataDescriptor } from "./own-array.ts";

const PrimordialObjectFreeze = Object.freeze;
const PrimordialGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
const PrimordialArrayIsArray = Array.isArray;
const PrimordialCharCodeAt = String.prototype.charCodeAt;
const PrimordialReflectApply = Reflect.apply;

/** The frozen request the Kernel builds from one committed intent. */
export interface OperationCheckRequest {
  readonly operation: string;
  readonly operationRevision: string;
  /** The canonical JSON text of the intent's input, as accepted with the Outcome. */
  readonly input: string;
}

export type OperationCheckAnswer =
  | { readonly verdict: "valid" | "retired_revision"; readonly contract: string }
  | { readonly verdict: "invalid_input"; readonly contract: string; readonly issues: readonly string[] }
  | { readonly verdict: "unknown_operation" | "unknown_revision" };

export interface OperationContractPort {
  check(request: OperationCheckRequest): OperationCheckAnswer;
}

/** A refusal verdict: the request can never be admitted. */
export type RefusalVerdict = "retired_revision" | "invalid_input" | "unknown_operation" | "unknown_revision";

/** What admission takes from one port answer. */
export type ContractReading =
  | { readonly kind: "unusable" }
  | { readonly kind: "valid"; readonly contract: string }
  | { readonly kind: "refusal"; readonly verdict: RefusalVerdict; readonly contract: string | null; readonly issues: readonly string[] };

/** The most issues one answer may carry, and the most scalar values in one issue. */
export const ISSUE_LIMIT = 8;
export const ISSUE_SCALAR_LIMIT = 512;

const UNUSABLE: ContractReading = PrimordialObjectFreeze({ kind: "unusable" as const });
const NO_ISSUES: readonly string[] = PrimordialObjectFreeze([] as string[]);

/** The port request of one committed intent, from its committed fields only. */
export const operationRequestOf = (intent: EffectIntentRecord): OperationCheckRequest =>
  PrimordialObjectFreeze({ operation: intent.operation, operationRevision: intent.operationRevision, input: intent.inputText });

/** One own data member: absent, its value, or `null` for an accessor (which is unusable). */
const ownData = (holder: object, key: string): { readonly present: boolean; readonly value: unknown } | null => {
  const descriptor = PrimordialGetOwnPropertyDescriptor(holder, key);
  if (descriptor === undefined) return { present: false, value: undefined };
  if (!isDataDescriptor(descriptor)) return null;
  return { present: true, value: descriptorValue(descriptor) };
};

const scalarCount = (text: string): number => {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = PrimordialReflectApply(PrimordialCharCodeAt, text, [index]) as number;
    if (unit >= 0xd800 && unit <= 0xdbff) index += 1;
    count += 1;
  }
  return count;
};

const identityText = (value: unknown): value is string => typeof value === "string" && identityTextIssue(value) === null;

/** The contract member, which must be own data identity text. */
const contractOf = (answer: object): string | null => {
  const member = ownData(answer, "contract");
  if (member === null || !member.present || !identityText(member.value)) return null;
  return member.value;
};

/** A frozen copy of the issues member, or `null` when it breaks the bounds. */
const issuesOf = (answer: object): readonly string[] | null => {
  const member = ownData(answer, "issues");
  if (member === null || !member.present) return null;
  const list = member.value;
  if (list === null || typeof list !== "object" || isProxyValue(list) || !PrimordialArrayIsArray(list)) return null;
  const length = ownData(list, "length");
  if (length === null || typeof length.value !== "number" || length.value > ISSUE_LIMIT) return null;
  const copied: string[] = [];
  for (let index = 0; index < length.value; index += 1) {
    const entry = ownData(list, `${index}`);
    if (entry === null || !entry.present || !identityText(entry.value) || scalarCount(entry.value) > ISSUE_SCALAR_LIMIT) return null;
    appendOwn(copied, entry.value);
  }
  return copied.length === 0 ? NO_ISSUES : PrimordialObjectFreeze(copied);
};

/**
 * Observes one port answer once, own data fields only. Extra fields (`input`, `normalized`, `default`)
 * are never read. Anything outside the declared shapes is unusable.
 */
export function readContractAnswer(answer: unknown): ContractReading {
  try {
    if (answer === null || typeof answer !== "object" || isProxyValue(answer)) return UNUSABLE;
    const verdict = ownData(answer, "verdict");
    if (verdict === null || !verdict.present) return UNUSABLE;
    const value = verdict.value;
    if (value === "unknown_operation" || value === "unknown_revision") {
      return PrimordialObjectFreeze({ kind: "refusal" as const, verdict: value, contract: null, issues: NO_ISSUES });
    }
    if (value !== "valid" && value !== "retired_revision" && value !== "invalid_input") return UNUSABLE;
    const contract = contractOf(answer);
    if (contract === null) return UNUSABLE;
    if (value === "valid") return PrimordialObjectFreeze({ kind: "valid" as const, contract });
    if (value === "retired_revision") return PrimordialObjectFreeze({ kind: "refusal" as const, verdict: value, contract, issues: NO_ISSUES });
    const issues = issuesOf(answer);
    return issues === null ? UNUSABLE : PrimordialObjectFreeze({ kind: "refusal" as const, verdict: value, contract, issues });
  } catch {
    return UNUSABLE;
  }
}
