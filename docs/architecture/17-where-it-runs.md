# 17. Where it runs

*Hosts, trust, storage and resources*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What does a deployment provide, and what may it honestly promise?

**Where the report is.** The team runs the report application twice: on a developer's laptop while building it, and in production.

**Names it introduces.**

- **Kernel Worker**: a process that makes the Kernel's decisions.
- **Execution Host**: a process that runs Runtime code.
- **Trusted execution** and **isolated execution**: Runtime code that can reach whatever its host can reach, and Runtime code confined to what it was granted.
- **Trusted adapter**, opened in full: the deployment's code that holds the keys for outside services and makes the calls the Kernel admitted. The model provider's key stays with the execution layer too: the agent's model calls go through it, which is where spending is measured and capped.
- **Resource binding**: attaching a workspace, session or account to an Execution, with an owner responsible for cleaning it up.
- **Backpressure** and **cleanup debt**: what the deployment does when a reader cannot keep up with output, and the cleanup still owed after work ends. Both name costs that build up while every single decision looks fine.

**How they work together.**

1. On the laptop, one process is both Kernel Worker and Execution Host, over a SQLite file. The agent's code could open any file, but it holds no keys.
2. In production, a pool of Kernel Workers shares a Postgres database. The agent runs in a container that can reach only the Kernel and the trusted adapters. Week 37 being `WAITING` does not tell the deployment that the agent has stopped (chapter 3). A deployment that shuts containers down during a wait says so in its published settings.
3. The protocol and the promises are the same in both. Every decision is committed to the database, so accepted state outlives any one process in both. What differs is what the agent's code can reach.
4. The ways a site reaches an agent (chapter 19) map onto these roles. With a widget or an API key, the site calls a separate deployment. With a library inside the app, the app's own process is both Kernel Worker and Execution Host, and the app supplies the database.

**What you can now predict.** One deployment runs the assistants of many small businesses. Each business is its own principal (chapter 5), with its own settings, allowed website domains and limits. Because the provider runs blueprints it did not write, each business's agents run isolated. Or the team builds on an existing durable engine that provides storage, timers and dispatch. The engine re-runs some steps on its own. Before adopting it, the team must check that it never re-runs a step whose action may already have happened.

**Easy to confuse.** Kernel Worker and Execution Host are roles, not machines. One process can hold both.

**Writer's notes.** There are no operating profiles: every deployment commits to durable storage, and in-memory storage is only for tests ([W12](../plan/withdrawn.md#w12)).

**Exact rules.** `rules/hosts.md`, written with this chapter.

**Sources.** [The whole hosts and resources page](core/hosts-and-resources.md), [the deployment article](../articles/deployment.md), especially [what a durable substrate retries](../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own).
