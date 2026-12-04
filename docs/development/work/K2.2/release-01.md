# K2.2 — owner release 01 (K2.2a)

Recorded 2026-12-03 by the owner's Claude Code desktop session (`claude-opus-5-5`), which drafted
[brief 01](brief-01.md). The owner's words, verbatim, answering brief 01's six decisions:

```text
Accept all
```

- **Prerequisite met.** K2.1 is accepted, integrated (PR #77) and has its receipt (PR #78). Main is
  at `ac3f2ed7`.
- **Split (decision 1).** 007 now carries K2.2a and K2.2b under K2.2. Both inherit K2.2's original
  scope and acceptance, and K2.3 depends on K2.2b.
- **Released:** K2.2a, the operation contract, with criteria K22a-1 to K22a-5 of brief 01. The release
  takes effect when this record merges to main. The coding agent's base B is main after that merge.
- **Held:** K2.2b, until K2.2a is accepted and integrated. It needs its own release.
- **Lifecycle (decision 5).** Design note, one design check, build, independent review, then cleanup.
  There is no Prompt E. At the design check the owner picks the validator from those the design note
  compares (decision 2).
- **Roles (decision 6):**
  - **Implementer:** a fresh Claude Opus 5.5 session at high effort.
  - **Design check, independent review and cleanup:** GPT-6. The reviewer has not worked on the
    packet and does not read the planner's notes directory.
