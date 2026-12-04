/**
 * K2.2a, the contract scope of the case manifest (design A-03 §5 as amended by addendum 01): every
 * declaration-boundary row the custom and stock producers can reach, with its instances checked by the
 * catalog. Boundaries: 1a (new declaration refused), 1b (re-declaration refused), 1c (accepted), 1r
 * (retire), Pr (producer refused). The last test is the executed-set guard for this scope.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createOperationCatalog } from "@arrokothi/operation-contract";
import { stockSchema } from "@arrokothi/operation-contract/stock";
import {
  canonicalChain,
  caseId,
  DA_ROWS,
  DB_ROWS,
  DIGEST_VECTOR,
  DR_ROWS,
  expansions,
  guardViolations,
  json,
  placeStock,
  ST_ROWS,
  STOCK_CHAIN_15,
  TEMPLATES,
  type Template,
} from "./cases.ts";
import { bytesOf, committed, declarationObservation, fetchSpy, instanceObservation, instanceText, recorder, sameBytes, textOf, utf8 } from "./support.ts";

const fetches = fetchSpy();
const { executed, record } = recorder();
const OPERATION = "case.operation";
const REVISION = "r1";

// -- DB: what the value boundary refuses ----------------------------------------------------------------

const DB_INPUTS: Readonly<Record<string, () => unknown>> = {
  "not-bytes-string": () => '{"type":"object"}',
  "not-bytes-array": () => [123, 125],
  "array-buffer": () => new ArrayBuffer(2),
  "shared-memory": () => new Uint8Array(new SharedArrayBuffer(2)),
  "zero-length": () => new Uint8Array(0),
  "over-1-mib": () => utf8(`{"title":"${"x".repeat(1_048_576)}","type":"object"}`),
  "invalid-utf8": () => new Uint8Array([0x7b, 0xff, 0x7d]),
  "key-order": () => utf8('{"type":"object","additionalProperties":true}'),
  whitespace: () => utf8('{ "type":"object"}'),
  "one-point-zero": () => utf8('{"maxItems":1.0,"type":"object"}'),
  "duplicate-key": () => utf8('{"type":"object","type":"object"}'),
  "depth-33": () => utf8(canonicalChain(16)),
  "4097-entries": () => utf8(`{"examples":[${Array.from({ length: 4097 }, () => "1").join(",")}],"type":"object"}`),
  "65537-scalars": () => utf8(`{"title":"${"x".repeat(65_537)}","type":"object"}`),
  "lone-surrogate": () => utf8('{"title":"\\ud800","type":"object"}'),
  "dotted-name": () => utf8('{"a.b":"\\ud800"}'),
  "nested-name": () => utf8('{"a":{"b":"\\ud800"}}'),
  "long-path": () => utf8(`{"${"k".repeat(130)}":"\\ud800"}`),
};

test("DB: each refused document names the whole document, and the catalog is unchanged", () => {
  assert.deepEqual(Object.keys(DB_INPUTS).sort(), DB_ROWS.map(([name]) => name).sort());
  for (const [name] of DB_ROWS) {
    const catalog = createOperationCatalog();
    record(caseId("DB", name, "none", "custom", "fixed"), declarationObservation(catalog, OPERATION, REVISION, (DB_INPUTS[name] as () => unknown)() as Uint8Array));
  }
});

test("DA: a malformed operation or revision is refused at its fixed location", () => {
  const malformed: Readonly<Record<string, unknown>> = { number: 1, "lone-surrogate": "\ud800", "65537-scalars": "x".repeat(65_537) };
  for (const [name] of DA_ROWS) {
    const [argument, ...rest] = name.split("-");
    const value = malformed[rest.join("-")];
    const catalog = createOperationCatalog();
    const declared = argument === "operation" ? catalog.declare(value as string, REVISION, utf8('{"type":"object"}')) : catalog.declare(OPERATION, value as string, utf8('{"type":"object"}'));
    record(caseId("DA", name, "none", "custom", "fixed"), declared.ok ? "1c accepted" : `1a ${declared.issues[0]}`);
  }
});

// -- DR: re-declaration, retirement and the snapshot boundary --------------------------------------------

const DOCUMENT = '{"type":"object"}';
const OTHER = '{"properties":{},"type":"object"}';

const DR_RUNS: Readonly<Record<string, () => string>> = {
  identical: () => {
    const catalog = createOperationCatalog();
    const first = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    const second = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    return first.ok && second.ok && first.contract === second.contract ? "1c same-contract" : `differs ${JSON.stringify([first, second])}`;
  },
  "different-bytes": () => {
    const catalog = createOperationCatalog();
    const first = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    const second = catalog.declare(OPERATION, REVISION, utf8(OTHER));
    const kept = first.ok && catalog.inspect(OPERATION, REVISION)?.contract === first.contract && catalog.inspect(OPERATION, REVISION)?.retired === false;
    return second.ok ? "1c accepted" : `1b ${second.issues[0]}${kept ? "" : " (entry changed)"}`;
  },
  "retired-redeclared": () => {
    const catalog = createOperationCatalog();
    const first = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    catalog.retire(OPERATION, REVISION);
    const second = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    const kept = first.ok && catalog.inspect(OPERATION, REVISION)?.contract === first.contract && catalog.inspect(OPERATION, REVISION)?.retired === true;
    return second.ok ? "1c accepted" : `1b ${second.issues[0]}${kept ? "" : " (entry changed)"}`;
  },
  "two-key-orders": () => {
    const first = createOperationCatalog().declare(OPERATION, REVISION, bytesOf({ type: "object", properties: {} }));
    const second = createOperationCatalog().declare(OPERATION, REVISION, bytesOf({ properties: {}, type: "object" }));
    return first.ok && second.ok && first.contract === second.contract ? "1c same-contract" : "differs";
  },
  "non-canonical-text": () => declarationObservation(createOperationCatalog(), OPERATION, REVISION, utf8('{"type": "object"}')),
  "buffer-mutated": () => {
    const catalog = createOperationCatalog();
    const buffer = utf8(DOCUMENT);
    const first = catalog.declare(OPERATION, REVISION, buffer);
    buffer.fill(0x20);
    const schema = catalog.inspect(OPERATION, REVISION)?.schema;
    const again = catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    return first.ok && again.ok && again.contract === first.contract && JSON.stringify(schema) === DOCUMENT ? "1c unchanged" : "changed";
  },
  "retire-unknown": () => {
    const catalog = createOperationCatalog();
    const operation = catalog.retire(OPERATION, REVISION);
    catalog.declare(OPERATION, REVISION, utf8(DOCUMENT));
    const revision = catalog.retire(OPERATION, "r9");
    return `1r ${operation.ok ? "ok" : operation.reason} ${revision.ok ? "ok" : revision.reason}`;
  },
  "digest-vector": () => {
    const declared = createOperationCatalog().declare(DIGEST_VECTOR.operation, DIGEST_VECTOR.revision, utf8(DIGEST_VECTOR.document));
    return declared.ok && declared.contract === DIGEST_VECTOR.contract ? "1c vector" : `differs ${JSON.stringify(declared)}`;
  },
  "offset-view": () => {
    const inner = utf8(DOCUMENT);
    const backing = new Uint8Array(inner.length + 7);
    backing.set(inner, 5);
    const view = new Uint8Array(backing.buffer, 5, inner.length);
    const fromView = createOperationCatalog().declare(OPERATION, REVISION, view);
    const fresh = createOperationCatalog().declare(OPERATION, REVISION, inner);
    return fromView.ok && fresh.ok && fromView.contract === fresh.contract ? "1c same-contract" : "differs";
  },
  "trapping-subclass": () => {
    let traps = 0;
    class Trapping extends Uint8Array {}
    Object.defineProperty(Trapping, Symbol.species, {
      get() {
        traps += 1;
        throw new Error("species read");
      },
    });
    for (const name of ["slice", "buffer", "subarray", Symbol.iterator] as const) {
      Object.defineProperty(Trapping.prototype, name, {
        get() {
          traps += 1;
          throw new Error(`${String(name)} read`);
        },
      });
    }
    const source = utf8(DOCUMENT);
    const trapping = new Trapping(source.length);
    for (let index = 0; index < source.length; index += 1) trapping[index] = source[index] as number;
    traps = 0;
    const declared = createOperationCatalog().declare(OPERATION, REVISION, trapping);
    const fresh = createOperationCatalog().declare(OPERATION, REVISION, source);
    return declared.ok && fresh.ok && declared.contract === fresh.contract ? `1c traps=${traps}` : `refused ${JSON.stringify(declared)} traps=${traps}`;
  },
};

test("DR: revisions, retirement and the one snapshot", () => {
  assert.deepEqual(Object.keys(DR_RUNS).sort(), DR_ROWS.map(([name]) => name).sort());
  for (const [name] of DR_ROWS) record(caseId("DR", name, "none", "custom", "fixed"), (DR_RUNS[name] as () => string)());
});

// -- Templates: custom and stock ---------------------------------------------------------------------------

function runTemplate(template: Template): void {
  for (const { location, dialect, document } of expansions(template)) {
    const custom = bytesOf(document);
    const catalog = createOperationCatalog();
    const declaration = declarationObservation(catalog, OPERATION, REVISION, custom);
    record(caseId(template.family, template.name, location, "custom", dialect), declaration);
    if (declaration === "1c accepted") {
      for (const instance of template.instances ?? []) {
        record(caseId(template.family, template.name, location, "custom", dialect, instance.name), instanceObservation(catalog, OPERATION, REVISION, instanceText(location, instance.value)));
      }
    }
    if (dialect !== "absent" && dialect !== "fixed") continue;
    const stock = template.stock;
    if ("unrepresentable" in stock) continue;
    const live = "form" in stock ? placeStock(location, json(stock.form)) : json(stock.live);
    const produced = stockSchema(live);
    const id = caseId(template.family, template.name, location, "stock", dialect);
    if (!produced.ok) {
      record(id, `Pr ${produced.issue}`);
      continue;
    }
    const stockCatalog = createOperationCatalog();
    const observed = declarationObservation(stockCatalog, OPERATION, REVISION, produced.schema);
    record(id, `${observed} ${sameBytes(produced.schema, custom) ? "bytes=custom" : `bytes=${textOf(produced.schema)}`}`);
    if (observed === "1c accepted") {
      for (const instance of template.instances ?? []) {
        record(caseId(template.family, template.name, location, "stock", dialect, instance.name), instanceObservation(stockCatalog, OPERATION, REVISION, instanceText(location, instance.value)));
      }
    }
  }
}

test("DD, DK, DU, DS and S: every template at its locations, on the custom and stock producers", () => {
  for (const template of TEMPLATES) runTemplate(template);
});

// -- ST: the stock producer's own rows ---------------------------------------------------------------------

const field = (schema: unknown, extra: Record<string, unknown> = {}) => ({ kind: "object", fields: { v: { schema, required: true, ...extra } } });
const accessor = (): unknown => {
  const value: Record<string, unknown> = { kind: "object" };
  Object.defineProperty(value, "fields", { get: () => ({}), enumerable: true });
  return value;
};
const cycle = (): unknown => {
  const value: Record<string, unknown> = { kind: "object" };
  value["fields"] = { v: { schema: value } };
  return value;
};

const ST_INPUTS: Readonly<Record<string, () => unknown>> = {
  "required-sorted": () => ({ kind: "object", fields: { b: { schema: { kind: "string" }, required: true }, a: { schema: { kind: "string" }, required: true } } }),
  "required-utf16": () => ({ kind: "object", fields: { a: { schema: { kind: "string" }, required: true }, 9: { schema: { kind: "string" }, required: true }, 10: { schema: { kind: "string" }, required: true } } }),
  "description-empty": () => ({ kind: "object", fields: { a: { schema: { kind: "string" }, description: "" } } }),
  "additional-absent": () => ({ kind: "object", fields: {} }),
  "integer-false": () => ({ kind: "object", fields: { a: { schema: { kind: "number", integer: false } } } }),
  "required-false": () => ({ kind: "object", fields: { a: { schema: { kind: "string" }, required: false } } }),
  "choices-false": () => field({ kind: "string_array", choices: false }),
  "choices-zero": () => field({ kind: "string_array", choices: 0 }),
  "choices-empty-string": () => field({ kind: "string_array", choices: "" }),
  "description-false": () => field({ kind: "string" }, { description: false }),
  "description-zero": () => field({ kind: "string" }, { description: 0 }),
  "additional-string": () => ({ kind: "object", fields: {}, additionalProperties: "false" }),
  "additional-zero": () => ({ kind: "object", fields: {}, additionalProperties: 0 }),
  pattern: () => field({ kind: "string", pattern: "a" }),
  "choices-empty": () => field({ kind: "enum", choices: [] }),
  "root-string": () => ({ kind: "string" }),
  "node-not-object": () => field(5),
  "fields-not-object": () => ({ kind: "object", fields: 5 }),
  "wrapper-not-object": () => ({ kind: "object", fields: { v: 5 } }),
  "unknown-kind": () => field({ kind: "date" }),
  "missing-kind": () => field({}),
  "kind-any": () => field({ kind: "any" }),
  "unknown-member-kind": () => field({ kind: "string", format: "x" }),
  "unknown-member-wrapper": () => field({ kind: "string" }, { default: "x" }),
  "missing-fields": () => ({ kind: "object" }),
  "missing-schema": () => ({ kind: "object", fields: { v: { required: true } } }),
  "missing-items": () => field({ kind: "array" }),
  "missing-choices": () => field({ kind: "enum" }),
  "integer-not-boolean": () => field({ kind: "number", integer: 1 }),
  "required-not-boolean": () => ({ kind: "object", fields: { v: { schema: { kind: "string" }, required: "yes" } } }),
  "capture-proxy": () => new Proxy({ kind: "object", fields: {} }, {}),
  "capture-accessor": accessor,
  "capture-undefined": () => ({ kind: "object", fields: {}, additionalProperties: undefined }),
  "capture-cycle": cycle,
  "S15-chain": () => json(STOCK_CHAIN_15),
};

test("ST: the stock projection's fixed bytes, the gate's judgments and the producer's refusals", () => {
  assert.deepEqual(Object.keys(ST_INPUTS).sort(), Object.keys(ST_ROWS).sort());
  for (const name of Object.keys(ST_ROWS)) {
    const produced = stockSchema((ST_INPUTS[name] as () => unknown)());
    let observation: string;
    if (!produced.ok) observation = `Pr ${produced.issue}`;
    else {
      const declared = createOperationCatalog().declare(OPERATION, REVISION, produced.schema);
      observation = declared.ok ? `1c ${textOf(produced.schema)}` : `1a ${declared.issues[0]}`;
    }
    record(caseId("ST", name, "none", "stock", "fixed"), observation);
  }
});

// -- Corpus: the backtracking pattern (design A-02 §7) ----------------------------------------------------

test("the backtracking pattern ^(a+)+$ is refused at declaration, so no instance is ever matched against it", () => {
  const catalog = createOperationCatalog();
  const declared = catalog.declare(OPERATION, REVISION, bytesOf({ type: "object", properties: { v: { type: "string", pattern: "^(a+)+$" } } }));
  assert.deepEqual(declared, { ok: false, issues: ["unsupported_keyword exact /properties/v/pattern"] });
  assert.equal(catalog.check({ operation: OPERATION, operationRevision: REVISION, input: JSON.stringify({ v: `${"a".repeat(64)}!` }) }).verdict, "unknown_operation");
});

// -- The executed-set guard for this scope ---------------------------------------------------------------

test("the contract scope executed exactly its committed rows, each once, with the committed observation", () => {
  assert.equal(fetches.calls(), 0, "no reference is resolved: the fetch spy saw no call");
  assert.ok(executed.length > 1000, `the runner is non-vacuous (${executed.length} records)`);
  assert.deepEqual(guardViolations(committed().rows, "contract", executed), []);
});
