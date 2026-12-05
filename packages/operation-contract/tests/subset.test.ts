/**
 * K2.2a, family G (design A-02 §4 K22a-1, design A-03 §2 and addendum 01 §2):
 * (a) the pinned 2020-12 inventory equals the disposition table's keys;
 * (b) the refusal rows cover every refused name, and names outside the inventory are refused by default;
 * (c) the profile tag and the fingerprint of the tables are pinned here and in 002;
 * (d) 002's tables equal the code tables;
 * the counted fixtures G-work and G-enum; and the static scan of the package's source.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import * as entry from "@arrokothi/operation-contract";
import { createOperationCatalog } from "@arrokothi/operation-contract";
import { DISPOSITIONS, PROFILE_TAG, subsetDocument, VALUE_RULES, VOCABULARIES } from "../src/contract/subset.ts";
import { resetWorkCounters, workCounters } from "../src/contract/interpreter.ts";
import { DK_TEMPLATES, DU_TEMPLATES } from "./cases.ts";
import { bytesOf, TESTS } from "./support.ts";

const PINNED_PROFILE = "arrokothi.operation-contract/k2.2a/1";
const PINNED_FINGERPRINT = "sha256-86433d3554dfa091af0a330abbcf168293fc1cda9d677c3b7a9a1ac5e4285031";
const REPOSITORY = resolve(TESTS, "../../..");
const BASELINE = resolve(REPOSITORY, "docs/development/002-implemented-kernel-baseline.md");

test("(a) the pinned 2020-12 inventory lists 61 keywords and equals the disposition table's keys", () => {
  const names = VOCABULARIES.flatMap((vocabulary) => vocabulary.keywords);
  assert.equal(names.length, 61);
  assert.equal(new Set(names).size, 61);
  assert.deepEqual([...DISPOSITIONS.keys()].sort(), [...names].sort());
  const count = (disposition: string) => [...DISPOSITIONS.values()].filter((value) => value === disposition).length;
  assert.deepEqual([count("enforced"), count("annotation"), count("dialect"), count("refused")], [11, 5, 1, 44]);
  for (const vocabulary of VOCABULARIES) assert.match(vocabulary.url, /^https:\/\/json-schema\.org\/draft\/2020-12\//);
});

test("(b) a refusal row covers every refused keyword, and unknown names are refused by default", () => {
  const refused = [...DISPOSITIONS].filter(([, disposition]) => disposition === "refused").map(([keyword]) => keyword).sort();
  assert.deepEqual(DK_TEMPLATES.filter((template) => template.name !== "pattern-string").map((template) => template.name).sort(), refused);
  const unknown = DU_TEMPLATES.map((template) => template.name);
  assert.ok(unknown.includes("additionalItems") && unknown.includes("x-vendor") && unknown.includes("$Schema"));
  for (const name of ["additionalItems", "nullable", "x-vendor", "$Schema", ""]) assert.equal(DISPOSITIONS.has(name), false, name);
});

test("(c) the profile tag and the tables' fingerprint are pinned", () => {
  assert.equal(PROFILE_TAG, PINNED_PROFILE);
  assert.equal(`sha256-${createHash("sha256").update(subsetDocument()).digest("hex")}`, PINNED_FINGERPRINT);
  const section = baselineSection();
  assert.ok(section.includes(`\`${PINNED_PROFILE}\``), "002 names the profile");
  assert.ok(section.includes(`\`${PINNED_FINGERPRINT}\``), "002 names the fingerprint");
});

/** 002's "Operation contract (K2.2a)" section. */
function baselineSection(): string {
  const text = readFileSync(BASELINE, "utf8");
  const start = text.indexOf("\n## Operation contract (K2.2a)\n");
  assert.ok(start >= 0, "002 has the section");
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end);
}

/** The rows of the markdown table whose header starts with `header`. */
function tableRows(section: string, header: string): string[][] {
  const lines = section.split("\n");
  const at = lines.findIndex((line) => line.startsWith(header));
  assert.ok(at >= 0, `002 has the table ${header}`);
  const rows: string[][] = [];
  for (const line of lines.slice(at + 2)) {
    if (!line.startsWith("|")) break;
    rows.push(line.split("|").slice(1, -1).map((cell) => cell.trim()));
  }
  return rows;
}

const codeNames = (cell: string): string[] => [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1] as string);

test("(d) 002's disposition and value-rule tables equal the code tables", () => {
  const section = baselineSection();
  const documented = new Map<string, string>();
  const vocabularies = tableRows(section, "| Vocabulary (meta-schema) |");
  assert.equal(vocabularies.length, VOCABULARIES.length);
  for (const [index, [vocabulary, enforced, annotation, dialect, refused]] of vocabularies.entries()) {
    assert.ok(vocabulary?.includes((VOCABULARIES[index] as { url: string }).url), `row ${index} names ${VOCABULARIES[index]?.url}`);
    for (const [cell, disposition] of [[enforced, "enforced"], [annotation, "annotation"], [dialect, "dialect"], [refused, "refused"]] as const) {
      for (const name of codeNames(cell ?? "")) documented.set(name, disposition);
    }
    assert.deepEqual(
      [...codeNames(enforced ?? ""), ...codeNames(annotation ?? ""), ...codeNames(dialect ?? ""), ...codeNames(refused ?? "")].sort(),
      [...(VOCABULARIES[index] as { keywords: readonly string[] }).keywords].sort(),
    );
  }
  assert.deepEqual([...documented].sort(), [...DISPOSITIONS].sort());
  const values = tableRows(section, "| Keyword | Allowed on | Value |").map(([keyword, on, value]) => [codeNames(keyword ?? "")[0], on, value]);
  assert.deepEqual(values, VALUE_RULES.map((rule) => [rule.keyword, rule.on === "any" ? "any" : rule.on.join(", "), rule.value]));
});

test("G-work: 4,096 optional properties against 4,096 empty objects is valid in exactly 16,777,217 presence tests", () => {
  const properties: Record<string, unknown> = {};
  for (let index = 0; index < 4096; index += 1) properties[`p${String(index).padStart(4, "0")}`] = { type: "string" };
  const schema = { type: "object", properties: { v: { type: "array", items: { type: "object", properties } } } };
  const catalog = createOperationCatalog();
  assert.ok(catalog.declare("g.work", "1", bytesOf(schema)).ok);
  const input = JSON.stringify({ v: Array.from({ length: 4096 }, () => ({})) });
  resetWorkCounters();
  assert.deepEqual(catalog.check({ operation: "g.work", operationRevision: "1", input }).verdict, "valid");
  assert.equal(workCounters().presence, 16_777_217);
});

test("G-enum: 4,096 empty strings against a 64-entry enum with the empty string last is valid in exactly 262,144 candidate comparisons", () => {
  const candidates = [...Array.from({ length: 63 }, (_, index) => `x${index}`), ""];
  const schema = { type: "object", properties: { v: { type: "array", items: { type: "string", enum: candidates } } } };
  const catalog = createOperationCatalog();
  assert.ok(catalog.declare("g.enum", "1", bytesOf(schema)).ok);
  const input = JSON.stringify({ v: Array.from({ length: 4096 }, () => "") });
  resetWorkCounters();
  assert.equal(catalog.check({ operation: "g.enum", operationRevision: "1", input }).verdict, "valid");
  assert.deepEqual(workCounters(), { presence: 1, candidates: 262_144 });
});

test("the package entry exports neither work counter", () => {
  assert.equal("workCounters" in entry, false);
  assert.equal("resetWorkCounters" in entry, false);
});

/** Every source file of the package, with comments removed. */
function sources(directory: string): [string, string][] {
  const out: [string, string][] = [];
  for (const name of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, name.name);
    if (name.isDirectory()) out.push(...sources(path));
    else if (name.name.endsWith(".ts")) out.push([path, readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")]);
  }
  return out;
}

test("static scan: the package's source has no eval, Function, RegExp, regular-expression literal, dynamic import or fetch", () => {
  const files = sources(resolve(TESTS, "../src"));
  assert.ok(files.length >= 7, "the scan covers the package");
  for (const [path, code] of files) {
    for (const forbidden of [/\beval\b/, /\bFunction\b/, /\bRegExp\b/, /\bimport\s*\(/, /\bfetch\b/]) assert.doesNotMatch(code, forbidden, path);
    // A regular-expression literal: a `/` that starts an expression and is not a division or comment.
    assert.doesNotMatch(code, /[=(,:;!&|?{}]\s*\/(?![/*])[^/\n]+\/[gimsuyd]*/, path);
  }
});
