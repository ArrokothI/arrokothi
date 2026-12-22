# Research

Each study here answers one question that a design decision depended on. The files are dated and are not revised after the decision; a later study supersedes an earlier one instead.

| Study | Question | Answer | What it changed |
| --- | --- | --- | --- |
| [Function survey](2026-12-function-survey.md) and its [data](2026-12-function-survey.csv) | Which functions do existing agent and workflow systems offer? | A broad list of functions across many systems. Its per-system cells, defaults and deep links are unreliable; read it with the check below. | Seeded the [factory catalog](../architecture/factory/catalog.md). |
| [Survey check](2026-12-function-survey-check.md) | Does the function survey hold up when its rows and links are opened? | No: none of 25 sampled rows was fully correct, and 121 cited links returned "not found". | The catalog cites only sources opened and pinned by the citations study. |
| [Catalog citations](2026-12-catalog-citations.md) | For each catalog function, which systems really have it, at a pinned revision? | One verdict per system and function, each backed by a pinned link. | Decided which catalog functions pass the two-systems rule. |
| [Claim review](2026-12-claim-review.md) | For each claim in the architecture, should ArrokothI import it, build it, keep it as a goal or withdraw it? | 60 claims: 28 built by ArrokothI, 11 imported, 9 kept as goals, 9 withdrawn, 3 hard to import. | Produced the [roadmap](../plan/roadmap.md) and the list of [withdrawn claims](../plan/withdrawn.md). |
| [Blueprint comparison](2026-12-blueprint-comparison.md) | How do seven other systems package an agent, and can one package use another? | Versioned packages are common. Waiting for a person inside an inner agent is limited in the four systems checked for it. | The design in [chapter 18](../architecture/18-building-a-blueprint.md) and what is [decided and open](../plan/roadmap.md#blueprints-decided-for-now-and-still-open) in the roadmap. |
| [Durability spike](2026-12-durability-spike.md) | Does a paused agent survive a crash, and should the execution layer use DBOS or plain transactions? | Pydantic AI resumes correctly. An ordinary DBOS step sent the email twice; plain transactions with our own record never did. | The owner chose plain transactions and Pydantic AI for [version 1](../plan/roadmap.md#what-version-1-imports). |

Results from the roadmap's future experiments will be added here as they finish.
