/**
 * K2.2a's enforced JSON Schema subset, as data (design A-01 §3, design A-02 §3).
 *
 * This module is the single source of the subset: the keyword dispositions, the dialects and the value
 * rules. The gate (`gate.ts`) and the interpreter (`interpreter.ts`) read these tables, the fingerprint
 * test pins them, and 002's "Operation contract (K2.2a)" section must print the same rows.
 *
 * The dialect is JSON Schema 2020-12. Its 61 keywords are partitioned here: 11 enforced, 5 annotations,
 * the dialect keyword `$schema`, and 44 refused. A name outside the 61 is refused too (default deny).
 */

/** The profile tag. A change to the gate's or the interpreter's meaning changes this tag (K22a-1). */
export const PROFILE_TAG = "arrokothi.operation-contract/k2.2a/1";

/** The accepted `$schema` values: the translator's three spellings. Absent is accepted too. */
export const DIALECTS: readonly string[] = Object.freeze([
  "https://json-schema.org/draft/2020-12/schema",
  "http://json-schema.org/draft-07/schema#",
  "https://json-schema.org/draft-07/schema#",
]);

export type Disposition = "enforced" | "annotation" | "dialect" | "refused";

/** The node kinds a schema node can have. `enum` is a bare-enum node: `enum` without `type`. */
export type NodeKind = "object" | "array" | "string" | "number" | "integer" | "boolean" | "enum";

/** The six accepted `type` strings. */
export const TYPE_NAMES: readonly string[] = Object.freeze(["object", "array", "string", "number", "integer", "boolean"]);

/**
 * The 2020-12 vocabularies and the meta-schema URLs their keywords were read from (no live fetch).
 * Each keyword appears exactly once.
 */
export const VOCABULARIES: readonly { readonly url: string; readonly keywords: readonly string[] }[] = Object.freeze([
  { url: "https://json-schema.org/draft/2020-12/meta/core", keywords: ["$id", "$schema", "$ref", "$anchor", "$dynamicRef", "$dynamicAnchor", "$vocabulary", "$comment", "$defs"] },
  {
    url: "https://json-schema.org/draft/2020-12/meta/applicator",
    keywords: ["prefixItems", "items", "contains", "additionalProperties", "properties", "patternProperties", "dependentSchemas", "propertyNames", "if", "then", "else", "allOf", "anyOf", "oneOf", "not"],
  },
  { url: "https://json-schema.org/draft/2020-12/meta/unevaluated", keywords: ["unevaluatedItems", "unevaluatedProperties"] },
  {
    url: "https://json-schema.org/draft/2020-12/meta/validation",
    keywords: [
      "type", "const", "enum", "multipleOf", "maximum", "exclusiveMaximum", "minimum", "exclusiveMinimum", "maxLength", "minLength", "pattern",
      "maxItems", "minItems", "uniqueItems", "maxContains", "minContains", "maxProperties", "minProperties", "required", "dependentRequired",
    ],
  },
  { url: "https://json-schema.org/draft/2020-12/meta/meta-data", keywords: ["title", "description", "default", "deprecated", "readOnly", "writeOnly", "examples"] },
  { url: "https://json-schema.org/draft/2020-12/meta/format-annotation", keywords: ["format"] },
  { url: "https://json-schema.org/draft/2020-12/meta/content", keywords: ["contentEncoding", "contentMediaType", "contentSchema"] },
  { url: "https://json-schema.org/draft/2020-12/schema", keywords: ["definitions", "dependencies", "$recursiveAnchor", "$recursiveRef"] },
]);

/**
 * The value rule of each enforced and annotation keyword: the node kinds it may appear on, and the
 * value shape it must have. `$schema` appears only at the root; its value is one of `DIALECTS`.
 */
export interface ValueRule {
  readonly keyword: string;
  readonly on: readonly NodeKind[] | "any";
  readonly value:
    | "type-name"
    | "schema-map"
    | "distinct-declared-names"
    | "boolean"
    | "schema"
    | "non-negative-integer"
    | "non-empty-distinct-strings"
    | "number"
    | "string"
    | "array";
}

export const VALUE_RULES: readonly ValueRule[] = Object.freeze([
  { keyword: "type", on: ["object", "array", "string", "number", "integer", "boolean"], value: "type-name" },
  { keyword: "properties", on: ["object"], value: "schema-map" },
  { keyword: "required", on: ["object"], value: "distinct-declared-names" },
  { keyword: "additionalProperties", on: ["object"], value: "boolean" },
  { keyword: "items", on: ["array"], value: "schema" },
  { keyword: "maxItems", on: ["array"], value: "non-negative-integer" },
  { keyword: "minLength", on: ["string"], value: "non-negative-integer" },
  { keyword: "maxLength", on: ["string"], value: "non-negative-integer" },
  { keyword: "enum", on: ["string", "enum"], value: "non-empty-distinct-strings" },
  { keyword: "minimum", on: ["number", "integer"], value: "number" },
  { keyword: "maximum", on: ["number", "integer"], value: "number" },
  { keyword: "title", on: "any", value: "string" },
  { keyword: "description", on: "any", value: "string" },
  { keyword: "$comment", on: "any", value: "string" },
  { keyword: "examples", on: "any", value: "array" },
  { keyword: "deprecated", on: "any", value: "boolean" },
] as ValueRule[]);

const ENFORCED = ["type", "properties", "required", "additionalProperties", "items", "maxItems", "minLength", "maxLength", "enum", "minimum", "maximum"];
const ANNOTATIONS = ["title", "description", "$comment", "examples", "deprecated"];

/** Every one of the 61 keywords and its disposition, in vocabulary order. */
export const DISPOSITIONS: ReadonlyMap<string, Disposition> = (() => {
  const table = new Map<string, Disposition>();
  for (const vocabulary of VOCABULARIES) {
    for (const keyword of vocabulary.keywords) {
      table.set(keyword, keyword === "$schema" ? "dialect" : ENFORCED.includes(keyword) ? "enforced" : ANNOTATIONS.includes(keyword) ? "annotation" : "refused");
    }
  }
  return table;
})();

/** The gate's refusal codes (design A-02 §3). Closed; none contains a space. */
export const GATE_CODES: readonly string[] = Object.freeze([
  "unsupported_keyword",
  "unsupported_dialect",
  "unsupported_form",
  "malformed_keyword",
  "misplaced_keyword",
  "missing_keyword",
  "conflicting_keywords",
  "root_not_object",
]);

/** The canonical text of the tables the fingerprint covers (K22a-1 guard (c)). */
export const subsetDocument = (): string =>
  JSON.stringify({
    profile: PROFILE_TAG,
    dialects: DIALECTS,
    dispositions: [...DISPOSITIONS.entries()],
    values: VALUE_RULES.map((rule) => [rule.keyword, rule.on, rule.value]),
    codes: GATE_CODES,
  });
