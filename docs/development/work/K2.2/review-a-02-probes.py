#!/usr/bin/env python3
"""Verify K22A-R01-01/02 closures on C2 in a disposable worktree.

Uses only Python's standard library and the candidate's locked dependencies.
Each ablation temporarily changes one source file, then restores its exact bytes in
finally. Do not run alongside other work in the same worktree. No network is used.
Run with Node 26.10+ on PATH; --output selects a directory for reproducible logs.
"""

import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile


C = "6b733723ccb5c472ae5dbd6b22e148dd875c369a"
ROOT = pathlib.Path(__file__).resolve().parents[4]
PROBE = r'''
import { createOperationCatalog } from '@arrokothi/operation-contract';
import { mcpToolSchemas } from '@arrokothi/integration-mcp/contract';
import { bytes, effect, effectKernel, openExchange } from './packages/kernel/tests/effects-kit.ts';
import { attempt, propose, refusalOf } from './packages/kernel/tests/contract-kit.ts';

const catalog = createOperationCatalog();
const declared = catalog.declare('bare.enum', '1', bytes({type:'object', properties:{v:{enum:['a']}}, required:['v']}));
if (!declared.ok) throw new Error(JSON.stringify(declared));
const checked = catalog.check({operation:'bare.enum', operationRevision:'1', input:'{"v":"b"}'});
const env = effectKernel({catalog});
const open = openExchange(env);
const [id] = propose(env, open, [effect('p0', {operation:'bare.enum', operationRevision:'1', input:bytes({v:'b'})})]);
const answer = attempt(env, open, id);
const imported = async (name) => {
  const listing = { getNegotiatedProtocolVersion: ()=>'2026-07-28', request: async ()=>({tools:[{name, inputSchema:{type:'object'}}]}) };
  const result = await mcpToolSchemas(listing, [{tool:name, operation:'ext.lookup'}]);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.schemas[0].revision;
};
// Equal UTF-8 lengths isolate name content from its separately encoded length.
const alpha = await imported('alpha'), omega = await imported('omega');
console.log(JSON.stringify({bareEnum:{verdict:checked.verdict, issues:checked.issues ?? [], attempted:answer.attempted, adapterCalls:env.spies.invoked.length, refusal:refusalOf(env, open, id)?.verdict ?? null}, toolName:{alpha, omega, distinct:alpha!==omega}}));
'''

MUTANTS = [
    ("bare-enum", "packages/operation-contract/src/contract/interpreter.ts",
     'typeof instance === "string" && inEnum(candidates, instance) ? null : issueText("enum", pointer)',
     'typeof instance === "string" ? null : issueText("enum", pointer)'),
    ("mcp-name", "packages/interoperability/mcp/src/import/contract.ts",
     "framed.set(name, offset);",
     "/* review ablation: omit the Tool name bytes from the digest */"),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=pathlib.Path)
    args = parser.parse_args()
    output = args.output or pathlib.Path(tempfile.mkdtemp(prefix="k22a-review-probes-"))
    output.mkdir(parents=True, exist_ok=True)
    version = subprocess.check_output(["node", "--version"], text=True).strip()
    numbers = tuple(map(int, version.lstrip("v").split(".")))
    assert numbers >= (26, 10, 0), version
    spec = json.loads((ROOT / "docs/development/work/K2.2/verification-a.json").read_text())
    command = next(check["argv"] for check in spec["checks"] if check["id"] == "k22a-contract-tests")
    originals = {}
    for _, path, old, _ in MUTANTS:
        expected = subprocess.check_output(["git", "show", f"{C}:{path}"], cwd=ROOT)
        actual = (ROOT / path).read_bytes()
        assert actual == expected, f"refuse to overwrite non-candidate source: {path}"
        assert actual.decode().count(old) == 1, path
        originals[path] = actual

    def run(label):
        observation = subprocess.check_output(["node", "--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", PROBE], cwd=ROOT, text=True)
        result = subprocess.run(command, cwd=ROOT, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120)
        log = output / f"{label}.log"
        log.write_text(result.stdout)
        counts = {key: int(value) for key, value in re.findall(r"^[#ℹ] (tests|pass|fail|cancelled|skipped|todo) (\d+)$", result.stdout, re.M)}
        expected_failures = {"control": 0, "bare-enum": 4, "mcp-name": 2}[label]
        assert result.returncode == (0 if label == "control" else 1), f"{label}: see {log}"
        assert counts == {"tests": 364, "pass": 364 - expected_failures, "fail": expected_failures,
                          "cancelled": 0, "skipped": 0, "todo": 0}, f"{label}: see {log}"
        failed = sorted(set(re.findall(r"^\s*✖ (.+?) \([0-9.]+m?s\)$", result.stdout, re.M)))
        return {"observation": json.loads(observation), "suiteExit": result.returncode, "counts": counts, "failedTests": failed, "logSha256": hashlib.sha256(log.read_bytes()).hexdigest()}

    summary = {"candidateProduct": C, "node": version, "command": command, "runs": {}}
    summary["runs"]["control"] = run("control")
    assert summary["runs"]["control"]["observation"]["bareEnum"] == {"verdict":"invalid_input", "issues":["enum exact /v"], "attempted":False, "adapterCalls":0, "refusal":"invalid_input"}
    assert summary["runs"]["control"]["observation"]["toolName"]["distinct"]
    for label, path, old, new in MUTANTS:
        try:
            (ROOT / path).write_bytes(originals[path].decode().replace(old, new).encode())
            summary["runs"][label] = run(label)
        finally:
            (ROOT / path).write_bytes(originals[path])
    assert summary["runs"]["bare-enum"]["observation"]["bareEnum"]["adapterCalls"] == 1
    assert summary["runs"]["bare-enum"]["observation"]["bareEnum"]["verdict"] == "valid"
    assert not summary["runs"]["mcp-name"]["observation"]["toolName"]["distinct"]
    for path, original in originals.items():
        assert (ROOT / path).read_bytes() == original
    (output / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
