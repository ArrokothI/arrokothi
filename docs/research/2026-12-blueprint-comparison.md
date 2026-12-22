# How other systems package an agent

Checked 2026-12-22 on each system's own documentation. Only the parts of each page that bear on the question were read, and nothing was run. The question: should a blueprint be more than a Skill, and should one contain another?

| System | What it packages | Versions | One using another | Waiting for a person inside the inner one |
| --- | --- | --- | --- | --- |
| [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/agent-setup) | Model, system prompt, tools, MCP servers, Skills | Each change makes a version. A [session](https://platform.claude.com/docs/en/managed-agents/sessions) takes the latest unless it names one | An agent lists [others, pinned to a version](https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration). Subagents go one level deep. An agent can also write a workflow that runs many agents | Not checked |
| Claude Code | A [plugin](https://code.claude.com/docs/en/plugins) is a directory of Skills, agents, hooks and MCP servers. A saved [workflow](https://code.claude.com/docs/en/workflows) is a script | A plugin's manifest can name one | A workflow script runs many subagents | No input from the user during a run, apart from permission prompts. For a sign-off between stages, its page says to run each stage as its own workflow |
| OpenAI | [Agents SDK](https://openai.github.io/openai-agents-python/human_in_the_loop/): agents defined in code. The visual Agent Builder was [shut down on 2026-11-30](https://developers.openai.com/api/docs/deprecations) | In the developer's own code | An agent can be another agent's tool | Yes. The pause appears on the outer run, which is resumed as a whole |
| [Hermes Agent](https://hermes-agent.nousresearch.com/docs/user-guide/profile-distributions) | A distribution: a git repository with the prompt, settings, Skills, schedules and MCP servers. Keys and memories stay out | Git tags and commits | [Delegation](https://hermes-agent.nousresearch.com/docs/user-guide/features/delegation) is one level deep by default | No. A subagent cannot ask the user anything |
| [Dify](https://docs.dify.ai/en/cloud/use-dify/workspace/export-import-apps) | An app package that can be exported and imported. Credentials stay out; secret values are left to the exporter | Draft and published versions | A [workflow can be published as a tool](https://docs.dify.ai/en/use-dify/workspace/tools). It keeps the version it was saved with | No, when an agent uses it: a workflow with a Human Input step cannot be an agent's tool |
| [LangGraph assistants](https://docs.langchain.com/langsmith/assistants) | Settings for a graph, kept apart from its code | Each edit makes a version, and any version can be restored | Not checked | Not checked |
| [Open Agent Specification](https://oracle.github.io/agent-spec/development/agentspec/language_spec_nightly.html) | A portable JSON or YAML description of agents and flows | Not checked | Flows contain agents and flows, which share the whole conversation | Described for agents; not checked for nested ones |

## What follows

- **The package itself is common.** Every system has one, and most have versions. A blueprint format does not set ArrokothI apart.
- **Pinning the exact version of the inner one is common too** (Claude, Dify). It avoids a change in one place breaking work in another.
- **Depth is kept small** (Claude and Hermes: one level by default). Nesting for its own sake is not what these systems encourage.
- **Waiting for a person inside an inner agent is limited in all four systems checked for it.** Hermes and Dify rule it out. Claude Code's workflows allow only permission prompts. OpenAI's SDK brings the pause back to the outer run. A child Execution can wait on its own, with its own record.
- **Nothing read here shows a plain list of what a package may do, made from limits that are enforced.** That does not prove that no system has one. It needs its own check before anyone claims it.
- **The word is taken in one place.** In Hermes, an [Automation Blueprint](https://hermes-agent.nousresearch.com/docs/reference/automation-blueprints-catalog) is a Skill with a schedule and a few fields to fill in.

On running as a library: [DBOS](https://docs.dbos.dev/architecture) is a library installed in the application, with no server of its own. The application can run it in many processes, which all use the same Postgres database.
