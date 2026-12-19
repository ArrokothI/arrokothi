# 15. What the model sees and remembers

*Context and memory*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What does a model get to see on each call, and what does the work keep between Activations?

**Where the report is.** A3, at the moment the model chooses to publish.

**Names it introduces.**

- **Context**: what a Runtime shows a model for one call: information, plus the tools it may call.
- **Projection**: the list of operations shown to the model, under names a model handles well.
- **View**: what one part of the work is allowed to see.
- **Structured state**: facts the work asserts and answers for, such as the final figures.
- **Derived semantic memory**: claims inferred from past work, such as "the editor prefers figures in thousands", kept with their source and open to correction.
- **Working notes**: the Runtime's own scratch notes.

**How they work together.**

1. The agent builds A3's context: the brief, the final figures, the editor's correction, and a note it left itself.
2. The projection shows `publish_report` revision 2 as "Publish this week's report".
3. While week 37 runs, the team publishes `publish_report` revision 3.
4. The model answers with "Publish this week's report". *Weekly report* v3 pins revision 2, so for all of week 37 the name means revision 2. Only a later blueprint version can move it to revision 3.

**What you can now predict.** Two inferred claims about the editor's preferences contradict each other. Each keeps its source, so the agent can tell where each came from, and correcting one keeps the earlier claim explainable.

**Easy to confuse.** Showing the model a tool is exposure, not permission (chapter 5).

**Writer's notes.** No invocation bindings or snapshots: the published blueprint version pins its operations' versions ([W14](../plan/withdrawn.md#w14)).

**Exact rules.** `rules/context-and-memory.md`, written with this chapter. Like chapter 14, these patterns are optional.

**Sources.** [The whole context and memory page](core/context-and-memory.md), [what a Runtime may see and package](core/runtime-patterns.md#what-a-runtime-is-allowed-to-see-and-to-package), [artifact reference](core/hosts-and-resources.md#artifact-reference).
