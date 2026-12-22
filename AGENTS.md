# AGENTS.md — ArrokothI repository instructions

ArrokothI is a thin execution layer for agents and workflows, plus an agent/workflow factory on top of it. Read [README.md](README.md) first, then [docs/README.md](docs/README.md).

## Current phase

The project restarted on 2026-12-15. The earlier implementation and its process records are archived at [ArrokothI/arrokothi-2026](https://github.com/ArrokothI/arrokothi-2026). Do not copy its process documents or its packet workflow here. Bring code back from it only when a current task needs that code.

The work in this phase:

1. Rewrite the documents under `docs/` to the [style sheet](docs/maintenance/style.md). Architecture pages state the goal; version scope lives only in the [roadmap](docs/plan/roadmap.md), and claims ArrokothI no longer makes live only in [withdrawn claims](docs/plan/withdrawn.md).
2. The spike described in the roadmap is done ([result](docs/research/2026-12-durability-spike.md)): plain Postgres transactions and Pydantic AI, without DBOS.
3. Build the thin execution layer on them, importing existing open-source pieces wherever they are good enough.

The owner reads every change to `docs/articles/` and `docs/architecture/`. Propose those changes on a branch; do not merge them yourself.

## Principles

- **Build only what is ours.** Import the agent loop, model providers, MCP, storage and sandboxes when a suitable open-source project exists. Own the execution guarantees and the factory.
- **A function exists because something uses it.** A core feature needs a factory function that calls it. A factory function needs either a user story or two or more surveyed systems that have it.
- **Reviews block only on a failing test, a production defect, or a claim the code contradicts.** Record wording findings as known limits; they do not block.
- **Ask the owner** before changing an accepted design decision. A short question is cheaper than a wrong round.

## Third-party code and license review

For every implementation change, distinguish learning from prior art, using a dependency/service,
and copying or adapting source. A documentation reference or reuse recommendation is not license
clearance. Apply this to code, tests, scripts, assets and bundled dependencies from all providers.

Before incorporating third-party material, inspect the exact revision's LICENSE, NOTICE, file/module
headers and applicable dependency or service terms. Check compatibility with ArrokothI's intended
commercial use and distribution, including any non-commercial, source-available, copyleft, hosted-service
or multi-tenant restrictions. Do not infer permission from a public repository or a familiar license
name; different modules may have different terms.

Record the source/version, applicable terms, reuse method and required notices or other obligations
in the implementation/PR notes, and preserve required attribution. If compatibility is unclear or the
intended use is restricted, do not copy, adapt, vendor or add that dependency pending a resolved review
or appropriate license. Continue with an independently implemented contract or a compatible alternative
where possible. A service boundary or superficial rewrite does not automatically remove obligations.
Do not make unsupported legal-clearance claims; identify the specific unresolved terms when review is needed.

## Repository skills

`.agents/skills/technical-documentation` guides documentation writing in this repository. It is a coding-agent skill, not an ArrokothI runtime Skill.

These instructions apply to Codex, Claude Code and Gemini; `CLAUDE.md` imports this file.
