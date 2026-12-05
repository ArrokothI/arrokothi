# K2.2a owner choice 04 — review A-01's findings and the scope of the correction

Recorded 2026-12-05 by the owner's planning session (Claude Code desktop, `claude-opus-5-5`).

## Context

[Review A-01](review-a-01.md) (Codex GPT-6, branch `codex/k2.2a-review-01` at `89b368ab`) returned
**CHANGES REQUIRED** for H `53bd076a939268d84e46988988c49106cc37195d`. It raised three P2 findings. Each
one is a gap in the evidence: the review states that C's production behavior is correct in all three
cases.

- **K22A-R01-01.** Case S08 tests the bare enum `{"enum":["a"]}` only with `1` and `null`, so a type
  check stands in for membership. Removing the membership test from the bare-enum branch leaves every
  focused test passing.
- **K22A-R01-02.** The MCP revision tests change only the schema, and compute their expected identity
  with `mcpToolRevision` itself. Removing the Tool-name copy from the digest framing leaves every
  focused test passing.
- **K22A-R01-03.** The throwing `fetch` spy is installed only in the declaration runner's process. The
  MCP runner, a separate process, installs none, so the report's claim that the MCP reference rows run
  with the spy at zero is inaccurate.

The planning session checked each finding against C (`interpreter.ts:86`, `cases.ts:331`,
`contract.ts:98`, `declarations.test.ts:31,288`) and found each one holds.

The reviewer also wrote [correction brief 02](review-a-01/brief-02.md). It asks for `design-a-04.md`,
a design check where 006 requires one, and an independent review of the full cumulative packet.

The planning session recommended four decisions. The owner's words, verbatim:

```text
Accept all
```

## Decisions

1. **All three findings are accepted** as required build changes, with the counterexamples brief 02
   lists:
   - bare enum `["a"]` against the string `"b"`, plus a member-string control, through the shared
     custom/MCP table and Kernel admission, with the exact issue, a permanent refusal and zero adapter
     calls;
   - two equal-length Tool names, `alpha` and `omega`, with the same `{"type":"object"}` schema and the
     explicit operation `ext.lookup`, giving distinct revisions, plus fixed digest vectors that are not
     computed by `mcpToolRevision`;
   - the three concrete `$ref` fixtures run in the MCP test process with a throwing `fetch` spy whose
     count is asserted to be zero, and a controlled negative control in which a swallowed fetch attempt
     makes that assertion fail without any network access;
   - the two ablations from the review's probe (the bare-enum membership test and the Tool-name copy)
     each fail the maintained tests.

   The implementation report's fetch-spy claim is corrected.
2. **No `design-a-04.md` and no design check.** The changes are tests, case rows and the report, inside
   design A-03 as amended by addendum 01. Under 006 a correction inside a design needs no new check.
   - The implementer answers brief 02's four questions in a section of `implementation-a-02.md`.
   - **Question 1 is bounded.** For each of the 11 enforced keywords, the answer names the existing case
     whose failing instance has the type the keyword accepts, or adds one. No differential-validation
     project is started.
   - **Question 4 is bounded** to the two ablations above and the spy's negative control. No mutation
     registry tooling is added.
3. **Production code does not change.** Product source under `packages/operation-contract/src`, the
   Kernel and the MCP producer stays byte-identical to C. If a finding cannot be closed without changing
   it, the implementer stops and returns to the owner.
4. **Review A-02 is a bounded delta review.** GPT-6 reviews the new C (C2) and H (H2) for:
   - whether C2 closes K22A-R01-01 to K22A-R01-03, by rerunning the review's probe at C2 and expecting
     both ablations to fail;
   - whether the diff from C to C2 touches only tests, test support, the case manifest and its committed
     expectations, the verification spec and the report (production byte-identity per decision 3);
   - whether C2..H2 holds only administrative files;
   - the CI run at C2.

   Everything review A-01 passed at C stays passed, and is not re-reviewed. This replaces brief 02's
   request for a full cumulative review.

## Next

1. The implementer works on `claude/k2.2a`, which now contains review A-01 and this record. It makes the
   changes, produces C2 and H2 with `implementation-a-02.md`, starts CI at C2 and marks the packet
   WAITING_FOR_REVIEW.
2. GPT-6 does review A-02 under decision 4.
