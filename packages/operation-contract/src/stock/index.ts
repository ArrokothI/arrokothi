/**
 * `@arrokothi/operation-contract/stock` — the stock producer (design A-03 §1.6, decision 3).
 *
 * ArrokothI's own operations are authored as core `ObjectSchema`s. `stockSchema` turns one into the
 * canonical bytes of a JSON Schema document for the catalog's `declare`:
 * 1. the live schema is captured once by the SDK's `toCanonicalBytes` and parsed once by the Kernel's
 *    `validateCanonicalBytes` into a frozen snapshot; nothing recurses into the live object;
 * 2. the projection reads only that snapshot, through own-member tests. A member is present when it
 *    is an own member, whatever its value: nothing is coerced, and nothing is dropped by truthiness.
 *    Output objects are built with own data properties, so every field name survives;
 * 3. a second `toCanonicalBytes` makes the schema bytes.
 *
 * Values are carried verbatim, and the catalog's gate is their only judge: `choices: false` becomes
 * the gate's `malformed_keyword`, and `pattern` its `unsupported_keyword`. The producer refuses only
 * what it cannot project. It no longer claims to reproduce core's `toJsonSchema`, which is unchanged.
 *
 * The result is `{ ok: true, schema }` or `{ ok: false, issue }` with one issue. A refusal of either
 * capture is `<code> exact ` with the empty pointer; a projection refusal points into the authored
 * schema.
 */

import { validateCanonicalBytes } from "@arrokothi/kernel";
import { toCanonicalBytes } from "@arrokothi/sdk";

const PrimordialHasOwn = Object.prototype.hasOwnProperty;
const PrimordialKeys = Object.keys;
const PrimordialIsArray = Array.isArray;
const PrimordialDefineProperty = Object.defineProperty;
const PrimordialArraySort = Array.prototype.sort;
const PrimordialArrayPush = Array.prototype.push;
const PrimordialCharCodeAt = String.prototype.charCodeAt;
const PrimordialSlice = String.prototype.slice;
const PrimordialReflectApply = Reflect.apply;

type Snapshot = null | boolean | number | string | readonly Snapshot[] | { readonly [key: string]: Snapshot };
type SnapshotObject = { readonly [key: string]: Snapshot };
type Output = { [key: string]: unknown };

export type StockResult = { readonly ok: true; readonly schema: Uint8Array } | { readonly ok: false; readonly issue: string };

const hasOwn = (holder: object, key: string): boolean => PrimordialReflectApply(PrimordialHasOwn, holder, [key]) as boolean;
const isObject = (value: unknown): value is SnapshotObject => value !== null && typeof value === "object" && !PrimordialIsArray(value);
const put = (target: Output, key: string, value: unknown): void => {
  PrimordialDefineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
};

const escapeToken = (token: string): string => {
  let out = "";
  for (let index = 0; index < token.length; index += 1) {
    const unit = PrimordialReflectApply(PrimordialCharCodeAt, token, [index]) as number;
    out += unit === 0x7e ? "~0" : unit === 0x2f ? "~1" : (PrimordialReflectApply(PrimordialSlice, token, [index, index + 1]) as string);
  }
  return out;
};
const child = (pointer: string, token: string): string => `${pointer}/${escapeToken(token)}`;

/**
 * A pointer into the authored stock schema. Producer pointers stay below the cap: the snapshot is
 * within the core's limits, but a refusal names the node or member, never a longer path than the
 * authored one, so the gate's abbreviation rule is reused for safety.
 */
const POINTER_LIMIT = 256;
const issue = (code: string, pointer: string): string => {
  let scalars = 0;
  let kept = 0;
  for (let index = 0; index < pointer.length;) {
    const unit = PrimordialReflectApply(PrimordialCharCodeAt, pointer, [index]) as number;
    index += unit >= 0xd800 && unit <= 0xdbff && index + 1 < pointer.length ? 2 : 1;
    scalars += 1;
    if (scalars === POINTER_LIMIT - 1) kept = index;
    if (scalars > POINTER_LIMIT) return `${code} abbreviated ${PrimordialReflectApply(PrimordialSlice, pointer, [0, kept]) as string}`;
  }
  return `${code} exact ${pointer}`;
};

class Refusal {
  readonly issue: string;
  constructor(text: string) {
    this.issue = text;
  }
}

const KIND_MEMBERS: Readonly<Record<string, readonly string[]>> = {
  string: ["kind", "minLength", "maxLength", "pattern"],
  number: ["kind", "min", "max", "integer"],
  boolean: ["kind"],
  enum: ["kind", "choices"],
  string_array: ["kind", "maxItems", "choices"],
  array: ["kind", "items", "maxItems"],
  object: ["kind", "fields", "additionalProperties"],
};
const REQUIRED_MEMBER: Readonly<Record<string, string | undefined>> = { enum: "choices", array: "items", object: "fields" };
const WRAPPER_MEMBERS: readonly string[] = ["schema", "required", "description"];

const listed = (list: readonly string[], value: string): boolean => {
  for (let index = 0; index < list.length; index += 1) if (list[index] === value) return true;
  return false;
};

/** Refuses the first own member of `node` outside `allowed`, in `Object.keys` order. */
const refuseUnknownMembers = (node: SnapshotObject, allowed: readonly string[], pointer: string): void => {
  const keys = PrimordialKeys(node);
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index] as string;
    if (!listed(allowed, key)) throw new Refusal(issue("stock_unknown_member", child(pointer, key)));
  }
};

/** The JSON Schema of one ValueSchema node of the snapshot. */
function project(node: Snapshot, pointer: string): Output {
  if (!isObject(node)) throw new Refusal(issue("stock_malformed_member", pointer));
  if (!hasOwn(node, "kind")) throw new Refusal(issue("stock_missing_member", child(pointer, "kind")));
  const kind = node["kind"];
  if (kind === "any") throw new Refusal(issue("stock_unsupported_kind", child(pointer, "kind")));
  if (typeof kind !== "string" || !hasOwn(KIND_MEMBERS, kind)) throw new Refusal(issue("stock_unknown_kind", child(pointer, "kind")));
  refuseUnknownMembers(node, KIND_MEMBERS[kind] as readonly string[], pointer);
  const required = REQUIRED_MEMBER[kind];
  if (required !== undefined && !hasOwn(node, required)) throw new Refusal(issue("stock_missing_member", child(pointer, required)));

  const out: Output = {};
  switch (kind) {
    case "string": {
      put(out, "type", "string");
      for (const name of ["minLength", "maxLength", "pattern"]) if (hasOwn(node, name)) put(out, name, node[name]);
      return out;
    }
    case "number": {
      if (hasOwn(node, "integer") && typeof node["integer"] !== "boolean") throw new Refusal(issue("stock_malformed_member", child(pointer, "integer")));
      put(out, "type", hasOwn(node, "integer") && node["integer"] === true ? "integer" : "number");
      if (hasOwn(node, "min")) put(out, "minimum", node["min"]);
      if (hasOwn(node, "max")) put(out, "maximum", node["max"]);
      return out;
    }
    case "boolean": {
      put(out, "type", "boolean");
      return out;
    }
    case "enum": {
      put(out, "type", "string");
      put(out, "enum", node["choices"]);
      return out;
    }
    case "string_array": {
      const items: Output = {};
      put(items, "type", "string");
      if (hasOwn(node, "choices")) put(items, "enum", node["choices"]);
      put(out, "type", "array");
      put(out, "items", items);
      if (hasOwn(node, "maxItems")) put(out, "maxItems", node["maxItems"]);
      return out;
    }
    case "array": {
      put(out, "type", "array");
      put(out, "items", project(node["items"] as Snapshot, child(pointer, "items")));
      if (hasOwn(node, "maxItems")) put(out, "maxItems", node["maxItems"]);
      return out;
    }
    default: {
      // object
      const fields = node["fields"];
      const fieldsPointer = child(pointer, "fields");
      if (!isObject(fields)) throw new Refusal(issue("stock_malformed_member", fieldsPointer));
      const properties: Output = {};
      const requiredNames: string[] = [];
      const names = PrimordialKeys(fields);
      for (let index = 0; index < names.length; index += 1) {
        const name = names[index] as string;
        const wrapper = fields[name];
        const wrapperPointer = child(fieldsPointer, name);
        if (!isObject(wrapper)) throw new Refusal(issue("stock_malformed_member", wrapperPointer));
        refuseUnknownMembers(wrapper, WRAPPER_MEMBERS, wrapperPointer);
        if (!hasOwn(wrapper, "schema")) throw new Refusal(issue("stock_missing_member", child(wrapperPointer, "schema")));
        if (hasOwn(wrapper, "required") && typeof wrapper["required"] !== "boolean") throw new Refusal(issue("stock_malformed_member", child(wrapperPointer, "required")));
        const projected = project(wrapper["schema"] as Snapshot, child(wrapperPointer, "schema"));
        if (hasOwn(wrapper, "description")) put(projected, "description", wrapper["description"]);
        put(properties, name, projected);
        if (hasOwn(wrapper, "required") && wrapper["required"] === true) PrimordialReflectApply(PrimordialArrayPush, requiredNames, [name]);
      }
      put(out, "type", "object");
      put(out, "properties", properties);
      if (requiredNames.length > 0) {
        // UTF-16 code-unit order, so the authoring order of the fields does not matter.
        PrimordialReflectApply(PrimordialArraySort, requiredNames, [(left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)]);
        put(out, "required", requiredNames);
      }
      put(out, "additionalProperties", hasOwn(node, "additionalProperties") ? node["additionalProperties"] : false);
      return out;
    }
  }
}

/** The canonical bytes of the JSON Schema document a core `ObjectSchema` projects to, or one refusal. */
export function stockSchema(objectSchema: unknown): StockResult {
  const captured = toCanonicalBytes(objectSchema);
  if (!captured.ok) return { ok: false, issue: issue((captured.issues[0] as { readonly code: string }).code, "") };
  const snapshot = validateCanonicalBytes(captured.value);
  if (!snapshot.ok) return { ok: false, issue: issue((snapshot.issues[0] as { readonly code: string }).code, "") };
  let projected: Output;
  try {
    projected = project(snapshot.value as Snapshot, "");
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, issue: error.issue };
    throw error;
  }
  const bytes = toCanonicalBytes(projected);
  if (!bytes.ok) return { ok: false, issue: issue((bytes.issues[0] as { readonly code: string }).code, "") };
  return { ok: true, schema: bytes.value };
}
