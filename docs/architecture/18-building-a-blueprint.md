# 18. Building a blueprint

*Drafts, published versions and factory functions*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How does a team build, test and publish a blueprint?

**Where the report is.** Tuesday, 11:00. The team wants returns included in the chart.

**Names it introduces.**

- **Blueprint**: the versioned description of one agent or workflow: instructions, model, fields, tools, knowledge, Skills and safety presets.
- **Draft** and **published version**: the copy the team edits and tests, and a frozen copy that never changes. A published version is one self-contained file. It names the exact version of every operation its tools use. It is what an Execution fixes as its Definition, and what a run location (chapter 19) receives.
- **Factory function**: a public call behind every screen. Clicking "Add a tool" calls `blueprint.add_tool`.
- **Stored defaults**: the values a function fills in when the person does not choose, such as "outside actions need approval".
- **Fixed argument**: a tool argument the builder sets, such as an email's recipient. The agent fills in only the rest, and the Kernel refuses an action that changes a fixed one.
- **Aggregate**: a recipe made only of public functions. The assistant's proposals are aggregates the person accepts or edits.
- **Gallery**: a shared collection of published blueprints that people browse and copy. A copied blueprint brings no keys, approvals or permissions, and the safe defaults apply to it again.

**How they work together.**

1. The team edits the draft.
2. It runs the draft in a preview. Outside actions are simulated and labelled as simulated.
3. Saved test scenarios, each a conversation and the result it should reach, run against the draft and must pass.
4. Publishing freezes the draft as v4. Week 37 keeps v3 (the opening).

**What you can now predict.** Another team copies *Weekly report* v4 from the gallery. They get its instructions and tools, but none of the reporting team's keys or approvals, and publishing still needs approval until they decide otherwise. Or the assistant proposes a change. It shows up as a list of ordinary function calls the team can read, not a change they must take on trust.

**Easy to confuse.** The factory adds no execution guarantees of its own. Every guarantee it offers comes from Parts I to III.

**Writer's notes.** A gallery blueprint is content, not permission: chapter 14's rule for packages applies to it. The factory's purpose and audience move to an article. Version 1 scope moves to the [roadmap](../plan/roadmap.md).

**Exact rules.** The [factory function catalog](factory/catalog.md).

**Sources.** [The factory page](factory/README.md), [the function catalog](factory/catalog.md), its stories S8 and S9, [where agents run](../plan/roadmap.md#where-agents-run).
