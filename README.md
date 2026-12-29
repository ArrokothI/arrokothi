# ArrokothI

ArrokothI is a thin execution layer for agents and workflows, and the agent/workflow factory built on it.

The execution layer gives each piece of agent or workflow work a stable identity, records its accepted progress, and makes consequential actions (sending an email, charging a card) happen once, under the approval that was actually given, with an honest "unknown" when the outcome cannot be known. Everything else, including the model loop, tools, MCP and storage, comes from existing open-source projects wherever they are good enough.

The factory sits on top. It lets people, including people who have never built an agent, assemble reusable agent and workflow blueprints with an AI assistant's help.

## Why ArrokothI

A small business puts a chat agent on its website. The agent collects a visitor's name and phone number, the owner approves an email with the new lead, and the agent sends it. Three things can go wrong:

- The email service sends the email, and the server restarts before the agent has saved that fact. The agent starts again from its last saved point and sends the same email twice.
- The agent saves "sent" just before it calls the email service, and the server restarts in between. The lead is lost.
- The owner approves the email, and the agent then rewrites a sentence. What goes out is not what the owner approved.

None of these is a mistake of the model or the prompt. A framework can save the agent's state, but that alone does not say whether the email went out, or exactly what was approved. ArrokothI keeps that record, and the framework goes on running the agent.

The factory needs that record. Its first users are people who have never built an agent: a business owner who wants leads from a website, a lawyer who wants a new client's details before the first meeting. They can let an agent act for them only if it does what they approved, once, and says so when nobody can know. People who build further use the same functions from code.

The [architecture book](docs/architecture/README.md) explains how it works.

## Status

Restarted on 2026-12-15. This repository holds the design and one experiment:

- [docs/](docs/README.md): the architecture book and its rules, the user stories and the roadmap, research, and the writing style.
- [spikes/](spikes/2026-12-durability/README.md): throwaway code that tested how an agent's work survives a crash.

The execution layer and a first version of the factory are being built on the branch [`planner/execution-layer`](https://github.com/ArrokothI/arrokothi/tree/planner/execution-layer). They are not ready for real visitors yet.

## History

The first attempt (August to December 2026) is archived, read-only, at [ArrokothI/arrokothi-2026](https://github.com/ArrokothI/arrokothi-2026). It contains the 0.8.x runtime, the in-memory Kernel, the conformance corpus and all packet records. Anything there can be brought back by copying it from that repository.

## License

[Apache-2.0](LICENSE).
