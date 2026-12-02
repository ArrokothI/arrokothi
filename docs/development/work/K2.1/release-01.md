# K2.1 — owner release 01

Recorded 2026-12-01 by the owner's Claude Code desktop session (`claude-opus-5-5`), which drafted
[brief 01](brief-01.md). The owner's words, verbatim, answering brief 01's six decisions:

```text
Accept all
```

- **Prerequisite.** K2.1 depends on K1.4-gate accepted and integrated. K1.4-gate was accepted by
  [review 01](../K1.4-gate/review-01.md) on its review branch. Its cleanup and integration are
  pending. **This release takes effect when the record merges to main after K1.4-gate's
  integration.** The coding agent's base B is main after that merge.
- **Released:** K2.1, criteria K21-1 to K21-8 of brief 01, with the owner's answers recorded there.
- **Lifecycle (decision 4).** The design note comes first, then one design check, then the build, one
  independent review and cleanup. There is no Prompt E. The stop conditions in brief 01 return the
  packet to the owner.
- **Roles (decision 6):**
  - **Implementer:** a fresh Claude Opus 5.5 session at high effort.
  - **Design check:** GPT-6, from the brief and design note only.
  - **Independent review:** GPT-6 as reviewer of record, with a fresh Claude code witness that gives
    no verdict. Neither session has worked on the packet, and neither reads the planner's notes
    directory.
  - **Cleanup:** GPT-6, using Prompt C.
- **Not released:** K2.2 and later packets.
