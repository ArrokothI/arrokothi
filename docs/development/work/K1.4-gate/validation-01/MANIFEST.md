# K1.4-gate validation 01 — output manifest

These are raw combined stdout/stderr logs captured by the implementing Codex GPT-6 session on
2026-12-01 America/New_York. UTC timestamps are retained as observed in each log. No output was
redacted or normalized. The header records the command, working directory, relevant environment,
checkout identity when available, and exit status. Nested inspection commands print their own status.
[SHA256SUMS](SHA256SUMS) covers every `.log` file here; run `shasum -a 256 -c SHA256SUMS` in this directory.
The manifest and digest listing are administrative records, not executable validation rules.

## Bound revisions

- ArrokothI base B / released origin/main: `19f6927977390c70b45058f02798531ef1e83e86` (PR #73).
- Final payload C: `e5e4cefc8f53a4780e7a76504f270b4e71e1af07`.
- Superseded first payload: `d181f760c9ebf32f89466dd3719e54cc3227d6d3`.
- Fresh benchmark main: `7f6df7ba1492cde2b8df5a9ad98b52bfc68175ed`, cloned directly from
  `https://github.com/ArrokothI/benchmark.git` into `/private/tmp/k14-gate.mwGLoC/benchmark`.
- Supplied subject: `e0064da4820579b89faca44316053171ab4ab63c`, at
  `/Users/rex-shih/Documents/ArrokothI/e1-subject-e0064da4`; never installed into, updated or edited.
- Runtime: Node v26.10.0, npm 11.19.1, Darwin arm64, macOS 26.6.2. Node comes from
  `/Users/rex-shih/.local/share/arrokothi/node-v26.10.0-darwin-arm64/bin`, first in PATH.

The first clone lacked the later documentation-link correction and is retained only as disclosed
history. Final-C verification used a separate fresh `--no-hardlinks` clone, detached at C, with its
own `npm ci`; `c-environment-before.log` and `c-state-after.log` bind its exact clean checkout.
All temporary clones are disposable; the committed logs and pinned Git records are the evidence.

## KG-1 — external observation and identity

`kg1-identities.log` records the fresh benchmark clone's HEAD/main, clean status and remote,
`git rev-parse --verify <SHA>^{commit}` and `git merge-base --is-ancestor <SHA> origin/main` for
accepted H `9f8a81a67cdbea48307ae02fcf839abaad3c927d`, review decision
`dfe0de67eb5a4aa1acb1b46c59d40c7d73379761`, PR #2 integration
`38ff10f8fd51ef5aff724f773a5996acbe26f9d1`, and benchmark main above. Every command exits 0.
It compares `kernelSubjectPinHash` and `kernelFixturePinHash` in the two `fixtures/e1/` pin records
with the brief's full hashes, then prints review 09 and integration-18 from benchmark main.
The existing validator independently recomputes the pin-record hashes during KG-3.

## KG-2 — unchanged subject paths

`kg2-pinned-paths.log` records B and the subject commit, then the exact command
`git diff --name-only e0064da4 19f6927977390c70b45058f02798531ef1e83e86 -- packages/kernel tests/conformance package.json package-lock.json`:
exit 0, empty stdout (0 bytes). No pinned path changed between the E1 subject and released B.

## KG-3 — benchmark reproduction

| Log | Command / observation | Exit |
|---|---|---|
| `kg3-npm-ci.log` | `npm ci` in the fresh benchmark clone; existing lockfile installation | 0 |
| `kg3-environment-before.log` | Tool versions, platform, clean benchmark main and clean supplied subject | 0 |
| `kg3-validate-e1.log` | `ARROKOTHI_K0_CHECKOUT=~/Documents/ArrokothI/e1-subject-e0064da4 npm run validate:e1` (absolute expanded path in log) | 0 |
| `kg3-state-after.log` | Exact identities and empty status/diffs for benchmark and supplied subject | 0 |

The rerun reports `ZERO_VIOLATIONS_IN_K1_SCOPE`, 12 in-scope PASS / 0 FAIL / 0 REFUSED and 3
excluded REFUSED. It reports byte-identical recapture and invariant-report comparison. The three
refusals remain named, and K2/K4 have no result. Benchmark ownership, cooperative-operator,
original-timing, fake-Driver and one-host bounds remain in force; no broader claim is inferred.

## KG-4 / KG-5 — document scope and live references

`kg5-references-at-C.log` captures the final payload's pre-commit live-page search; its checkout
header names the then-parent first payload because the link correction was still uncommitted.
`c-doc-checks.log` repeats the search in the exact clean final C: 26 matching lines in 7 files,
with every line classified in implementation-01. It also verifies the cumulative B..C whitespace,
unchanged code/tests/scripts/manifests/specification, and every added/edited local file link and anchor.
H changes only the status/report link on the same 007 row plus the declared administrative records.

## Fresh final-C checks

Reproduction after cloning and detaching at C, with the Node directory above first in PATH:

```sh
npm ci
npm test && node --test --experimental-strip-types tests/conformance/architecture/*.test.ts && npm run check:builder-docs
```

The three checks were invoked separately against the same clean C; no source edit occurred between them.

| Log | Command / observation | Result |
|---|---|---|
| `c-clone.log` | `git clone --no-hardlinks --branch codex/k1.4-gate` from the implementation checkout into a new directory | exit 0; subsequent identity pinned below |
| `c-npm-ci.log` | `npm ci` in that fresh clone | exit 0; existing dependency/audit warnings retained |
| `c-environment-before.log` | HEAD = C, clean status, Node/npm versions and interpreter path | exit 0 |
| `c-npm-test.log` | `npm test` | exit 0; 5,322 tests PASS, 570 suites; 0 fail/cancel/skip/todo |
| `c-architecture.log` | `node --test --experimental-strip-types tests/conformance/architecture/*.test.ts` | exit 0; 390 tests PASS, 39 suites; 0 fail/cancel/skip/todo |
| `c-builder-docs.log` | `npm run check:builder-docs` | exit 0; 75 Markdown files, 2,391 local links/anchors, 58 public package imports |
| `c-doc-checks.log` | B..C scope, whitespace, changed local file links/anchors and KG-5 grep | exit 0 |
| `c-state-after.log` | Final C, benchmark and supplied subject identity/status/diffs | exit 0; all three clean |

## Disclosed first-payload correction

The six `superseded-c-*.log` files belong only to first payload
`d181f760c9ebf32f89466dd3719e54cc3227d6d3`. Clone/install/environment, `npm test` (5,322 PASS)
and the initial link/scope check exited 0. `superseded-c-builder-docs.log` exited 1 because the
link target was a directory. The initial helper checked existence, not file type. Final C replaces
that link with explicit evidence files; the final helper checks file type, and the authoritative
builder-docs command passes. No result from that superseded payload substitutes for a final-C check.

H adds only this manifest, the digest listing, final-C raw logs, implementation report and the 007
status/report link. The earlier external-gate and disclosed failure logs were already payload in C.
No verifier script, fixture, threshold, dependency or configuration is introduced as an attachment.
