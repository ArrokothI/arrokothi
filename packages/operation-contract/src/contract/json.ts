/**
 * Own-member reads over frozen JSON values (design A-02 §2, reading rules).
 *
 * The values come from the Kernel's strict parser: frozen plain objects and arrays, strings, finite
 * numbers, booleans and `null`. Every member read goes through `hasOwnProperty` and `Object.keys`,
 * captured at load, so `toString`, `constructor` and `__proto__` are ordinary names.
 */

/** A frozen JSON value as the Kernel's parser returns it. */
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
export type JsonObject = { readonly [key: string]: JsonValue };

const PrimordialHasOwn = Object.prototype.hasOwnProperty;
const PrimordialKeys = Object.keys;
const PrimordialIsArray = Array.isArray;
const PrimordialReflectApply = Reflect.apply;
const PrimordialNumberIsInteger = Number.isInteger;

export const hasOwn = (holder: object, key: string): boolean => PrimordialReflectApply(PrimordialHasOwn, holder, [key]) as boolean;
export const keysOf = (holder: object): string[] => PrimordialKeys(holder);
export const isArray = (value: unknown): value is readonly JsonValue[] => PrimordialIsArray(value);
export const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === "object" && !PrimordialIsArray(value);
export const isInteger = (value: unknown): boolean => PrimordialNumberIsInteger(value);
/** The member `key` of `holder`, which the caller has shown to be an own member. */
export const member = (holder: JsonObject, key: string): JsonValue => holder[key] as JsonValue;
