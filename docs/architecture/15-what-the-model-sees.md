# 15. What the model sees and remembers

*Context and memory*

Tuesday, 15:00. A3 has brought the final figures, and the agent has written draft 3. It is about to make one more model call, the one in which the model will choose to publish. The agent does not count on the model provider to remember earlier calls. So what the model knows about week 37 is what this call shows it. This chapter answers two questions. What does the agent put into the call? And what does the agent keep for later?

As in [chapter 14](14-inside-a-runtime.md), these are patterns a [Runtime](02-who-writes-the-report.md) may use. The [Kernel](01-starting-a-report.md) requires none of them. It never sees the call, and never reads what the agent remembers.

## One call, step by step

The **context** is everything a Runtime shows a model for one call: information, and the tools the model may call. Here is how the agent builds it for this call.

1. **What may be read.** The agent starts from its **view**: the information this work may read now, for the people and services it acts for. Week 37's view includes the sales figures and the editor's messages. It does not include the finance team's payroll file, even though a search might find it. Finding something and being allowed to read it are separate.
2. **What is worth showing.** The view holds more than one call needs. The agent picks the brief, the final figures, the editor's correction and a note it left itself. It leaves out the data behind draft 1.
3. **Shortened, but not changed.** The agent may shorten, reorder or leave out. It must not make a thing look like something else. If it shortens the correction, the context says so. If a file cannot be read, the context says that the file is unavailable. It does not stay silent, because the model would take silence to mean that there is no such file.
4. **Which tools.** The context offers the publish tool under the name "Publish this week's report", because a model handles plain names well. The tool asks for one thing, the draft. It does not ask for the site, because the blueprint fixed that ([chapter 4](04-publishing-the-report.md)).
5. **Sending it.** The agent sends the context to the model provider. This is **disclosure**: what has actually been sent to someone. A view can be narrowed tomorrow, and the next read follows the change. A disclosure cannot be taken back. So anything the provider must not learn has to be kept out before this step. That includes file titles, and counts such as "3 of 12 results".
6. **Reading the answer.** The model answers with "Publish this week's report" and draft 3. The [Driver](02-who-writes-the-report.md) reads that name as `publish_report` version 2, the version *Weekly report* v3 names. From here the story is chapter 4's.

## Three kinds of things worth remembering

A context is made for one call and can then be thrown away. That the model saw the final figures once does not mean the agent still has them later. What the agent needs later, something must keep. How far to trust a kept thing depends on who stands behind it.

An **asserted fact** is something an application decided is true and answers for. Week 37's final figures are asserted facts. The *Sales figures* [child](07-asking-others.md) returned them as its result, and the finance team stands behind them.

An **inferred claim** is something a program concluded from other material. "The editor prefers figures in thousands" is one. The agent concluded it from the editor's comments on earlier reports. It may be wrong, or out of date. So it is kept with its source: which comments, and when.

A **working note** is something the agent wrote down for itself, such as "check the west region's total again before publishing". Nobody else relies on it, and nobody answers for it.

| | Who stands behind it | Where week 37's deployment keeps it | If it is lost |
| --- | --- | --- | --- |
| Asserted fact | The application, or the team that owns it | The application's own database | The application has lost data |
| Inferred claim | Nobody, until someone checks it. Its source shows where it came from | A memory store the team set up for its agents | It can be concluded again if the source is still there |
| Working note | Nobody | The agent's saved conversation, in week 37's [progress](02-who-writes-the-report.md) | The agent works a little less well |

The agent reads the memory store directly. The store belongs to the deployment, and it checks what week 37 may read. The Kernel reads none of the three kinds. It keeps the note only because the note is inside the progress it keeps.

### A claim becomes a fact only when someone decides so

An inferred claim can look just like an asserted fact. Both can be tidy JSON with a source attached. Being read often, or sounding sure, does not turn a claim into a fact. An application that is allowed to set the fact has to check the claim, record where it came from, and answer for it from then on.

Even an asserted fact is not permission. Suppose the memory store holds "the editor always approves the weekly report". That can lead the agent to propose the publication. It cannot stand in for the editor's yes ([chapter 5](05-the-editor-approves.md)).

### What must survive until A4

The agent's conversation grows with every Activation, and at some point it has to be shortened. One thing must not be cut. A3 ends while the agent's publish call is still open, and A4 brings the result of that call. A saved conversation that has lost the open call has no place to put the result.

The same care applies to a note. A note the agent only holds in memory is lost if the machine restarts. A note in accepted progress survives. An agent that cannot continue without a note must save it there. For any other note, losing it is a small loss, accepted in advance.

## What you can now predict

**The publish tool gets a new version.** Change one fact: while the model is choosing, the team brings a new version of the publish tool into use. No report goes out at this point. Only the tool is new. The old tool adds the draft to the site as a new page. The new one replaces the newest page on the site, which is still last week's report. Then the model answers "Publish this week's report".

Week 37 uses the old tool. That is the tool the model was shown, so a new page is what it asked for. *Weekly report* v3 names the exact version of `publish_report` it uses, and bringing out a new tool does not change that. So the model's choice, the editor's yes and the action itself are all about the same tool. Only a later version of the blueprint can use the new one. If the old tool is no longer allowed by Wednesday, [admission](04-publishing-the-report.md) refuses the action. It never uses the new tool instead.

**Two claims disagree.** Change a different fact: the memory store holds two claims about the editor. One says that they prefer figures in thousands, from comments in week 30. The other says that they prefer exact figures, from comments in week 35. Week 37 may read both, and each still has its source. So the agent can show the model both, with their dates. If the team then corrects the older claim, this deployment's store adds the correction and keeps the old claim, marked as replaced. So the team can still see what the store said before, and why. Whether an earlier report used that claim is a different question. Only a record of what that report's calls contained could answer it.

## Easy to confuse

- **Context and memory.** The context is what one call shows the model. Memory is what something keeps for later calls. The final figures were in this call's context. They reach A4's calls only if the agent saved them, or reads them again.
- **Shown and allowed.** The context offers the publish tool, so the model can choose it. That is [exposure](05-the-editor-approves.md), and admission still decides. In the same way, a file found by a search is not thereby a file week 37 may read.

You can now say what one model call contains, what the agent keeps after it, and how far each kept thing can be trusted.

**Exact rules:** [what a Runtime does inside](rules/runtime-patterns.md).
