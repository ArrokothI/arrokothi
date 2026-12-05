/**
 * K2.2a (design A-02 §4, K22a-3): removing contract check 2 is caught by row B-9. A copy of the Kernel
 * whose `attemptEffect` reuses check 1's answer instead of calling the port again runs B-9 alone, and
 * B-9 fails there: a revision retired inside the test admission would be attempted. The same row passes
 * on the unchanged tree (`contract-admission.test.ts`).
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

test("with contract check 2 removed from a copy of the Kernel, row B-9 fails", () => {
  const repository = resolve(TESTS, "../../..");
  const root = mkdtempSync(join(tmpdir(), "k22a-check-2-"));
  try {
    cpSync(resolve(repository, "packages/kernel"), join(root, "packages/kernel"), { recursive: true });
    for (const shared of ["packages/sdk", "packages/operation-contract", "node_modules"]) symlinkSync(resolve(repository, shared), join(root, shared));
    cpSync(repositoryConfigPath(), join(root, "tsconfig.json"));
    const coordinator = join(root, "packages/kernel/src/coordinator.ts");
    const site = 'if (decision === "admit") second = this.#checkContract(mode, request);';
    const text = readFileSync(coordinator, "utf8");
    assert.equal(text.split(site).length, 2, "check 2 occurs exactly once");
    writeFileSync(coordinator, text.replace(site, 'if (decision === "admit") second = first;'));
    const child = (directory: string) =>
      spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(directory, "packages/kernel/tests/contract-ablation-child.ts")], {
        cwd: directory,
        encoding: "utf8",
        timeout: 300_000,
        maxBuffer: 64 * 1024 * 1024,
      });
    const control = child(repository);
    assert.equal(control.status, 0, control.stderr);
    assert.deepEqual(JSON.parse(control.stdout), { "B-9": true }, "B-9 holds on the unchanged tree");
    const ablated = child(root);
    assert.equal(ablated.status, 0, ablated.stderr);
    assert.deepEqual(JSON.parse(ablated.stdout), { "B-9": false }, "B-9 fails with check 2 removed");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
