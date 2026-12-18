# 19. Using and improving it

*Deploying, inspecting, approving and improving*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What happens when people use a published blueprint, and how does it get better?

**Where the report is.** Monday of week 38. The application asks for week 38's report.

**Names it introduces.**

- **Deployment**, in the factory's sense: exposing a published version to callers, as an API endpoint or an embedded chat.
- **Operator inbox**: the builder's daily view of recent Executions, actions waiting for approval, and results that are unknown.
- **Improvement**: the assistant proposing edits to the draft, applied only if the saved scenarios still pass.

**How they work together.**

1. The application starts week 38 with v4. Week 37 has already completed on v3.
2. The editor's approvals arrive through the operator inbox, which shows each waiting action's exact content.
3. A publication whose result is unknown shows up in the inbox, and a person records what they found out.
4. The editor's corrections over several weeks lead the assistant to propose a change, which becomes v5 once the scenarios pass.

**What you can now predict.** The two Mondays from the opening: v5 is published on a Tuesday, the report already running keeps its version, and the next Monday's report uses v5.

**Exact rules.** The [factory function catalog](factory/catalog.md).

**Sources.** [The factory page](factory/README.md), [the function catalog](factory/catalog.md).
