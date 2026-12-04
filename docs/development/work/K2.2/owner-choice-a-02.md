# K2.2a owner choice 02 — design check A-02's findings, QA-1 to QA-4, and the bound on check A-03

Recorded 2026-12-04 by the owner's planning session (Claude Code desktop, `claude-opus-5-5`).

## Context

[Design check A-02](design-check-a-02.md) (Codex GPT-6, branch `codex/k2.2a-design-check-02` at
`a1f762db`) returned **NOT APPROVED** for [design A-02](design-a-02.md) at `8dd9d229`. It raised six
findings, DA02-CHK-01 to DA02-CHK-06, and gave a recommendation on each of A-02's questions QA-1 to
QA-4.

Its closure lines were:
- DA01-CHK-05 is closed by [owner choice A-01](owner-choice-a-01.md) decision 1.
- DA01-CHK-03 is closed at the mechanism level.
- DA01-CHK-01 and DA01-CHK-02 are partly closed.
- DA01-CHK-04 is not closed.

The planning session proposed a fix for each finding. Each fix takes the smaller option: it removes
a mechanism or narrows a claim rather than adding one. The session also proposed a bound on the next
check, and asked whether to accept all of them as this owner choice. The owner's words, verbatim:

```text
Accept all
```

## Decisions

1. **MCP: enforce the modern baseline and keep the validated listing (DA02-CHK-01, QA-3).**
   - **The baseline.** The K2.2a MCP producer accepts only a client connection whose negotiated
     protocol is the pinned modern baseline `2026-07-28`. Any other negotiated version is refused
     before any declaration is produced.
   - **The listing.** On that version the producer lists Tools through the client's ordinary,
     schema-validated one-page listing. That is `listTools()` or the equivalent validated
     `tools/list` request. The identity-schema raw request of A-02 §1.6 is dropped. No
     legacy-protocol path is added.
   - **What the design specifies.** A total refusal result for the listing, covering:
     - a request rejection;
     - an invalid envelope or Tool entry;
     - a duplicate Tool name;
     - a missing input schema;
     - a present output schema, refused as `output_schema_unsupported`;
     - a present `nextCursor`, refused explicitly.
     A refused listing returns zero declarations and makes zero `tools/call` calls.
   - **The `__proto__` regression.** The probe is kept on the supported baseline. It shows the
     original input schema, including an own `__proto__` property, reaching `declare` unchanged.
   - **The legacy finding.** A-02's finding that the legacy-protocol `listTools()` drops `__proto__`
     stays in §6's legacy counterexamples. It is stated as a property of the `2025-11-25` era, not of
     the client package as a whole.
2. **Import policy is direct-edge (DA02-CHK-02, QA-2).**
   - **Producers.** The stock entry and `integration-mcp` import `toCanonicalBytes` from the SDK
     root, as QA-2 recommended.
   - **The MCP rule.** MCP is forbidden to import the Kernel directly. Its indirect reach through the
     SDK is accepted and documented.
   - **The table.** It separates direct edges from the transitive closures they permit.
   - **The Kernel quarantine.** The Kernel's own transitive quarantine is unchanged.
   - **The two contract entries.** The contract root and the stock entry get origin-sensitive rules,
     so the root cannot reach the SDK by importing `stock.ts`.
   - **Existing importers.** The SDK's existing named Kernel importers are preserved when `catalog.ts`
     and `stock.ts` are added.
   - **Controls.** The check's controls are adopted:
     - SDK → host → Kernel allowed;
     - a direct MCP → Kernel edge refused;
     - root → stock → SDK refused.
3. **The stock projection stands alone; the legacy comparison is dropped (DA02-CHK-03).**
   - **Dropped.** A-02 §5's comparison with core `toJsonSchema` is removed. The stock producer no
     longer claims to reproduce the legacy mapping.
   - **What the design writes out.** For each stock kind and field wrapper:
     - the presence tests;
     - which values are carried verbatim to the gate;
     - the structural refusals where projection is impossible;
     - the handling of absent and malformed `fields`, `choices`, `items`, descriptions and extra
       wrapper members.
   - **No coercion.** No value is coerced or dropped by truthiness.
   - **Expected outputs.** These are fixed bytes in the case manifest, not the output of another
     projector.
   - **New cases.** The reversed `required` order and the falsy-value cases join the producer cases.
   - **Unchanged.** The legacy projector and the pinned K0 suites are not changed.
4. **The case manifest becomes runnable (DA02-CHK-04).** Design A-03 gives a finite manifest, or
   explicit generation rules.
   - **Each row.** It has a stable ID, concrete schema and instance inputs, the expected verdict and
     issue, the producer disposition, the boundary, and the state before and after.
   - **Declaration outcomes.** A new declaration that is refused, an existing entry kept after a
     refused re-declaration, and a successful declaration each have their own expected observation.
   - **Impossible observations.** Each is replaced by a named exception and a control that can
     actually be reached. Examples are contradictory lengths, annotations, and bounds of `1e300`.
   - **Truncation.** The non-BMP truncation case uses a pointer longer than 256 scalar values, for
     example 300 emoji. Its exact and abbreviated outputs are pinned, including an escaped-name case.
   - **Missing dimensions are added:**
     - required/open and optional/closed special-key objects;
     - `enum` with `maxLength`;
     - form and location placements;
     - stock structural refusals;
     - the listing refusals of decision 1.
   - **The guard.** It checks unique IDs and the set of rows that actually ran, not array lengths.
5. **A refusal of the bytes names the whole document (DA02-CHK-05, QA-4).**
   - **One issue.** One issue per refusal, the first failure in a fixed order (QA-4).
   - **Byte refusals.** Every refusal from the Kernel's value boundary carries the empty (root)
     pointer, marked `exact`, which names the refused document, not a leaf inside it. Malformed
     identity arguments get an equally explicit fixed location.
   - **Never.** The parser's dotted path is never turned into a JSON Pointer, and `<omitted>` is never
     passed as one.
   - **Precise pointers.** These stay for gate and interpreter failures, whose own traversal builds
     the pointer.
   - **Pinned cases.** The two ambiguous-path examples, an omitted path and an invalid-UTF-8 case.
6. **The honest work bound; no new limit (DA02-CHK-06).**
   - **The bound.** §2 states the product bound of the algorithm as specified, including repeated
     scans of schema members and `required`, and string comparison. The linear claim is withdrawn.
   - **The test.** One fixture counts work deterministically, with a wide schema and many empty
     objects, and pins that bound. Wall-clock time is not the oracle.
   - **No additions.** No index, fuel limit or admission policy is added.
7. **QA-1 is accepted.** The schema document comes as bytes, and `operation` and `revision` as
   identity-text arguments. Both identities are validated before use.
8. **The bound on design check A-03.** The quota for this packet is limited, and each round so far has
   found defects in what the previous round added. Design check A-03:
   - **Scope.** It checks only whether design A-03 closes DA02-CHK-01 to DA02-CHK-06 and the open
     earlier findings, which are DA01-CHK-01, -02 and -04, together with defects in mechanisms that
     A-03 newly adds. It does not reopen anything checks A-01 or A-02 passed.
   - **Verdict.** If the only remaining items concern the completeness or detail of the case manifest,
     the verdict is APPROVED WITH REQUIRED CHANGES. The build makes those changes, and the
     independent review verifies them.
   - **NOT APPROVED.** Reserved for a mechanism that cannot work, a broken owner decision, or a
     criterion with no deterministic route to closure.

## Next

1. The implementer writes design A-03, answering decisions 1–7. It replaces A-02's sections wherever
   they change and marks the rest "unchanged from A-02".
2. GPT-6 does design check A-03 under decision 8.
3. No code is written before design check A-03 approves.
