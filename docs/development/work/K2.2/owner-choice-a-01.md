# K2.2a owner choice 01 — design check A-01's findings and the six design questions

Recorded 2026-12-04 by the owner's planning session (Claude Code desktop, `claude-opus-5-5`).

## Context

[Design check A-01](design-check-a-01.md) (Codex GPT-6, branch `codex/k2.2a-design-check-01` at
`bcf70fc9`) returned **NOT APPROVED** for [design A-01](design-a-01.md) at `7ced7da3`. It raised
five findings, DA01-CHK-01 to DA01-CHK-05, and gave a recommendation on each of design A-01's
questions Q1 to Q6. DA01-CHK-05 hit the brief's license stop for `@cfworker/json-schema` 4.1.7. Its
`format.ts` adapts an IPv6 pattern from a Stack Overflow thread and a URI pattern from a web article,
and the check could not establish the terms for either.

The planning session pointed out that design A-01's subset enforces only eleven keywords and
refuses every other one. It recommended four decisions and asked whether to accept all of them as
this owner choice. The owner's words, verbatim:

```text
Accept all
```

## Decisions

1. **No third-party validator. ArrokothI implements the enforced subset itself (Q1, Q3, DA01-CHK-05).**
   - **What is built.** The separate contract package contains an independently written interpreter
     for exactly design A-01 §3's eleven enforced keywords:
     - `type`, `properties`, `required`, and boolean `additionalProperties`;
     - `items` and `maxItems`;
     - `minLength`, `maxLength` and `enum`;
     - `minimum` and `maximum`.

     The gate's allowlist, annotation list and refusals are unchanged. No validator dependency is
     added to any package, and no third-party validator source is copied or adapted.
   - **What it means for K22a-5.** K22a-5 applies only if a third-party validator is selected
     (brief decision 2), so it does not apply. The implementation report states that no third-party
     code is incorporated. Design check A-01's license audit stays as the record of why cfworker was
     not chosen. It is not a clearance of cfworker.
   - **What it means for K22a-1.** "The selected validator and its pinned version" becomes the
     in-house interpreter and the commit that contains it. The keyword inventory, a disposition for
     every keyword, and the guard against new keywords are unchanged.
   - **Diagnostics (DA01-CHK-03).** The interpreter emits its own diagnostics. Each is a keyword plus
     a location, and the location is bounded and truncated deterministically. Raw instance values
     never appear in a diagnostic. A schema failure always stays `invalid_input`, with a permanent
     refusal. The required tests stand.
   - **Not chosen.**
     - Resolving the provenance of the two patterns, which has no bounded end.
     - A modified copy of cfworker without `format.ts`, which would be a modified dependency that
       ArrokothI maintains.
2. **Declarations enter as bytes through the Kernel's exported value boundary (DA01-CHK-01).**
   - **Input.** An operation declaration reaches the catalog as bytes.
   - **Parsing.** The contract package parses those bytes with the Kernel's exported
     `validateCanonicalBytes`, so it depends on the Kernel one way only. The Kernel imports nothing
     from it, and the Kernel package stays dependency-free.
   - **One snapshot.** The gate, the revision digest and the interpreter all read the frozen value
     that one call returns.
   - **Live objects.** No live object, and no `JSON.stringify` of one, stands in for the declaration.
   - **What design A-02 specifies.**
     - The codec and digest provider. If the digest needs canonical encoding and the Kernel does not
       export one, design A-02 says how the bytes are made canonical without duplicating or moving
       the Kernel's core.
     - The module graph, with a guard that is tested by injecting a forbidden import.
     - The tests DA01-CHK-01 names.
3. **The design fixes DA01-CHK-02 to DA01-CHK-04 are adopted as required.**
   - **DA01-CHK-02.** The stock path preserves every own property key, `__proto__` included, or it
     refuses the form before projection, consistently on all three paths. The fix lives in the
     stock adapter or its projection, together with the regression cases the finding lists. It does
     not touch `tests/conformance/k0` or `k0-candidate`.
   - **DA01-CHK-04.** The test plan is split by refusal boundary:
     - an invalid declaration;
     - invalid Outcome bytes;
     - an accepted intent whose operation or input is invalid;
     - an unusable port answer.

     It uses a complete case manifest, with a disposition for each stock form. It includes the
     malformed-value cases and successful controls the finding names.
4. **Q2, Q4, Q5 and Q6 follow design check A-01's recommendations.**
   - **Q2.** `pattern` is refused, on the stock path too.
   - **Q4.** MCP item 8 is closed narrowly:
     - A local validation refusal means no call is made, and a refusal is recorded.
     - JSON-RPC errors, Tool `isError` results and timeouts occur after an attempt. Each stays a
       distinct observation, keeps `evidence: "none"` and is not retried. The tests use a
       controlled fake client.
     - Evidence certainty, rich results, result Events and settlement races belong to K2.3.
   - **Q5.** Option (a):
     - The header's lossless claim is corrected.
     - The legacy validator's concrete counterexamples go into 017, with a trigger for repairing
       them.
     - Legacy validation is not changed broadly. The one exception is DA01-CHK-02's stock-path fix
       under decision 3.
   - **Q6.** The Kernel records a permanent validation refusal without a receipt in this internal
     phase.
     - Eligibility is checked again after foreign calls.
     - A refused Effect can never be revived.
     - L-48 is unchanged.

## Next

1. The implementer writes design A-02. It answers decisions 1–4 and replaces design A-01 §§1–5
   wherever they change.
2. GPT-6 does design check A-02. It is bounded to the changes from design A-01 and to these findings.
3. No code is written before design check A-02 approves.
