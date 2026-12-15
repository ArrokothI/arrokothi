# ArrokothI

ArrokothI is a thin execution layer for agents and workflows, and the agent/workflow factory built on it.

The execution layer gives each piece of agent or workflow work a stable identity, records its accepted progress, and makes consequential actions (sending an email, charging a card) happen once, under the approval that was actually given, with an honest "unknown" when the outcome cannot be known. Everything else, including the model loop, tools, MCP and storage, comes from existing open-source projects wherever they are good enough.

The factory sits on top. It lets people, including people who have never built an agent, assemble reusable agent and workflow blueprints with an AI assistant's help.

## Status

Restarted on 2026-12-15. This repository currently holds design documents only:

- [mental-model/](mental-model/README.md): the architecture, being thinned to what version 1 needs.

Code comes next. Until the first level-2 edit pass lands, some links in `mental-model/` still point at `docs/` pages that live in the archived repository.

## History

The first attempt (August to December 2026) is archived, read-only, at [ArrokothI/arrokothi-2026](https://github.com/ArrokothI/arrokothi-2026). It contains the 0.8.x runtime, the in-memory Kernel, the conformance corpus and all packet records. Anything there can be brought back by copying it from that repository.

## License

[Apache-2.0](LICENSE).
