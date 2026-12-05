/**
 * The in-house interpreter for the eleven enforced keywords (design A-02 §2; owner choice A-01,
 * decision 1). It is independently written; no validator is a dependency and no validator source is
 * copied or adapted.
 *
 * It reads a frozen schema the gate accepted and a frozen instance, both from the Kernel's strict
 * parser, and gives one meaning under all three accepted `$schema` values. At each node `type` runs
 * first; then, by type:
 * - object: `required` (array order), `properties` (`Object.keys` order), then `additionalProperties`
 *   (extra members in `Object.keys` order);
 * - array: `maxItems`, then `items` (index order);
 * - string: `minLength`, `maxLength`, `enum`;
 * - number: `minimum`, `maximum`.
 * The first failure ends the check, with one issue at the instance location.
 *
 * Bounds (design A-03 §2 as amended by addendum 01): at most c·V + O·(P+R) + M + A + T·E + U·(1+E)
 * steps. This module counts two of those categories, presence tests and `enum` candidate comparisons,
 * in a module-internal counter that the package entry does not export (fixtures G-work and G-enum).
 * Nothing reads a clock, randomness, locale, regular expression or the network.
 */

import { hasOwn, isArray, isInteger, isObject, keysOf, member, type JsonObject, type JsonValue } from "./json.ts";
import { childPointer, issueText } from "./text.ts";

const PrimordialCharCodeAt = String.prototype.charCodeAt;
const PrimordialReflectApply = Reflect.apply;

/** The counted categories of addendum 01 §2. Reset and read by the counted fixtures only. */
const counters = { presence: 0, candidates: 0 };

/** Module-internal: the counted work since the last reset. */
export const workCounters = (): { readonly presence: number; readonly candidates: number } => ({ presence: counters.presence, candidates: counters.candidates });
export const resetWorkCounters = (): void => {
  counters.presence = 0;
  counters.candidates = 0;
};

/** The number of Unicode code points in core text (which holds no lone surrogate). */
const codePoints = (text: string): number => {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = PrimordialReflectApply(PrimordialCharCodeAt, text, [index]) as number;
    if (unit >= 0xd800 && unit <= 0xdbff) index += 1;
    count += 1;
  }
  return count;
};

const typeFits = (type: JsonValue, instance: JsonValue): boolean => {
  switch (type) {
    case "object":
      return isObject(instance);
    case "array":
      return isArray(instance);
    case "string":
      return typeof instance === "string";
    case "number":
      return typeof instance === "number";
    case "integer":
      return typeof instance === "number" && isInteger(instance);
    case "boolean":
      return typeof instance === "boolean";
    default:
      return false;
  }
};

/** Whether `instance` equals one of `candidates`, scanning in array order and counting each candidate. */
const inEnum = (candidates: readonly JsonValue[], instance: string): boolean => {
  for (let index = 0; index < candidates.length; index += 1) {
    counters.candidates += 1;
    if (candidates[index] === instance) return true;
  }
  return false;
};

/** The first failure of `instance` against the gated `schema`, as issue text, or `null` when valid. */
export function interpret(schema: JsonValue, instance: JsonValue): string | null {
  return check(schema as JsonObject, instance, "");
}

function check(schema: JsonObject, instance: JsonValue, pointer: string): string | null {
  if (!hasOwn(schema, "type")) {
    // A bare-enum node: the instance must be a string equal to an entry.
    const candidates = member(schema, "enum") as readonly JsonValue[];
    return typeof instance === "string" && inEnum(candidates, instance) ? null : issueText("enum", pointer);
  }
  const type = member(schema, "type");
  if (!typeFits(type, instance)) return issueText("type", pointer);

  if (type === "object") {
    const object = instance as JsonObject;
    if (hasOwn(schema, "required")) {
      const required = member(schema, "required") as readonly string[];
      for (let index = 0; index < required.length; index += 1) {
        counters.presence += 1;
        if (!hasOwn(object, required[index] as string)) return issueText("required", pointer);
      }
    }
    const properties = hasOwn(schema, "properties") ? (member(schema, "properties") as JsonObject) : null;
    if (properties !== null) {
      const names = keysOf(properties);
      for (let index = 0; index < names.length; index += 1) {
        const name = names[index] as string;
        counters.presence += 1;
        if (!hasOwn(object, name)) continue;
        const failed = check(member(properties, name) as JsonObject, member(object, name), childPointer(pointer, name));
        if (failed !== null) return failed;
      }
    }
    if (hasOwn(schema, "additionalProperties") && member(schema, "additionalProperties") === false) {
      const present = keysOf(object);
      for (let index = 0; index < present.length; index += 1) {
        const name = present[index] as string;
        if (properties === null || !hasOwn(properties, name)) return issueText("additionalProperties", childPointer(pointer, name));
      }
    }
    return null;
  }

  if (type === "array") {
    const array = instance as readonly JsonValue[];
    if (hasOwn(schema, "maxItems") && array.length > (member(schema, "maxItems") as number)) return issueText("maxItems", pointer);
    const items = member(schema, "items") as JsonObject;
    for (let index = 0; index < array.length; index += 1) {
      const failed = check(items, array[index] as JsonValue, childPointer(pointer, index));
      if (failed !== null) return failed;
    }
    return null;
  }

  if (type === "string") {
    const text = instance as string;
    if (hasOwn(schema, "minLength") || hasOwn(schema, "maxLength")) {
      const length = codePoints(text);
      if (hasOwn(schema, "minLength") && length < (member(schema, "minLength") as number)) return issueText("minLength", pointer);
      if (hasOwn(schema, "maxLength") && length > (member(schema, "maxLength") as number)) return issueText("maxLength", pointer);
    }
    if (hasOwn(schema, "enum") && !inEnum(member(schema, "enum") as readonly JsonValue[], text)) return issueText("enum", pointer);
    return null;
  }

  if (type === "number" || type === "integer") {
    const number = instance as number;
    if (hasOwn(schema, "minimum") && number < (member(schema, "minimum") as number)) return issueText("minimum", pointer);
    if (hasOwn(schema, "maximum") && number > (member(schema, "maximum") as number)) return issueText("maximum", pointer);
    return null;
  }
  return null;
}
