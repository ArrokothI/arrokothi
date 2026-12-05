# K2.2 — owner release 02 (K2.2b)

Recorded 2026-12-05 by the owner's Claude Code desktop session (`claude-opus-5-5`), the planning
session for K2.2.

- **Prerequisite met.** K2.2a is independently accepted (review A-02 of H2
  `5c038a6e1239e97cd493995ef160361f5e3ee9cd`), integrated (PR #80, `7ccf588b`) and has its receipt
  ([integration 01](integration-01.md), PR #81). Main is at `eaf085c5`.

The planning session proposed five decisions. The owner's words, verbatim:

```text
Accept all
```

## Decisions

1. **Released:** K2.2b, authority and admission, with criteria K22b-1 to K22b-6 of
   [brief 01](brief-01.md) as written there. The release takes effect when this record merges to main.
   The coding agent's base B is main after that merge. Brief 01's decisions 3 to 6 stand for K2.2b:
   - `OPEN(unassigned)`, the dispatcher concept, is answered in K2.2b's design and decided by the owner
     at its design check;
   - the public entry and SDK keep refusing Effects until K2.3;
   - Prompt E is governed by decision 4 below;
   - roles are as in decision 2 below.

   Brief 01's bounds, non-goals, stop conditions and counterexamples to keep passing apply.
2. **Roles.**
   - **Implementer:** a fresh Claude Opus 5.5 session at high effort.
   - **Design check, independent review and cleanup:** GPT-6. The reviewer has not worked on the packet
     and does not read the planner's notes directory.
3. **The design check is bounded from check 01.** This carries
   [owner choice A-02](owner-choice-a-02.md) decision 8 forward from K2.2a:
   - **NOT APPROVED** is reserved for a mechanism that cannot work, a broken owner decision, or a
     criterion with no deterministic route to closure.
   - **APPROVED WITH REQUIRED CHANGES** is the verdict when the remaining items concern only the
     completeness or detail of the case set. The build makes those changes and the independent review
     verifies them.
   - **At most two design checks.** A later check covers only the open findings and the mechanisms the
     revised design newly adds; it does not reopen what an earlier check passed. If the second check
     is not APPROVED, the owner decides how to proceed, rather than a third check following
     automatically.
4. **No Prompt E by default.** The design check states whether the race coverage of K22b-4 and K22b-5
   is too thin. The owner then decides whether a Prompt E adversary runs before the build.
5. **Correction reviews are bounded deltas.** The first independent review covers the whole
   cumulative packet. A review after a correction round checks the closure of the open findings, the
   changes since the reviewed candidate, the administrative content of C..H and the CI run at the new
   C, as [owner choice A-04](owner-choice-a-04.md) decision 4 did. What an earlier review passed stays
   passed unless a concrete defect is found.

## Lifecycle

Design note, design check (decision 3), an optional Prompt E (decision 4), build, independent review,
cleanup, owner merge and receipt.
