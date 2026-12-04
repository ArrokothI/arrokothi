# K2.2a owner choice 03 — design check A-03's findings, an amendment, and the start of the build

Recorded 2026-12-04 by the owner's planning session (Claude Code desktop, `claude-opus-5-5`).

## Context

[Design check A-03](design-check-a-03.md) (Codex GPT-6, branch `codex/k2.2a-design-check-03` at
`5bfe1a4a`) returned **NOT APPROVED** for [design A-03](design-a-03.md) at `59f311f8`.

- **Blocking under [owner choice A-02](owner-choice-a-02.md) decision 8:**
  - DA03-CHK-01: `listTools()` with no cursor fetches every page and removes `nextCursor`.
  - DA03-CHK-02: A-03 refuses an output schema only on bound Tools, which contradicts decision 1's
    wording.
  - DA03-CHK-03: the work bound leaves out the per-string cost of `enum` candidates.
- **Manifest-level:** DA03-CHK-04 and DA03-CHK-05. The check states that these alone would warrant
  APPROVED WITH REQUIRED CHANGES.
- **Closed at the design-mechanism level:**
  - DA02-CHK-02, -03 and -05;
  - DA01-CHK-02.
- **The rest:** partly closed, with each remainder named in the findings above.

**DA03-CHK-02 traces to the planning session.** Owner choice A-02 decision 1 listed "a present output
schema" among the refusals "for the listing". The intended rule was A-02's own per-binding rule.
Refusing every declaration because an unbound Tool has an output schema would make the producer
unusable with any server that offers one structured-output Tool. Design A-03 implemented the intended
rule. The planning session wrote the wording.

The planning session recommended five decisions. The owner's words, verbatim:

```text
Accept all
```

## Decisions

1. **The MCP listing is one validated request (DA03-CHK-01).** It is the client's ordinary
   schema-validated request `request({ method: "tools/list" })`, with no cursor and no identity-schema
   override. That is one wire request for the server's first page. `listTools()` is not used.
   - **The client interface.** The producer's narrow interface or facade exposes
     `getNegotiatedProtocolVersion` and this one request only. It never exposes or uses Tool
     invocation.
   - **The cursor.** A returned own `nextCursor` is refused as `listing_paginated` before any binding
     is processed.
   - **Controls.** A real-client peer that returns two pages shows:
     - exactly one wire `tools/list` request;
     - `listing_paginated`;
     - zero schemas;
     - zero Tool calls.

     The `__proto__` control runs on the same path.
2. **Decision 1 of owner choice A-02 is amended (DA03-CHK-02).** An output schema is refused only on
   a bound Tool, as `output_schema_unsupported` at `@binding/<i>`. A Tool that no binding names is not
   checked. Design A-03 §1.6 step 3 and its unbound-Tool control stand. Every other part of decision 1
   is unchanged.
3. **The work bound counts `enum` candidates (DA03-CHK-03).**
   - **What changes in §2.** It defines its counted categories and the scope of U. It adds the
     per-string candidate work, for example T·E comparisons, where T is the number of string-instance
     visits, alongside U·(1+E) code-unit work. It states the overall bound with its traversal
     overhead and revises the numerical illustration.
   - **The test.** A second counted fixture pins the check's empty-string example: 64 `enum` entries
     with the empty string last, against 4,096 empty strings. That is 262,144 candidate comparisons,
     and every instance passes. G-work's presence-test pin stays.
   - **No additions.** No index, fuel limit or admission policy is added.
4. **DA03-CHK-04 and DA03-CHK-05 are required build changes.** The build makes each required change
   those two findings state, and the independent review verifies it. They are:
   - S15's stock capture refusal and a shorter stock control;
   - 4,095 extras beside `a` in R-DIAG;
   - the real observation of each MCP row the client rejects first;
   - the dialect in every expanded ID;
   - three concrete `$ref` fixtures;
   - a committed expectation set, with the guard exercised by a missing dialect run and a duplicate
     ID.
5. **No fourth design check; the build starts.** The three blocking fixes are fully specified by
   design check A-03, which also probed DA03-CHK-01 and DA03-CHK-02 against the real client. Under
   006, corrections inside a design need no new check unless the stop-and-redesign rule fires, and it
   has not fired.
   - **The addendum.** Before any code, the implementer commits
     `docs/development/work/K2.2/design-a-03-addendum-01.md`. It records decisions 1–3 as amendments to
     design A-03 §1.6 and §2, and decision 4's manifest changes.
   - **Approval.** The approved design is design A-03 as amended by that addendum.
   - **Review.** The independent review checks the addendum as part of the build.
   - **If the build finds more.** If the build finds that any of decisions 1–3 cannot be implemented as
     stated, it stops and returns to the owner rather than redesigning.

## Next

1. The implementer:
   - merges base B, `f06255ad`;
   - commits the addendum;
   - builds K2.2a to design A-03 as amended;
   - produces C and H, with the report and verification spec;
   - starts CI and marks the packet WAITING_FOR_REVIEW.
2. GPT-6 does the full independent review, bound to H.
