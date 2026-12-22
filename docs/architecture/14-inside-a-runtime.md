# 14. Inside a Runtime

*Agents, workflows and local work*

Tuesday, 10:00. A2 has brought the report agent the editor's correction, and the agent starts on draft 2. So far the [Runtime](02-who-writes-the-report.md) has been a closed box: an [Activation](02-who-writes-the-report.md) goes in, and an [Outcome](02-who-writes-the-report.md) comes out. This chapter opens the box. It answers how a Runtime can be built, and how much of it the [Kernel](01-starting-a-report.md) sees.

Everything in this chapter is a pattern a Runtime may use. The Kernel requires none of it.

## Who decides what happens next?

An **agent** is a Runtime in which a model decides, while the work is going on, what to do next and when the work is done. *Weekly report* v3 is an agent. In A2, its model reads the correction and decides for itself how to repair the draft.

A **workflow** is a Runtime that follows steps written before the work starts. A model can still do much of the work. It can write the text in a step, choose one of the prepared paths, or send a draft back to be done again. The code decides which paths exist and what ends the work.

An agent suits work whose steps nobody can list in advance. The price is that two runs over the same input may take different paths. When the steps are known, a workflow is easier to predict and to test. A Runtime can also mix the two: one step of a workflow can be a small agent, and an agent can call a small workflow.

## What happens inside A2

1. **The agent splits the work.** The correction changes the north region's total, so every regional comparison in the report has to be written again. The model decides to rewrite all three regions' summaries at the same time. Each is a **local branch**: a line of work that goes on beside others inside one Runtime, with its own steps and its own result.
2. **One branch gets help.** The west region has far more data than the others. Its branch hands the reading to a helper agent, a second model loop that the framework starts. The helper is a **local worker**: work a Runtime hands off and still answers for itself. A local worker can be a helper agent, a background task or a separate process, on the same machine or another. The name says who answers for the work, not where it happens.
3. **A Skill supplies instructions.** Each branch follows the same guide for writing summaries. The guide comes from a **Skill**: a package of instructions, reference files and scripts, made in one place to be used in another. The team did not write this one. They imported it when they built *Weekly report* v3.
4. **The agent joins the results.** It goes on only when all three branches have finished. A branch that has started work and returned looks, from outside, just like one that finished it. So the agent checks for each branch's result, not for its return. Then it writes draft 2.
5. **One Outcome leaves the box.** It holds draft 2, the request for a *Sales figures* [child](07-asking-others.md), and the [wait](03-waiting-for-the-editor.md) for the child's result.

The Kernel's record of all this is A2 and its accepted Outcome. It holds nothing about three branches, a helper agent or a Skill.

### What the Kernel does not see, it does not protect

The Kernel keeps two Outcomes from both answering A2 ([chapter 10](10-two-workers-one-question.md)). It does nothing of the kind for two branches. If two branches wrote to the same file, one could overwrite the other, and the Kernel would never know. So the Runtime has to keep them apart. In week 37, each branch gets its own copy of the input and its own place for its result, and only the join puts them together.

The same holds after a crash. Suppose the machine restarts when two of the three summaries are finished. The Kernel knows only that A2 has no answer. If A2 is [re-executed](11-a-machine-restarts.md), it starts from revision 1, and all three summaries are written again.

### A Skill asks, and never grants

The imported Skill comes with a list of the [operations](04-publishing-the-report.md) it would like to use, and `publish_report` is on it. The list reads like a setting, but it records only what the Skill's author wanted. It gives week 37 nothing. What week 37 may do is still decided by its blueprint version, its [authority](01-starting-a-report.md) and current [policy](05-the-editor-approves.md).

A Skill also goes wherever it is copied. So nobody should pack a key, a login or private notes into one.

## What you can now predict

**The team writes a workflow instead.** Change one fact: *Weekly report* v3 is a workflow. Its code fixes every step in advance: write a draft, ask for the review, apply the correction, get the final figures, propose the publication, complete. A model still writes every text. The Kernel sends this Runtime Activations, checks its Outcomes and [admits](04-publishing-the-report.md) its actions by the same rules. Its record names the program, *Weekly report* v3, and says nowhere whether that program is an agent or a workflow.

**The helper wants to publish.** Change a different fact: the helper agent decides that the report is finished and should go out. A local worker has no authority of its own. Like the rest of the report agent, the helper holds no key, and its model is offered only the tools *Weekly report* v3 declares. So its wish can leave the box only as an [Effect](04-publishing-the-report.md) in week 37's Outcome. Admission then checks it like any other: the same authority, and the same need for the editor's yes.

## Easy to confuse

- **A local worker and a child.** The helper agent and the *Sales figures* [Execution](01-starting-a-report.md) both do part of week 37's work. The Kernel created the child. It keeps the child's own record, and it does not let week 37 complete until the child is accounted for. It does not know the helper exists. Work becomes a child only when an Effect asks for one. That is worth it when the work needs a life of its own: its own authority, its own record, or an ending separate from A2's.
- **A long `RUNNING` and a stuck agent.** A model may take ninety seconds to answer. Week 37 stays `RUNNING` all that time, because A2 has no accepted answer yet. A long `RUNNING` proves neither that the agent is stuck nor that it is well.

You can now say what goes on inside A2, which part of it the Kernel records, and who answers for the rest.

**Exact rules:** [what a Runtime does inside](rules/runtime-patterns.md).
