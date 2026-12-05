/**
 * K2.2a's case manifest (design A-03 §5, as amended by addendum 01 §5).
 *
 * Every row of the test plan is generated here, with its expected observation written from the design,
 * never from running the implementation. `expected-cases.json` is the committed output of `expectedRows`
 * (run this file as a script to print it); `manifest.test.ts` checks that the generator still produces
 * exactly that set, and each runner compares the records of what it executed with the committed set
 * filtered to its own scope. The scopes partition the set.
 *
 * An ID is `<family>.<template>.<location>.<producer>.<dialect>[.<instance>]`. The dialect is one of
 * `absent`, `2020-12`, `07-http`, `07-https` for an S row, and `fixed` for every other row, which is
 * declared once with the template's own `$schema` or none.
 *
 * Locations (A-03 §5): a template X is placed at
 * - L-root: X itself;
 * - L-prop: X inside W = `{"type":"object","properties":{"v":·},"required":["v"],"additionalProperties":false}`;
 * - L-items: `{"type":"array","items":X}` inside W;
 * - L-nested: W itself placed inside W, with the outer property named `o`.
 * Object-node templates run at L-root, L-prop and L-items; leaf templates at L-prop, L-items and
 * L-nested; root-only templates at L-root; a misplaced-keyword template at L-prop and L-items.
 */

export type Location = "L-root" | "L-prop" | "L-items" | "L-nested" | "none";
export type Producer = "custom" | "stock" | "mcp";
export const DIALECT_VARIANTS = ["absent", "2020-12", "07-http", "07-https"] as const;
export type Dialect = (typeof DIALECT_VARIANTS)[number] | "fixed";

export const DIALECT_URI: Readonly<Record<string, string>> = {
  "2020-12": "https://json-schema.org/draft/2020-12/schema",
  "07-http": "http://json-schema.org/draft-07/schema#",
  "07-https": "https://json-schema.org/draft-07/schema#",
};

export const caseId = (family: string, template: string, location: Location, producer: Producer, dialect: Dialect, instance?: string): string =>
  `${family}.${template}.${location}.${producer}.${dialect}${instance === undefined ? "" : `.${instance}`}`;

// -- Placement ---------------------------------------------------------------------------------------

export const SCHEMA_PREFIX: Readonly<Record<Location, string>> = { "L-root": "", "L-prop": "/properties/v", "L-items": "/properties/v/items", "L-nested": "/properties/o/properties/v", none: "" };
export const INSTANCE_PREFIX: Readonly<Record<Location, string>> = { "L-root": "", "L-prop": "/v", "L-items": "/v/0", "L-nested": "/o/v", none: "" };

const W = (inner: unknown, name = "v"): Record<string, unknown> => ({ type: "object", properties: { [name]: inner }, required: [name], additionalProperties: false });

/** JSON text as a value; `JSON.parse` defines `__proto__` as an own data property. */
export const json = (text: string): unknown => JSON.parse(text);

export function placeSchema(location: Location, template: unknown): unknown {
  if (location === "L-prop") return W(template);
  if (location === "L-items") return W({ type: "array", items: template });
  if (location === "L-nested") return W(W(template), "o");
  return template;
}

export function placeInstance(location: Location, instance: unknown): unknown {
  if (location === "L-prop") return { v: instance };
  if (location === "L-items") return { v: [instance] };
  if (location === "L-nested") return { o: { v: instance } };
  return instance;
}

/** The expanded document with `$schema` added at its root for a dialect variant (spread keeps own keys). */
export function withDialect(schema: unknown, dialect: Dialect): unknown {
  if (dialect === "absent" || dialect === "fixed") return schema;
  return { ...(schema as Record<string, unknown>), $schema: DIALECT_URI[dialect] };
}

/** The stock ValueSchema of a template placed at `location` (the mechanical location mapping). */
export function placeStock(location: Location, stock: unknown): unknown {
  const field = (schema: unknown, name = "v") => ({ kind: "object", fields: { [name]: { schema, required: true } } });
  if (location === "L-prop") return field(stock);
  if (location === "L-items") return field({ kind: "array", items: stock });
  if (location === "L-nested") return field(field(stock), "o");
  return stock;
}

// -- Issues ------------------------------------------------------------------------------------------

/** One reference token, escaped as RFC 6901 requires. */
export const escapeToken = (token: string): string => token.replace(/~/g, "~0").replace(/\//g, "~1");

/** An issue text, with the 256-scalar cap of design A-02 §1.5. */
export function issue(code: string, pointer: string): string {
  const scalars = [...pointer];
  return scalars.length <= 256 ? `${code} exact ${pointer}` : `${code} abbreviated ${scalars.slice(0, 255).join("")}`;
}

/** The depth of a JSON value, containers counted from 1, as the core counts it. */
export function depthOf(value: unknown): number {
  if (value === null || typeof value !== "object") return 0;
  const children = Array.isArray(value) ? value : Object.values(value as Record<string, unknown>);
  return 1 + children.reduce((deepest: number, child) => Math.max(deepest, depthOf(child)), 0);
}

// -- Templates ---------------------------------------------------------------------------------------

export type StockDisposition =
  | { readonly form: string }
  | { readonly unrepresentable: "no_kind" | "fixed_member" | "refused_by_stock" }
  /** Addendum 01 §5 item 1: the authored stock value (`live`) exceeds a core limit at capture. */
  | { readonly capture_limit: string; readonly live: string };

export interface Instance {
  readonly name: string;
  readonly value: string;
  /** The failing issue, relative to the template's own instance; absent when the instance is valid. */
  readonly fails?: { readonly code: string; readonly pointer: string };
}

export interface Template {
  readonly family: "DD" | "DK" | "DU" | "DS" | "S";
  readonly name: string;
  readonly schema: string;
  readonly locations: readonly Location[];
  /** A refusal template's issue, relative to X. */
  readonly refusal?: { readonly code: string; readonly pointer: string };
  readonly stock: StockDisposition;
  readonly instances?: readonly Instance[];
}

const LEAF: readonly Location[] = ["L-prop", "L-items", "L-nested"];
const OBJECT: readonly Location[] = ["L-root", "L-prop", "L-items"];
const ROOT: readonly Location[] = ["L-root"];
const MISPLACED: readonly Location[] = ["L-prop", "L-items"];
const NO_KIND: StockDisposition = { unrepresentable: "no_kind" };
const FIXED: StockDisposition = { unrepresentable: "fixed_member" };
const form = (text: string): StockDisposition => ({ form: text });

/** DD: A-02's six refused dialects, at L-root (A-02 §5 D-DIALECT). */
export const DD_TEMPLATES: readonly Template[] = [
  ["2019-09", '{"$schema":"https://json-schema.org/draft/2019-09/schema","type":"object"}', "unsupported_dialect", "/$schema"],
  ["draft-04", '{"$schema":"http://json-schema.org/draft-04/schema#","type":"object"}', "unsupported_dialect", "/$schema"],
  ["draft-07-no-hash", '{"$schema":"http://json-schema.org/draft-07/schema","type":"object"}', "unsupported_dialect", "/$schema"],
  ["2020-12-hash", '{"$schema":"https://json-schema.org/draft/2020-12/schema#","type":"object"}', "unsupported_dialect", "/$schema"],
  ["non-string", '{"$schema":1,"type":"object"}', "malformed_keyword", "/$schema"],
  ["nested", '{"type":"object","properties":{"a":{"$schema":"https://json-schema.org/draft/2020-12/schema","type":"string"}}}', "misplaced_keyword", "/properties/a/$schema"],
].map(([name, schema, code, pointer]) => ({ family: "DD" as const, name: name as string, schema: schema as string, locations: ROOT, refusal: { code: code as string, pointer: pointer as string }, stock: FIXED }));

/**
 * DK: the 44 refused keywords, each with the simplest value the 2020-12 meta-schema accepts, in an
 * object node at L-root, L-prop and L-items. `pattern-string` is the stock-representable `pattern` row.
 */
export const REFUSED_VALUES: Readonly<Record<string, string>> = {
  $id: '"a"', $ref: '"#"', $anchor: '"a"', $dynamicRef: '"#"', $dynamicAnchor: '"a"', $vocabulary: "{}", $defs: '{"a":{}}',
  prefixItems: "[{}]", contains: "{}", patternProperties: '{"a":{}}', dependentSchemas: '{"a":{}}', propertyNames: "{}", if: "{}", then: "{}", else: "{}",
  allOf: "[{}]", anyOf: "[{}]", oneOf: "[{}]", not: "{}",
  unevaluatedItems: "{}", unevaluatedProperties: "{}",
  const: "1", multipleOf: "1", exclusiveMinimum: "1", exclusiveMaximum: "1", pattern: '"a"', minItems: "1", uniqueItems: "true", minContains: "1", maxContains: "1",
  minProperties: "1", maxProperties: "1", dependentRequired: '{"a":["b"]}',
  default: "1", readOnly: "true", writeOnly: "true",
  format: '"a"',
  contentEncoding: '"a"', contentMediaType: '"a"', contentSchema: "{}",
  definitions: '{"a":{}}', dependencies: '{"a":{}}', $recursiveRef: '"#"', $recursiveAnchor: "true",
};

export const DK_TEMPLATES: readonly Template[] = [
  ...Object.entries(REFUSED_VALUES).map(([keyword, value]) => ({
    family: "DK" as const,
    name: keyword,
    schema: `{"type":"object",${JSON.stringify(keyword)}:${value}}`,
    locations: OBJECT,
    refusal: { code: "unsupported_keyword", pointer: `/${escapeToken(keyword)}` },
    stock: NO_KIND,
  })),
  { family: "DK", name: "pattern-string", schema: '{"type":"string","pattern":"a"}', locations: MISPLACED, refusal: { code: "unsupported_keyword", pointer: "/pattern" }, stock: form('{"kind":"string","pattern":"a"}') },
];

/** Item 9's three concrete `$ref` rows (addendum 01 §5 item 5): no refused member precedes `$ref`. */
export const REF_TEMPLATES: readonly Template[] = [
  ["ref-local", '{"type":"object","properties":{"v":{"$ref":"#/properties/w"},"w":{"type":"string"}}}'],
  ["ref-remote", '{"type":"object","properties":{"v":{"$ref":"https://example.com/s.json"},"w":{"type":"string"}}}'],
  ["ref-recursive", '{"type":"object","properties":{"v":{"$ref":"#"}}}'],
].map(([name, schema]) => ({ family: "DK" as const, name: name as string, schema: schema as string, locations: ROOT, refusal: { code: "unsupported_keyword", pointer: "/properties/v/$ref" }, stock: NO_KIND }));

/** DU: A-02's six unknown names, at L-root and L-prop. */
export const LONG_NAME = "n".repeat(600);
export const DU_TEMPLATES: readonly Template[] = [
  ["x-vendor", "x-vendor"],
  ["additionalItems", "additionalItems"],
  ["nullable", "nullable"],
  ["empty-name", ""],
  ["600-scalars", LONG_NAME],
  ["$Schema", "$Schema"],
].map(([name, keyword]) => ({
  family: "DU" as const,
  name: name as string,
  schema: `{"type":"object",${JSON.stringify(keyword)}:1}`,
  locations: ["L-root", "L-prop"] as readonly Location[],
  refusal: { code: "unsupported_keyword", pointer: `/${escapeToken(keyword as string)}` },
  stock: NO_KIND,
}));

const ds = (name: string, schema: string, locations: readonly Location[], code: string, pointer: string, stock: StockDisposition = NO_KIND): Template =>
  ({ family: "DS", name, schema, locations, refusal: { code, pointer }, stock });

/** DS: A-02's 54 D-SHAPE templates plus `enum` with `maxLength` (55). */
export const DS_TEMPLATES: readonly Template[] = [
  // type (7)
  ds("type-array", '{"type":["string"]}', LEAF, "unsupported_form", "/type"),
  ds("type-null", '{"type":"null"}', LEAF, "unsupported_form", "/type"),
  ds("type-float", '{"type":"float"}', LEAF, "malformed_keyword", "/type"),
  ds("type-number", '{"type":1}', LEAF, "malformed_keyword", "/type"),
  ds("type-missing-property", '{"minLength":1}', LEAF, "missing_keyword", "/type"),
  ds("type-missing-root", '{"properties":{}}', ROOT, "missing_keyword", "/type"),
  ds("type-root-string", '{"type":"string"}', ROOT, "root_not_object", "", form('{"kind":"string"}')),
  // schema-node forms (4)
  ds("form-true-property", "true", LEAF, "unsupported_form", ""),
  ds("form-false-items", '{"type":"array","items":false}', LEAF, "unsupported_form", "/items"),
  ds("form-root-true", "true", ROOT, "unsupported_form", ""),
  ds("form-string-property", '"x"', LEAF, "unsupported_form", ""),
  // properties (3)
  ds("properties-array", '{"type":"object","properties":[]}', OBJECT, "malformed_keyword", "/properties"),
  ds("properties-on-string", '{"type":"string","properties":{}}', MISPLACED, "misplaced_keyword", "/properties"),
  ds("properties-member-array", '{"type":"object","properties":{"a":[]}}', OBJECT, "unsupported_form", "/properties/a"),
  // required (5)
  ds("required-string", '{"type":"object","properties":{"a":{"type":"string"}},"required":"a"}', OBJECT, "malformed_keyword", "/required"),
  ds("required-number", '{"type":"object","properties":{"a":{"type":"string"}},"required":[1]}', OBJECT, "malformed_keyword", "/required"),
  ds("required-repeated", '{"type":"object","properties":{"a":{"type":"string"}},"required":["a","a"]}', OBJECT, "malformed_keyword", "/required"),
  ds("required-undeclared", '{"type":"object","properties":{"a":{"type":"string"}},"required":["b"]}', OBJECT, "malformed_keyword", "/required"),
  ds("required-on-string", '{"type":"string","required":[]}', MISPLACED, "misplaced_keyword", "/required"),
  // additionalProperties (4), written in the stock projection's normal form where it can express them
  ds("additional-empty-schema", '{"type":"object","properties":{},"additionalProperties":{}}', OBJECT, "unsupported_form", "/additionalProperties", form('{"kind":"object","fields":{},"additionalProperties":{}}')),
  ds("additional-schema", '{"type":"object","properties":{},"additionalProperties":{"type":"string"}}', OBJECT, "unsupported_form", "/additionalProperties", form('{"kind":"object","fields":{},"additionalProperties":{"type":"string"}}')),
  ds("additional-string", '{"type":"object","properties":{},"additionalProperties":"false"}', OBJECT, "malformed_keyword", "/additionalProperties", form('{"kind":"object","fields":{},"additionalProperties":"false"}')),
  ds("additional-on-array", '{"type":"array","items":{"type":"string"},"additionalProperties":false}', MISPLACED, "misplaced_keyword", "/additionalProperties"),
  // items (4)
  ds("items-missing", '{"type":"array"}', LEAF, "missing_keyword", "/items"),
  ds("items-array", '{"type":"array","items":[{"type":"string"}]}', LEAF, "unsupported_form", "/items"),
  ds("items-true", '{"type":"array","items":true}', LEAF, "unsupported_form", "/items"),
  ds("items-on-object", '{"type":"object","items":{"type":"string"}}', MISPLACED, "misplaced_keyword", "/items"),
  // maxItems (4)
  ds("maxItems-negative", '{"type":"array","items":{"type":"string"},"maxItems":-1}', LEAF, "malformed_keyword", "/maxItems", form('{"kind":"string_array","maxItems":-1}')),
  ds("maxItems-fraction", '{"type":"array","items":{"type":"string"},"maxItems":1.5}', LEAF, "malformed_keyword", "/maxItems", form('{"kind":"string_array","maxItems":1.5}')),
  ds("maxItems-string", '{"type":"array","items":{"type":"string"},"maxItems":"2"}', LEAF, "malformed_keyword", "/maxItems", form('{"kind":"string_array","maxItems":"2"}')),
  ds("maxItems-on-string", '{"type":"string","maxItems":1}', MISPLACED, "misplaced_keyword", "/maxItems"),
  // minLength (4)
  ds("minLength-negative", '{"type":"string","minLength":-1}', LEAF, "malformed_keyword", "/minLength", form('{"kind":"string","minLength":-1}')),
  ds("minLength-fraction", '{"type":"string","minLength":1.5}', LEAF, "malformed_keyword", "/minLength", form('{"kind":"string","minLength":1.5}')),
  ds("minLength-string", '{"type":"string","minLength":"2"}', LEAF, "malformed_keyword", "/minLength", form('{"kind":"string","minLength":"2"}')),
  ds("minLength-on-number", '{"type":"number","minLength":1}', MISPLACED, "misplaced_keyword", "/minLength"),
  // maxLength (4)
  ds("maxLength-negative", '{"type":"string","maxLength":-1}', LEAF, "malformed_keyword", "/maxLength", form('{"kind":"string","maxLength":-1}')),
  ds("maxLength-fraction", '{"type":"string","maxLength":1.5}', LEAF, "malformed_keyword", "/maxLength", form('{"kind":"string","maxLength":1.5}')),
  ds("maxLength-string", '{"type":"string","maxLength":"2"}', LEAF, "malformed_keyword", "/maxLength", form('{"kind":"string","maxLength":"2"}')),
  ds("maxLength-on-number", '{"type":"number","maxLength":1}', MISPLACED, "misplaced_keyword", "/maxLength"),
  // enum (6), and enum with maxLength
  ds("enum-empty", '{"type":"string","enum":[]}', LEAF, "malformed_keyword", "/enum", form('{"kind":"enum","choices":[]}')),
  ds("enum-repeated", '{"type":"string","enum":["a","a"]}', LEAF, "malformed_keyword", "/enum", form('{"kind":"enum","choices":["a","a"]}')),
  ds("enum-non-string", '{"type":"string","enum":["a",1]}', LEAF, "malformed_keyword", "/enum", form('{"kind":"enum","choices":["a",1]}')),
  ds("enum-string", '{"type":"string","enum":"a"}', LEAF, "malformed_keyword", "/enum", form('{"kind":"enum","choices":"a"}')),
  ds("enum-on-number", '{"type":"number","enum":["a"]}', MISPLACED, "misplaced_keyword", "/enum"),
  ds("enum-with-minLength", '{"type":"string","enum":["a"],"minLength":1}', LEAF, "conflicting_keywords", "/minLength"),
  ds("enum-with-maxLength", '{"type":"string","enum":["a"],"maxLength":1}', LEAF, "conflicting_keywords", "/maxLength"),
  // minimum, maximum (2 each)
  ds("minimum-string", '{"type":"number","minimum":"1"}', LEAF, "malformed_keyword", "/minimum", form('{"kind":"number","min":"1"}')),
  ds("minimum-on-string", '{"type":"string","minimum":1}', MISPLACED, "misplaced_keyword", "/minimum"),
  ds("maximum-string", '{"type":"number","maximum":"1"}', LEAF, "malformed_keyword", "/maximum", form('{"kind":"number","max":"1"}')),
  ds("maximum-on-string", '{"type":"string","maximum":1}', MISPLACED, "misplaced_keyword", "/maximum"),
  // annotations (5)
  ds("title-number", '{"type":"string","title":1}', LEAF, "malformed_keyword", "/title", FIXED),
  ds("description-number", '{"type":"string","description":1}', LEAF, "malformed_keyword", "/description", FIXED),
  ds("comment-number", '{"type":"string","$comment":1}', LEAF, "malformed_keyword", "/$comment", FIXED),
  ds("examples-string", '{"type":"string","examples":"a"}', LEAF, "malformed_keyword", "/examples", FIXED),
  ds("deprecated-number", '{"type":"string","deprecated":1}', LEAF, "malformed_keyword", "/deprecated", FIXED),
];

// -- S: the accepted rows ------------------------------------------------------------------------------

const pass = (name: string, value: string): Instance => ({ name, value });
const fail = (name: string, value: string, code: string, pointer = ""): Instance => ({ name, value, fails: { code, pointer } });

const S01 = '{"type":"object","properties":{"a":{"type":"string"}},"additionalProperties":true}';
const S01_INSTANCES = [pass("p0", "{}"), pass("p1", '{"a":"x"}'), pass("p2", '{"b":1}'), fail("f0", '{"a":1}', "type", "/a"), fail("f1", '{"a":null}', "type", "/a"), fail("f2", "[]", "type")];

/** The canonical text of `chain(levels)`, written directly: the SDK capture refuses one past depth 32. */
export function canonicalChain(levels: number): string {
  let node = '{"type":"string"}';
  for (let level = 0; level < levels; level += 1) node = `{"additionalProperties":false,"properties":{"c":${node}},"required":["c"],"type":"object"}`;
  return node;
}

/** A chain of `levels` W-shaped nodes on property `c`, then a string leaf. */
export function chain(levels: number): string {
  let node = '{"type":"string"}';
  for (let level = 0; level < levels; level += 1) node = `{"type":"object","properties":{"c":${node}},"required":["c"],"additionalProperties":false}`;
  return node;
}
export function chainInstance(levels: number, leaf: string): string {
  let value = leaf;
  for (let level = 0; level < levels; level += 1) value = `{"c":${value}}`;
  return value;
}
function stockChain(levels: number): string {
  let node = '{"kind":"string"}';
  for (let level = 0; level < levels; level += 1) node = `{"kind":"object","fields":{"c":{"schema":${node},"required":true}}}`;
  return node;
}

export const SPECIAL_NAMES = ["__proto__", "constructor", "prototype", "toString", "hasOwnProperty", "pattern", "$ref", "type", "~a/b"];

function specialRow(name: string, required: boolean, open: boolean, location: Location): Template {
  const properties = `{${SPECIAL_NAMES.map((key) => `${JSON.stringify(key)}:{"type":"string"}`).join(",")}}`;
  // `required` in the stock projection's normal form: UTF-16 code-unit order.
  const schema = `{"type":"object","properties":${properties},${required ? `"required":${JSON.stringify([...SPECIAL_NAMES].sort())},` : ""}"additionalProperties":${open}}`;
  const fields = `{${SPECIAL_NAMES.map((key) => `${JSON.stringify(key)}:{"schema":{"kind":"string"}${required ? ',"required":true' : ""}}`).join(",")}}`;
  const all = (override?: string): string => `{${SPECIAL_NAMES.map((key) => `${JSON.stringify(key)}:${key === override ? "4" : '"s"'}`).join(",")}}`;
  const withExtra = `{${SPECIAL_NAMES.map((key) => `${JSON.stringify(key)}:"s"`).join(",")},"zz":1}`;
  const instances: Instance[] = [pass("all", all())];
  if (!required) instances.push(pass("empty", "{}"));
  if (open) instances.push(pass("extra", withExtra));
  SPECIAL_NAMES.forEach((key, index) => instances.push(fail(`bad${index}`, all(key), "type", `/${escapeToken(key)}`)));
  if (required) instances.push(fail("empty", "{}", "required"));
  if (!open) instances.push(fail("extra", withExtra, "additionalProperties", "/zz"));
  return { family: "S", name, schema, locations: [location], stock: form(`{"kind":"object","fields":${fields},"additionalProperties":${open}}`), instances };
}

export const S_TEMPLATES: readonly Template[] = [
  { family: "S", name: "S01", schema: S01, locations: OBJECT, stock: form('{"kind":"object","fields":{"a":{"schema":{"kind":"string"}}},"additionalProperties":true}'), instances: S01_INSTANCES },
  {
    family: "S", name: "S02", schema: '{"type":"object","properties":{"a":{"type":"string"}},"required":["a"],"additionalProperties":false}', locations: OBJECT,
    stock: form('{"kind":"object","fields":{"a":{"schema":{"kind":"string"},"required":true}},"additionalProperties":false}'),
    instances: [pass("p0", '{"a":"x"}'), fail("f0", "{}", "required"), fail("f1", '{"a":"x","b":1}', "additionalProperties", "/b")],
  },
  { family: "S", name: "S03", schema: '{"type":"object"}', locations: OBJECT, stock: FIXED, instances: [pass("p0", "{}"), pass("p1", '{"x":[1]}'), fail("f0", '"s"', "type")] },
  { family: "S", name: "S04", schema: '{"type":"object","properties":{"a":{"type":"string"}},"required":[],"additionalProperties":true}', locations: OBJECT, stock: FIXED, instances: [pass("p0", "{}"), fail("f0", '{"a":true}', "type", "/a")] },
  {
    family: "S", name: "S05", schema: '{"type":"string","minLength":2,"maxLength":3}', locations: LEAF, stock: form('{"kind":"string","minLength":2,"maxLength":3}'),
    instances: [pass("p0", '"ab"'), pass("p1", '"😀😀"'), pass("p2", '"abc"'), fail("f0", '"😀"', "minLength"), fail("f1", '"abcd"', "maxLength"), fail("f2", "1", "type")],
  },
  { family: "S", name: "S06", schema: '{"type":"string","minLength":3,"maxLength":1}', locations: LEAF, stock: form('{"kind":"string","minLength":3,"maxLength":1}'), instances: [fail("f0", '"ab"', "minLength"), fail("f1", '"abcd"', "maxLength")] },
  { family: "S", name: "S07", schema: '{"type":"string","enum":["a","b"]}', locations: LEAF, stock: form('{"kind":"enum","choices":["a","b"]}'), instances: [pass("p0", '"a"'), fail("f0", '"c"', "enum"), fail("f1", '"A"', "enum"), fail("f2", "1", "type")] },
  // S08's f2 is a string outside the bare enum (K22A-R01-01): with p0, the member string, it separates
  // membership from the string-type test, which alone would refuse f0 and f1.
  { family: "S", name: "S08", schema: '{"enum":["a"]}', locations: LEAF, stock: NO_KIND, instances: [pass("p0", '"a"'), fail("f0", "1", "enum"), fail("f1", "null", "enum"), fail("f2", '"b"', "enum")] },
  {
    family: "S", name: "S09", schema: '{"type":"number","minimum":-1.5,"maximum":2}', locations: LEAF, stock: form('{"kind":"number","min":-1.5,"max":2}'),
    instances: [pass("p0", "-1.5"), pass("p1", "2"), pass("p2", "0.5"), fail("f0", "-2", "minimum"), fail("f1", "2.5", "maximum"), fail("f2", '"1"', "type")],
  },
  { family: "S", name: "S10", schema: '{"type":"integer","minimum":0}', locations: LEAF, stock: form('{"kind":"number","integer":true,"min":0}'), instances: [pass("p0", "0"), pass("p1", "1e300"), fail("f0", "1.5", "type"), fail("f1", "-1", "minimum")] },
  { family: "S", name: "S11", schema: '{"type":"boolean"}', locations: LEAF, stock: form('{"kind":"boolean"}'), instances: [pass("p0", "true"), pass("p1", "false"), fail("f0", '"true"', "type"), fail("f1", "0", "type")] },
  {
    family: "S", name: "S12", schema: '{"type":"array","items":{"type":"string"},"maxItems":2}', locations: LEAF, stock: form('{"kind":"string_array","maxItems":2}'),
    instances: [pass("p0", "[]"), pass("p1", '["a","b"]'), fail("f0", '["a","b","c"]', "maxItems"), fail("f1", '["a",1]', "type", "/1")],
  },
  { family: "S", name: "S13", schema: '{"type":"array","items":{"type":"string","enum":["x","y"]}}', locations: LEAF, stock: form('{"kind":"string_array","choices":["x","y"]}'), instances: [pass("p0", '["x"]'), fail("f0", '["z"]', "enum", "/0")] },
  {
    family: "S", name: "S14",
    schema: '{"type":"object","properties":{"o":{"type":"object","properties":{"l":{"type":"array","items":{"type":"object","properties":{"n":{"type":"integer"}},"required":["n"],"additionalProperties":false}}},"required":["l"],"additionalProperties":false}},"required":["o"],"additionalProperties":false}',
    locations: OBJECT,
    stock: form('{"kind":"object","fields":{"o":{"required":true,"schema":{"kind":"object","fields":{"l":{"required":true,"schema":{"kind":"array","items":{"kind":"object","fields":{"n":{"required":true,"schema":{"kind":"number","integer":true}}}}}}}}}}}'),
    instances: [pass("p0", '{"o":{"l":[{"n":1}]}}'), fail("f0", '{"o":{"l":[{"n":1.5}]}}', "type", "/o/l/0/n"), fail("f1", '{"o":{"l":[{}]}}', "required", "/o/l/0")],
  },
  // S15: fifteen levels; its stock form is deeper than 32 as a ValueSchema (addendum 01 §5 item 1).
  { family: "S", name: "S15", schema: chain(15), locations: ROOT, stock: { capture_limit: "too_deep", live: stockChain(15) }, instances: [pass("p0", chainInstance(15, '"x"')), fail("f0", chainInstance(15, "1"), "type", "/c".repeat(15))] },
  specialRow("S16", true, false, "L-root"),
  specialRow("S17", true, false, "L-nested"),
  specialRow("S18", true, true, "L-root"),
  specialRow("S19", true, true, "L-nested"),
  specialRow("S20", false, false, "L-root"),
  specialRow("S21", false, false, "L-nested"),
  specialRow("S22", false, true, "L-root"),
  specialRow("S23", false, true, "L-nested"),
  {
    family: "S", name: "S24", schema: '{"type":"object","properties":{"a":{"type":"string","description":"d"}},"additionalProperties":true}', locations: OBJECT,
    stock: form('{"kind":"object","fields":{"a":{"schema":{"kind":"string"},"description":"d"}},"additionalProperties":true}'), instances: S01_INSTANCES,
  },
  {
    family: "S", name: "S25",
    schema:
      '{"type":"object","title":"t","description":"d","$comment":"c","examples":[{"$ref":"#","pattern":"x"}],"deprecated":false,' +
      '"properties":{"a":{"type":"string","title":"t","description":"d","$comment":"c","examples":[{"$ref":"#","pattern":"x"}],"deprecated":false}},"additionalProperties":true}',
    locations: OBJECT, stock: FIXED, instances: S01_INSTANCES,
  },
  {
    family: "S", name: "S26", schema: '{"type":"array","items":{"type":"string"},"maxItems":1e300}', locations: LEAF, stock: form('{"kind":"string_array","maxItems":1e300}'),
    instances: [pass("p0", JSON.stringify(Array.from({ length: 4096 }, () => "s"))), fail("f0", "1", "type")],
  },
  { family: "S", name: "S27", schema: '{"type":"string","maxLength":1e300}', locations: LEAF, stock: form('{"kind":"string","maxLength":1e300}'), instances: [pass("p0", JSON.stringify("x".repeat(65536))), fail("f0", "1", "type")] },
  // S28: the same chain at ten levels, the stock equality control for S15.
  { family: "S", name: "S28", schema: chain(10), locations: ROOT, stock: form(stockChain(10)), instances: [pass("p0", chainInstance(10, '"x"')), fail("f0", chainInstance(10, "1"), "type", "/c".repeat(10))] },
];

export const STOCK_CHAIN_15 = stockChain(15);

// -- Byte, argument and revision rows -------------------------------------------------------------------

/** DB: what `validateCanonicalBytes` refuses; each is `<code> exact ` with the empty pointer. */
export const DB_ROWS: readonly (readonly [string, string])[] = [
  ["not-bytes-string", "unsupported_form"],
  ["not-bytes-array", "unsupported_form"],
  ["array-buffer", "unsupported_form"],
  ["shared-memory", "unsupported_form"],
  ["zero-length", "invalid_json"],
  ["over-1-mib", "too_many_bytes"],
  ["invalid-utf8", "invalid_utf8"],
  ["key-order", "non_canonical"],
  ["whitespace", "non_canonical"],
  ["one-point-zero", "non_canonical"],
  ["duplicate-key", "duplicate_key"],
  ["depth-33", "too_deep"],
  ["4097-entries", "too_many_entries"],
  ["65537-scalars", "string_too_long"],
  ["lone-surrogate", "lone_surrogate"],
  ["dotted-name", "lone_surrogate"],
  ["nested-name", "lone_surrogate"],
  ["long-path", "lone_surrogate"],
];

/** DA: malformed identity arguments, `operation` then `revision`. */
export const DA_ROWS: readonly (readonly [string, string, string])[] = [
  ["operation-number", "unsupported_form", "@operation"],
  ["operation-lone-surrogate", "lone_surrogate", "@operation"],
  ["operation-65537-scalars", "string_too_long", "@operation"],
  ["revision-number", "unsupported_form", "@revision"],
  ["revision-lone-surrogate", "lone_surrogate", "@revision"],
  ["revision-65537-scalars", "string_too_long", "@revision"],
];

/**
 * The digest vector: the contract of operation `op`, revision `r1` and the document `{"type":"object"}`,
 * computed outside the implementation (Python `hashlib.sha256` over the framing of design A-02 §1.2).
 */
export const DIGEST_VECTOR = { operation: "op", revision: "r1", document: '{"type":"object"}', contract: "sha256-d5766d526ea8958095c6e94f7a425c1649999c96a4ce80a51e52eba8f0b01842" };

/**
 * The MCP revision vectors (K22A-R01-02): the revision of a published Tool name and schema bytes S, computed
 * outside the implementation with Python `hashlib.sha256` over the framing of design A-02 §1.6: the tag
 * `arrokothi.mcp-tool-revision/1`, a NUL byte, the UTF-8 name's length as four big-endian bytes, the name,
 * then S. `alpha` and `omega` differ only in the name's contents, at equal length; `t` with two schemas
 * differs only in S; `split-ab` and `split-a` frame the same byte sequence after the length, so only the
 * length separates them. The documents are canonical text, as the producer captures them.
 */
export const MCP_REVISION_VECTORS: Readonly<Record<string, { readonly tool: string; readonly document: string; readonly revision: string }>> = {
  alpha: { tool: "alpha", document: '{"type":"object"}', revision: "sha256-ebe1f2fcda43966095ff9abd8083eda6486ce8a59a12b8b34344348399ac190b" },
  omega: { tool: "omega", document: '{"type":"object"}', revision: "sha256-da4dfcfda415aea8f510c1126e6a62ca03c5c01765eb1d7e943ecb8ab4d2c401" },
  "t-object": { tool: "t", document: '{"type":"object"}', revision: "sha256-252a04e7b550e00eeab0b2c6a73fa320a043018646465389d5da9e8b6bd93c44" },
  "t-simple": { tool: "t", document: '{"properties":{"a":{"type":"string"}},"type":"object"}', revision: "sha256-9bfff4f6fa6df677f18768035c157f68a48700f9a0282501942318d331cfe517" },
  "split-ab": { tool: "ab", document: '{"type":"object"}', revision: "sha256-d9bdf1ed7951d2fabd7d737b308f479b05e96aa3ba7576ae31fa732850dd6ea3" },
  "split-a": { tool: "a", document: 'b{"type":"object"}', revision: "sha256-3f4fc291ba876166e6e1e6579bc4b4709e1bf13ce94c8c2f59096bba138b8cce" },
};

/** DR: re-declaration, retirement and the snapshot boundary. */
export const DR_ROWS: readonly (readonly [string, string])[] = [
  ["identical", "1c same-contract"],
  ["different-bytes", "1b revision_conflict exact @revision"],
  ["retired-redeclared", "1b revision_retired exact @revision"],
  ["two-key-orders", "1c same-contract"],
  ["non-canonical-text", "1a non_canonical exact "],
  ["buffer-mutated", "1c unchanged"],
  ["retire-unknown", "1r unknown_operation unknown_revision"],
  ["digest-vector", "1c vector"],
  ["offset-view", "1c same-contract"],
  ["trapping-subclass", "1c traps=0"],
];

// -- ST and M ------------------------------------------------------------------------------------------

/** ST: the stock producer's own rows (design A-03 §5). Value: the boundary and expected observation. */
export const ST_ROWS: Readonly<Record<string, string>> = {
  "required-sorted": '1c {"additionalProperties":false,"properties":{"a":{"type":"string"},"b":{"type":"string"}},"required":["a","b"],"type":"object"}',
  "required-utf16": '1c {"additionalProperties":false,"properties":{"10":{"type":"string"},"9":{"type":"string"},"a":{"type":"string"}},"required":["10","9","a"],"type":"object"}',
  "description-empty": '1c {"additionalProperties":false,"properties":{"a":{"description":"","type":"string"}},"type":"object"}',
  "additional-absent": '1c {"additionalProperties":false,"properties":{},"type":"object"}',
  "integer-false": '1c {"additionalProperties":false,"properties":{"a":{"type":"number"}},"type":"object"}',
  "required-false": '1c {"additionalProperties":false,"properties":{"a":{"type":"string"}},"type":"object"}',
  "choices-false": "1a malformed_keyword exact /properties/v/items/enum",
  "choices-zero": "1a malformed_keyword exact /properties/v/items/enum",
  "choices-empty-string": "1a malformed_keyword exact /properties/v/items/enum",
  "description-false": "1a malformed_keyword exact /properties/v/description",
  "description-zero": "1a malformed_keyword exact /properties/v/description",
  "additional-string": "1a malformed_keyword exact /additionalProperties",
  "additional-zero": "1a malformed_keyword exact /additionalProperties",
  pattern: "1a unsupported_keyword exact /properties/v/pattern",
  "choices-empty": "1a malformed_keyword exact /properties/v/enum",
  "root-string": "1a root_not_object exact ",
  "node-not-object": "Pr stock_malformed_member exact /fields/v/schema",
  "fields-not-object": "Pr stock_malformed_member exact /fields",
  "wrapper-not-object": "Pr stock_malformed_member exact /fields/v",
  "unknown-kind": "Pr stock_unknown_kind exact /fields/v/schema/kind",
  "missing-kind": "Pr stock_missing_member exact /fields/v/schema/kind",
  "kind-any": "Pr stock_unsupported_kind exact /fields/v/schema/kind",
  "unknown-member-kind": "Pr stock_unknown_member exact /fields/v/schema/format",
  "unknown-member-wrapper": "Pr stock_unknown_member exact /fields/v/default",
  "missing-fields": "Pr stock_missing_member exact /fields",
  "missing-schema": "Pr stock_missing_member exact /fields/v/schema",
  "missing-items": "Pr stock_missing_member exact /fields/v/schema/items",
  "missing-choices": "Pr stock_missing_member exact /fields/v/schema/choices",
  "integer-not-boolean": "Pr stock_malformed_member exact /fields/v/schema/integer",
  "required-not-boolean": "Pr stock_malformed_member exact /fields/v/required",
  // The SDK capture's own codes (BINDING-01, K14-5), each with the empty pointer.
  "capture-proxy": "Pr unsupported_form exact ",
  "capture-accessor": "Pr unrepresentable_member exact ",
  "capture-undefined": "Pr undefined_member exact ",
  "capture-cycle": "Pr cycle exact ",
  "S15-chain": "Pr too_deep exact ",
};

/** M: the MCP producer's own rows (design A-03 §5, addendum 01 §1.6). */
export const M_ROWS: Readonly<Record<string, string>> = {
  "era-pinned": "1c delivered listing=1 calls=0",
  "era-legacy": "Pr protocol_era_unsupported exact @connection listing=0 calls=0",
  "era-not-connected": "Pr protocol_era_unsupported exact @connection listing=0 calls=0",
  "listing-error": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-empty-object": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-tools-object": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-tools-null-entry": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-numeric-name": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-missing-input-schema": "Pr listing_rejected exact @listing listing=1 calls=0",
  "listing-duplicate-name": "Pr duplicate_tool_name exact @listing listing=1 calls=0",
  "listing-two-pages": "Pr listing_paginated exact @listing listing=1 calls=0",
  "binding-not-published": "Pr tool_not_published exact @binding/0 listing=1 calls=0",
  "binding-output-schema": "Pr output_schema_unsupported exact @binding/0 listing=1 calls=0",
  "binding-not-operation-id": "Pr tool_name_not_an_operation_id exact @binding/0 listing=1 calls=0",
  "binding-second-refused": "Pr tool_not_published exact @binding/1 listing=1 calls=0",
  "unbound-output-schema": "1c delivered listing=1 calls=0",
  "proto-request-path": "1c delivered listing=1 calls=0",
  "revision-changes-with-schema": "1c new-revision",
  "revision-changes-with-name": "1c new-revision",
};

// -- Kernel families -------------------------------------------------------------------------------------

export const O_ROWS = ["live-object", "non-canonical", "invalid-utf8", "depth-33", "65537-scalars", "over-1-mib", "missing"];
export const R_REF_ROWS: Readonly<Record<string, string>> = {
  "unknown-operation": "3 refused unknown_operation hooks=0 adapter=0",
  "unknown-revision": "3 refused unknown_revision hooks=0 adapter=0",
  "retired-before": "3 refused retired_revision hooks=0 adapter=0",
  "retired-in-hook": "3 refused retired_revision hooks=1 adapter=0",
};
export const R_DIAG_ROWS: Readonly<Record<string, string>> = {
  "S15-leaf": `3 refused invalid_input ${issue("type", "/c".repeat(15))}`,
  "name-255": `3 refused invalid_input ${issue("additionalProperties", `/${"n".repeat(255)}`)}`,
  "name-256": `3 refused invalid_input ${issue("additionalProperties", `/${"n".repeat(256)}`)}`,
  "emoji-300": `3 refused invalid_input ${issue("additionalProperties", `/${"😀".repeat(300)}`)}`,
  "tilde-300": `3 refused invalid_input ${issue("additionalProperties", `/x${"~0".repeat(300)}`)}`,
  "slash-tilde": `3 refused invalid_input ${issue("additionalProperties", "/a~1b~0c")}`,
  "4095-extras": `3 refused invalid_input ${issue("additionalProperties", "/x0000")}`,
  "12-levels": `3 refused invalid_input ${issue("type", "/c".repeat(12))}`,
};
export const R_Q6_ROWS = ["cancel-in-check-1", "cancel-in-hook", "second-call", "permissive-r2", "unscoped-caller", "port-reentry"];
export const U_ROWS = [
  "check-1-throws", "answer-null", "answer-proxy", "unknown-verdict", "valid-without-contract", "contract-not-text", "contract-lone-surrogate",
  "nine-issues", "issue-513-scalars", "issues-not-array", "verdict-accessor", "check-2-throws", "check-2-other-contract",
];
export const B_ROWS = [
  "B-1a", "B-1b", "B-1c", "B-2", "B-3", "B-4", "B-5", "B-6", "B-7", "B-8", "B-9", "B-10", "B-11", "B-12",
];
export const M8_ROWS = ["validation-refusal", "json-rpc-invalid-params", "tool-error", "timeout"];

// -- Expansion ---------------------------------------------------------------------------------------------

/** Whether the real 2.0.0 client delivers an expanded root (addendum 01 §5 item 3). */
export const mcpDelivers = (root: unknown): boolean => {
  if (root === null || typeof root !== "object" || Array.isArray(root)) return false;
  const object = root as Record<string, unknown>;
  if (!Object.hasOwn(object, "type") || object["type"] !== "object") return false;
  return !Object.hasOwn(object, "$schema") || typeof object["$schema"] === "string";
};

/** Whether MCP takes a template at all: its expanded root must be an object (A-03 §5). */
export const mcpTakes = (root: unknown): boolean => root !== null && typeof root === "object" && !Array.isArray(root);

export interface Expanded {
  readonly template: Template;
  readonly location: Location;
  readonly dialect: Dialect;
  readonly document: unknown;
}

/** Every expansion of a template: its locations and, for S rows, the four dialects. */
export function expansions(template: Template): Expanded[] {
  const out: Expanded[] = [];
  for (const location of template.locations) {
    const placed = placeSchema(location, json(template.schema));
    const dialects: readonly Dialect[] = template.family === "S" ? DIALECT_VARIANTS : ["fixed"];
    for (const dialect of dialects) out.push({ template, location, dialect, document: withDialect(placed, dialect) });
  }
  return out;
}

/** The declaration observation of a refusal template at one location. */
const refusalObservation = (template: Template, location: Location): string =>
  `1a ${issue((template.refusal as { code: string }).code, `${SCHEMA_PREFIX[location]}${(template.refusal as { pointer: string }).pointer}`)}`;

/** The expected observation of every instance of an accepted row at one location. */
const instanceObservations = (template: Template, location: Location): [string, string][] =>
  (template.instances ?? []).map((instance) => [
    instance.name,
    instance.fails === undefined ? "valid" : `invalid ${issue(instance.fails.code, `${INSTANCE_PREFIX[location]}${instance.fails.pointer}`)}`,
  ]);

export const TEMPLATES: readonly Template[] = [...DD_TEMPLATES, ...DK_TEMPLATES, ...REF_TEMPLATES, ...DU_TEMPLATES, ...DS_TEMPLATES, ...S_TEMPLATES];

/** Every row ID and its expected observation, and the producer disposition of every template. */
export function expectedRows(): { readonly rows: Record<string, string>; readonly dispositions: Record<string, string> } {
  const rows: Record<string, string> = {};
  const dispositions: Record<string, string> = {};
  const add = (id: string, observation: string): void => {
    if (Object.hasOwn(rows, id)) throw new Error(`duplicate case ID ${id}`);
    rows[id] = observation;
  };

  for (const [name, code] of DB_ROWS) add(caseId("DB", name, "none", "custom", "fixed"), `1a ${code} exact `);
  for (const [name, code, location] of DA_ROWS) add(caseId("DA", name, "none", "custom", "fixed"), `1a ${code} exact ${location}`);
  for (const [name, observation] of DR_ROWS) add(caseId("DR", name, "none", "custom", "fixed"), observation);

  for (const template of TEMPLATES) {
    const stock = template.stock;
    dispositions[`${template.family}.${template.name}`] =
      "form" in stock ? `stock ${stock.form}` : "capture_limit" in stock ? `stock capture_limit ${stock.capture_limit}` : `stock unrepresentable ${stock.unrepresentable}`;
    for (const expanded of expansions(template)) {
      const { location, dialect, document } = expanded;
      if (depthOf(document) > 32) throw new Error(`${template.name} at ${location} exceeds the core's depth when wrapped`);
      const accepted = template.refusal === undefined;
      const declaration = accepted ? "1c accepted" : refusalObservation(template, location);
      // custom
      add(caseId(template.family, template.name, location, "custom", dialect), declaration);
      if (accepted) for (const [instance, observation] of instanceObservations(template, location)) add(caseId(template.family, template.name, location, "custom", dialect, instance), observation);
      // MCP
      if (mcpTakes(document)) {
        if (mcpDelivers(document)) {
          add(caseId(template.family, template.name, location, "mcp", dialect), `${declaration} bytes=custom`);
          if (accepted) for (const [instance, observation] of instanceObservations(template, location)) add(caseId(template.family, template.name, location, "mcp", dialect, instance), observation);
        } else {
          add(caseId(template.family, template.name, location, "mcp", dialect), "Pr listing_rejected exact @listing");
        }
      }
      // stock: the absent dialect only, since stock never emits `$schema`
      if (dialect === "absent" || dialect === "fixed") {
        if ("form" in stock) {
          add(caseId(template.family, template.name, location, "stock", dialect), `${declaration} bytes=custom`);
          if (accepted) for (const [instance, observation] of instanceObservations(template, location)) add(caseId(template.family, template.name, location, "stock", dialect, instance), observation);
        } else if ("capture_limit" in stock) {
          add(caseId(template.family, template.name, location, "stock", dialect), `Pr ${stock.capture_limit} exact `);
        }
      }
    }
  }

  for (const [name, observation] of Object.entries(ST_ROWS)) add(caseId("ST", name, "none", "stock", "fixed"), observation);
  for (const [name, observation] of Object.entries(M_ROWS)) add(caseId("M", name, "none", "mcp", "fixed"), observation);

  // Kernel families (boundary 2, 3, 4 and the positive control).
  for (const name of O_ROWS) add(caseId("O", name, "none", "custom", "fixed"), "2 outcome-refused checks=0 hooks=0 adapter=0");
  for (const [name, observation] of Object.entries(R_REF_ROWS)) add(caseId("R-REF", name, "none", "custom", "fixed"), observation);
  for (const [name, observation] of Object.entries(R_DIAG_ROWS)) add(caseId("R-DIAG", name, "none", "custom", "fixed"), observation);
  for (const name of R_Q6_ROWS) add(caseId("R-Q6", name, "none", "custom", "fixed"), "3 as-designed");
  for (const name of U_ROWS) add(caseId("U", name, "none", "custom", "fixed"), "4 contract_unavailable recorded=0 adapter=0");
  for (const name of B_ROWS) add(caseId("B", name, "none", name === "B-11" ? "mcp" : "custom", "fixed"), "3 bound");
  for (const name of M8_ROWS) add(caseId("M8", name, "none", "mcp", "fixed"), "3 as-designed");
  // R-INPUT and P: every S instance at the row's first location, custom producer, absent dialect.
  for (const template of S_TEMPLATES) {
    const location = template.locations[0] as Location;
    for (const [instance, observation] of instanceObservations(template, location)) {
      if (observation === "valid") add(caseId("P", template.name, location, "custom", "absent", instance), "P attempted");
      else add(caseId("R-INPUT", template.name, location, "custom", "absent", instance), `3 refused invalid_input ${observation.slice("invalid ".length)}`);
    }
  }
  return { rows, dispositions };
}

// -- Scopes and the executed-set guard ---------------------------------------------------------------------

export type Scope = "contract" | "mcp" | "kernel";
const KERNEL_FAMILIES = new Set(["O", "R-REF", "R-DIAG", "R-Q6", "U", "B", "M8", "R-INPUT", "P"]);

/** The runner that owns an ID. The three scopes partition the manifest. */
export function scopeOf(id: string): Scope {
  const [family, , , producer] = id.split(".");
  if (KERNEL_FAMILIES.has(family as string)) return "kernel";
  return producer === "mcp" ? "mcp" : "contract";
}

/** One executed record: the ID and what the runner observed. */
export interface Executed {
  readonly id: string;
  readonly observation: string;
}

/**
 * The executed-set guard (A-03 §5, addendum 01 §5 item 6): every ID executed once, the executed set equal
 * to the committed set filtered to the scope, and each observation equal to the committed one. Returns
 * the violations. The domain is the committed set, never what the runner happened to execute.
 */
export function guardViolations(committed: Readonly<Record<string, string>>, scope: Scope, executed: readonly Executed[]): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const record of executed) {
    if (seen.has(record.id)) out.push(`${record.id}: executed twice`);
    seen.set(record.id, record.observation);
  }
  for (const [id, observation] of Object.entries(committed)) {
    if (scopeOf(id) !== scope) continue;
    if (!seen.has(id)) out.push(`${id}: in the manifest but not executed`);
    else if (seen.get(id) !== observation) out.push(`${id}: observed ${JSON.stringify(seen.get(id))}, expected ${JSON.stringify(observation)}`);
  }
  for (const id of seen.keys()) {
    if (!Object.hasOwn(committed, id)) out.push(`${id}: executed but not in the manifest`);
    else if (scopeOf(id) !== scope) out.push(`${id}: executed by the ${scope} runner but owned by ${scopeOf(id)}`);
  }
  return out;
}

if (import.meta.main) {
  const { rows, dispositions } = expectedRows();
  process.stdout.write(`${JSON.stringify({ version: 1, rows, dispositions }, null, 1)}\n`);
}
