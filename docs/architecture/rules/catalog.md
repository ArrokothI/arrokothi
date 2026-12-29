# Rules: the function catalog

This catalog lists every public function of ArrokothI's version 1: the execution layer's few functions and the factory's many. The factory's UI, its AI assistant and outside programs all call the same functions. Anything a person can do by clicking is a function call with stored defaults filled in.

## Rules

1. **Entry.** A function enters when a [user story](../../plan/stories.md) needs it, or when two or more surveyed systems have it. The *Why* column names which: `S1`–`S9` for stories, system names for systems. A system is named only after a working citation confirms it has the function ([citations](../../research/2026-12-catalog-citations.md)); the [survey](../../research/2026-12-function-survey.md)'s own per-system cells are not reliable ([check](../../research/2026-12-function-survey-check.md)). A part of a row that no checked system has is marked *ours*, and a story must need it.
2. **Core needs a caller.** Every execution-layer function is called by at least one factory function. An execution-layer function with no caller is deleted.
3. **Defaults are stored, not hidden.** A UI action calls a function and fills in the arguments the person did not choose with stored defaults. The defaults are part of the function's entry, and an advanced view shows and changes them. A number among them, such as $0.10 or half a minute, is a value to start with. It is not a rule of ArrokothI ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)).
4. **Recipes use only public functions.** A recipe is a list of calls to functions in this catalog. It has no private path into the execution layer, so anything a recipe does, a program can do step by step. When a recipe needs a model, for example to read a description, it starts a program that comes with ArrokothI, as an Execution like any other. So that work has a spending cap and a record, and a person can stop it. The program makes no call itself. Its result lists calls, and whoever began it makes them.
5. **Names** are `noun.verb`, in the same form as the Python API, with the HTTP route derived from them.
6. **The factory and the execution layer meet only here.** The factory reaches the execution layer only through this catalog's functions, and the execution layer runs a [blueprint version](requests.md#creating-an-execution) from its own self-contained file. Model keys and run data stay with the execution layer. So the factory and the place agents run can be installed together or apart without a redesign.
7. **A factory-run program holds no keys.** It is a program that [the factory's own code runs from start to end](effects.md#terms): the agent loop, the workflow steps, or the program that a [recipe](#recipes) starts. The keys its tools use stay with the execution layer's trusted adapters. The agent loop offers the model only the tools the blueprint declares, a workflow step calls only those, and model calls turn on none of the model provider's own tools, such as web search. The program of a recipe has no blueprint. It can use only the tools that its own Definition declares, and the wizard's declares none. The loop may offer the model one control besides the tools: taking back an action that has not been admitted yet ([withdrawing an action](effects.md#withdrawing-an-action)). It sends nothing. So the program acts outside only through those tools. Model calls go through the execution layer, which charges them against the [spending caps](requests.md#rules-for-spending-caps).
8. **A blueprint's card is made from its limits.** The factory makes it from the content of a version or a draft. Neither the author nor a model writes it. A line goes on the card only if [something enforces it](#what-enforces-each-line-of-a-card).
9. **A builder can use an assistant they already have,** such as Claude Code. It calls the factory's functions over MCP, with a key of its own from `keys.add_assistant`. With that key it can change, check and test drafts, in previews whose outside actions are simulated. It cannot publish, deploy, send for real, change keys, or decide or settle a real action. In a preview it decides about the simulated ones. It also cannot read conversations with visitors, except those that the builder saved as scenarios. So whatever it changes, a person looks at it before they publish ([rule 14](#rules)).
10. **What a function makes, a person can find again and end.** A function that makes something lasting, such as a website's key, an assistant's key or a saved scenario, comes with a way to list it and a way to end it or take it out. These two need no reason of their own under rule 1. Ending something deletes no record of it, but a stored secret, such as a model provider's key, is erased. A published version cannot be ended, because old Executions name it. To take it out of use, the builder ends the keys that show it, or lets them show another version.
11. **A change can name what it replaces,** so that nobody's work is overwritten unnoticed. A function that changes one part of a blueprint, such as its instructions or the settings of one tool, can be told what the caller last saw there. For a proposed change, that is what stood there when the proposal was made. If something else stands there by now, nothing changes, and the answer shows what it is. If the new content stands there already, the change counts as done, so a repeat after a lost answer does no harm. The UI, the wizard included, always names what it replaces. With an assistant's key, a change that does not name it is refused. Another program may leave it out, and then the later change wins.
12. **A request key belongs to what makes something new.** A factory function that can make something new, such as a blueprint, a preview or a website's key, carries a request key and follows [answering a repeated request](requests.md#answering-a-repeated-request). The other factory functions need none. Rule 11 covers a change, publishing names the content by its hash, and ending or archiving something a second time changes nothing.
13. **A model that proposes changes gets everything that the agent is told.** This holds for the factory's own recipes, such as the wizard. Before a conversation begins, a draft tells its agent the instructions, the greeting, the questions with their prepared answers, the fields and the tools. The recipe gives its model all of these, also the parts that it cannot change, because one fact can stand in several of them. What a proposal does not name stays as it is. A person easily misses what is no longer there, so they see what is new and what is taken out. The result also says what the person asked for and does not get. And if a fact changes in one place and may still stand in another, such as the old price in a prepared answer, the person is asked about it. A model can miss one of these, which is one reason for rule 14.
14. **Whoever publishes sees what has changed.** The wizard, or an assistant that the builder already has, can change a draft without a yes to each change. That does no harm outside, because visitors get nothing of a draft. So the check that counts comes before publishing. The UI then shows the [card](#what-enforces-each-line-of-a-card), and the old and the new words of everything that has changed since the last published version. For a first version, it shows all of it.

### What enforces each line of a card

| Line on the card | What holds the program to it |
| --- | --- |
| An outside action, with its fixed arguments | [Admission](effects.md#admitting-an-action-attempt) refuses an operation the blueprint version does not declare, and a changed fixed argument |
| "At most twice in one conversation" | Admission refuses an action beyond the [limit on how often](effects.md#terms). An action whose line gives no number has no such limit |
| A tool that only reads outside, or that stays inside, on a line of its own | Admission holds the program to this operation. That the operation does no more than [its kind](effects.md#what-an-operation-touches) says is its developer's part |
| "After a person approves", and which person | Admission holds the action until that [exact yes](authority.md#binding-exact-consent), even where policy asks for none |
| Another blueprint it may use | [Creating a child](children.md#creating-a-child) refuses any blueprint or version that is not declared |
| A question to a person | A [human input request](waits.md#opening-a-human-input-request). The answer approves nothing |
| "Cannot act outside in any other way" | Rule 7, so only for a factory-run program. For a program with a developer's code, the card says instead that the place where it runs decides what the code can reach |
| "Spends at most" | The [gateway](requests.md#rules-for-spending-caps) refuses a model call that does not fit |

## Execution layer (level 2)

These functions are the thin layer's whole public surface. The factory calls them; so may any program.

| Function | What it does | Defaults | Why | Called by |
| --- | --- | --- | --- | --- |
| `execution.create` | Starts one Execution of a pinned blueprint version, or of the program of a [recipe](#recipes), with initial input. For a preview, it pins a frozen copy of the draft instead, and marks the Execution as [a preview](effects.md#simulating-an-action-in-a-preview) for good. Repeating the same request under the same request key returns the same Execution, [while its stored answer is kept](requests.md#answering-a-repeated-request). | request key generated by the caller | S1, S2 | `test.chat`, `deploy.endpoint`, `deploy.embed`, `wizard.from_description` |
| `execution.send_input` | Adds input (a user message, a form value) to an Execution that has not ended. | — | S1, S2 | `test.chat`, `deploy.endpoint`, `deploy.embed` |
| `execution.inspect` | Returns state, what it waits for, the state of its actions, pending approvals and outputs. | — | S1 | `trace.view`, `approval.list`, `deploy.embed` |
| `execution.cancel` | Stops an Execution. Effects that still wait for a decision are closed. Effects already dispatched stay as they are and are reported. | — | S1; OpenAI Agents SDK, LangGraph cancel runs; reporting dispatched effects is *ours* | `test.chat`, `operator.inbox` |
| `execution.stream` | Streams accepted output as soon as it is accepted, and where the Execution stands after each decision: its state, what it waits for and the state of its actions. Text streamed while the model still writes it is [provisional](output.md#terms), not accepted state. The [roadmap](../../plan/roadmap.md#what-version-1-promises) says when that text comes. | — | S2; Vercel AI SDK, Pydantic AI | `test.chat`, `deploy.embed` |
| `execution.list` | Lists Executions by blueprint, state or time. It can also list only those with an action whose result is still unknown, or only those that are [held](recovery.md#deciding-permission-before-replacing-work), so that a person finds them however old they are. An action for which somebody already answered that [nobody can tell](effects.md#what-a-person-can-report) does not count. Or it lists only those with [collected fields](runtime-patterns.md#when-somebody-follows-up) that still need somebody, so that a person finds a lead whose email never went out, or whose details changed after it. Previews that send nothing are left out. | newest first | S1 (find the lead) | `operator.inbox`, `trace.view` |
| `execution.set_aside` | Marks the [fields that an agent collected](runtime-patterns.md#when-somebody-follows-up) as done, because a person has dealt with them, for example by calling the visitor. The call names the fields that the person saw. It is refused if the agent has saved newer ones. It needs a [power](authority.md#terms) of its own. | — | S1 | `operator.inbox` |
| `approval.list` | Lists effects waiting for a person's decision, each with the exact payload. | — | S1 | `operator.inbox` |
| `approval.decide` | Approves or rejects one effect. The decision names the payload's hash, so a changed payload cannot ride on an old approval. | — | S1; LangGraph, OpenAI Agents SDK approve tool calls; naming the payload hash is *ours* (the OpenAI SDK comes close with an invocation fingerprint) | `operator.inbox`, `test.chat`, `deploy.embed` |
| `effect.resolve_unknown` | Records what a person who is allowed to settle the effect found out, when its result is unknown: it happened, the service rejected it, or [nobody can tell](effects.md#what-a-person-can-report). | — | S1 (email may have gone out during a crash) | `operator.inbox` |

## Factory: building blueprints (level 3)

A blueprint is the versioned description of an agent or workflow; a blueprint version is what `execution.create` pins: a published one, or the frozen copy of a draft that a preview runs. Version 1 blueprints do not use one another; that arrives with child Executions (see [Later](#later)).

| Function | What it does | Defaults | Why | Version |
| --- | --- | --- | --- | --- |
| `workspace.inspect` | Shows what a builder can choose from: the models, and for which providers a key is stored, never the key itself; the tools with their arguments; who can approve; and what a new draft starts with. | — | S2 | v1 |
| `blueprint.create` | Creates an empty draft agent or workflow. | kind `agent` | S1–S3 | v1 |
| `blueprint.list` | Lists the blueprints. | without the archived ones | S2 (come back to improve it) | v1 |
| `blueprint.open` | Returns the draft of one blueprint, with the hash of its content. | — | S2 (come back to improve it) | v1 |
| `blueprint.rename` | Changes a blueprint's name. The name is for people. It is no part of a version. | — | S2 | v1 |
| `blueprint.archive` | Takes a blueprint out of the list, or brings it back. It deletes nothing, because old Executions and their costs name the blueprint's versions. It is refused while the blueprint is deployed, so tidying up takes no chat off a website. An archived blueprint cannot be deployed until it is brought back. | — | S2 (a few tries before the real one) | v1 |
| `blueprint.set_instructions` | Sets what the agent is for and how it behaves. | — | S1–S3 | v1 |
| `blueprint.set_opening` | Sets what a chat shows before the visitor writes: a greeting, and a few questions to choose from. Both are part of the version. The agent is told what the greeting said, so that it need not greet again. A question that the visitor chooses is sent as if the visitor had written it. The builder can prepare the answer to a question. The agent then gives it whenever a visitor asks this, in words that fit or word for word. If a conversation begins with exactly the question, a word-for-word answer goes out without a model call, and is on the record like any other message. In every other case, the model is only told to keep to the words. A prepared answer is no secret, because the agent gives it to anyone who asks. | no greeting, no questions; no prepared answer, so the agent writes it | S6; Dify and Copilot Studio send prepared answers, but tying one to a question to click, and letting the agent make it fit, is *ours* | v1 |
| `blueprint.set_model` | Chooses provider and model. | workspace default model | S2 | v1 |
| `blueprint.set_params` | Sets temperature and similar settings. | preset `balanced` | Dify, Vercel AI SDK; the `balanced` default is *ours* (Dify has the preset but does not default to it) | v1 |
| `blueprint.set_spending_cap` | Sets the most that the model calls of one Execution may cost ([rules](requests.md#rules-for-spending-caps)). | $0.10 | S1, S2 | v1 |
| `blueprint.set_fields` | Declares fields to collect, each with type and whether it is required, for an agent that collects details for somebody else, such as a business or a help desk. What the agent collects is [saved as it goes](runtime-patterns.md#rules-for-the-fields-an-agent-collects), whatever becomes of an email. | none required | S1, S2 | v1 |
| `blueprint.add_tool` | Attaches a tool. If the draft already has it, the new settings replace the old ones. A tool needs approval unless the builder turns that off, or unless [it stays inside](effects.md#what-an-operation-touches), such as one that only calculates. A tool that only reads outside needs it too, because what it looks for leaves the deployment. Turning approval off never removes an approval the deployment's policy requires. The builder also chooses whose approval it is: someone the deployment allows to approve, or the visitor of the conversation. The builder can fix some of the tool's arguments, such as an email's recipient; the agent fills in only the rest. The builder can limit [how often](effects.md#terms) the agent may use it in one conversation. The builder can also give the tool a label for visitors, such as "Email to the shop"; the widget then shows the state of its actions. | approval required, by someone the deployment allows, unless the tool stays inside; no fixed arguments; no limit on how often | S1, S6; fixed arguments and the limit are *ours* | v1 |
| `blueprint.remove_tool` | Takes a tool out of the draft. | — | S2 | v1 |
| `blueprint.add_mcp_server` | Attaches the tools of an MCP server. Each counts as one that [acts outside](effects.md#what-an-operation-touches) until the builder says otherwise. What the server says about its own tools [does not decide it](drivers.md#rules-for-import-and-export). | approval required for every tool | OpenAI Agents SDK, Pydantic AI; approval by default follows OpenAI's, Pydantic AI's adapter defaults to none | v1 |
| `blueprint.add_knowledge` | Attaches files or links the agent answers from. | automatic retrieval, no settings shown | S3; Claude Projects, Copilot Studio | v1 |
| `blueprint.add_skill` | Attaches a skill package in the `SKILL.md` format. The model reads its instructions and files. Version 1 runs none of its scripts. | — | Claude Skills, Google ADK | v1 |
| `blueprint.set_guardrails` | Chooses safety presets, such as masking personal data. | preset `personal-data` on | S1, S2 | v1 |
| `blueprint.add_step` | Adds a step to a workflow: a model call, a tool call or a question to a person. | appended at the end | S1 (collect, review, send) | v1 |
| `blueprint.connect` | Connects workflow steps, with an optional condition. | linear order | CrewAI, Google ADK | later; v1 workflows are linear |
| `blueprint.validate` | Reports what stops a draft from running. | — | S2 | v1 |
| `blueprint.publish` | Freezes the draft as a new immutable version. The call names the exact content of the draft by its hash, as the card and the test report show it. If the draft has changed since, nothing is published. The refusal then says if the last version has the named content already, for example because the answer to a first try got lost. Publishing an unchanged draft again returns the version that is there. The answer says which saved scenarios this exact content has not passed. Running Executions keep the version they started with. | — | S1; Agenerateor; naming the hash is *ours* | v1 |
| `blueprint.card` | Shows what a version or a draft may do, in plain words, and what changed since another version. For a draft, it carries the hash of the content it describes. | compared with the last published version | S2, S8; *ours* | v1 |
| `blueprint.versions` | Lists versions and shows the difference between two. | — | S2 | v1 |
| `blueprint.export` / `blueprint.import` | Writes or reads a blueprint as a readable file, which a developer can keep in git. The file holds no keys. | — | Dify, n8n | v1 |

## Factory: testing, delivering, observing

| Function | What it does | Defaults | Why | Version |
| --- | --- | --- | --- | --- |
| `test.chat` | Runs a frozen copy of a draft in a preview chat. The Kernel [simulates](effects.md#simulating-an-action-in-a-preview) what would reach outside, and whoever runs the preview decides in everybody's place. Simulated actions are labeled as simulated in the chat and the trace. The chat shows the state of every action from the Kernel's record, next to what the agent says. | outside actions are simulated, not sent; the builder can opt in to real sends per run | S2 | v1 |
| `test.add_scenario` | Saves a conversation and the result it should reach. | — | Google ADK, Copilot Studio; Agenerateor | v1 |
| `test.run` | Runs saved scenarios against a draft and reports pass, fail or inconclusive, with the hash of the content it tested. | — | S2; Agenerateor | v1 |
| `keys.set_provider_key` | Stores the builder's own model API key with the execution layer that runs their agents, not in the factory. | — | S2 | v1 |
| `keys.add_assistant` | Makes a key for an assistant that the builder already uses, or ends one. [Rule 9](#rules) says what the key can do. | — | S2; [n8n](https://docs.n8n.io/connect/connect-to-n8n-mcp-server.md) lets such assistants build workflows over MCP; a key that cannot publish or approve is *ours* | v1 |
| `deploy.endpoint` | Exposes a published version as an HTTP API with caller keys. | — | S2, S7; Dify, n8n | v1 |
| `deploy.embed` | Produces a chat widget snippet for a website. The snippet carries a publishable key tied to one published blueprint and the sites allowed to use it. A new conversation starts with the version deployed at that moment, so a newer version needs no new snippet. Called with the key of a website that shows this blueprint already, the function changes that key's version or limits, and leaves the rest as it is. A key never goes over to another blueprint. Each visitor reaches only their own conversation, and can approve in it only what the blueprint leaves to the visitor. The widget shows no remote images from the agent's replies and links only to allowed domains. It tells the visitor that the business can read the conversation. When a rate limit, a spending cap or the hard stop refuses something, it shows a message the builder wrote. It shows one too when [an answer takes too long](runtime-patterns.md#rules-for-a-failing-model-call). The builder gets a warning when the caps are too small for the blueprint's model. | 30 new conversations an hour; $1 a day; the hard stop is twice the daily cap; the message appears after half a minute without an answer | S2, S6; Dify, Flowise; the publishable key's limits and safe rendering are *ours* | v1 |
| `deploy.list` | Lists what is deployed, one entry for each key: the blueprint and the version it shows, its limits, its snippet, how many Executions it started, and what today cost. An ended key is listed as ended. | — | S2 (come back to improve it) | v1 |
| `deploy.end` | Ends one key for good. Every request with it is refused from then on, [those of open conversations included](requests.md#accepting-a-request-through-a-website-widget). | — | S2, S6 | v1 |
| `trace.view` | Shows what one Execution did, step by step. | — | S1 | v1 |

## Recipes

Each recipe calls only the functions above. The UI shows the calls it is about to make before it makes the ones that change anything. If they change only a draft, it can make them first. Then it shows what has changed, and can take it back in one step.

| Recipe | Calls | Why |
| --- | --- | --- |
| `wizard.from_description` | `execution.create` starts a program in which a model reads a description of the agent, and what [its draft tells the agent now](#rules) (rule 13). The draft was made before, with `blueprint.create`, because each call names what it replaces ([rule 11](#rules)). The result lists calls for this draft: `rename`, `set_instructions`, `set_opening`, `set_fields`, `add_tool`, `remove_tool` and `set_guardrails`. The UI makes them at once and shows what has changed. The result also says what the person asked for and does not get, and has the wizard's questions for the next of [its rounds](#the-wizards-rounds). That section also says what the model cannot decide. | S2; Copilot Studio and Custom GPTs draft from a description, but setting up fields, tools and guardrails with calls that can be taken back is *ours* |
| `template.use` | `blueprint.create` followed by the calls that a [starting point](#starting-points) stores, such as Agenerateor's lead-collection presets. | S1 |
| `assistant.improve` | The assistant proposes edits to a draft; `test.run` must not regress before they are applied. It reads Executions only with the permissions of the person who asked. | S2; Agenerateor |
| `operator.inbox` | The builder's daily view: `execution.list` and `execution.inspect` for recent work, `approval.list` and `approval.decide` for waiting actions, `effect.resolve_unknown` for uncertain ones, `execution.set_aside` for leads that somebody has dealt with, and `execution.cancel` to stop an Execution, for example a held one, which is shown with its reason. It shows the fields that each conversation collected. `execution.list` finds the uncertain and the held ones, and the leads that still need somebody. If the inbox does not show all of them, it says that there are more. | S1 |
| `publish_and_share` | `blueprint.validate`, `test.run`, `blueprint.card`, `blueprint.publish`, `deploy.endpoint`, `deploy.embed`. The first four name the same content of the draft, so what was tested and shown is what gets published. [Rule 14](#rules) says what the person sees before. | S2; Dify and Langflow publish and share, but validation and tests in the same action are *ours* |

### The wizard's rounds

One description rarely says everything. So building an agent is a conversation. The person says what the agent should do, the wizard changes the draft and asks for what is missing, and the person answers. Each round is an Execution of its own, with a request key and a spending cap of its own. The draft is what the rounds share. The UI holds the questions and answers in between.

- **What the model gets.** It reads what the person says now, their answers to what earlier rounds asked, and the draft as it is now. It also reads the questions that got no answer, so that it does not ask them again. If the draft has instructions, it does not read the first description again. The person may have corrected something since, and the old words would undo that.
- **What it can change.** It can change, add or take out every part of the draft that is about the agent's work: the name, the instructions, the greeting, the questions with their prepared answers, the fields and the tools. The agent's model, the limits on money, the websites and publishing are not in its reach.
- **How the instructions change.** If the draft has instructions, the model does not write them again. It names the sentences that are wrong now and the ones to add, and the program puts these in. So every other sentence stays word for word, also what the person wrote by hand. The result has the old and the new sentences.
- **What the program makes sure of.** The address to which a tool sends something, such as an email address, counts only if the person has written exactly that. Without one, a new tool does not come in, and the person is asked for the address. And the model cannot say that a tool needs nobody's yes.
- **What only the person can check.** The model is told to change who says yes to a tool, or how often it may be used, only if the person asks for it. No program can check that the model has understood them. So both are shown with the other changes of the round, and again on the card.
- **When it is done.** The wizard asks first for what the draft still needs, and then for what visitors will want to know. It asks each question once, and the number of questions is limited. When it has none left, the UI says that the agent is good enough to begin with. The person can still go on.
- **Taking a round back.** The UI can take back the last round in one step. What somebody has changed since then stays, as [rule 11](#rules) asks.

## Starting points

One form that fits every agent would ask too much of each builder. So the one factory offers several **starting points**, for example one for a business that talks with its customers. A starting point is a set of choices:

- the values that a new draft begins with;
- what each of its agents is told besides the builder's own instructions;
- what the wizard asks about and proposes;
- which parts of the form are shown, and under which labels.

The rules for them:

- **A starting point has no function of its own.** It only chooses among the functions of this catalog. If it needs a new one, that function enters the catalog for every agent, and the starting point decides to show it. The prepared answers of `blueprint.set_opening` are an example. So an agent begun from one starting point can be opened, changed and run like any other.
- **It only fills in and hides.** An advanced view shows what it filled in or hid, as [rule 3](#rules) asks. The [card](#what-enforces-each-line-of-a-card) is made from the blueprint's limits, whatever the agent began with.
- **It can begin as a copy of another one.** It keeps no link to that one. So a change to one starting point changes no other, and no published version.

Two starting points, and what each of them shows, as an example:

| Part of a draft | A business that talks with its customers | A person who asks about their own documents |
| --- | --- | --- |
| Instructions, model, spending cap | shown | shown |
| Files and links to answer from | shown | shown |
| Fields to collect | shown | hidden, because nobody else waits for them |
| Greeting, questions to click, website | shown | hidden, because there are no visitors |
| Tools that act outside, such as email | shown | hidden, because the agent only answers |

**Open choices.** Whether a draft takes over a later change to the starting point it began with.

## Later

Kept out of version 1 until a story moves to v1: one blueprint using another (a workflow step that runs an agent, an agent that calls a workflow), each use a child Execution of an exact version; a blueprint whose program is a developer's own code; running the scripts inside a Skill, which needs isolated execution; messages between agents and shared state (S4, S5), world events (S5), exposing a blueprint over A2A or as an MCP server, retry and durability settings shown to builders, checkpoint replay, and graph workflows. Also later: sharing, browsing and copying blueprints on a hosted factory (S8), one install hosting many businesses with their own settings and limits (S6), voice conversations (S7), and using ArrokothI as a library in an application's own processes.

