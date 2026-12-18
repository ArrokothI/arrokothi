# 14. Inside a Runtime

*Agents, workflows and local work*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How is a Runtime built, and how much of it does the Kernel see?

**Where the report is.** Open the report agent during A2. So far it has been a box that answers Activations.

**Names it introduces.**

- **Agent**: a Runtime in which a model decides what to do next.
- **Workflow**: a Runtime whose steps and their order are fixed before it runs.
- **Stage**: a defined unit of work, with its own input, output and next step.
- **Local branch**: work a Runtime runs in parallel within one Activation.
- **Local worker**: anything a Runtime hands work to without telling the Kernel. The Runtime stays answerable for it.
- **Skill** and **package**: instructions, references and scripts packed in one place to be loaded in another. A package's list of what it wants to use is a request, never a grant.

**How they work together.**

1. In A2 the agent summarizes three regions in parallel, as three local branches.
2. One branch hands its summary to a summarization service. That service is a local worker.
3. The drafting instructions come from a Skill the team imported.
4. None of this appears in the Kernel's record. The Kernel sees only A2 and its Outcome.

**What you can now predict.** The team writes the same Runtime as a workflow instead: fetch, summarize, draft, review. The Kernel's record of week 37 looks the same.

**Easy to confuse.** A local worker is not a child. The *Sales figures* Execution is a child (chapter 7): the Kernel created it, records it and holds week 37 answerable for it. The summarization service is a local worker: only the agent knows it exists, and the Kernel promises nothing about it.

**Exact rules.** `rules/runtime-patterns.md`, written with this chapter. These are rules a Runtime follows if it uses these patterns. The Kernel requires none of the patterns.

**Sources.** [The whole Runtime patterns page](core/runtime-patterns.md), the local worker paragraph in [what is not an Execution](core/execution.md#what-is-not-an-execution), [the Runtime article](../articles/runtime.md).
