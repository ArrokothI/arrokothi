# 2. Who writes the report

*Runtime, Driver, Activation and Outcome*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** Who does the work, and how does the Kernel stay in charge of what counts?

**Where the report is.** Week 37 has just been created. Something has to write the draft.

**Names it introduces.**

- **Runtime**: the code that does the work, such as an agent framework, a workflow engine or a script. It keeps its own way of working. Here it is the report agent.
- **Driver**: a small adapter that knows one kind of Runtime and translates between it and the Kernel.
- **Activation**: the Kernel's question to the Runtime: continue this Execution from exactly this saved progress, with exactly these new inputs.
- **Outcome**: the Runtime's proposed answer: new progress, anything it produced, and the next step.
- **Progress**: the small saved state the Runtime needs to continue later. The Kernel stores it without reading it, and numbers each accepted version: revision 1, revision 2, and so on.
- **Acceptance**: the Kernel's decision that makes an Outcome true, all of it or none of it.
- **Runtime contract**: the versioned rules a Driver follows when it translates. An Execution fixes the contract's revision at creation, with the version of the format its progress is stored in.

**How they work together.**

1. Week 37 is ready to run. The Kernel writes down Activation A1 before sending it: no progress yet, and the initial input.
2. The Driver translates A1 into a call the agent understands. The agent writes draft 1.
3. The Driver turns the agent's answer into an Outcome: draft 1 as progress, and the next step.
4. The Kernel checks the Outcome and accepts it in one decision. The progress becomes revision 1.
5. Every Outcome ends with one of four next steps: continue, wait, complete or fail. A1's is "wait for the editor" (chapter 3).

**What you can now predict.** On Tuesday the team upgrades the Driver, and the new Driver saves the agent's conversation in a different shape. Week 37 fixed its contract revision at creation, so only a Driver that follows that revision may continue it. Tuesday's blueprint edit is a different change: it makes a new Definition, which week 37 also fixed.

**Easy to confuse.** An Outcome is only a proposal. If the Kernel rejects it, nothing in it happened: not the progress, not the draft, not the next step.

**Exact rules.** `rules/exchange.md`, written with this chapter.

**Sources.** [Runtime](core/execution.md#runtime), [Driver](core/execution.md#driver), [Runtime contract](core/execution.md#runtime-contract), [Activation](core/exchange.md#activation), [Outcome](core/exchange.md#outcome), [the four next steps](core/exchange.md#the-four-next-steps), [Outcome acceptance](core/exchange.md#outcome-acceptance), [revision](core/requests-and-identity.md#revision), [the Kernel article](../articles/kernel.md), [the Runtime article](../articles/runtime.md).
