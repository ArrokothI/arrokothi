# Introduction to ArrokothI

This book explains how ArrokothI works by following one piece of work from request to result. Read it in order: each chapter picks up the story where the previous one left it. The [articles](../articles/overview.md) explain why ArrokothI exists and how it compares with other tools. You can read them before this book, or not at all.

## The whole idea in one example

A team wants a sales report every week. They build the reporting program once, in ArrokothI's factory. Every Monday their report application asks ArrokothI to prepare that week's report.

On Tuesday of week 37, the team improves the program. Week 37's report is still in progress. Which version should finish it?

The factory keeps every version of the program the team has published. Each one is a **blueprint version**, and it never changes once published. ArrokothI's execution layer keeps each report separately. Week 37's report keeps the version it started with. Week 38's report starts with the new one.

```text
What the team builds                  What the application starts

Weekly report blueprint
    version 3 ─────────────────────► week 36 report
              └────────────────────► week 37 report
    version 4 ─────────────────────► week 38 report
```

Each report is an **Execution**: one piece of work that the application can address by its own ID. The program an Execution runs is its **Definition**. When an application starts a program built in the factory, a published blueprint version is its Definition. An Execution fixes its Definition when it is created, so Tuesday's change cannot reach week 37.

That is the shape of the whole system. People build and publish programs in the factory. The execution layer runs each piece of work and keeps its record. The rest of the book opens one part of this picture at a time.

## The system at a glance

The picture below shows every part the book introduces. Each part of the book opens one region of it.

```mermaid
flowchart LR
  subgraph factory ["Factory (Part V)"]
    BP["Weekly report blueprint<br/>versions 3 and 4"]
  end
  subgraph layer ["Execution layer (Parts I–III)"]
    K["Kernel<br/>keeps each Execution's record"]
  end
  subgraph running ["Running software (Part IV)"]
    D["Driver"] --- R["Runtime<br/>the report agent"]
  end
  APP["Report application"] -- "create, send input,<br/>read, cancel" --> K
  BP -. "Definition" .-> K
  K -- "Activation" --> D
  D -- "Outcome" --> K
  K -- "admitted action (Part II)" --> AD["Trusted adapter"] --> SVC["Publication service"]
  K -- "output (Part II)" --> OBS["Team dashboard"]
```

## How the book is organized

### Part I: One report, start to finish

Part I follows week 37's report when everything goes right. The application creates the report and later reads its result. The Kernel and the Runtime take turns: the Kernel asks, the Runtime answers, and the Kernel decides what counts. Then the work waits a day for the editor. By the end of Part I you can follow one report from request to result, and say at each moment what the Kernel has recorded.

1. [Starting a report](01-starting-a-report.md): what an application can do with one Execution.
2. [Who writes the report](02-who-writes-the-report.md): the Kernel, the Runtime and the Driver, and one question and answer between them.
3. [Waiting for the editor](03-waiting-for-the-editor.md): how input arrives, how work waits for it, and the states an Execution moves through.

### Part II: The report acts, and others watch

A report that only saves text is harmless. Part II gives it consequences. The report publishes to a real service, but only what the editor approved. The team watches each draft without being able to change it. The report asks others for help: another Execution, and a person. Finally, the report may finish only when every thread it started is accounted for.

4. [Publishing the report](04-publishing-the-report.md): how an action on the outside world is proposed, checked, attempted and settled.
5. [The editor approves](05-the-editor-approves.md): who may act, and what exactly a person approved.
6. [The team follows along](06-the-team-follows-along.md): how output becomes readable, and how observers follow it.
7. [Asking others](07-asking-others.md): child Executions, messages between Executions, and questions to people.
8. [Finishing](08-finishing.md): completion, failure and cancellation, and the work they must account for.

### Part III: When something goes wrong

Part III changes one fact at a time in the week 37 story and asks what can still be trusted. A reply is lost. Two workers answer the same question. A machine restarts halfway through. A service may have acted without saying so. The last chapter asks what the record can prove afterward. These are the failures ArrokothI exists to handle. Each chapter shows which promise still holds, and why.

9. [The reply is lost](09-the-reply-is-lost.md): how a caller asks again without creating a second report.
10. [Two workers, one question](10-two-workers-one-question.md): whose answer counts when an attempt is replaced.
11. [A machine restarts](11-a-machine-restarts.md): what survives, and when the Runtime's own work may resume.
12. [The service may have published](12-the-service-may-have-published.md): what happens after an action's result is unknown.
13. [What the record proves](13-what-the-record-proves.md): evidence, inspection and how long records are kept.

### Part IV: Running real software

Parts I to III treat the Runtime as a box that answers questions. Part IV opens the box, then looks at what surrounds it. Chapters 14 and 15 describe patterns a Runtime may use. The Kernel requires none of them. Chapter 16 covers what a Driver must preserve when it adapts an existing framework. Chapter 17 covers what a deployment provides.

14. [Inside a Runtime](14-inside-a-runtime.md): agents, workflows, and work a Runtime keeps to itself.
15. [What the model sees and remembers](15-what-the-model-sees.md): context, and what the work keeps between questions.
16. [Adapting a framework](16-adapting-a-framework.md): Drivers, and protocols such as MCP and A2A.
17. [Where it runs](17-where-it-runs.md): processes, trust, storage and resources.

### Part V: The factory

Part V returns to the reporting team from the opening. They build, test and publish version 4 of the blueprint. Then the book follows what happens when people use it, and ends with the two Mondays on which one version gives way to the next.

18. [Building a blueprint](18-building-a-blueprint.md): a program and its limits, one blueprint using another, and how a change is tested.
19. [Using and improving it](19-using-and-improving-it.md): running it as a service or a library, how people reach a blueprint, and how it gets better.

## Shorter routes

- **To build with the factory:** the opening, Part I, then Part V.
- **To integrate a framework or run a deployment:** Part I, then Part IV.
- **To check what ArrokothI promises:** Parts I to III.

A chapter in a later part states, in plain words, any fact it needs from a part you skipped, and links to the chapter that explains it.

## Looking things up

Each chapter ends with a link to the rules that state its decisions exactly: the order of checks, the edge cases, what each refusal means. You never need the rules to follow the book. Two pages are for direct lookup: [values and canonical form](core/values.md), for questions that turn on exact bytes, and the [factory function catalog](factory/catalog.md). The [reference index](reference.md) lists where each term is defined.
