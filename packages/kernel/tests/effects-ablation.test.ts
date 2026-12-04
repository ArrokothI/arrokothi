/**
 * K2.1, design 02 § 1: removing eligibility clause (3) is caught by the fault sweep. A copy of the
 * Kernel with `committedIn` always true runs the Effect acceptance scenarios, and every one fails on its
 * attempt probe: an intent of an incomplete Outcome would then be attempted. Kept apart from
 * `fault-oracle.test.ts`, whose traced runs copy no repository tree.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryConfigPath } from "./zone-analysis.ts";

const TESTS = dirname(fileURLToPath(import.meta.url));

test("with eligibility clause (3) removed from a copy of the Kernel, every Effect acceptance scenario fails on its attempt probe", () => {
  const repository = resolve(TESTS, "../../..");
  const root = mkdtempSync(join(tmpdir(), "k21-clause-3-"));
  try {
    cpSync(resolve(repository, "packages/kernel"), join(root, "packages/kernel"), { recursive: true });
    symlinkSync(resolve(repository, "packages/sdk"), join(root, "packages/sdk"));
    symlinkSync(resolve(repository, "node_modules"), join(root, "node_modules"));
    cpSync(repositoryConfigPath(), join(root, "tsconfig.json"));
    const state = join(root, "packages/kernel/src/state.ts");
    const clause = "  return open === null || open.activation.activationId !== intent.activationId;";
    const text = readFileSync(state, "utf8");
    assert.equal(text.split(clause).length, 2, "the clause occurs exactly once");
    writeFileSync(state, text.replace(clause, "  return true;"));
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(root, "packages/kernel/tests/sweep/fault-child.ts"), "--scenarios", "K2.1 accept"], {
      cwd: root,
      encoding: "utf8",
      timeout: 300_000,
      maxBuffer: 256 * 1024 * 1024,
    });
    const report = JSON.parse(run.stdout) as { results: { name: string; violations: string[]; details: string[] }[] };
    assert.equal(report.results.length, 3);
    for (const result of report.results) {
      assert.ok(result.violations.length > 0, `${result.name}: the ablation is caught`);
      for (const detail of result.details) assert.match(detail, /Effects probe/, `${result.name}: caught by the attempt probe`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
