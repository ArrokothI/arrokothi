# 1. Starting a report

*Executions, Definitions and authority*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What can an application do with one piece of work?

**Where the report is.** Monday, 09:00. The report application asks ArrokothI for week 37's report. Nothing has run yet.

**Names it introduces.**

- **Kernel**: the part of ArrokothI that keeps each Execution's record and decides what has happened to it. The application talks only to the Kernel.
- **Execution**: one piece of work the application can address on its own, by an ID the Kernel never reuses. Week 37's report is one Execution.
- **Definition**: the program an Execution runs. Here it is *Weekly report* v3, a published blueprint version.
- **Authority**: what the work may do through the Kernel. Here: read the sales data, start a *Sales figures* Execution, ask the editor, publish to the internal site. The Kernel records it with the Execution when it creates it.
- *Input* and *result* stay plain words: what the application gives the work, and what the work hands back when it completes.

**How they work together.**

1. The application sends one create request. It names the Definition, the input, the authority the work needs and a deadline.
2. The Kernel checks that the application may give the work that authority. It creates the Execution in one decision and answers with its ID.
3. From then on the application uses the ID to send more input, read what the work has produced, or cancel it.
4. The application never needs to know who is doing the work, or where.

**What you can now predict.** Next Monday the application creates week 38's report with v4. It is a different Execution, with its own ID and its own record. Nothing that happens to one changes the other.

**Easy to confuse.** An Execution is the work, not the process doing it. If the machine running week 37 restarts, week 37 is still the same Execution (chapter 11).

**Writer's notes.** The request key gets one sentence and a pointer to chapter 9. The Runtime contract and codec wait for chapter 2. The words *scope* and *binding* do not appear: the request asks for authority, and the Execution holds it.

**Exact rules.** `rules/requests.md`, written with this chapter.

**Sources.** [Kernel](core/execution.md#kernel), [Execution](core/execution.md#execution), [Definition](core/execution.md#definition), [fixed at creation](core/execution.md#fixed-at-creation), [one atomic creation](core/requests-and-identity.md#one-atomic-creation), [two authority words](core/requests-and-identity.md#two-authority-words), [the overview](../articles/overview.md).
