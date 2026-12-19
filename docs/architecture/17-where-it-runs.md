# 17. Where it runs

*Hosts, trust, storage and resources*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What does a deployment provide, and what may it honestly promise?

**Where the report is.** The team runs the report application twice: on a developer's laptop while building it, and in production.

**Names it introduces.**

- **Kernel Worker**: a process that makes the Kernel's decisions.
- **Execution Host**: a process that runs Runtime code.
- **Trusted execution** and **isolated execution**: Runtime code that can reach whatever its host can reach, and Runtime code confined to what it was granted.
- **Operating profile**: a deployment's published statement of which facts survive which failures, and for how long.
- **Resource binding**: attaching a workspace, session or account to an Execution, with an owner responsible for cleaning it up.
- **Backpressure** and **cleanup debt**: what the deployment does when a reader cannot keep up with output, and the cleanup still owed after work ends. Both name costs that build up while every single decision looks fine.

**How they work together.**

1. On the laptop, one process is both Kernel Worker and Execution Host. The agent can open any file. Nothing is stored on disk, and the profile promises nothing about surviving a crash.
2. In production, a pool of Kernel Workers stores the record in a database. The agent runs in a container that can reach one approved service. The profile promises that accepted state outlives any one process.
3. The protocol is the same in both: the same Activations, Outcomes and rules. Only the promises differ.
4. The ways a site reaches an agent (chapter 19) map onto these roles. With a widget or an API key, the site calls a separate deployment. With a library inside the app, the app's own process is both Kernel Worker and Execution Host, and the app must supply storage that survives a restart.

**What you can now predict.** One deployment runs the assistants of many small businesses. Each business is its own principal (chapter 5), with its own settings, allowed website domains and limits. Because the provider runs blueprints it did not write, each business's agents run isolated. Or the team builds on an existing durable engine that provides storage, timers and dispatch. The engine re-runs some steps on its own. Before adopting it, the team must check that it never re-runs a step whose action may already have happened.

**Easy to confuse.** Kernel Worker and Execution Host are roles, not machines. One process can hold both.

**Exact rules.** `rules/hosts.md`, written with this chapter.

**Sources.** [The whole hosts and resources page](core/hosts-and-resources.md), [the deployment article](../articles/deployment.md), especially [what a durable substrate retries](../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own).
