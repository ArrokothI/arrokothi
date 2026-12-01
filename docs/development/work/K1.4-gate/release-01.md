# K1.4-gate — owner release 01

Recorded 2026-12-01 by the owner's Claude Code desktop session (`claude-opus-5-5`), which drafted
[brief 01](brief-01.md). The owner's words, verbatim, answering brief 01's five decisions:

```text
Accept all (Recommended)
```

- **Prerequisites met.**
  - K1.4-candidate is accepted and integrated at `e0064da4` (PR #71, [receipt](../K1.4-candidate/integration-01.md)).
  - The benchmark owner's E1 release that pins it is accepted (benchmark review 09, H
    `9f8a81a67cdbea48307ae02fcf839abaad3c927d`) and integrated at benchmark main
    `7f6df7b` (PRs #2 and #3).
- **Released:** K1.4-gate, criteria KG-1 to KG-5 of brief 01, with the owner's answers recorded there.
  The release takes effect when the owner merges this record to main. The coding agent's base B is
  main after that merge.
- **Lifecycle (decision 3).** Brief, then build, then one independent review, then cleanup. There is
  no design note or design check, because the packet changes no Kernel semantics. A stop condition
  in brief 01 returns the packet to the owner.
- **Roles (decision 4):**
  - **Implementer:** a GPT-6 session.
  - **Reviewer:** a fresh Claude Opus 5.5 session at high effort, one bounded pass over KG-1 to KG-5.
    The session has not worked on the packet and does not read the planner's notes directory.
  - **Cleanup:** GPT-6, using Prompt C.
- **Not released:** K2.1 and later packets. O-3 is answered: K1.4-gate does not trigger the
  `evidence.md` rewrite (decision 2), which stays scheduled in `mental-model/rewrite-index.md`.
