/**
 * The operation catalog (design A-02 §1.2): declared operations, their pinned revisions, and the
 * port the Kernel calls at admission. It satisfies the Kernel's internal `OperationContractPort`
 * structurally; the Kernel never imports it and it imports only the Kernel's root.
 *
 * `declare(operation, revision, schema)` takes the schema document as canonical bytes. The order is
 * one snapshot:
 * 1. `operation`, then `revision`, must be identity text (`<code> exact @operation` / `@revision`);
 * 2. `validateCanonicalBytes(schema)` refuses anything outside the core, and its code passes through
 *    as `<code> exact ` with the empty pointer (the whole document); on success it returns the
 *    frozen value V;
 * 3. the input is copied at once into a private buffer O with typed-array intrinsics captured at
 *    load, never through `slice`, `buffer`, iterators or species. Step 2 refuses shared memory and no
 *    code runs between the two steps, so O holds exactly the bytes step 2 parsed;
 * 4. the gate reads V;
 * 5. the digest is taken over O; the interpreter later reads V.
 * Nothing reads the caller's buffer again.
 *
 * The contract is `sha256-` and the hex SHA-256 of: the ASCII profile tag and a NUL byte; the 4-byte
 * big-endian length and UTF-8 of `operation`; the same for `revision`; then O. Step 2 refuses
 * non-canonical text, so O is the canonical encoding of V and no second encoder is needed.
 */

import { createHash } from "node:crypto";
import { validateCanonicalBytes } from "@arrokothi/kernel";

import { gate } from "./gate.ts";
import { interpret } from "./interpreter.ts";
import type { JsonValue } from "./json.ts";
import { PROFILE_TAG } from "./subset.ts";
import { fixedIssue, identityTextCode, issueText } from "./text.ts";

const PrimordialUint8Array = Uint8Array;
const PrimordialTypedArrayPrototype = Object.getPrototypeOf(Uint8Array.prototype) as object;
const PrimordialTypedArrayLength = Object.getOwnPropertyDescriptor(PrimordialTypedArrayPrototype, "length")!.get!;
const PrimordialTypedArraySet = Uint8Array.prototype.set;
const PrimordialTextEncoder = TextEncoder;
const PrimordialTextEncode = TextEncoder.prototype.encode;
const PrimordialCreateHash = createHash;
const PrimordialMap = Map;
const PrimordialMapGet = Map.prototype.get;
const PrimordialMapSet = Map.prototype.set;
const PrimordialObjectFreeze = Object.freeze;
const PrimordialReflectApply = Reflect.apply;
const PrimordialError = Error;

const encoder = new PrimordialTextEncoder();
const utf8 = (text: string): Uint8Array => PrimordialReflectApply(PrimordialTextEncode, encoder, [text]) as Uint8Array;

/** O: a private copy of the caller's view, read only through captured typed-array intrinsics. */
const ownCopy = (view: Uint8Array): Uint8Array => {
  const length = PrimordialReflectApply(PrimordialTypedArrayLength, view, []) as number;
  const copy = new PrimordialUint8Array(length);
  PrimordialReflectApply(PrimordialTypedArraySet, copy, [view]);
  return copy;
};

const lengthPrefix = (bytes: Uint8Array): Uint8Array => {
  const length = PrimordialReflectApply(PrimordialTypedArrayLength, bytes, []) as number;
  const prefix = new PrimordialUint8Array(4);
  prefix[0] = (length >>> 24) & 0xff;
  prefix[1] = (length >>> 16) & 0xff;
  prefix[2] = (length >>> 8) & 0xff;
  prefix[3] = length & 0xff;
  return prefix;
};

/** The contract digest over the profile tag, the two length-prefixed identities and O. */
export function contractDigest(operation: string, revision: string, document: Uint8Array): string {
  const hash = PrimordialCreateHash("sha256");
  const operationBytes = utf8(operation);
  const revisionBytes = utf8(revision);
  hash.update(utf8(PROFILE_TAG));
  hash.update(new PrimordialUint8Array([0]));
  hash.update(lengthPrefix(operationBytes));
  hash.update(operationBytes);
  hash.update(lengthPrefix(revisionBytes));
  hash.update(revisionBytes);
  hash.update(document);
  return `sha256-${hash.digest("hex")}`;
}

/** The request the Kernel builds from a committed intent: frozen, with the input as canonical text. */
export interface OperationCheckRequest {
  readonly operation: string;
  readonly operationRevision: string;
  readonly input: string;
}

export type OperationCheckAnswer =
  | { readonly verdict: "valid" | "retired_revision"; readonly contract: string }
  | { readonly verdict: "invalid_input"; readonly contract: string; readonly issues: readonly string[] }
  | { readonly verdict: "unknown_operation" | "unknown_revision" };

export type DeclareResult = { readonly ok: true; readonly contract: string } | { readonly ok: false; readonly issues: readonly string[] };
export type RetireResult = { readonly ok: true } | { readonly ok: false; readonly reason: "unknown_operation" | "unknown_revision" };

export interface DeclaredRevision {
  readonly contract: string;
  readonly retired: boolean;
  /** The frozen schema document V. */
  readonly schema: JsonValue;
}

export interface OperationCatalog {
  declare(operation: string, revision: string, schema: Uint8Array): DeclareResult;
  retire(operation: string, revision: string): RetireResult;
  check(request: OperationCheckRequest): OperationCheckAnswer;
  /** For tests: the declared revision, or `null`. */
  inspect(operation: string, revision: string): DeclaredRevision | null;
}

interface Entry {
  readonly contract: string;
  retired: boolean;
  readonly schema: JsonValue;
}

const refused = (issue: string): DeclareResult => PrimordialObjectFreeze({ ok: false as const, issues: PrimordialObjectFreeze([issue]) });

/** A new, empty catalog. */
export function createOperationCatalog(): OperationCatalog {
  const operations = new PrimordialMap<string, Map<string, Entry>>();
  const find = (operation: string): Map<string, Entry> | undefined => PrimordialReflectApply(PrimordialMapGet, operations, [operation]) as Map<string, Entry> | undefined;
  const entryOf = (revisions: Map<string, Entry>, revision: string): Entry | undefined => PrimordialReflectApply(PrimordialMapGet, revisions, [revision]) as Entry | undefined;

  const declare = (operation: string, revision: string, schema: Uint8Array): DeclareResult => {
    const operationCode = identityTextCode(operation);
    if (operationCode !== null) return refused(fixedIssue(operationCode, "@operation"));
    const revisionCode = identityTextCode(revision);
    if (revisionCode !== null) return refused(fixedIssue(revisionCode, "@revision"));

    const validated = validateCanonicalBytes(schema);
    if (!validated.ok) return refused(issueText((validated.issues[0] as { readonly code: string }).code, ""));
    const document = ownCopy(schema);
    const value = validated.value as JsonValue;

    const gated = gate(value);
    if (gated !== null) return refused(gated);
    const contract = contractDigest(operation, revision, document);

    let revisions = find(operation);
    const existing = revisions === undefined ? undefined : entryOf(revisions, revision);
    if (existing !== undefined) {
      if (existing.retired) return refused(fixedIssue("revision_retired", "@revision"));
      if (existing.contract !== contract) return refused(fixedIssue("revision_conflict", "@revision"));
      return PrimordialObjectFreeze({ ok: true as const, contract });
    }
    if (revisions === undefined) {
      revisions = new PrimordialMap<string, Entry>();
      PrimordialReflectApply(PrimordialMapSet, operations, [operation, revisions]);
    }
    PrimordialReflectApply(PrimordialMapSet, revisions, [revision, { contract, retired: false, schema: value }]);
    return PrimordialObjectFreeze({ ok: true as const, contract });
  };

  const retire = (operation: string, revision: string): RetireResult => {
    const revisions = find(operation);
    if (revisions === undefined) return PrimordialObjectFreeze({ ok: false as const, reason: "unknown_operation" as const });
    const entry = entryOf(revisions, revision);
    if (entry === undefined) return PrimordialObjectFreeze({ ok: false as const, reason: "unknown_revision" as const });
    entry.retired = true;
    return PrimordialObjectFreeze({ ok: true as const });
  };

  const check = (request: OperationCheckRequest): OperationCheckAnswer => {
    const operation = request.operation;
    const revision = request.operationRevision;
    const input = request.input;
    const revisions = find(operation);
    if (revisions === undefined) return PrimordialObjectFreeze({ verdict: "unknown_operation" as const });
    const entry = entryOf(revisions, revision);
    if (entry === undefined) return PrimordialObjectFreeze({ verdict: "unknown_revision" as const });
    if (entry.retired) return PrimordialObjectFreeze({ verdict: "retired_revision" as const, contract: entry.contract });
    // The Kernel's canonical text, through the same strict parser the schema went through. Kernel
    // text cannot fail it; if it does, the throw is the Kernel's `contract_unavailable`.
    const parsed = validateCanonicalBytes(utf8(input));
    if (!parsed.ok) throw new PrimordialError("the request input is not canonical core text");
    const failed = interpret(entry.schema, parsed.value as JsonValue);
    if (failed === null) return PrimordialObjectFreeze({ verdict: "valid" as const, contract: entry.contract });
    return PrimordialObjectFreeze({ verdict: "invalid_input" as const, contract: entry.contract, issues: PrimordialObjectFreeze([failed]) });
  };

  const inspect = (operation: string, revision: string): DeclaredRevision | null => {
    const revisions = find(operation);
    const entry = revisions === undefined ? undefined : entryOf(revisions, revision);
    return entry === undefined ? null : PrimordialObjectFreeze({ contract: entry.contract, retired: entry.retired, schema: entry.schema });
  };

  return PrimordialObjectFreeze({ declare, retire, check, inspect });
}
