# Function survey check

Checked 2026-12-15 with OpenAI Codex Desktop, configured model `gpt-6.3-astra`, reasoning effort `high`. The inputs are the [survey](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md) and [CSV](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv) at `de326d76bb0ca68825b9c39c4d06d1858eb3bf74` on `antigravity/function-survey`.

**Sampling.** For each of the 33 function headings, I hashed the UTF-8 string `<full lowercase commit SHA>:<section ID>` with SHA-256, for example `de326d76bb0ca68825b9c39c4d06d1858eb3bf74:1.1`. I sorted the digests in ascending byte order and took the first 25 without replacement. The tables show those rows in document order.

**Verdicts.** CORRECT means the sources support the claim at the stated scope. WRONG requires a contradiction. UNSUPPORTED means some material part remains unverified, including an unreachable citation. A contradiction takes precedence over missing evidence. A function row covers its examples, execution defaults, system list and builder visibility. One unsupported cell can leave a row unsupported even when the function clearly exists. [Individual source checks](#individual-source-checks) separate those cases. The [summary](#summary) counts each survey item once.

## Licenses

I read the license files on the projects’ default branches, using GitHub’s default ref. The license links show `main` except for n8n’s `master`. For hosted products I checked published terms or licensing guidance and the named companion repositories separately. License verdicts concern the stated grants and restrictions. I recorded additional conditions even where the license identification is correct. I did not grade release dates, telemetry settings or other operational claims in the license column.

For redistribution, [MIT](https://github.com/openai/openai-agents-python/blob/main/LICENSE) generally requires retaining the copyright and permission notice. [Apache-2.0](https://github.com/vercel/workflow/blob/main/LICENSE.md) requires a license copy, change notices for modified files, relevant attribution and applicable NOTICE content. Its patent grant has a litigation termination clause and trademark rights are limited. These common conditions apply throughout the table. This check gives no clearance for a particular distribution or dependency tree.

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| [L20](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L20) | Vercel AI SDK and Workflow use Apache-2.0. | [AI](https://github.com/vercel/ai/blob/main/LICENSE) · [Workflow](https://github.com/vercel/workflow/blob/main/LICENSE.md) | CORRECT | The SDK uses a short Apache grant. Neither file covers hosted Gateway or Sandbox access. |
| [L21](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L21) | OpenAI Agents uses MIT, ChatKit uses Apache-2.0 and the CDN runtime is proprietary. | [Python](https://github.com/openai/openai-agents-python/blob/main/LICENSE) · [JS](https://github.com/openai/openai-agents-js/blob/main/LICENSE) · [ChatKit JS](https://github.com/openai/chatkit-js/blob/main/LICENSE) · [ChatKit Python](https://github.com/openai/chatkit-python/blob/main/LICENSE) · [types](https://github.com/openai/chatkit-js/blob/main/packages/chatkit/package.json) · [React](https://github.com/openai/chatkit-js/blob/main/packages/chatkit-react/package.json) · [CDN setup](https://github.com/openai/chatkit-js/blob/main/README.md) · [script](https://cdn.platform.openai.com/deployments/chatkit/chatkit.js) | UNSUPPORTED | Both Agents roots and both ChatKit roots match. The two JS package manifests say MIT, so resolve their scope before redistribution. The setup script URL establishes a separate delivery channel. The served script had no license banner. Its proprietary status remains unverified. |
| [L22](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L22) | LangGraph is MIT. Self-hosted Agent Server must phone home. | [Python](https://github.com/langchain-ai/langgraph/blob/main/LICENSE) · [JS](https://github.com/langchain-ai/langgraphjs/blob/main/LICENSE) · [deployment modes](https://docs.langchain.com/langsmith/data-plane) | WRONG | Both libraries are MIT. Self-hosted servers can use an air-gapped license with self-reported usage. Online validation depends on deployment and key. |
| [L23](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L23) | Mastra uses Apache-2.0 outside commercial ee directories. | [root](https://github.com/mastra-ai/mastra/blob/main/LICENSE.md) · [EE §§2–5](https://github.com/mastra-ai/mastra/blob/main/ee/LICENSE) | CORRECT | Third-party terms survive. Designation can extend beyond paths. Production requires both a written grant and a valid scoped key. Development excludes customer and operational data. EE bars redistribution and third-party hosting unless authorized, reserves changes to Kepler and restricts key sharing, notice removal and bypassing entitlement checks. |
| [L24](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L24) | Google ADK Python, JS and Go use Apache-2.0. | [Python](https://github.com/google/adk-python/blob/main/LICENSE) · [JS](https://github.com/google/adk-js/blob/main/LICENSE) · [Go](https://github.com/google/adk-go/blob/main/LICENSE) | CORRECT | All three roots agree. Cloud services and contributor agreements have separate terms. |
| [L25](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L25) | Pydantic AI core and harness use MIT. | [core](https://github.com/pydantic/pydantic-ai/blob/main/LICENSE) · [harness](https://github.com/pydantic/pydantic-ai/blob/main/src/pydantic_ai_harness/LICENSE) | CORRECT | The harness has its own matching license. This grant does not establish terms for hosted services. |
| [L26](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L26) | CrewAI and crewai-tools use MIT. | [root](https://github.com/crewAIInc/crewAI/blob/main/LICENSE) · [tools package](https://github.com/crewAIInc/crewAI/blob/main/lib/crewai-tools/pyproject.toml) | CORRECT | The tools package sits in the MIT repository. The license makes no promise about telemetry or AMP access. |
| [L32](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L32) | Dify modifies Apache-2.0 for tenancy and branding. | [LICENSE](https://github.com/langgenius/dify/blob/main/LICENSE) | CORRECT | One workspace counts as one tenant. The commercial-license conditions cover multi-tenancy and frontend logo or copyright changes, including the Docker web image. Backend-only use avoids the branding clause. Contributor terms allow commercial reuse and license changes. The file also asserts a design patent. |
| [L33](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L33) | Langflow uses MIT. | [LICENSE](https://github.com/langflow-ai/langflow/blob/main/LICENSE) | CORRECT | No extra restriction in the root grant. It gives no rights to a separate Astra service. |
| [L34](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L34) | Flowise uses Apache-2.0 with commercial enterprise and IdentityManager code. | [root](https://github.com/FlowiseAI/Flowise/blob/main/LICENSE.md) · [commercial](https://github.com/FlowiseAI/Flowise/blob/main/packages/server/src/enterprise/LICENSE.md) · [plan limits](https://docs.flowiseai.com/using-flowise/evaluations) | CORRECT | The exception covers every explicitly marked file. IdentityManager is an example. Production requires agreed terms and a subscription for the host count. Development and testing have a limited exception. Flowise retains modifications, restricts redistribution and requires the full commercial text with copies. Third-party terms survive. |
| [L35](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L35) | n8n applies Sustainable Use and Enterprise terms. | [master](https://github.com/n8n-io/n8n/blob/master/LICENSE.md) · [EE](https://github.com/n8n-io/n8n/blob/master/LICENSE_EE.md) | CORRECT | Other branches receive no grant. The EE pattern is `.ee.` in filenames or `.ee` in directory names. The base grant limits use to internal business, personal or noncommercial purposes. Distribution must be free and noncommercial with terms, notices and marked changes. This is broader than the survey’s SaaS shorthand. Patent rights exclude infringement caused by changes and can terminate on patent claims. EE reserves modifications, limits production and redistribution, and excepts development and testing. Third-party terms survive. |
| [L36](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L36) | OpenAI Agent Builder is hosted. ChatKit is Apache-2.0 with a proprietary CDN runtime and Guardrails is MIT. | [service](https://openai.com/policies/services-agreement/) · [JS](https://github.com/openai/chatkit-js/blob/main/LICENSE) · [Python](https://github.com/openai/chatkit-python/blob/main/LICENSE) · [types](https://github.com/openai/chatkit-js/blob/main/packages/chatkit/package.json) · [React](https://github.com/openai/chatkit-js/blob/main/packages/chatkit-react/package.json) · [Guardrails](https://github.com/openai/openai-guardrails-python/blob/main/LICENSE) | UNSUPPORTED | No public Builder runtime license to check. Guardrails and the ChatKit roots match. The JS manifest discrepancy and CDN gap in row 21 apply here too. The services agreement bars account resale or leasing and sharing individual credentials. |
| [L37](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L37) | Microsoft Copilot Studio is licensed separately from its MIT Kit and MCP companion. | [licensing](https://learn.microsoft.com/microsoft-copilot-studio/requirements-licensing) · [Kit](https://github.com/microsoft/Power-CAT-Copilot-Studio-Kit/blob/main/LICENSE.txt) · [MCP](https://github.com/microsoft/copilot-studio-mcp/blob/main/LICENSE) | CORRECT | Both companion grants are MIT. The hosted service requires appropriate maker rights. Trial users can test but cannot publish. There is no hosted runtime grant in either repository. |
| [L38](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L38) | Custom GPTs are hosted under OpenAI terms. | [service terms](https://openai.com/policies/service-terms/) · [business terms](https://openai.com/policies/services-agreement/) | CORRECT | No public runtime LICENSE identified. Sharing grants OpenAI broad irrevocable rights in GPT content and grants users rights to content appearing in outputs. Builders are responsible for actions and configurations. |
| [L39](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L39) | Claude is hosted. Agent Skills uses Apache-2.0 and CC BY 4.0. Anthropic document skills use Apache-2.0. | [service](https://www.anthropic.com/legal/commercial-terms) · [spec repo](https://github.com/agentskills/agentskills/blob/main/LICENSE) · [scope](https://github.com/agentskills/agentskills/blob/main/README.md) · [skills](https://github.com/anthropics/skills/blob/main/README.md) · [DOCX](https://github.com/anthropics/skills/blob/main/skills/docx/LICENSE.txt) · [XLSX](https://github.com/anthropics/skills/blob/main/skills/xlsx/LICENSE.txt) · [PPTX](https://github.com/anthropics/skills/blob/main/skills/pptx/LICENSE.txt) · [PDF](https://github.com/anthropics/skills/blob/main/skills/pdf/LICENSE.txt) | CORRECT | Agent Skills assigns Apache to code and CC BY to documentation, which requires attribution, license reference and indication of changes. Anthropic has per-skill files. All four checked files agree. Commercial service terms restrict competing use, resale and reverse engineering where applicable. |
| [L40](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L40) | Agenerateor has no stated license in the checked files. | [local main](#local-sources) | CORRECT | No root license, package license field or grant in the two cited files on local main. Treat reuse rights as unresolved. |
| [L46](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L46) | A2A, TCK and Inspector use Apache-2.0. | [A2A](https://github.com/a2aproject/A2A/blob/main/LICENSE) · [TCK](https://github.com/a2aproject/a2a-tck/blob/main/LICENSE) · [Inspector](https://github.com/a2aproject/a2a-inspector/blob/main/LICENSE) | CORRECT | All three grants match. |
| [L47](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L47) | MCP spec is in transition, TypeScript is Apache-2.0 and Python is MIT. | [spec](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/LICENSE) · [TypeScript](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/LICENSE) · [Python](https://github.com/modelcontextprotocol/python-sdk/blob/main/LICENSE) | WRONG | The TypeScript file carries the same transition as the spec. Original MIT contributions without consent remain MIT. New or consented code and specs use Apache-2.0. Non-spec documentation uses CC BY 4.0. Python remains MIT. |
| [L48](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L48) | AI Town uses MIT. | [LICENSE](https://github.com/a16z-infra/ai-town/blob/main/LICENSE) | CORRECT | No additional condition in the root license. |
| [L49](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L49) | Generative Agents uses Apache-2.0. | [LICENSE](https://github.com/joonspk-research/generative_agents/blob/main/LICENSE) | CORRECT | No additional condition in the root license. |
| [L50](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L50) | Concordia uses Apache-2.0. | [LICENSE](https://github.com/google-deepmind/concordia/blob/main/LICENSE) | CORRECT | The support disclaimer adds no use restriction to this file. |
| [L51](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L51) | TinyTroupe uses MIT. | [LICENSE](https://github.com/microsoft/TinyTroupe/blob/main/LICENSE) | CORRECT | The experimental warning adds no use restriction to this file. |
| [L52](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L52) | OASIS uses Apache-2.0. | [LICENSE](https://github.com/camel-ai/oasis/blob/main/LICENSE) | CORRECT | No additional condition in the root license. |

## Sampled functions

The claim column gives the CSV count of systems marked present, including partial and commercial entries. I matched the named systems to the 23 columns and recalculated the three part counts, total, full yes count and two-system flag. All 25 sets of arithmetic agree. A correct sum says nothing about whether a system qualifies. The source column links the exact claim and matrix row. Linked names in the notes provide supporting or contrary evidence, sometimes from a different survey row or a companion file.

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 1.1 | Define agent (22/23) | [L62](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L62-L68) · [CSV 2](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L2) | WRONG | The SDKs document agent classes. [CrewAI](https://docs.crewai.com/concepts/agents) falls back to `gpt-6-luna` after `OPENAI_MODEL_NAME`. [ADK](https://github.com/google/adk-python/blob/main/src/google/adk/agents/llm_agent.py) also has a built-in fallback. [OpenAI Python](https://openai.github.io/openai-agents-python/models/) confirms `gpt-5.6-luna`. An A2A card describes an agent. It cannot create one. Claude’s coordinator is rollout-dependent. |
| 1.2 | Define workflow or graph (19/23) | [L70](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L70-L76) · [CSV 3](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L3) | WRONG | Graphs and linear profiles exist. [Crew](https://github.com/crewAIInc/crewAI/blob/main/lib/crewai/src/crewai/crew.py) defaults to sequential execution, but [Flows](https://docs.crewai.com/concepts/flows) can start several methods in parallel. The single starting node is not universal. [Agent Skills](https://agentskills.io/specification) permits scripts and specifies no deterministic graph runtime. |
| 1.3 | Define tool (22/23) | [L78](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L78-L84) · [CSV 4](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L4) | WRONG | Multiple SDKs document typed tools. [Langflow](https://docs.langflow.org/agents) enables Calculator by default. Vercel execution depends on supplying an executor. [ADK](https://github.com/google/adk-python/blob/main/src/google/adk/tools/function_tool.py) defaults confirmation off. Concordia’s response specification alone cannot justify a full tool registration cell. |
| 1.4 | Define sub-agent or handoff (17/23) | [L86](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L86-L92) · [CSV 5](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L5) | UNSUPPORTED | Delegation is documented. [OpenAI](https://github.com/openai/openai-agents-python/blob/main/src/agents/agent.py) starts with empty handoffs, CrewAI disables delegation and [ADK](https://github.com/google/adk-python/blob/main/src/google/adk/agents/llm_agent.py) allows parent and peer transfers. The GPT guide omits the claimed mention route. Claude’s switch depends on rollout and admin policy. Custom GPTs has a CSV visibility label absent from the UI bullet. |
| 2.1 | Configure model (22/23) | [L104](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L104-L110) · [CSV 7](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L7) | WRONG | [CrewAI](https://docs.crewai.com/concepts/agents) gives a different fallback. [ADK](https://github.com/google/adk-python/blob/main/src/google/adk/agents/llm_agent.py) inherits, then falls back to Gemini 3.5 Flash. TinyTroupe and OpenAI Python match. [LangGraph](https://docs.langchain.com/oss/python/langgraph/graph-api) can run plain functions without an LLM. The sources do not establish all seven visible selectors, including Claude’s. |
| 2.2 | Configure instructions (22/23) | [L112](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L112-L118) · [CSV 8](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L8) | UNSUPPORTED | Static and dynamic prompts are supported. Pydantic distinguishes ignoring prior instructions on a new request from deleting them from history. Neither the GPT character limit nor all UI placements follow. The local types establish layered guidance but leave the five-stage compiler count unverified. |
| 2.6 | Configure short-term or session state (22/23) | [L144](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L144-L150) · [CSV 12](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L12) | WRONG | Mastra confirms resource scope. [Claude](https://support.claude.com/en/articles/11817273-use-claude-s-chat-search-and-memory-to-build-on-previous-context) uses account memory alongside project memory unless disabled. Isolation requires a setting. [Langflow](https://docs.langflow.org/agents) enables chat memory by default, even if configuring an ID is advanced. A2A correlation alone does not prove mutable variables. |
| 3.1 | Call tools (22/23) | [L154](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L154-L160) · [CSV 13](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L13) | UNSUPPORTED | OpenAI confirms `run_llm_again` and [Vercel](https://ai-sdk.dev/docs/agents/building-agents) confirms automatic tool choice. [Pydantic](https://ai.pydantic.dev/agents/) confirms one retry. The remaining concurrency and ADK retry defaults lack support. A tool RPC or fixed action alone cannot establish a parallel validation loop. The local cap of one grounding tool is documented. |
| 3.2 | Connect MCP (client and server) (17/23) | [L162](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L162-L168) · [CSV 14](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L14) | WRONG | [ADK](https://adk.dev/tools-custom/mcp-tools/) explicitly exposes agents via `to_mcp_server`. Pydantic also describes server use. Langflow confirms automatic registration of eligible flows. The linked transport page fails, leaving annotation defaults unverified. A Microsoft license cannot prove server functionality. |
| 3.3 | Request human approval (HITL) (23/23) | [L170](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L170-L176) · [CSV 15](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L15) | UNSUPPORTED | Explicit interruption and approval are supported. [GPT production notes](https://platform.openai.com/docs/actions/production) confirm non-GET defaults. [ADK](https://github.com/google/adk-python/blob/main/src/google/adk/tools/function_tool.py) makes confirmation optional. The sources do not cover all eleven opt-in defaults or all UI labels. A simulation controller or notebook is insufficient evidence of a decision gate. |
| 3.4 | Enforce guardrails (21/23) | [L178](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L178-L184) · [CSV 16](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L16) | WRONG | [Claude](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview) restricts API networking but allows configurable network access on Claude.ai. [TinyPerson](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/agent/tiny_person.py) reads [false and 5](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/config.ini) from settings while the cited constructor defaults to true and 7. Both use two attempts. CrewAI confirms three guardrail retries. Tool policies alone do not prove enforcement. |
| 4.2 | Stream output (20/23) | [L196](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L196-L202) · [CSV 18](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L18) | WRONG | LangGraph lists seven modes, including tasks and checkpoints. [Compiled StateGraph](https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/graph/state.py) does use updates. ADK defaults to NONE and [Crew](https://github.com/crewAIInc/crewAI/blob/main/lib/crewai/src/crewai/crew.py) disables streaming. The eight-builder default remains unverified. The two protocol links fail. |
| 4.3 | Send input (23/23) | [L204](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L204-L210) · [CSV 19](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L19) | UNSUPPORTED | Sessions and explicit history are documented. The local API example passes a returned session ID and ignores extra context. [Dify Workflow](https://docs.dify.ai/en/use-dify/publish/webapp) runs discrete tasks. The sources leave automatic binding across all builders unproven. The Concordia editor path fails. |
| 4.4 | Pause and resume run (23/23) | [L212](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L212-L218) · [CSV 20](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L20) | WRONG | Pausing is well supported. [StepController](https://github.com/google-deepmind/concordia/blob/main/concordia/environment/step_controller.py) defaults to `start_paused=True` and sets running to its inverse. The AI Town test mutations establish manual control only. Five-minute idle behavior needs another source. |
| 4.5 | Cancel run (21/23) | [L220](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L220-L226) · [CSV 21](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L21) | WRONG | OpenAI cancels immediately by default and Pydantic retains partial messages. Uniqueness is unproven. [Generative Agents](https://github.com/joonspk-research/generative_agents/blob/main/README.md) accepts exit after steps finish, and stopping a simulation differs from aborting a pending run. [GPT actions](https://platform.openai.com/docs/actions/production) time out at 45 seconds, a call-level limit. A2A documents cancellation without the stated disconnect guarantee. |
| 5.2 | Save and restore checkpoints (21/23) | [L246](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L246-L252) · [CSV 24](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L24) | UNSUPPORTED | LangGraph supports replay and [defaults to async durability](https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/pregel/main.py). [WorkflowAgent](https://ai-sdk.dev/docs/agents/workflow-agent) automatically persists step work inside a workflow. The survey needs to distinguish selecting that class from changing a persistence setting. Publishing a definition cannot restore an in-flight run. Task status and SQLite alone do not establish checkpoints. |
| 5.3 | Configure durability and retries (17/23) | [L254](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L254-L260) · [CSV 25](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L25) | UNSUPPORTED | LangGraph confirms three total attempts, 0.5 seconds, factor two and jitter when enabled. Pydantic lists ten engines. Mastra’s example leaves the zero default open. CrewAI’s [agent error limit](https://docs.crewai.com/concepts/agents) is broader than model retries. An OASIS semaphore limits concurrency without demonstrating retry or recovery. |
| 6.1 | Simulate runs and users (21/23) | [L264](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L264-L270) · [CSV 26](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L26) | UNSUPPORTED | Mocks and simulated worlds are supported. Local text falls back without credentials, while Live Voice still requires a key. A retirement notice and a project chat guide do not establish nine live preview defaults. The two SDK absences lack evidence. |
| 6.2 | Define test scenarios (19/23) | [L272](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L272-L278) · [CSV 27](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L27) | UNSUPPORTED | Pydantic cases and protocol suites fit. Local types confirm all nine kinds and the 1 versus 3–5 counts. The CrewAI landing page gives no iteration default. Jest in a manifest cannot establish scenario fixtures. The UI bullet skips Dify despite its default label in the CSV. The SDK absences lack supporting links. |
| 6.3 | Evaluate outputs and traces (19/23) | [L280](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L280-L286) · [CSV 28](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L28) | UNSUPPORTED | Trajectory evaluators and the local hard-regression gate are documented. The ADK file references the metric without establishing EXACT as its default. The Vercel link documents mocks. Annotation replies and protocol compliance tests alone do not prove agent grading. UI visibility remains incomplete. |
| 7.1 | Expose API endpoint (18/23) | [L290](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L290-L296) · [CSV 29](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L29) | UNSUPPORTED | Server, route and webhook examples support the capability. Local version pinning matches. Langflow policy and Flowise override defaults need sources. Claude skill management and the OASIS README do not establish published agent endpoints. The OpenAI library exclusion lacks direct evidence. |
| 7.2 | Embed UI widget or channel (21/23) | [L298](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L298-L304) · [CSV 30](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L30) | WRONG | [ChatKit](https://platform.openai.com/docs/guides/chatkit) labels the client secret exchange as legacy. Current custom servers use an endpoint and domain key. Langflow requires both Chat Input and Chat Output for the widget. The n8n toggle, universal ready-made snippets and OASIS visualizer are unverified. The UI bullet skips Agenerateor despite its default label in the CSV. |
| 7.3 | Manage API keys and auth (23/23) | [L306](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L306-L312) · [CSV 31](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L31) | WRONG | Auth options exist. [AI Town](https://github.com/a16z-infra/ai-town/blob/main/convex/util/llm.ts) supports local Ollama and [Agenerateor](#local-sources) works without credentials. Mandatory provider keys at setup overstate the default. Generative Agents uses a Python settings file. GPT action authentication defaults to None. Copilot’s Entra default lacks a working citation. |
| 8.1 | Pass messages between agents (20/23) | [L316](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L316-L322) · [CSV 32](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L32) | UNSUPPORTED | Handoffs, message RPCs and simulated dialogue are evidenced. TinyWorld defaults to broadcast when no target is found. The five-world default and UI placements remain unproven. The channel transports actions, and a separate [enum](https://github.com/camel-ai/oasis/blob/main/oasis/social_platform/typing.py) lists group operations. |
| 8.2 | Share multi-agent state (20/23) | [L324](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L324-L330) · [CSV 33](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv#L33) | WRONG | Mastra confirms shared resource memory and AI Town stores one world. [A2A](https://a2a-protocol.org/latest/specification/) groups messages by context ID without defining writable shared state. The sources do not establish isolation for all simulation memories or broad UI visibility. The definition explicitly includes steps. Agenerateor’s review stage can correct [fields collected by earlier stages](#local-sources), contradicting its no cell. |

## Inference placement

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| Both files | Every literal `[inference]` occurs in final section 4. | [L8](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L8) · [L378](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.md#L378-L385) · [CSV](https://github.com/ArrokothI/arrokothi/blob/de326d76bb0ca68825b9c39c4d06d1858eb3bf74/research/2026-12-function-survey.csv) | WRONG | One of eight Markdown occurrences is in the evidence legend on line 8. The other seven are the heading and six bullets on lines 380–385. All six tagged judgments are correctly placed. The CSV contains zero tags. |

## Individual source checks

Each expandable table lists the systems in CSV order. Link numbers identify the distinct URLs sorted lexicographically from 1 to 272. A citation verdict applies to the specific example beside the link. The main function table assesses the combined claim, including the default. “Partial” in a note identifies the supported part of a larger example. A `no` cell with no exclusion evidence remains unverified. A tag such as `[doc]` alone supplies no locator. A UI suffix records the survey’s classification. Unless directly supported in the notes, the UI placement remains unverified. Historical descriptions of retired builders cannot establish current access.

I followed redirects, inspected repository files, listings and releases, and reused the same page for repeated citations. Of 272 distinct linked URLs, 87 returned HTTP 404. Three additional Flowise URLs were unavailable at the cited paths. For Flowise I used indexed copies where available, including [embed](https://docs.flowiseai.com/using-flowise/embed), [evaluation](https://docs.flowiseai.com/using-flowise/evaluations) and [streaming](https://docs.flowiseai.com/using-flowise/streaming). The alternate [Agentflow V2](https://docs.flowiseai.com/using-flowise/agentflowv2) page corroborates delegation, shared state and human input. [Tools and MCP](https://docs.flowiseai.com/tutorials/tools-and-mcp) describes the client. [Flow authorization](https://docs.flowiseai.com/configuration/authorization/chatflow-level) describes public access by default. These alternate pages do not repair the supplied links.

I also followed the redirects for [Langflow variables](https://docs.langflow.org/configuration-global-variables) and [ADK MCP](https://adk.dev/tools-custom/mcp-tools/). I checked the [Generative Agents paper](https://arxiv.org/html/2304.03442v2) for interviews, diffusion and TrueSkill, and the [Concordia paper](https://arxiv.org/pdf/2312.03664) for mediation. The [TinyTroupe widget class](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/ui/jupyter_widgets.py) and [Concordia memory banks](https://github.com/google-deepmind/concordia/blob/main/concordia/prefabs/simulation/generic.py) corroborate details beyond directory listings.

### Local sources

Agenerateor was clean on `main` at `d37d18bf0350b3d276d44efc378589716b61397a`, matching local `origin/main`. I checked the root listing and package metadata for a license. The two survey sources are `README.md` and `lib/types.ts` under `/Users/rex-shih/Documents/Codex/projects/Agenerateor`. In the README, lines 16–49 cover deployment and scope, 56–83 cover requests and sessions, and 99–106 cover actions and fallback. In the types file, lines 4–74 define profiles and actions, 286–434 define stages and guidance, 642–958 cover tests and 960 onward covers handoffs. The local notes describe documented contracts. I did not run the product.

<details>
<summary>1.1 Define agent · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 1.1 | Vercel `yes` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | UNSUPPORTED | Partial. ToolLoopAgent only, companion classes missing. |
| 1.1 | OpenAI SDK `yes` | [link 244](https://openai.github.io/openai-agents-python/agents/) | CORRECT | Agent and default text output. |
| 1.1 | OpenAI SDK `yes` | [link 238](https://openai.github.io/openai-agents-js/agents/) | UNSUPPORTED | HTTP 404. |
| 1.1 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | CORRECT | StateGraph and create_agent. |
| 1.1 | Mastra `yes` | [link 218](https://mastra.ai/docs/agents/agent-class) | UNSUPPORTED | HTTP 404. |
| 1.1 | ADK `yes` | [link 162](https://github.com/google/adk-python/blob/main/src/google/adk/agents/llm_agent.py) | CORRECT | LlmAgent subclass and Agent alias. |
| 1.1 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | Generic typed Agent. |
| 1.1 | CrewAI `yes` | [link 39](https://docs.crewai.com/concepts/agents) | WRONG | Agent fields match, fallback differs. |
| 1.1 | Dify `yes:default` | [link 51](https://docs.dify.ai/en/use-dify/basic-apps/agent) | UNSUPPORTED | HTTP 404. |
| 1.1 | Langflow `yes:default` | [link 87](https://docs.langflow.org/agents) | CORRECT | Agent component and tools. |
| 1.1 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 1.1 | n8n `yes:default` | [link 114](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.agent/) | UNSUPPORTED | HTTP 404. |
| 1.1 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Historical Agent node. |
| 1.1 | Copilot Studio `yes:default` | [link 213](https://learn.microsoft.com/en-us/microsoft-copilot-studio/fundamentals-what-is) | UNSUPPORTED | HTTP 404. |
| 1.1 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | CORRECT | Individual GPT editor, subject to availability. |
| 1.1 | Claude `yes:default` | [link 270](https://support.claude.com/en/articles/9517075-what-are-projects) | UNSUPPORTED | Partial. Staged coordinator rollout. |
| 1.1 | Agenerateor `yes:default` | [types](#local-sources) | CORRECT | AgentProfile and AgentConfig. |
| 1.1 | A2A `yes` | [link 1](https://a2a-protocol.org/latest/agent-discovery/) | UNSUPPORTED | HTTP 404. |
| 1.1 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.1 | AI Town `yes` | [link 135](https://github.com/a16z-infra/ai-town/blob/main/data/characters.ts) | CORRECT | Character names and identities. |
| 1.1 | Generative Agents `yes` | [link 171](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/persona.py) | CORRECT | Persona class. |
| 1.1 | Concordia `yes` | [link 147](https://github.com/google-deepmind/concordia/blob/main/concordia/agents/entity_agent_with_logging.py) | CORRECT | EntityAgentWithLogging. |
| 1.1 | TinyTroupe `yes` | [link 177](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/agent/tiny_person.py) | CORRECT | TinyPerson and persona specifications. |
| 1.1 | OASIS `yes` | [link 141](https://github.com/camel-ai/oasis/blob/main/oasis/social_agent/agent.py) | CORRECT | SocialAgent extends ChatAgent. |

</details>

<details>
<summary>1.2 Define workflow or graph · 19 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 1.2 | Vercel `partial` | [link 10](https://ai-sdk.dev/docs/agents/workflows) | UNSUPPORTED | Partial. Patterns, missing workflow directives. |
| 1.2 | OpenAI SDK `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.2 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | CORRECT | Edges, branches and state. |
| 1.2 | LangGraph `yes` | [link 80](https://docs.langchain.com/oss/python/langgraph/functional-api) | CORRECT | Entrypoints and tasks. |
| 1.2 | Mastra `yes` | [link 226](https://mastra.ai/docs/workflows/control-flow) | CORRECT | Workflow and step constructors. |
| 1.2 | ADK `yes` | [link 161](https://github.com/google/adk-python) | UNSUPPORTED | Partial. Graph runtime, deprecation unverified. |
| 1.2 | Pydantic `yes` | [link 23](https://ai.pydantic.dev/graph/) | CORRECT | Graph and BaseNode. |
| 1.2 | CrewAI `yes` | [link 40](https://docs.crewai.com/concepts/flows) | WRONG | Flow can start in parallel. |
| 1.2 | Dify `yes:default` | [link 61](https://docs.dify.ai/en/use-dify/workflows/workflow-and-chatflow) | UNSUPPORTED | HTTP 404. |
| 1.2 | Langflow `yes:default` | [link 89](https://docs.langflow.org/build-flows) | UNSUPPORTED | HTTP 404. |
| 1.2 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 1.2 | n8n `yes:default` | [link 114](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.agent/) | UNSUPPORTED | HTTP 404. |
| 1.2 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. Historical control nodes, End unlisted. |
| 1.2 | Copilot Studio `yes:advanced` | [link 203](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agent-flows-overview) | UNSUPPORTED | HTTP 404. |
| 1.2 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.2 | Claude `partial:advanced` | [link 7](https://agentskills.io/specification) | WRONG | Also permits scripts, no graph semantics. |
| 1.2 | Agenerateor `partial:default` | [types](#local-sources) | CORRECT | One FAQ stage or ordered collect then review. |
| 1.2 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.2 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.2 | AI Town `partial` | [link 132](https://github.com/a16z-infra/ai-town/blob/main/convex/engine/abstractGame.ts) | CORRECT | Tick and step loop only. |
| 1.2 | Generative Agents `partial` | [link 171](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/persona.py) | CORRECT | Fixed perception and planning cycle. |
| 1.2 | Concordia `yes` | [link 155](https://github.com/google-deepmind/concordia/blob/main/concordia/typing/scene.py) | CORRECT | SceneSpec and named game master. |
| 1.2 | TinyTroupe `partial` | [link 180](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/environment/tiny_world.py) | CORRECT | World stepping only. |
| 1.2 | OASIS `partial` | [link 140](https://github.com/camel-ai/oasis/blob/main/oasis/environment/env.py) | CORRECT | Environment step only. |

</details>

<details>
<summary>1.3 Define tool · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 1.3 | Vercel `yes` | [link 17](https://ai-sdk.dev/docs/foundations/tools) | CORRECT | Schema and optional executor. |
| 1.3 | OpenAI SDK `yes` | [link 254](https://openai.github.io/openai-agents-python/tools/) | CORRECT | Function decorator and hosted tools. |
| 1.3 | OpenAI SDK `yes` | [link 242](https://openai.github.io/openai-agents-js/tools/) | UNSUPPORTED | HTTP 404. |
| 1.3 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | UNSUPPORTED | Graph routing does not demonstrate ToolNode. |
| 1.3 | Mastra `yes` | [link 220](https://mastra.ai/docs/agents/tools) | CORRECT | createTool. |
| 1.3 | ADK `yes` | [link 165](https://github.com/google/adk-python/blob/main/src/google/adk/tools/function_tool.py) | UNSUPPORTED | Partial. FunctionTool and confirmation flag, other families missing. |
| 1.3 | Pydantic `yes` | [link 29](https://ai.pydantic.dev/tools-toolsets/common-tools/) | UNSUPPORTED | Catalog of common tools misses decorators. |
| 1.3 | CrewAI `yes` | [link 42](https://docs.crewai.com/concepts/tools) | CORRECT | BaseTool and custom tool examples. |
| 1.3 | Dify `yes:default` | [link 62](https://docs.dify.ai/en/use-dify/workspace/tools) | UNSUPPORTED | Partial. OpenAPI tools, Code claim unverified. |
| 1.3 | Langflow `yes:mixed` | [link 95](https://docs.langflow.org/components-custom-components) | CORRECT | Custom Python and Tool Mode. |
| 1.3 | Flowise `yes:default` | [link 68](https://docs.flowiseai.com/integrations/langchain/tools/custom-tool) | CORRECT | Custom JavaScript tool. |
| 1.3 | n8n `yes:default` | [link 105](https://docs.n8n.io/advanced-ai/assistant/from-ai/) | UNSUPPORTED | HTTP 404. |
| 1.3 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. MCP and file search only. |
| 1.3 | Copilot Studio `yes:mixed` | [link 200](https://learn.microsoft.com/en-us/microsoft-copilot-studio/advanced-connectors) | UNSUPPORTED | Partial. Connectors, missing claimed count and Computer Use. |
| 1.3 | Custom GPTs `yes:mixed` | [link 257](https://platform.openai.com/docs/actions) | UNSUPPORTED | Partial. Legacy Actions only. |
| 1.3 | Claude `yes:mixed` | [link 267](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) | UNSUPPORTED | Partial. Connectors only. |
| 1.3 | Agenerateor `partial:default` | [types](#local-sources) | CORRECT | Three fixed Action IDs. |
| 1.3 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.3 | MCP `yes` | [link 235](https://modelcontextprotocol.io/specification/2026-07-28/server-features/tools) | UNSUPPORTED | HTTP 404. |
| 1.3 | AI Town `partial` | [link 130](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/inputs.ts) | UNSUPPORTED | Partial. Input map only. |
| 1.3 | Generative Agents `partial` | [link 171](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/persona.py) | UNSUPPORTED | Partial. Fixed persona methods. |
| 1.3 | Concordia `yes` | [link 153](https://github.com/google-deepmind/concordia/blob/main/concordia/typing/entity.py) | UNSUPPORTED | Response choices lack callable registration. |
| 1.3 | TinyTroupe `yes` | [link 182](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/tools/tiny_tool.py) | CORRECT | Subclass action dispatch. |
| 1.3 | OASIS `yes` | [link 144](https://github.com/camel-ai/oasis/blob/main/oasis/social_platform/typing.py) | UNSUPPORTED | Partial. Action enum, toolkit registration unshown. |

</details>

<details>
<summary>1.4 Define sub-agent or handoff · 18 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 1.4 | Vercel `partial` | [link 10](https://ai-sdk.dev/docs/agents/workflows) | UNSUPPORTED | Partial. Routing pattern, no prepareStep swap. |
| 1.4 | OpenAI SDK `yes` | [link 247](https://openai.github.io/openai-agents-python/handoffs/) | CORRECT | Transfer and as_tool distinction. |
| 1.4 | OpenAI SDK `yes` | [link 239](https://openai.github.io/openai-agents-js/handoffs/) | UNSUPPORTED | HTTP 404. |
| 1.4 | LangGraph `yes` | [link 85](https://docs.langchain.com/oss/python/langgraph/use-subgraphs) | UNSUPPORTED | Partial. Subgraphs, parent command in graph API. |
| 1.4 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | UNSUPPORTED | Partial. Supervisor pointer only. |
| 1.4 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | Overview misses transfer controls. |
| 1.4 | Pydantic `yes` | [link 27](https://ai.pydantic.dev/multi-agent-applications/) | CORRECT | Delegation and history transfer. |
| 1.4 | CrewAI `yes` | [link 39](https://docs.crewai.com/concepts/agents) | UNSUPPORTED | Partial. False default confirmed, manager unshown. |
| 1.4 | Dify `yes:mixed` | [link 50](https://docs.dify.ai/en/use-dify/apps/workflow/workflow-as-tool) | UNSUPPORTED | HTTP 404. |
| 1.4 | Langflow `yes:advanced` | [link 96](https://docs.langflow.org/components-flow-controls-run-flow) | UNSUPPORTED | HTTP 404. |
| 1.4 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 1.4 | n8n `yes:advanced` | [link 116](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolagent/) | UNSUPPORTED | HTTP 404. |
| 1.4 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. Agent and branch nodes, wiring inferred. |
| 1.4 | Copilot Studio `yes:advanced` | [link 204](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-add-other-agents) | CORRECT | Child, connected and A2A options. |
| 1.4 | Custom GPTs `partial:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | No mention-based delegation. |
| 1.4 | Claude `partial:default` | [link 270](https://support.claude.com/en/articles/9517075-what-are-projects) | CORRECT | Coordinator launches threads in eligible projects. |
| 1.4 | Agenerateor `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.4 | A2A `yes` | [link 4](https://a2a-protocol.org/latest/specification/) | CORRECT | Inter-agent delegation. |
| 1.4 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.4 | AI Town `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.4 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.4 | Concordia `partial` | [link 146](https://github.com/google-deepmind/concordia/blob/main/CHEATSHEET.md) | CORRECT | NEXT_GAME_MASTER handoff. |
| 1.4 | TinyTroupe `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 1.4 | OASIS `no` | — | UNSUPPORTED | No direct evidence for exclusion. |

</details>

<details>
<summary>2.1 Configure model · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 2.1 | Vercel `yes` | [link 11](https://ai-sdk.dev/docs/ai-sdk-core/generating-text) | CORRECT | Model selection via provider or gateway. |
| 2.1 | OpenAI SDK `yes` | [link 250](https://openai.github.io/openai-agents-python/models/) | CORRECT | Responses, LiteLLM and default model. |
| 2.1 | OpenAI SDK `yes` | [link 241](https://openai.github.io/openai-agents-js/models/) | UNSUPPORTED | HTTP 404. |
| 2.1 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | WRONG | Plain nodes can run without a model. |
| 2.1 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | CORRECT | Provider and model strings. |
| 2.1 | ADK `yes` | [link 192](https://google.github.io/adk-docs/agents/models/) | CORRECT | Gemini and LiteLLM. |
| 2.1 | Pydantic `yes` | [link 26](https://ai.pydantic.dev/models/) | CORRECT | Provider selection and fallback. |
| 2.1 | CrewAI `yes` | [link 39](https://docs.crewai.com/concepts/agents) | WRONG | Environment override then gpt-6-luna. |
| 2.1 | Dify `yes:default` | [link 58](https://docs.dify.ai/en/use-dify/workflow/llm) | UNSUPPORTED | HTTP 404. |
| 2.1 | Langflow `yes:default` | [link 92](https://docs.langflow.org/component-language-model) | UNSUPPORTED | HTTP 404. |
| 2.1 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 2.1 | n8n `yes:default` | [link 115](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.openaichatmodel/) | UNSUPPORTED | HTTP 404. |
| 2.1 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Model in Agent configuration. |
| 2.1 | Copilot Studio `yes:advanced` | [link 214](https://learn.microsoft.com/en-us/microsoft-copilot-studio/nlu-gpt-prompt-authoring-settings#content-moderation-level) | UNSUPPORTED | HTTP 404. |
| 2.1 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | CORRECT | Recommended model. |
| 2.1 | Claude `yes:default` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | UNSUPPORTED | No model selector documented. |
| 2.1 | Agenerateor `partial:advanced` | [README](#local-sources) | CORRECT | Deployment setting for text, separate Live model. |
| 2.1 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 2.1 | MCP `partial` | [link 230](https://modelcontextprotocol.io/specification/2025-11-25/sampling) | UNSUPPORTED | HTTP 404. |
| 2.1 | AI Town `yes` | [link 134](https://github.com/a16z-infra/ai-town/blob/main/convex/util/llm.ts) | CORRECT | Provider and model configuration. |
| 2.1 | Generative Agents `yes` | [link 173](https://github.com/joonspk-research/generative_agents/tree/main/reverie/backend_server/persona/prompt_template) | UNSUPPORTED | Partial. Template files alone omit selection logic. |
| 2.1 | Concordia `yes` | [link 158](https://github.com/google-deepmind/concordia/tree/main/concordia/contrib/language_models) | CORRECT | Model integrations. |
| 2.1 | TinyTroupe `yes` | [link 178](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/config.ini) | CORRECT | MODEL=gpt-6-luna. |
| 2.1 | OASIS `yes` | [link 124](https://docs.oasis.camel-ai.org/) | UNSUPPORTED | Overview misses ModelFactory. |

</details>

<details>
<summary>2.2 Configure instructions · 21 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 2.2 | Vercel `yes` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | CORRECT | Instructions and preparation hooks. |
| 2.2 | OpenAI SDK `yes` | [link 244](https://openai.github.io/openai-agents-python/agents/) | CORRECT | Static and dynamic instructions. |
| 2.2 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | UNSUPPORTED | Missing system prompt and middleware examples. |
| 2.2 | Mastra `yes` | [link 218](https://mastra.ai/docs/agents/agent-class) | UNSUPPORTED | HTTP 404. |
| 2.2 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | Partial. Instruction examples only. |
| 2.2 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | Current instructions versus historical prompts. |
| 2.2 | CrewAI `yes` | [link 39](https://docs.crewai.com/concepts/agents) | UNSUPPORTED | Partial. Role fields, missing Task details. |
| 2.2 | Dify `yes:default` | [link 49](https://docs.dify.ai/en/guides/workflow/nodes/llm) | UNSUPPORTED | HTTP 404. |
| 2.2 | Langflow `yes:mixed` | [link 94](https://docs.langflow.org/component-prompt-template) | UNSUPPORTED | HTTP 404. |
| 2.2 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 2.2 | n8n `yes:advanced` | [link 114](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.agent/) | UNSUPPORTED | HTTP 404. |
| 2.2 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Instructions for Agent. |
| 2.2 | Copilot Studio `yes:default` | [link 205](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-create-agent-customer-conversation) | UNSUPPORTED | HTTP 404. |
| 2.2 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | Partial. Instructions, no 8,000 limit given. |
| 2.2 | Claude `yes:mixed` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | UNSUPPORTED | Partial. Project instructions only. |
| 2.2 | Agenerateor `yes:default` | [types](#local-sources) | UNSUPPORTED | Partial. Guidance overlay and override limits, layer count unclear. |
| 2.2 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 2.2 | MCP `yes` | [link 234](https://modelcontextprotocol.io/specification/2026-07-28/server-features/prompts) | UNSUPPORTED | HTTP 404. |
| 2.2 | AI Town `yes` | [link 135](https://github.com/a16z-infra/ai-town/blob/main/data/characters.ts) | CORRECT | Character identities. |
| 2.2 | Generative Agents `yes` | [link 171](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/persona.py) | UNSUPPORTED | Partial. Persona loads scratch data, prompt design indirect. |
| 2.2 | Concordia `yes` | [link 154](https://github.com/google-deepmind/concordia/blob/main/concordia/typing/prefab.py) | UNSUPPORTED | Partial. Prefab description and parameters only. |
| 2.2 | TinyTroupe `yes` | [link 177](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/agent/tiny_person.py) | CORRECT | Persona specification and fragment import. |
| 2.2 | OASIS `yes` | [link 124](https://docs.oasis.camel-ai.org/) | UNSUPPORTED | No UserInfo definition. |

</details>

<details>
<summary>2.6 Configure short-term or session state · 21 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 2.6 | Vercel `partial` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | CORRECT | Runtime context and messages. |
| 2.6 | OpenAI SDK `yes` | [link 245](https://openai.github.io/openai-agents-python/context_management/) | UNSUPPORTED | HTTP 404. |
| 2.6 | LangGraph `yes` | [link 83](https://docs.langchain.com/oss/python/langgraph/persistence) | UNSUPPORTED | Partial. Checkpointed state, missing TranscriptChannel. |
| 2.6 | Mastra `yes` | [link 223](https://mastra.ai/docs/memory/working-memory) | UNSUPPORTED | Partial. Working memory and scope, missing RequestContext. |
| 2.6 | ADK `yes` | [link 197](https://google.github.io/adk-docs/sessions/) | UNSUPPORTED | Partial. Session state overview lacks prefix rules. |
| 2.6 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | Dependencies and history. |
| 2.6 | CrewAI `yes` | [link 40](https://docs.crewai.com/concepts/flows) | UNSUPPORTED | Partial. Flow state, separate Crew claim thin. |
| 2.6 | Dify `yes:advanced` | [link 60](https://docs.dify.ai/en/use-dify/workflow/variable-assigner) | UNSUPPORTED | HTTP 404. |
| 2.6 | Langflow `yes:advanced` | [link 103](https://docs.langflow.org/tutorial-session-id) | UNSUPPORTED | HTTP 404. |
| 2.6 | Flowise `yes:mixed` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 2.6 | n8n `yes:mixed` | [link 109](https://docs.n8n.io/build/data-tables/) | UNSUPPORTED | HTTP 404. |
| 2.6 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Start and Set state. |
| 2.6 | Copilot Studio `yes:advanced` | [link 207](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-variables) | CORRECT | Variable scopes. |
| 2.6 | Custom GPTs `partial:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | No memory exclusion. |
| 2.6 | Claude `yes:advanced` | [link 268](https://support.claude.com/en/articles/11817273-use-claude-s-chat-search-and-memory-to-build-on-previous-context) | WRONG | Account memory can cross project boundary. |
| 2.6 | Agenerateor `yes:default` | [types](#local-sources) | CORRECT | Stage read and write scope. |
| 2.6 | A2A `yes` | [link 3](https://a2a-protocol.org/latest/life-of-a-task/) | UNSUPPORTED | HTTP 404. |
| 2.6 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 2.6 | AI Town `yes` | [link 131](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/schema.ts) | CORRECT | World and conversation state. |
| 2.6 | Generative Agents `yes` | [link 170](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/memory_structures/scratch.py) | CORRECT | Scratch class. |
| 2.6 | Concordia `yes` | [link 152](https://github.com/google-deepmind/concordia/blob/main/concordia/prefabs/simulation/generic.py) | UNSUPPORTED | Partial. Memory banks, no LastNObservations. |
| 2.6 | TinyTroupe `yes` | [link 177](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/agent/tiny_person.py) | CORRECT | EpisodicMemory. |
| 2.6 | OASIS `yes` | [link 141](https://github.com/camel-ai/oasis/blob/main/oasis/social_agent/agent.py) | CORRECT | ChatAgent memory access. |

</details>

<details>
<summary>3.1 Call tools · 21 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 3.1 | Vercel `yes` | [link 15](https://ai-sdk.dev/docs/ai-sdk-core/tool-calling) | UNSUPPORTED | HTTP 404. |
| 3.1 | OpenAI SDK `yes` | [link 244](https://openai.github.io/openai-agents-python/agents/) | UNSUPPORTED | Partial. Loop default, no named concurrency setting. |
| 3.1 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | UNSUPPORTED | No ToolNode parallelism. |
| 3.1 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | UNSUPPORTED | Partial. Tool use, missing both loop options. |
| 3.1 | ADK `yes` | [link 163](https://github.com/google/adk-python/blob/main/src/google/adk/agents/run_config.py) | UNSUPPORTED | Partial. Tool pool, retry plugin missing. |
| 3.1 | Pydantic `yes` | [link 190](https://github.com/pydantic/pydantic-ai) | UNSUPPORTED | README omits gather and retry default. |
| 3.1 | CrewAI `yes` | [link 42](https://docs.crewai.com/concepts/tools) | UNSUPPORTED | Partial. Async tools and usage cap, decision tools unclear. |
| 3.1 | Dify `yes:default` | [link 55](https://docs.dify.ai/en/use-dify/workflow/agent) | UNSUPPORTED | HTTP 404. |
| 3.1 | Langflow `yes:default` | [link 104](https://docs.langflow.org/use-langflow-agents) | UNSUPPORTED | HTTP 404. |
| 3.1 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 3.1 | n8n `yes:default` | [link 114](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.agent/) | UNSUPPORTED | HTTP 404. |
| 3.1 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. Tools, no loop semantics. |
| 3.1 | Copilot Studio `yes:mixed` | [link 201](https://learn.microsoft.com/en-us/microsoft-copilot-studio/advanced-generative-orchestration) | UNSUPPORTED | HTTP 404. |
| 3.1 | Custom GPTs `yes:mixed` | [link 260](https://platform.openai.com/docs/actions/production) | CORRECT | 45 seconds and character limits. |
| 3.1 | Claude `yes:mixed` | [link 269](https://support.claude.com/en/articles/12512180-use-skills-in-claude) | UNSUPPORTED | Skill activation does not describe a calling loop. |
| 3.1 | Agenerateor `yes:default` | [README](#local-sources) | CORRECT | Single grounding tool and backend mail. |
| 3.1 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.1 | MCP `yes` | [link 235](https://modelcontextprotocol.io/specification/2026-07-28/server-features/tools) | UNSUPPORTED | HTTP 404. |
| 3.1 | AI Town `partial` | [link 128](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/agentInputs.ts) | CORRECT | Fixed completion handlers. |
| 3.1 | Generative Agents `partial` | [link 169](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/cognitive_modules/execute.py) | CORRECT | Fixed movement execution. |
| 3.1 | Concordia `yes` | [link 148](https://github.com/google-deepmind/concordia/blob/main/concordia/document/interactive_document_tools.py) | CORRECT | InteractiveDocumentWithTools. |
| 3.1 | TinyTroupe `yes` | [link 182](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/tools/tiny_tool.py) | UNSUPPORTED | Partial. process_action exists, TinyToolUse unshown. |
| 3.1 | OASIS `yes` | [link 124](https://docs.oasis.camel-ai.org/) | UNSUPPORTED | No Channel action loop. |

</details>

<details>
<summary>3.2 Connect MCP (client and server) · 18 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 3.2 | Vercel `yes` | [link 12](https://ai-sdk.dev/docs/ai-sdk-core/mcp) | UNSUPPORTED | HTTP 404. |
| 3.2 | OpenAI SDK `yes` | [link 249](https://openai.github.io/openai-agents-python/model_context_protocol_mcp/) | UNSUPPORTED | HTTP 404. |
| 3.2 | LangGraph `yes` | [link 74](https://docs.langchain.com/langsmith/agent-server) | UNSUPPORTED | Partial. Server exposure only. |
| 3.2 | Mastra `yes` | [link 222](https://mastra.ai/docs/mcp) | UNSUPPORTED | HTTP 404. |
| 3.2 | ADK `yes` | [link 198](https://google.github.io/adk-docs/tools/mcp-tools/) | WRONG | Toolset and agent server both documented. |
| 3.2 | Pydantic `yes` | [link 24](https://ai.pydantic.dev/mcp/) | WRONG | Client and use within servers. |
| 3.2 | CrewAI `yes` | [link 39](https://docs.crewai.com/concepts/agents) | UNSUPPORTED | Neither named MCP API shown. |
| 3.2 | Dify `yes:advanced` | [link 45](https://docs.dify.ai/developer-resources/mcp-server) | UNSUPPORTED | HTTP 404. |
| 3.2 | Langflow `yes:mixed` | [link 100](https://docs.langflow.org/mcp-server) | CORRECT | Auto-registration, Chat Output and transport. |
| 3.2 | Flowise `yes:advanced` | [link 69](https://docs.flowiseai.com/tutorials/tools-mcp) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 3.2 | n8n `yes:advanced` | [link 120](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.mcpservertrigger/) | UNSUPPORTED | HTTP 404. |
| 3.2 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. MCP node only. |
| 3.2 | Copilot Studio `yes:advanced` | [link 202](https://learn.microsoft.com/en-us/microsoft-copilot-studio/advanced-mcp) | UNSUPPORTED | HTTP 404. |
| 3.2 | Copilot Studio `yes:advanced` | [link 186](https://github.com/microsoft/copilot-studio-mcp/blob/main/LICENSE) | UNSUPPORTED | License only. |
| 3.2 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | Claude `yes:mixed` | [link 267](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) | UNSUPPORTED | Partial. Remote connectors, API coverage unclear. |
| 3.2 | Agenerateor `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | MCP `yes` | [link 236](https://modelcontextprotocol.io/specification/2026-07-28/transports/overview) | UNSUPPORTED | HTTP 404. |
| 3.2 | AI Town `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | Concordia `yes` | [link 159](https://github.com/google-deepmind/concordia/tree/main/concordia/contrib/tools/mcp) | CORRECT | MCP integration directory. |
| 3.2 | TinyTroupe `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.2 | OASIS `yes` | [link 37](https://docs.camel-ai.org/) | UNSUPPORTED | CAMEL overview lacks toolkit bridge. |

</details>

<details>
<summary>3.3 Request human approval (HITL) · 23 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 3.3 | Vercel `yes` | [link 15](https://ai-sdk.dev/docs/ai-sdk-core/tool-calling) | UNSUPPORTED | HTTP 404. |
| 3.3 | OpenAI SDK `yes` | [link 248](https://openai.github.io/openai-agents-python/human_in_the_loop/) | CORRECT | Approval, rejection and opt-in examples. |
| 3.3 | OpenAI SDK `yes` | [link 240](https://openai.github.io/openai-agents-js/human-in-the-loop/) | UNSUPPORTED | HTTP 404. |
| 3.3 | LangGraph `yes` | [link 82](https://docs.langchain.com/oss/python/langgraph/interrupts) | UNSUPPORTED | Partial. Interrupts and resume, middleware unshown. |
| 3.3 | Mastra `yes` | [link 229](https://mastra.ai/docs/workflows/suspend-and-resume) | UNSUPPORTED | Partial. Workflow suspension, tool flag unshown. |
| 3.3 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | Confirmation classes absent. |
| 3.3 | Pydantic `yes` | [link 30](https://ai.pydantic.dev/tools-toolsets/deferred-tools/) | CORRECT | Deferred requests and results. |
| 3.3 | CrewAI `yes` | [link 43](https://docs.crewai.com/how-to/human-feedback-in-flows) | UNSUPPORTED | Redirects to CrewAI home. |
| 3.3 | Dify `yes:advanced` | [link 57](https://docs.dify.ai/en/use-dify/workflow/human-input) | UNSUPPORTED | HTTP 404. |
| 3.3 | Langflow `yes:advanced` | [link 99](https://docs.langflow.org/human-in-the-loop) | CORRECT | Human Input and per-tool gates. |
| 3.3 | Flowise `yes:advanced` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 3.3 | n8n `yes:advanced` | [link 106](https://docs.n8n.io/build/advanced/langchain/human-in-the-loop/) | UNSUPPORTED | HTTP 404. |
| 3.3 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Human approval before a tool call. |
| 3.3 | Copilot Studio `yes:advanced` | [link 203](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agent-flows-overview) | UNSUPPORTED | HTTP 404. |
| 3.3 | Custom GPTs `yes:mixed` | [link 259](https://platform.openai.com/docs/actions/getting-started) | UNSUPPORTED | Partial. Action setup, flag specified on production page. |
| 3.3 | Claude `yes:default` | [link 267](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) | UNSUPPORTED | Partial. Approvals and exceptions for research. |
| 3.3 | Agenerateor `yes:default` | [types](#local-sources) | CORRECT | Frozen payload, hash and confirmation. |
| 3.3 | A2A `yes` | [link 3](https://a2a-protocol.org/latest/life-of-a-task/) | UNSUPPORTED | HTTP 404. |
| 3.3 | MCP `yes` | [link 233](https://modelcontextprotocol.io/specification/2026-07-28/client-features/elicitation) | UNSUPPORTED | HTTP 404. |
| 3.3 | AI Town `partial` | [link 127](https://github.com/a16z-infra/ai-town/blob/main/README.md) | UNSUPPORTED | Game overview lacks a decision gate. |
| 3.3 | Generative Agents `partial` | [link 32](https://arxiv.org/abs/2304.03442) | UNSUPPORTED | Partial. Human interaction only. |
| 3.3 | Concordia `partial` | [link 149](https://github.com/google-deepmind/concordia/blob/main/concordia/environment/step_controller.py) | UNSUPPORTED | Partial. User step control only. |
| 3.3 | TinyTroupe `partial` | [link 184](https://github.com/microsoft/TinyTroupe/tree/main/tinytroupe/ui) | UNSUPPORTED | Widget listing lacks gate semantics. |
| 3.3 | OASIS `partial` | [link 37](https://docs.camel-ai.org/) | UNSUPPORTED | ManualAction absent. |

</details>

<details>
<summary>3.4 Enforce guardrails · 21 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 3.4 | Vercel `partial` | [link 13](https://ai-sdk.dev/docs/ai-sdk-core/middleware) | CORRECT | Custom filtering middleware. |
| 3.4 | OpenAI SDK `yes` | [link 246](https://openai.github.io/openai-agents-python/guardrails/) | CORRECT | Tripwires and guardrails. |
| 3.4 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | UNSUPPORTED | No PII middleware. |
| 3.4 | Mastra `yes` | [link 219](https://mastra.ai/docs/agents/guardrails) | CORRECT | Detectors and abort. |
| 3.4 | ADK `yes` | [link 193](https://google.github.io/adk-docs/callbacks/plugins/) | UNSUPPORTED | HTTP 404. |
| 3.4 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | Output validation and limits. |
| 3.4 | CrewAI `yes` | [link 41](https://docs.crewai.com/concepts/tasks) | UNSUPPORTED | Partial. Retry default matches, named hallucination class missing. |
| 3.4 | Dify `yes:advanced` | [link 64](https://docs.dify.ai/use-dify/workflow/app-toolkit/sensitive-content-moderation) | UNSUPPORTED | HTTP 404. |
| 3.4 | Langflow `yes:advanced` | [link 91](https://docs.langflow.org/component-guardrails) | UNSUPPORTED | HTTP 404. |
| 3.4 | Langflow `yes:advanced` | [link 93](https://docs.langflow.org/component-policies) | UNSUPPORTED | HTTP 404. |
| 3.4 | Flowise `yes:advanced` | [link 67](https://docs.flowiseai.com/integrations/langchain/moderation) | CORRECT | Moderation nodes. |
| 3.4 | n8n `yes:advanced` | [link 119](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.guardrails/) | UNSUPPORTED | HTTP 404. |
| 3.4 | Agent Builder `yes:mixed` | [link 264](https://platform.openai.com/docs/guides/guardrails) | UNSUPPORTED | HTTP 404. |
| 3.4 | Copilot Studio `yes:advanced` | [link 216](https://learn.microsoft.com/en-us/microsoft-copilot-studio/security-and-governance) | UNSUPPORTED | Partial. Governance controls, universal enforcement unclear. |
| 3.4 | Custom GPTs `partial:default` | [link 237](https://openai.com/policies/terms-of-use) | UNSUPPORTED | Terms prescribe conduct, no runtime evidence. |
| 3.4 | Claude `partial:default` | [link 255](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview) | WRONG | Network isolation varies by surface. |
| 3.4 | Agenerateor `yes:default` | [README and types](#local-sources) | CORRECT | PII flags and unconditional grounding redaction. |
| 3.4 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.4 | MCP `partial` | [link 233](https://modelcontextprotocol.io/specification/2026-07-28/client-features/elicitation) | UNSUPPORTED | HTTP 404. |
| 3.4 | AI Town `partial` | [link 130](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/inputs.ts) | UNSUPPORTED | Map imports handlers without invariant logic. |
| 3.4 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 3.4 | Concordia `yes` | [link 157](https://github.com/google-deepmind/concordia/tree/main/concordia/components/game_master) | UNSUPPORTED | Partial. Event resolution file only. |
| 3.4 | TinyTroupe `yes` | [link 176](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/agent/action_generator.py) | UNSUPPORTED | Partial. Constructor differs from configured agent defaults. |
| 3.4 | OASIS `partial` | [link 37](https://docs.camel-ai.org/) | UNSUPPORTED | No OASIS allowlist. |

</details>

<details>
<summary>4.2 Stream output · 19 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 4.2 | Vercel `yes` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | CORRECT | Streaming response helper. |
| 4.2 | OpenAI SDK `yes` | [link 253](https://openai.github.io/openai-agents-python/streaming/) | UNSUPPORTED | Partial. Python stream only. |
| 4.2 | LangGraph `yes` | [link 84](https://docs.langchain.com/oss/python/langgraph/streaming) | WRONG | Seven modes. |
| 4.2 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | UNSUPPORTED | Partial. Agent stream only. |
| 4.2 | ADK `yes` | [link 163](https://github.com/google/adk-python/blob/main/src/google/adk/agents/run_config.py) | UNSUPPORTED | Partial. NONE, SSE and BIDI, no socket API. |
| 4.2 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | Both streaming methods. |
| 4.2 | CrewAI `yes` | [link 44](https://docs.crewai.com/how-to/streaming-flow-execution) | UNSUPPORTED | Redirects to CrewAI home. |
| 4.2 | Dify `yes:default` | [link 47](https://docs.dify.ai/en/guides/api-overview/get-started-with-the-dify-api) | UNSUPPORTED | Redirects to docs index. |
| 4.2 | Langflow `yes:default` | [link 98](https://docs.langflow.org/cookbook-workflow-api) | UNSUPPORTED | HTTP 404. |
| 4.2 | Flowise `yes:default` | [link 73](https://docs.flowiseai.com/using-flowise/streaming) | CORRECT | Opt-in SSE prediction. |
| 4.2 | n8n `yes:advanced` | [link 111](https://docs.n8n.io/build/workflow-features/streaming/) | UNSUPPORTED | HTTP 404. |
| 4.2 | Agent Builder `yes:default` | [link 263](https://platform.openai.com/docs/guides/chatkit) | UNSUPPORTED | No explicit SSE claim. |
| 4.2 | Copilot Studio `yes:default` | [link 215](https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication-connect-bot-to-web-channels) | UNSUPPORTED | Partial. Channels, WebSocket claim missing. |
| 4.2 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | No streaming default. |
| 4.2 | Claude `yes:default` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | UNSUPPORTED | No streaming default. |
| 4.2 | Agenerateor `partial:default` | [README](#local-sources) | CORRECT | Live Voice and ordinary text API. |
| 4.2 | A2A `yes` | [link 5](https://a2a-protocol.org/latest/streaming-and-asynchronous-operations/) | UNSUPPORTED | HTTP 404. |
| 4.2 | MCP `yes` | [link 236](https://modelcontextprotocol.io/specification/2026-07-28/transports/overview) | UNSUPPORTED | HTTP 404. |
| 4.2 | AI Town `yes` | [link 126](https://github.com/a16z-infra/ai-town/blob/main/ARCHITECTURE.md) | CORRECT | Subscriptions to state changes. |
| 4.2 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 4.2 | Concordia `partial` | [link 156](https://github.com/google-deepmind/concordia/releases/tag/v2.4.0) | CORRECT | Step callback. |
| 4.2 | TinyTroupe `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 4.2 | OASIS `no` | — | UNSUPPORTED | No direct evidence for exclusion. |

</details>

<details>
<summary>4.3 Send input · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 4.3 | Vercel `yes` | [link 16](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot) | UNSUPPORTED | Partial. sendMessage, approval method missing. |
| 4.3 | OpenAI SDK `yes` | [link 252](https://openai.github.io/openai-agents-python/sessions/) | CORRECT | Session history and manual continuation. |
| 4.3 | LangGraph `yes` | [link 86](https://docs.langchain.com/oss/python/langgraph/use-time-travel) | CORRECT | Threads, resume and state edits. |
| 4.3 | Mastra `yes` | [link 229](https://mastra.ai/docs/workflows/suspend-and-resume) | UNSUPPORTED | Partial. Resume only. |
| 4.3 | ADK `yes` | [link 196](https://google.github.io/adk-docs/runtime/) | UNSUPPORTED | Runtime overview lacks both input APIs. |
| 4.3 | Pydantic `yes` | [link 25](https://ai.pydantic.dev/message-history/) | UNSUPPORTED | Partial. History only. |
| 4.3 | CrewAI `yes` | [link 43](https://docs.crewai.com/how-to/human-feedback-in-flows) | UNSUPPORTED | Redirects to CrewAI home. |
| 4.3 | Dify `yes:default` | [link 47](https://docs.dify.ai/en/guides/api-overview/get-started-with-the-dify-api) | UNSUPPORTED | Redirects to docs index. |
| 4.3 | Langflow `yes:default` | [link 101](https://docs.langflow.org/playground) | UNSUPPORTED | HTTP 404. |
| 4.3 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 4.3 | n8n `yes:default` | [link 117](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.chattrigger/) | UNSUPPORTED | HTTP 404. |
| 4.3 | Agent Builder `yes:default` | [link 263](https://platform.openai.com/docs/guides/chatkit) | UNSUPPORTED | Partial. Threads, historical Preview unverified. |
| 4.3 | Copilot Studio `yes:default` | [link 215](https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication-connect-bot-to-web-channels) | CORRECT | Test and web channel access. |
| 4.3 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | CORRECT | Conversation preview. |
| 4.3 | Claude `yes:default` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | CORRECT | Project chats. |
| 4.3 | Agenerateor `yes:default` | [README](#local-sources) | CORRECT | Session ID, chat and ignored context. |
| 4.3 | A2A `yes` | [link 3](https://a2a-protocol.org/latest/life-of-a-task/) | UNSUPPORTED | HTTP 404. |
| 4.3 | MCP `yes` | [link 232](https://modelcontextprotocol.io/specification/2026-07-28/changelog) | CORRECT | MRTR state and input responses. |
| 4.3 | AI Town `yes` | [link 130](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/inputs.ts) | UNSUPPORTED | Partial. Handler maps without specific commands. |
| 4.3 | Generative Agents `yes` | [link 172](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/reverie.py) | UNSUPPORTED | Partial. Analysis chat and whisper history, world edit unclear. |
| 4.3 | Concordia `yes` | [link 160](https://github.com/google-deepmind/concordia/tree/main/examples/project_editor) | UNSUPPORTED | HTTP 404. |
| 4.3 | TinyTroupe `yes` | [link 181](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/steering/intervention.py) | UNSUPPORTED | Partial. Intervention effects, other methods missing. |
| 4.3 | OASIS `yes` | [link 37](https://docs.camel-ai.org/) | UNSUPPORTED | No manual action evidence. |

</details>

<details>
<summary>4.4 Pause and resume run · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 4.4 | Vercel `partial` | [link 9](https://ai-sdk.dev/docs/agents/workflow-agent) | CORRECT | Approval suspension and replay. |
| 4.4 | OpenAI SDK `yes` | [link 248](https://openai.github.io/openai-agents-python/human_in_the_loop/) | CORRECT | RunState serialization. |
| 4.4 | LangGraph `yes` | [link 82](https://docs.langchain.com/oss/python/langgraph/interrupts) | CORRECT | Interrupt, resume and replay. |
| 4.4 | Mastra `yes` | [link 229](https://mastra.ai/docs/workflows/suspend-and-resume) | CORRECT | Step snapshot and resume. |
| 4.4 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | No resumability flag. |
| 4.4 | Pydantic `yes` | [link 20](https://ai.pydantic.dev/durable_execution/overview/) | UNSUPPORTED | Partial. Durable waiting, named APIs missing. |
| 4.4 | CrewAI `yes` | [link 40](https://docs.crewai.com/concepts/flows) | CORRECT | Persist and human feedback. |
| 4.4 | Dify `yes:advanced` | [link 63](https://docs.dify.ai/guides/workflow/human-input-api) | UNSUPPORTED | HTTP 404. |
| 4.4 | Langflow `yes:advanced` | [link 88](https://docs.langflow.org/api-workflow) | UNSUPPORTED | HTTP 404. |
| 4.4 | Flowise `yes:advanced` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 4.4 | n8n `yes:advanced` | [link 110](https://docs.n8n.io/build/executions/wait/) | UNSUPPORTED | HTTP 404. |
| 4.4 | Agent Builder `yes:default` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. Approval only. |
| 4.4 | Copilot Studio `yes:advanced` | [link 203](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agent-flows-overview) | UNSUPPORTED | HTTP 404. |
| 4.4 | Custom GPTs `partial:default` | [link 259](https://platform.openai.com/docs/actions/getting-started) | UNSUPPORTED | Action guide misses persisted suspension. |
| 4.4 | Claude `partial:default` | [link 270](https://support.claude.com/en/articles/9517075-what-are-projects) | UNSUPPORTED | Partial. Threads continue in background. |
| 4.4 | Agenerateor `yes:default` | [types](#local-sources) | CORRECT | Persisted pending state and write barrier. |
| 4.4 | A2A `yes` | [link 3](https://a2a-protocol.org/latest/life-of-a-task/) | UNSUPPORTED | HTTP 404. |
| 4.4 | MCP `yes` | [link 232](https://modelcontextprotocol.io/specification/2026-07-28/changelog) | CORRECT | MRTR and optional tasks. |
| 4.4 | AI Town `yes` | [link 133](https://github.com/a16z-infra/ai-town/blob/main/convex/testing.ts) | UNSUPPORTED | Partial. Manual stop and resume only. |
| 4.4 | Generative Agents `yes` | [link 166](https://github.com/joonspk-research/generative_agents/blob/main/README.md) | CORRECT | Save and restart from fork. |
| 4.4 | Concordia `yes` | [link 149](https://github.com/google-deepmind/concordia/blob/main/concordia/environment/step_controller.py) | WRONG | Starts paused. |
| 4.4 | TinyTroupe `partial` | [link 179](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/control.py) | UNSUPPORTED | Partial. Cached transaction control. |
| 4.4 | OASIS `partial` | [link 140](https://github.com/camel-ai/oasis/blob/main/oasis/environment/env.py) | CORRECT | Manual stepping. |

</details>

<details>
<summary>4.5 Cancel run · 21 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 4.5 | Vercel `yes` | [link 11](https://ai-sdk.dev/docs/ai-sdk-core/generating-text) | UNSUPPORTED | AbortSignal absent from page. |
| 4.5 | OpenAI SDK `yes` | [link 253](https://openai.github.io/openai-agents-python/streaming/) | UNSUPPORTED | Partial. Python cancel, JS unverified. |
| 4.5 | LangGraph `yes` | [link 74](https://docs.langchain.com/langsmith/agent-server) | UNSUPPORTED | Partial. Server cancellation only. |
| 4.5 | Mastra `yes` | [link 228](https://mastra.ai/docs/workflows/reference/run-cancel) | UNSUPPORTED | HTTP 404. |
| 4.5 | ADK `yes` | [link 161](https://github.com/google/adk-python) | UNSUPPORTED | No task cleanup description. |
| 4.5 | Pydantic `yes` | [link 19](https://ai.pydantic.dev/agents/) | CORRECT | RunCancelled and partial messages. |
| 4.5 | CrewAI `partial` | [link 145](https://github.com/crewAIInc/crewAI) | UNSUPPORTED | README supplies no linked cancellation issue. |
| 4.5 | Dify `yes:default` | [link 46](https://docs.dify.ai/en/api-reference/workflow-run/stop-workflow-task) | UNSUPPORTED | HTTP 404. |
| 4.5 | Langflow `yes:advanced` | [link 88](https://docs.langflow.org/api-workflow) | UNSUPPORTED | HTTP 404. |
| 4.5 | Flowise `partial:advanced` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 4.5 | n8n `yes:default` | [link 112](https://docs.n8n.io/build/workflows/workflow-settings/) | UNSUPPORTED | HTTP 404. |
| 4.5 | Agent Builder `yes:advanced` | [link 263](https://platform.openai.com/docs/guides/chatkit) | UNSUPPORTED | No cancel route. |
| 4.5 | Copilot Studio `partial:default` | [link 205](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-create-agent-customer-conversation) | UNSUPPORTED | HTTP 404. |
| 4.5 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | No Stop button evidence. |
| 4.5 | Claude `yes:default` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | UNSUPPORTED | No Stop button evidence. |
| 4.5 | Agenerateor `no` | [types](#local-sources) | UNSUPPORTED | Partial. Declining a handoff does not establish API absence. |
| 4.5 | A2A `yes` | [link 4](https://a2a-protocol.org/latest/specification/) | UNSUPPORTED | Partial. CancelTask, unclear SSE disconnect requirement. |
| 4.5 | MCP `yes` | [link 232](https://modelcontextprotocol.io/specification/2026-07-28/changelog) | UNSUPPORTED | No cancellation methods in changelog. |
| 4.5 | AI Town `yes` | [link 133](https://github.com/a16z-infra/ai-town/blob/main/convex/testing.ts) | UNSUPPORTED | Partial. World stop only. |
| 4.5 | Generative Agents `partial` | [link 166](https://github.com/joonspk-research/generative_agents/blob/main/README.md) | WRONG | Exit after step command returns. |
| 4.5 | Concordia `yes` | [link 149](https://github.com/google-deepmind/concordia/blob/main/concordia/environment/step_controller.py) | UNSUPPORTED | Partial. stop exists, no TERMINATE enum. |
| 4.5 | TinyTroupe `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 4.5 | OASIS `partial` | [link 140](https://github.com/camel-ai/oasis/blob/main/oasis/environment/env.py) | UNSUPPORTED | Partial. Environment shutdown only. |

</details>

<details>
<summary>5.2 Save and restore checkpoints · 20 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 5.2 | Vercel `partial` | [link 9](https://ai-sdk.dev/docs/agents/workflow-agent) | CORRECT | Durable workflow steps after selecting WorkflowAgent. |
| 5.2 | OpenAI SDK `partial` | [link 248](https://openai.github.io/openai-agents-python/human_in_the_loop/) | UNSUPPORTED | Partial. RunState capture, exclusivity unproven. |
| 5.2 | LangGraph `yes` | [link 86](https://docs.langchain.com/oss/python/langgraph/use-time-travel) | CORRECT | Fork and replay from checkpoints. |
| 5.2 | Mastra `yes` | [link 229](https://mastra.ai/docs/workflows/suspend-and-resume) | CORRECT | Saved workflow snapshot. |
| 5.2 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | No rewind or checkpoint flag. |
| 5.2 | Pydantic `yes` | [link 23](https://ai.pydantic.dev/graph/) | UNSUPPORTED | Graph overview omits both persistence APIs. |
| 5.2 | CrewAI `yes` | [link 40](https://docs.crewai.com/concepts/flows) | CORRECT | Persistence and state fork. |
| 5.2 | Dify `partial:advanced` | [link 57](https://docs.dify.ai/en/use-dify/workflow/human-input) | UNSUPPORTED | HTTP 404. |
| 5.2 | Langflow `yes:advanced` | [link 99](https://docs.langflow.org/human-in-the-loop) | UNSUPPORTED | Partial. HITL checkpoint only. |
| 5.2 | Flowise `yes:advanced` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 5.2 | n8n `yes:advanced` | [link 110](https://docs.n8n.io/build/executions/wait/) | UNSUPPORTED | HTTP 404. |
| 5.2 | Agent Builder `partial:default` | [link 261](https://platform.openai.com/docs/guides/agent-builder) | UNSUPPORTED | Retirement notice only. |
| 5.2 | Copilot Studio `yes:advanced` | [link 203](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agent-flows-overview) | UNSUPPORTED | HTTP 404. |
| 5.2 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.2 | Claude `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.2 | Agenerateor `yes:default` | [types](#local-sources) | UNSUPPORTED | Partial. Durable pending action, per-turn D1 format unclear. |
| 5.2 | A2A `partial` | [link 4](https://a2a-protocol.org/latest/specification/) | UNSUPPORTED | Task retrieval lacks step restoration. |
| 5.2 | MCP `partial` | [link 232](https://modelcontextprotocol.io/specification/2026-07-28/changelog) | UNSUPPORTED | Task extension lacks step restoration. |
| 5.2 | AI Town `yes` | [link 126](https://github.com/a16z-infra/ai-town/blob/main/ARCHITECTURE.md) | UNSUPPORTED | Partial. One step per second, history concerns movement. |
| 5.2 | Generative Agents `yes` | [link 166](https://github.com/joonspk-research/generative_agents/blob/main/README.md) | CORRECT | Saved simulation restart. |
| 5.2 | Concordia `yes` | [link 152](https://github.com/google-deepmind/concordia/blob/main/concordia/prefabs/simulation/generic.py) | CORRECT | Optional checkpoint path and restore. |
| 5.2 | TinyTroupe `yes` | [link 179](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/control.py) | CORRECT | JSON cache and checkpoint. |
| 5.2 | OASIS `partial` | [link 143](https://github.com/camel-ai/oasis/blob/main/oasis/social_platform/database.py) | UNSUPPORTED | SQLite schema alone. |

</details>

<details>
<summary>5.3 Configure durability and retries · 16 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 5.3 | Vercel `yes` | [link 9](https://ai-sdk.dev/docs/agents/workflow-agent) | UNSUPPORTED | Partial. Replay and tool retries, model and stream counts unverified. |
| 5.3 | OpenAI SDK `partial` | [link 251](https://openai.github.io/openai-agents-python/running-agents/) | UNSUPPORTED | HTTP 404. |
| 5.3 | LangGraph `yes` | [link 79](https://docs.langchain.com/oss/python/langgraph/fault-tolerance) | CORRECT | Opt-in retry parameters. |
| 5.3 | Mastra `yes` | [link 227](https://mastra.ai/docs/workflows/error-handling) | UNSUPPORTED | Partial. retryConfig, no zero default or engine list. |
| 5.3 | ADK `partial` | [link 6](https://adk.dev/) | UNSUPPORTED | No retry or resume settings. |
| 5.3 | Pydantic `yes` | [link 20](https://ai.pydantic.dev/durable_execution/overview/) | UNSUPPORTED | Partial. Ten engines, validation count missing. |
| 5.3 | CrewAI `partial` | [link 145](https://github.com/crewAIInc/crewAI) | UNSUPPORTED | README misses retry counts. |
| 5.3 | Dify `yes:advanced` | [link 56](https://docs.dify.ai/en/use-dify/workflow/error-handling) | UNSUPPORTED | HTTP 404. |
| 5.3 | Langflow `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | Flowise `partial:advanced` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 5.3 | n8n `yes:advanced` | [link 122](https://docs.n8n.io/integrations/builtin/node-parameters/retry-on-fail/) | UNSUPPORTED | HTTP 404. |
| 5.3 | Agent Builder `partial:advanced` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Continue on error absent. |
| 5.3 | Copilot Studio `yes:advanced` | [link 203](https://learn.microsoft.com/en-us/microsoft-copilot-studio/agent-flows-overview) | UNSUPPORTED | HTTP 404. |
| 5.3 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | Claude `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | Agenerateor `partial:default` | [types](#local-sources) | CORRECT | Claim lease, idempotency and unknown barrier. |
| 5.3 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | AI Town `partial` | [link 126](https://github.com/a16z-infra/ai-town/blob/main/ARCHITECTURE.md) | UNSUPPORTED | Partial. Atomic step writes only. |
| 5.3 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 5.3 | Concordia `partial` | [link 151](https://github.com/google-deepmind/concordia/blob/main/concordia/language_model/retry_wrapper.py) | CORRECT | RetryLanguageModel. |
| 5.3 | TinyTroupe `partial` | [link 178](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/config.ini) | CORRECT | Attempts, waits and exponential backoff. |
| 5.3 | OASIS `partial` | [link 140](https://github.com/camel-ai/oasis/blob/main/oasis/environment/env.py) | UNSUPPORTED | Concurrency gate only. |

</details>

<details>
<summary>6.1 Simulate runs and users · 20 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 6.1 | Vercel `partial` | [link 14](https://ai-sdk.dev/docs/ai-sdk-core/testing) | CORRECT | Mock model and simulated stream. |
| 6.1 | OpenAI SDK `partial` | [link 243](https://openai.github.io/openai-agents-python/) | UNSUPPORTED | Overview lacks named mocks. |
| 6.1 | LangGraph `commercial` | [link 75](https://docs.langchain.com/langsmith/evaluation) | UNSUPPORTED | Partial. Live debugging, user simulator unshown. |
| 6.1 | Mastra `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.1 | ADK `yes` | [link 195](https://google.github.io/adk-docs/evaluation/) | UNSUPPORTED | HTTP 404. |
| 6.1 | Pydantic `partial` | [link 28](https://ai.pydantic.dev/testing/) | CORRECT | TestModel and FunctionModel. |
| 6.1 | CrewAI `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.1 | Dify `yes:default` | [link 59](https://docs.dify.ai/en/use-dify/workflow/single-node) | UNSUPPORTED | HTTP 404. |
| 6.1 | Langflow `yes:default` | [link 101](https://docs.langflow.org/playground) | UNSUPPORTED | HTTP 404. |
| 6.1 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 6.1 | n8n `yes:default` | [link 123](https://docs.n8n.io/workflows/nodes/) | UNSUPPORTED | Partial. Node testing, chat and pinning unclear. |
| 6.1 | Agent Builder `yes:default` | [link 261](https://platform.openai.com/docs/guides/agent-builder) | UNSUPPORTED | Retirement notice only. |
| 6.1 | Copilot Studio `yes:default` | [link 205](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-create-agent-customer-conversation) | UNSUPPORTED | HTTP 404. |
| 6.1 | Custom GPTs `yes:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | CORRECT | Preview for eligible GPTs. |
| 6.1 | Claude `yes:default` | [link 271](https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects) | UNSUPPORTED | Project chat alone. |
| 6.1 | Agenerateor `yes:default` | [README and types](#local-sources) | CORRECT | Text fallback and scripted decisions, voice needs key. |
| 6.1 | A2A `partial` | [link 137](https://github.com/a2aproject/a2a-inspector) | CORRECT | Interactive chat and testing. |
| 6.1 | MCP `partial` | [link 188](https://github.com/modelcontextprotocol/inspector) | CORRECT | Interactive inspector. |
| 6.1 | AI Town `yes` | [link 125](https://github.com/a16z-infra/ai-town) | CORRECT | Simulated world. |
| 6.1 | Generative Agents `yes` | [link 32](https://arxiv.org/abs/2304.03442) | CORRECT | Simulated people and interactions. |
| 6.1 | Concordia `yes` | [link 150](https://github.com/google-deepmind/concordia/blob/main/concordia/language_model/no_language_model.py) | CORRECT | NoLanguageModel. |
| 6.1 | TinyTroupe `yes` | [link 35](https://arxiv.org/abs/2507.09788) | CORRECT | Persona simulation. |
| 6.1 | OASIS `yes` | [link 34](https://arxiv.org/abs/2411.11581) | CORRECT | Million-agent simulations. |

</details>

<details>
<summary>6.2 Define test scenarios · 18 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 6.2 | Vercel `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.2 | OpenAI SDK `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.2 | LangGraph `commercial` | [link 76](https://docs.langchain.com/langsmith/evaluation-concepts) | UNSUPPORTED | Partial. Datasets and threads, plan limits unclear. |
| 6.2 | Mastra `partial` | [link 221](https://mastra.ai/docs/evals) | UNSUPPORTED | HTTP 404. |
| 6.2 | ADK `yes` | [link 195](https://google.github.io/adk-docs/evaluation/) | UNSUPPORTED | HTTP 404. |
| 6.2 | Pydantic `yes` | [link 21](https://ai.pydantic.dev/evals/) | CORRECT | Datasets and cases. |
| 6.2 | CrewAI `partial` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | No CLI iteration count. |
| 6.2 | Dify `partial:default` | [link 59](https://docs.dify.ai/en/use-dify/workflow/single-node) | UNSUPPORTED | HTTP 404. |
| 6.2 | Langflow `yes:advanced` | [link 90](https://docs.langflow.org/changelog#langflow-114-released-evaluations-connections-decision-models-and-the-generally-available-workflow-api) | UNSUPPORTED | HTTP 404. |
| 6.2 | Flowise `commercial:default` | [link 72](https://docs.flowiseai.com/using-flowise/evaluations) | CORRECT | Manual and CSV datasets with plan gate. |
| 6.2 | n8n `yes:default` | [link 107](https://docs.n8n.io/build/ai-workflows/evaluations/) | UNSUPPORTED | HTTP 404. |
| 6.2 | Agent Builder `yes:advanced` | [link 262](https://platform.openai.com/docs/guides/agent-evals) | UNSUPPORTED | Partial. Repeatable tests, JSONL feature unshown. |
| 6.2 | Copilot Studio `yes:advanced` | [link 212](https://learn.microsoft.com/en-us/microsoft-copilot-studio/evaluations-about) | UNSUPPORTED | HTTP 404. |
| 6.2 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.2 | Claude `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.2 | Agenerateor `yes:mixed` | [types](#local-sources) | CORRECT | Nine kinds, one or three to five runs. |
| 6.2 | A2A `yes` | [link 138](https://github.com/a2aproject/a2a-tck) | CORRECT | Compatibility test suite. |
| 6.2 | MCP `yes` | [link 187](https://github.com/modelcontextprotocol/conformance) | CORRECT | Named conformance scenarios. |
| 6.2 | AI Town `partial` | [link 136](https://github.com/a16z-infra/ai-town/blob/main/package.json) | UNSUPPORTED | Jest script alone. |
| 6.2 | Generative Agents `yes` | [link 32](https://arxiv.org/abs/2304.03442) | CORRECT | Interviews and two-day simulation. |
| 6.2 | Concordia `yes` | [link 36](https://arxiv.org/abs/2512.03318) | UNSUPPORTED | Partial. Mixed-motive experiments, API unverified. |
| 6.2 | TinyTroupe `yes` | [link 183](https://github.com/microsoft/TinyTroupe/tree/main/tinytroupe/experimentation) | UNSUPPORTED | Partial. Runner listed, factory unshown. |
| 6.2 | OASIS `yes` | [link 124](https://docs.oasis.camel-ai.org/) | UNSUPPORTED | No treatment and control setup. |

</details>

<details>
<summary>6.3 Evaluate outputs and traces · 18 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 6.3 | Vercel `partial` | [link 14](https://ai-sdk.dev/docs/ai-sdk-core/testing) | UNSUPPORTED | Mocks, no decisionModel or tracing evaluation. |
| 6.3 | OpenAI SDK `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.3 | LangGraph `yes` | [link 174](https://github.com/langchain-ai/agentevals) | CORRECT | Trajectory scoring and companion library. |
| 6.3 | Mastra `yes` | [link 224](https://mastra.ai/docs/scorers) | UNSUPPORTED | HTTP 404. |
| 6.3 | ADK `yes` | [link 164](https://github.com/google/adk-python/blob/main/src/google/adk/evaluation/agent_evaluator.py) | UNSUPPORTED | Partial. Evaluation metric key, no EXACT default or optimizer. |
| 6.3 | Pydantic `yes` | [link 21](https://ai.pydantic.dev/evals/) | CORRECT | Judge and span evaluation. |
| 6.3 | CrewAI `yes` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | No test or train commands. |
| 6.3 | Dify `partial:advanced` | [link 53](https://docs.dify.ai/en/use-dify/monitor/annotation-reply) | UNSUPPORTED | Partial. Annotation, no general grading evidence. |
| 6.3 | Langflow `yes:advanced` | [link 90](https://docs.langflow.org/changelog#langflow-114-released-evaluations-connections-decision-models-and-the-generally-available-workflow-api) | UNSUPPORTED | HTTP 404. |
| 6.3 | Flowise `commercial:default` | [link 72](https://docs.flowiseai.com/using-flowise/evaluations) | CORRECT | Scoring methods and plan gate. |
| 6.3 | n8n `yes:default` | [link 108](https://docs.n8n.io/build/ai-workflows/evaluations/quick-evaluations/) | UNSUPPORTED | HTTP 404. |
| 6.3 | Agent Builder `yes:advanced` | [link 266](https://platform.openai.com/docs/guides/trace-grading) | UNSUPPORTED | Partial. Grading retirement only. |
| 6.3 | Copilot Studio `yes:advanced` | [link 211](https://learn.microsoft.com/en-us/microsoft-copilot-studio/evaluation-copilot) | UNSUPPORTED | HTTP 404. |
| 6.3 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.3 | Claude `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.3 | Agenerateor `yes:default` | [types](#local-sources) | CORRECT | Assertions, inconclusive outcome and comparison gate. |
| 6.3 | A2A `yes` | [link 138](https://github.com/a2aproject/a2a-tck) | UNSUPPORTED | Partial. Protocol compliance only. |
| 6.3 | MCP `yes` | [link 187](https://github.com/modelcontextprotocol/conformance) | UNSUPPORTED | Partial. Protocol compliance only. |
| 6.3 | AI Town `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 6.3 | Generative Agents `yes` | [link 32](https://arxiv.org/abs/2304.03442) | CORRECT | TrueSkill comparison and diffusion. |
| 6.3 | Concordia `yes` | [link 157](https://github.com/google-deepmind/concordia/tree/main/concordia/components/game_master) | UNSUPPORTED | Partial. Questionnaire files, measurements unverified. |
| 6.3 | TinyTroupe `yes` | [link 185](https://github.com/microsoft/TinyTroupe/tree/main/tinytroupe/validation) | UNSUPPORTED | Partial. Validators listed, statistics and extractor unclear. |
| 6.3 | OASIS `yes` | [link 139](https://github.com/camel-ai/oasis) | UNSUPPORTED | Partial. Interview action, analysis script missing. |

</details>

<details>
<summary>7.1 Expose API endpoint · 17 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 7.1 | Vercel `partial` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | CORRECT | Route and response helper. |
| 7.1 | OpenAI SDK `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.1 | LangGraph `commercial` | [link 74](https://docs.langchain.com/langsmith/agent-server) | CORRECT | Agent Server APIs. |
| 7.1 | Mastra `yes` | [link 225](https://mastra.ai/docs/server/mastra-server) | UNSUPPORTED | Partial. Hono, port and OpenAPI, client unshown. |
| 7.1 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | Missing deployment commands. |
| 7.1 | Pydantic `yes` | [link 31](https://ai.pydantic.dev/ui/) | UNSUPPORTED | Partial. UI adapters, other methods unshown. |
| 7.1 | CrewAI `commercial` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | Missing AMP endpoint list. |
| 7.1 | Dify `yes:default` | [link 47](https://docs.dify.ai/en/guides/api-overview/get-started-with-the-dify-api) | UNSUPPORTED | Partial. API integration overview only. |
| 7.1 | Langflow `yes:default` | [link 98](https://docs.langflow.org/cookbook-workflow-api) | UNSUPPORTED | HTTP 404. |
| 7.1 | Flowise `yes:default` | [link 65](https://docs.flowiseai.com/api-reference) | UNSUPPORTED | Partial. REST and prediction index, exact route absent. |
| 7.1 | n8n `yes:default` | [link 121](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) | UNSUPPORTED | Partial. Webhook only. |
| 7.1 | Agent Builder `yes:mixed` | [link 261](https://platform.openai.com/docs/guides/agent-builder) | UNSUPPORTED | Retirement notice only. |
| 7.1 | Copilot Studio `yes:advanced` | [link 215](https://learn.microsoft.com/en-us/microsoft-copilot-studio/publication-connect-bot-to-web-channels) | CORRECT | Direct Line web access. |
| 7.1 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.1 | Claude `partial:advanced` | [link 256](https://platform.claude.com/docs/en/build-with-claude/skills-guide) | UNSUPPORTED | Partial. Skill management only. |
| 7.1 | Agenerateor `yes:default` | [README and types](#local-sources) | CORRECT | Runtime endpoints, allowed origins and pinning. |
| 7.1 | A2A `yes` | [link 4](https://a2a-protocol.org/latest/specification/) | CORRECT | RPC and HTTP bindings. |
| 7.1 | MCP `yes` | [link 236](https://modelcontextprotocol.io/specification/2026-07-28/transports/overview) | UNSUPPORTED | HTTP 404. |
| 7.1 | AI Town `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.1 | Generative Agents `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.1 | Concordia `partial` | [link 160](https://github.com/google-deepmind/concordia/tree/main/examples/project_editor) | UNSUPPORTED | HTTP 404. |
| 7.1 | TinyTroupe `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.1 | OASIS `partial` | [link 139](https://github.com/camel-ai/oasis) | UNSUPPORTED | No local agent API demonstrated. |

</details>

<details>
<summary>7.2 Embed UI widget or channel · 20 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 7.2 | Vercel `yes` | [link 16](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot) | UNSUPPORTED | Partial. Chat hook, AI Elements unverified. |
| 7.2 | OpenAI SDK `partial` | [link 189](https://github.com/openai/chatkit-js) | UNSUPPORTED | Partial. Wrapper and CDN, terms unresolved. |
| 7.2 | LangGraph `yes` | [link 78](https://docs.langchain.com/oss/javascript/langgraph/) | UNSUPPORTED | No useStream example. |
| 7.2 | Mastra `partial` | [link 225](https://mastra.ai/docs/server/mastra-server) | UNSUPPORTED | Server page lacks listed adapters. |
| 7.2 | ADK `yes` | [link 6](https://adk.dev/) | UNSUPPORTED | No named UI adapters. |
| 7.2 | Pydantic `yes` | [link 31](https://ai.pydantic.dev/ui/) | UNSUPPORTED | Partial. AG-UI and Vercel adapters only. |
| 7.2 | CrewAI `commercial` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | No Studio embedding. |
| 7.2 | Dify `yes:default` | [link 54](https://docs.dify.ai/en/use-dify/publish/webapp) | UNSUPPORTED | Partial. Automatic web UI, no embed code. |
| 7.2 | Langflow `yes:default` | [link 97](https://docs.langflow.org/concepts-publish) | CORRECT | Embedded chat widget. |
| 7.2 | Flowise `yes:default` | [link 71](https://docs.flowiseai.com/using-flowise/embed) | CORRECT | Flowise embed component. |
| 7.2 | n8n `yes:advanced` | [link 118](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.chattrigger/#embedded-chat) | UNSUPPORTED | HTTP 404. |
| 7.2 | Agent Builder `yes:advanced` | [link 263](https://platform.openai.com/docs/guides/chatkit) | WRONG | Embedding supported, secret exchange is legacy. |
| 7.2 | Copilot Studio `yes:default` | [link 208](https://learn.microsoft.com/en-us/microsoft-copilot-studio/channels-available-microsoft-copilot) | UNSUPPORTED | HTTP 404. |
| 7.2 | Custom GPTs `partial:default` | [link 199](https://help.openai.com/en/articles/8554397-creating-and-editing-gpts) | UNSUPPORTED | Partial. Sharing subject to availability. |
| 7.2 | Claude `partial:default` | [link 272](https://support.claude.com/en/articles/9519189-manage-project-visibility-and-sharing) | UNSUPPORTED | Partial. Organization sharing with permissions. |
| 7.2 | Agenerateor `partial:default` | [README](#local-sources) | UNSUPPORTED | Partial. Runtime for website integration, no widget shown. |
| 7.2 | A2A `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.2 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 7.2 | AI Town `yes` | [link 127](https://github.com/a16z-infra/ai-town/blob/main/README.md) | CORRECT | PixiJS web app. |
| 7.2 | Generative Agents `partial` | [link 166](https://github.com/joonspk-research/generative_agents/blob/main/README.md) | CORRECT | Local browser and replay. |
| 7.2 | Concordia `partial` | [link 160](https://github.com/google-deepmind/concordia/tree/main/examples/project_editor) | UNSUPPORTED | HTTP 404. |
| 7.2 | TinyTroupe `partial` | [link 184](https://github.com/microsoft/TinyTroupe/tree/main/tinytroupe/ui) | UNSUPPORTED | Partial. Widget module, class verified separately. |
| 7.2 | OASIS `partial` | [link 139](https://github.com/camel-ai/oasis) | UNSUPPORTED | No Neo4j visualizer shown. |

</details>

<details>
<summary>7.3 Manage API keys and auth · 22 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 7.3 | Vercel `yes` | [link 11](https://ai-sdk.dev/docs/ai-sdk-core/generating-text) | UNSUPPORTED | Partial. Gateway only, variable unshown. |
| 7.3 | OpenAI SDK `yes` | [link 250](https://openai.github.io/openai-agents-python/models/) | CORRECT | OpenAI key setup. |
| 7.3 | LangGraph `yes` | [link 77](https://docs.langchain.com/langsmith/self-host-standalone-servers) | UNSUPPORTED | HTTP 404. |
| 7.3 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | CORRECT | Gateway key and provider keys. |
| 7.3 | ADK `yes` | [link 194](https://google.github.io/adk-docs/deployment/) | UNSUPPORTED | HTTP 404. |
| 7.3 | Pydantic `yes` | [link 22](https://ai.pydantic.dev/gateway/) | CORRECT | BYOK and managed provider options. |
| 7.3 | CrewAI `yes` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | No AMP Secrets detail. |
| 7.3 | Dify `yes:default` | [link 52](https://docs.dify.ai/en/use-dify/integrations/model-provider) | UNSUPPORTED | HTTP 404. |
| 7.3 | Langflow `yes:default` | [link 102](https://docs.langflow.org/settings-global-variables) | UNSUPPORTED | Partial. Global credentials, auto-login default unverified. |
| 7.3 | Flowise `yes:default` | [link 66](https://docs.flowiseai.com/configuration/auth/flows) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 7.3 | n8n `yes:default` | [link 113](https://docs.n8n.io/credentials/) | UNSUPPORTED | Partial. Node credentials index. |
| 7.3 | Agent Builder `yes:advanced` | [link 263](https://platform.openai.com/docs/guides/chatkit) | UNSUPPORTED | Partial. Session secret, OAuth unshown. |
| 7.3 | Copilot Studio `yes:advanced` | [link 209](https://learn.microsoft.com/en-us/microsoft-copilot-studio/configuration-authentication) | UNSUPPORTED | HTTP 404. |
| 7.3 | Custom GPTs `yes:advanced` | [link 258](https://platform.openai.com/docs/actions/authentication) | CORRECT | None, API key and OAuth. |
| 7.3 | Claude `yes:advanced` | [link 267](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) | CORRECT | Remote connector credentials. |
| 7.3 | Agenerateor `partial:advanced` | [README](#local-sources) | CORRECT | Optional provider keys and unauthenticated runtime. |
| 7.3 | A2A `yes` | [link 2](https://a2a-protocol.org/latest/enterprise-features/) | UNSUPPORTED | HTTP 404. |
| 7.3 | MCP `yes` | [link 231](https://modelcontextprotocol.io/specification/2026-07-28/authorization/overview) | UNSUPPORTED | HTTP 404. |
| 7.3 | AI Town `yes` | [link 134](https://github.com/a16z-infra/ai-town/blob/main/convex/util/llm.ts) | WRONG | Keyed providers and local Ollama. |
| 7.3 | Generative Agents `yes` | [link 166](https://github.com/joonspk-research/generative_agents/blob/main/README.md) | WRONG | Key supplied in utils.py. |
| 7.3 | Concordia `yes` | [link 158](https://github.com/google-deepmind/concordia/tree/main/concordia/contrib/language_models) | UNSUPPORTED | Directory listing lacks environment setup. |
| 7.3 | TinyTroupe `yes` | [link 178](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/config.ini) | UNSUPPORTED | Provider configuration omits key setup. |
| 7.3 | OASIS `yes` | [link 124](https://docs.oasis.camel-ai.org/) | UNSUPPORTED | No provider key setup. |

</details>

<details>
<summary>8.1 Pass messages between agents · 20 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 8.1 | Vercel `partial` | [link 10](https://ai-sdk.dev/docs/agents/workflows) | UNSUPPORTED | Partial. Routing pattern, transfer mechanism unclear. |
| 8.1 | OpenAI SDK `yes` | [link 247](https://openai.github.io/openai-agents-python/handoffs/) | CORRECT | Handoff and tool delegation. |
| 8.1 | LangGraph `yes` | [link 81](https://docs.langchain.com/oss/python/langgraph/graph-api) | CORRECT | Send and Command. |
| 8.1 | Mastra `yes` | [link 217](https://mastra.ai/docs/agents) | UNSUPPORTED | Partial. Supervisor pointer only. |
| 8.1 | ADK `yes` | [link 191](https://google.github.io/adk-docs/a2a/) | UNSUPPORTED | Partial. A2A collaboration, method names missing. |
| 8.1 | Pydantic `yes` | [link 18](https://ai.pydantic.dev/a2a/) | UNSUPPORTED | Partial. A2A integration, delegation unshown. |
| 8.1 | CrewAI `yes` | [link 38](https://docs.crewai.com/) | UNSUPPORTED | Partial. Flow events only. |
| 8.1 | Dify `yes:advanced` | [link 175](https://github.com/langgenius/dify/releases/tag/1.21.0) | UNSUPPORTED | Partial. BYOA and A2A release, tool path unclear. |
| 8.1 | Langflow `yes:advanced` | [link 87](https://docs.langflow.org/agents) | UNSUPPORTED | Partial. Agent as tool, Run Flow missing. |
| 8.1 | Flowise `yes:default` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 8.1 | n8n `yes:advanced` | [link 116](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolagent/) | UNSUPPORTED | HTTP 404. |
| 8.1 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | UNSUPPORTED | Partial. Agent and branch primitives. |
| 8.1 | Copilot Studio `yes:advanced` | [link 210](https://learn.microsoft.com/en-us/microsoft-copilot-studio/connect-a2a-agent) | UNSUPPORTED | HTTP 404. |
| 8.1 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 8.1 | Claude `partial:default` | [link 270](https://support.claude.com/en/articles/9517075-what-are-projects) | UNSUPPORTED | Partial. Cloud threads, message routing unclear. |
| 8.1 | Agenerateor `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 8.1 | A2A `yes` | [link 4](https://a2a-protocol.org/latest/specification/) | CORRECT | Messages, parts and artifacts. |
| 8.1 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 8.1 | AI Town `yes` | [link 129](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/conversationMembership.ts) | UNSUPPORTED | Partial. Invitation state only. |
| 8.1 | Generative Agents `yes` | [link 168](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/persona/cognitive_modules/converse.py) | CORRECT | Generated dialogue. |
| 8.1 | Concordia `yes` | [link 33](https://arxiv.org/abs/2312.03664) | CORRECT | Game master mediation. |
| 8.1 | TinyTroupe `yes` | [link 180](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/environment/tiny_world.py) | CORRECT | Talk, reach out and broadcast default. |
| 8.1 | OASIS `yes` | [link 142](https://github.com/camel-ai/oasis/blob/main/oasis/social_platform/channel.py) | UNSUPPORTED | Partial. Async queues, group semantics elsewhere. |

</details>

<details>
<summary>8.2 Share multi-agent state · 20 web citations</summary>

| Row | Claim | Source | Verdict | Note |
| --- | --- | --- | --- | --- |
| 8.2 | Vercel `yes` | [link 8](https://ai-sdk.dev/docs/agents/building-agents) | UNSUPPORTED | Partial. Runtime context, sharing requires wiring. |
| 8.2 | OpenAI SDK `yes` | [link 245](https://openai.github.io/openai-agents-python/context_management/) | UNSUPPORTED | HTTP 404. |
| 8.2 | LangGraph `yes` | [link 83](https://docs.langchain.com/oss/python/langgraph/persistence) | UNSUPPORTED | Partial. Persistent state, BaseStore unshown. |
| 8.2 | Mastra `yes` | [link 223](https://mastra.ai/docs/memory/working-memory) | UNSUPPORTED | Partial. Cross-thread resource scope, RequestContext unshown. |
| 8.2 | ADK `yes` | [link 197](https://google.github.io/adk-docs/sessions/) | UNSUPPORTED | Partial. Session state, prefix details missing. |
| 8.2 | Pydantic `yes` | [link 27](https://ai.pydantic.dev/multi-agent-applications/) | UNSUPPORTED | Partial. Shared dependencies, graph and harness unclear. |
| 8.2 | CrewAI `yes` | [link 40](https://docs.crewai.com/concepts/flows) | UNSUPPORTED | Partial. Flow state, separate task claims unshown. |
| 8.2 | Dify `yes:advanced` | [link 48](https://docs.dify.ai/en/guides/workflow/key-concepts) | UNSUPPORTED | HTTP 404. |
| 8.2 | Langflow `partial:advanced` | [link 103](https://docs.langflow.org/tutorial-session-id) | UNSUPPORTED | HTTP 404. |
| 8.2 | Flowise `yes:mixed` | [link 70](https://docs.flowiseai.com/using-flowise/agentflow-v2) | UNSUPPORTED | Cited path unavailable, see alternate above. |
| 8.2 | n8n `yes:mixed` | [link 109](https://docs.n8n.io/build/data-tables/) | UNSUPPORTED | HTTP 404. |
| 8.2 | Agent Builder `yes:mixed` | [link 265](https://platform.openai.com/docs/guides/node-reference) | CORRECT | Workflow state. |
| 8.2 | Copilot Studio `yes:advanced` | [link 206](https://learn.microsoft.com/en-us/microsoft-copilot-studio/authoring-global-variables) | UNSUPPORTED | HTTP 404. |
| 8.2 | Custom GPTs `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 8.2 | Claude `yes:default` | [link 270](https://support.claude.com/en/articles/9517075-what-are-projects) | UNSUPPORTED | Partial. Project knowledge, thread inheritance unclear. |
| 8.2 | Agenerateor `no` | [README and types](#local-sources) | WRONG | README line 42 and types lines 312–316 document cumulative corrections across stages. |
| 8.2 | A2A `partial` | [link 3](https://a2a-protocol.org/latest/life-of-a-task/) | UNSUPPORTED | HTTP 404. |
| 8.2 | MCP `no` | — | UNSUPPORTED | No direct evidence for exclusion. |
| 8.2 | AI Town `yes` | [link 131](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/schema.ts) | CORRECT | Shared world document. |
| 8.2 | Generative Agents `yes` | [link 167](https://github.com/joonspk-research/generative_agents/blob/main/reverie/backend_server/maze.py) | CORRECT | Spatial tiles and object state. |
| 8.2 | Concordia `yes` | [link 157](https://github.com/google-deepmind/concordia/tree/main/concordia/components/game_master) | UNSUPPORTED | Partial. World state module, memory bank elsewhere. |
| 8.2 | TinyTroupe `yes` | [link 180](https://github.com/microsoft/TinyTroupe/blob/main/tinytroupe/environment/tiny_world.py) | CORRECT | World context and interactions. |
| 8.2 | OASIS `yes` | [link 143](https://github.com/camel-ai/oasis/blob/main/oasis/social_platform/database.py) | CORRECT | Shared platform database. |

</details>

## Summary

| Items | CORRECT | WRONG | UNSUPPORTED | Total |
| --- | ---: | ---: | ---: | ---: |
| License rows | 19 | 2 | 2 | 23 |
| Sampled functions | 0 | 13 | 12 | 25 |
| Literal tag placement | 0 | 1 | 0 | 1 |
| **Survey items** | 19 | 16 | 14 | 49 |

Separately, the 503 linked citation occurrences yielded 146 CORRECT, 15 WRONG and 342 UNSUPPORTED. These are supporting checks inside the 25 functions. This subtotal excludes local references and cells without links.
