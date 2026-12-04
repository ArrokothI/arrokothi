/**
 * The subset gate (design A-01 §3, design A-02 §3): it decides whether a frozen schema document lies
 * inside the enforced subset, and refuses it with exactly one issue otherwise.
 *
 * The order is fixed (design A-02 §3, made exact here). The gate visits the document depth-first:
 * 1. a node must be a JSON object;
 * 2. its members, in `Object.keys` order: a member's own refusal first, then its subschemas. A valid
 *    `type` gives the node its kind, which decides where each enforced keyword may appear; without
 *    `type`, an `enum` member makes a bare-enum node. When the kind is unknown (no `type` and no `enum`,
 *    or an invalid `type`), placement is not judged: the node is refused anyway, by its `type` member or
 *    by step 3. At the root, a valid `type` other than `"object"` is `root_not_object`;
 * 3. after the members: a node with neither `type` nor `enum` is `missing_keyword` at `type`; a root
 *    bare-enum node is `root_not_object`; an array node without `items` is `missing_keyword` at `items`.
 * The first refusal ends the gate.
 */

import { hasOwn, isArray, isInteger, isObject, keysOf, member, type JsonObject, type JsonValue } from "./json.ts";
import { DIALECTS, DISPOSITIONS, TYPE_NAMES, type NodeKind } from "./subset.ts";
import { childPointer, issueText } from "./text.ts";

const PrimordialMap = Map;
const PrimordialMapGet = Map.prototype.get;
const PrimordialMapHas = Map.prototype.has;
const PrimordialMapSet = Map.prototype.set;
const PrimordialReflectApply = Reflect.apply;

const dispositionOf = (keyword: string): string | undefined => PrimordialReflectApply(PrimordialMapGet, DISPOSITIONS, [keyword]) as string | undefined;

const listed = (list: readonly string[], value: string): boolean => {
  for (let index = 0; index < list.length; index += 1) if (list[index] === value) return true;
  return false;
};

const nonNegativeInteger = (value: JsonValue): boolean => typeof value === "number" && isInteger(value) && value >= 0;

/** Whether `value` is an array of strings with no repeated entry. */
const distinctStrings = (value: readonly JsonValue[]): boolean => {
  const seen = new PrimordialMap<string, true>();
  for (let index = 0; index < value.length; index += 1) {
    const entry = value[index];
    if (typeof entry !== "string") return false;
    if (PrimordialReflectApply(PrimordialMapHas, seen, [entry]) === true) return false;
    PrimordialReflectApply(PrimordialMapSet, seen, [entry, true]);
  }
  return true;
};

const ANNOTATION_VALUE: Readonly<Record<string, "string" | "array" | "boolean">> = Object.freeze({
  title: "string",
  description: "string",
  $comment: "string",
  examples: "array",
  deprecated: "boolean",
});

/** The first refusal of `document`, as issue text, or `null` when the document is inside the subset. */
export function gate(document: JsonValue): string | null {
  return node(document, "", true);
}

/** The node's kind: its valid `type`, a bare-enum node, or `null` when unknown. */
const kindOf = (schema: JsonObject): NodeKind | null => {
  if (hasOwn(schema, "type")) {
    const type = member(schema, "type");
    return typeof type === "string" && listed(TYPE_NAMES, type) ? (type as NodeKind) : null;
  }
  return hasOwn(schema, "enum") ? "enum" : null;
};

function node(schema: JsonValue, pointer: string, root: boolean): string | null {
  if (!isObject(schema)) return issueText("unsupported_form", pointer);
  const kind = kindOf(schema);
  const keys = keysOf(schema);
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index] as string;
    const refused = memberRefusal(schema, kind, key, childPointer(pointer, key), root);
    if (refused !== null) return refused;
  }
  if (!hasOwn(schema, "type") && !hasOwn(schema, "enum")) return issueText("missing_keyword", childPointer(pointer, "type"));
  if (root && kind === "enum") return issueText("root_not_object", "");
  if (kind === "array" && !hasOwn(schema, "items")) return issueText("missing_keyword", childPointer(pointer, "items"));
  return null;
}

function memberRefusal(schema: JsonObject, kind: NodeKind | null, key: string, pointer: string, root: boolean): string | null {
  const disposition = dispositionOf(key);
  if (disposition === undefined || disposition === "refused") return issueText("unsupported_keyword", pointer);
  const value = member(schema, key);

  if (key === "type") {
    if (isArray(value) || value === "null") return issueText("unsupported_form", pointer);
    if (typeof value !== "string" || !listed(TYPE_NAMES, value)) return issueText("malformed_keyword", pointer);
    return root && value !== "object" ? issueText("root_not_object", "") : null;
  }

  if (disposition === "dialect") {
    if (!root) return issueText("misplaced_keyword", pointer);
    if (typeof value !== "string") return issueText("malformed_keyword", pointer);
    return listed(DIALECTS, value) ? null : issueText("unsupported_dialect", pointer);
  }

  if (disposition === "annotation") {
    const expected = ANNOTATION_VALUE[key];
    const fits = expected === "string" ? typeof value === "string" : expected === "boolean" ? typeof value === "boolean" : isArray(value);
    return fits ? null : issueText("malformed_keyword", pointer);
  }

  // An enforced keyword. Its placement is judged only when the node's kind is known.
  const misplaced = (allowed: boolean): boolean => kind !== null && !allowed;
  switch (key) {
    case "properties": {
      if (misplaced(kind === "object")) return issueText("misplaced_keyword", pointer);
      if (!isObject(value)) return issueText("malformed_keyword", pointer);
      const names = keysOf(value);
      for (let index = 0; index < names.length; index += 1) {
        const name = names[index] as string;
        const refused = node(member(value, name), childPointer(pointer, name), false);
        if (refused !== null) return refused;
      }
      return null;
    }
    case "required": {
      if (misplaced(kind === "object")) return issueText("misplaced_keyword", pointer);
      if (!isArray(value) || !distinctStrings(value)) return issueText("malformed_keyword", pointer);
      const properties = hasOwn(schema, "properties") ? member(schema, "properties") : null;
      for (let index = 0; index < value.length; index += 1) {
        if (!isObject(properties) || !hasOwn(properties, value[index] as string)) return issueText("malformed_keyword", pointer);
      }
      return null;
    }
    case "additionalProperties": {
      if (misplaced(kind === "object")) return issueText("misplaced_keyword", pointer);
      if (typeof value === "boolean") return null;
      return issueText(isObject(value) ? "unsupported_form" : "malformed_keyword", pointer);
    }
    case "items": {
      if (misplaced(kind === "array")) return issueText("misplaced_keyword", pointer);
      if (isArray(value)) return issueText("unsupported_form", pointer);
      return node(value, pointer, false);
    }
    case "maxItems": {
      if (misplaced(kind === "array")) return issueText("misplaced_keyword", pointer);
      return nonNegativeInteger(value) ? null : issueText("malformed_keyword", pointer);
    }
    case "minLength":
    case "maxLength": {
      if (misplaced(kind === "string")) return issueText("misplaced_keyword", pointer);
      if (!nonNegativeInteger(value)) return issueText("malformed_keyword", pointer);
      return hasOwn(schema, "enum") ? issueText("conflicting_keywords", pointer) : null;
    }
    case "enum": {
      if (misplaced(kind === "string" || kind === "enum")) return issueText("misplaced_keyword", pointer);
      return isArray(value) && value.length > 0 && distinctStrings(value) ? null : issueText("malformed_keyword", pointer);
    }
    case "minimum":
    case "maximum": {
      if (misplaced(kind === "number" || kind === "integer")) return issueText("misplaced_keyword", pointer);
      return typeof value === "number" ? null : issueText("malformed_keyword", pointer);
    }
    default:
      // Every enforced keyword has a case above.
      return issueText("unsupported_keyword", pointer);
  }
}
