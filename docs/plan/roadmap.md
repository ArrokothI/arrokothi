# Roadmap

The [architecture](../architecture/README.md) describes what ArrokothI is meant to be. This page says which part of it each version builds, what it imports instead of building, and what comes later. Claims the architecture no longer makes are in [withdrawn claims](withdrawn.md). What has to be true for all this to be worth building is in [assumptions](assumptions.md). The first application built on ArrokothI has [a plan of its own](first-application.md).

## Version 1

**Goal.** The version 1 [user stories](stories.md) work end to end: a lead-collection agent (S1), an intake agent built from a description and improved against saved tests (S2), and an FAQ agent over uploaded documents (S3). The parts of S6, S7 and S9 that version 1 covers come with them: one business's assistant on its own website, reached by a snippet or an API key, on the builder's own install. The acceptance test is S1: the lead-collection agent, rebuilt as a blueprint, survives a restart without losing the lead. Its email goes out only after approval. After a restart, ArrokothI sends it again only when that cannot cause a second one, apart from the [rare late send](#what-version-1-promises) that version 1 accepts. If nobody can tell whether it went out, the owner sees that (owner decision 2026-12-26).

**Target.** Four to six weeks from 2026-12-15 for the execution layer; the factory follows on top of it.

### What version 1 promises

From the architecture, version 1 builds:

- An [Execution](../architecture/01-starting-a-report.md) that can be created, given input, inspected and cancelled, with a stable identity and a retry-safe creation request.
- [Outcome acceptance](../architecture/rules/exchange.md#accepting-an-outcome) as one decision: progress, acknowledged input, output, Effect intents and the next step commit together or not at all.
- Waiting for a message, for one approval, or for whichever of the two comes first, including a [human input request](../architecture/rules/waits.md#opening-a-human-input-request) that is answered once. That request is built together with the workflow steps that ask a person something. The catalog then gets a function to list and answer one (owner decision 2026-12-25).
- The effect chain: an accepted intent, [exact approval](../architecture/rules/authority.md#binding-exact-consent), dispatch, then a result or an honest "unknown", and reconciliation when the result is unknown. Where nobody can ask the service, a person [reports](../architecture/rules/effects.md#what-a-person-can-report) that it happened, that the service rejected it, or that nobody can tell (owner decision 2026-12-24).
- An action that waits for a yes has no time limit in version 1, and neither has the yes. The action waits until it is decided, withdrawn, or closed by a [cancellation](../architecture/rules/lifecycle.md#cancelling-an-execution), which the Execution deadline can also cause (owner decision 2026-12-24).
- An agent that can still talk while its action waits for approval (owner decision 2026-12-22). A new message wakes it, and it answers. If the message is a correction ("wait, my number is wrong"), one Outcome [withdraws](../architecture/rules/effects.md#withdrawing-an-action) the waiting action and proposes a corrected one, which needs its own yes. An agent can withdraw only an action of its own Execution, and only before it is admitted.
- A pinned [Definition](../architecture/01-starting-a-report.md): a [blueprint version](../architecture/rules/requests.md#creating-an-execution), which is a published version or the frozen copy that a preview runs.
- Recovery that restores accepted state first and holds an Execution visibly when continuing is not proven safe.
- After a restart, the open Activation of a [factory-run program](../architecture/rules/effects.md#terms) runs again, as a new Runtime attempt with a new token (owner decision 2026-12-21). The Driver runs in the Kernel Worker's own process, so [attempt tokens](../architecture/rules/exchange.md#rules-for-the-attempt-token) are random and need no secret key (owner decision 2026-12-24). Such a program acts outside only through Effects in an accepted Outcome, so a repeat redoes model calls, reads and the program's own private work, and no outside action. Version 1 accepts paying for the model calls again. After three re-runs of one Activation, the Execution is [held](../architecture/rules/recovery.md#deciding-permission-before-replacing-work) with a visible reason.
- An Execution deadline, set at creation. Once it has passed, the Kernel cancels the Execution, so an agent that is stuck does not stay `RUNNING` without end (owner decision 2026-12-21).
- An agent that outlasts an outage of the model provider. It [repeats the call](../architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call) with growing pauses, and does not fail for that reason alone. It goes on too when a person can fix the error, such as an expired key, and the builder sees why. It fails when the same call would fail every time (owner decisions 2026-12-24), and after three repeats in a row whose answers were garbled. A call that never left, and an error answer that the provider says it does not bill, cost nothing against the spending caps (owner decisions 2026-12-25).
- A late second send is rare (owner decision 2026-12-24). Some services treat repeats with the same key as one request, but only for a time, such as a day. Version 1 stops [retrying](../architecture/rules/effects.md#retrying-an-action) before that time runs out, and does not start a send that has [waited too long](../architecture/rules/effects.md#which-worker-admits-and-sends). One case is left, and version 1 accepts it: a send that starts in time and still arrives too late, because a process froze at that moment or the network was slow.
- A lead that does not depend on its email (owner decision 2026-12-26). The fields that the agent collects are [saved as it goes](../architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects). The owner finds them in the inbox, also when the model forgot the email, the visitor said no or the send failed. A lead comes back when its details change after the email, and leaves when the owner says that it is done (owner decision 2026-12-28).
- Previews that send nothing (owner decision 2026-12-28). A builder tries a draft, and the Kernel itself [simulates](../architecture/rules/effects.md#simulating-an-action-in-a-preview) what would reach outside. No setting of a worker can turn that into a real send.
- Any tool, not only email (owner decision 2026-12-28). Email is one example of an outside service. An operation says [what it touches](../architecture/rules/effects.md#what-an-operation-touches): it acts outside, only reads outside, or stays inside, like a calculator. Only the last kind needs no yes by default. When a service refuses, the agent gets [the service's reason](../architecture/rules/effects.md#settling-an-action-attempt), such as "10:00 is taken".
- A visitor who is not left waiting without a word (owner decision 2026-12-28). When no answer comes for a while, the widget shows [a message that the builder wrote](../architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call).
- A builder who keeps track of what they made (owner decision 2026-12-29). Whatever a function makes [can be listed and ended](../architecture/rules/catalog.md#rules), and the functions for that are built together with the one that makes it. An agent that was only a try leaves the list. A change to a draft, made in the UI or by an assistant, says what it replaces, and is refused if something else stands there by then. So a proposal of the wizard cannot wipe out what the builder wrote in the meantime.
- A wizard that sets up the agent in a conversation (owner decision 2026-12-30). The builder says what the agent should do. The wizard changes the draft at once, shows what has changed, and asks for what is missing, until the agent is good enough to begin with. [Its rounds](../architecture/rules/catalog.md#the-wizards-rounds) say what it can change. The agent's model, the limits on money, the websites and publishing stay with the builder. It asks at most 3 questions in a round and 10 in all, which are values to start with. One button takes back the last round. A first version of this only proposed, and the builder had to accept or type each change (decision of 2026-12-29). That was too much work in the owner's trial.
- A last look before publishing (owner decision 2026-12-30). Because the wizard changes a draft without asking each time, the builder [sees the old and the new words](../architecture/rules/catalog.md#rules) of everything that has changed since the last version, before they publish.
- Answers in the builder's own words (owner decision 2026-12-29). For each question that a visitor can click, the agent writes the answer, or [the builder prepares it](../architecture/rules/catalog.md#factory-building-blueprints-level-3). A click on a question whose answer is word for word brings exactly that answer, and costs no model call.
- Building with an assistant that the builder already has (owner decision 2026-12-26). It can [change and test drafts](../architecture/rules/catalog.md#rules) over MCP, and cannot publish or approve. In version 1 it has to run on the same computer, as Claude Code does. One that runs in the cloud, such as the ChatGPT website, cannot connect yet, because the owner's entry is not reachable from outside.
- Output that is retained and can be read again without waking the Execution.
- Output that is [streamed](../architecture/rules/catalog.md#execution-layer-level-2) once it is accepted, a whole message at a time (owner decision 2026-12-25). Words that appear while the model writes them can follow with the FAQ agent (S3), whose answers are longer. Until then, nobody sees the start of an answer that the provider stops halfway for safety reasons.
- A private link with which the person who runs an install signs in, as in Jupyter, without an account or a password (owner decision 2026-12-25). The program makes a random [key](../architecture/rules/authority.md#establishing-who-is-asking) and prints a link that ends in it. Whoever has the link acts as the business owner. The owner's page answers only on the computer it runs on. If that is a server, the owner reaches the page through SSH, which signs them in and encrypts. So the owner cannot say yes from a phone yet. A second person needs a key of their own, which comes later.
- Factory-run programs that stop after each Outcome, so a crash during a wait loses no work. A hand-written Runtime may keep working while its Execution is `WAITING` (owner decision 2026-12-21).
- Agents that are safe to put on a public website (owner decision 2026-12-19):
  - **Public entry.** A widget uses a publishable key, tied to one published blueprint and the sites allowed to use it. Each visitor gets a token that reaches only their own Execution, and can approve in it only what the blueprint leaves to the visitor. New conversations and open ones have separate rate limits. Each Execution and each key per day has a spending cap. When a key's daily cap is reached, new conversations are refused until the next day and open ones go on. A hard stop, by default twice the daily cap, bounds what the open ones can still spend that day. The gateway charges each model call before sending it, so neither an Execution's cap nor the hard stop is passed. An Execution that needs a call these limits do not cover ends as failed, with the reason ([rules](../architecture/rules/requests.md#rules-for-spending-caps), owner decision 2026-12-22).
  - **An entry of their own for visitors** (owner decision 2026-12-25). It is the only one that can be reached from the internet. It has none of the owner's functions and does not accept the owner's key. A ready-made proxy or tunnel in front of it does the encryption.
  - **The visitor says yes to the email,** after seeing exactly what will be sent (owner decision 2026-12-25). The blueprint fixes the recipient, so the email can only go to the business. A bot can still send junk that way, within the limits. The builder can choose the owner's yes instead. Then each lead waits until the owner looks into the inbox.
  - **Limits to start with** (owner decision 2026-12-25). Each website starts with $1 a day, a hard stop at $2, $0.10 for one conversation and 30 new conversations an hour. They bound what strangers can cost the business. They do not keep the chat open: a program can use up the day's limit, and then new visitors are refused until the next day. They suit a small model. With a large one, $0.10 can be used up after one message, so the builder gets a warning. The limit for one conversation belongs to the blueprint, the others to the website's key. All these numbers are values to start with (owner decision 2026-12-28).
  - **Keys stay with the execution layer.** A factory-run program holds no key for an outside service, the model provider's included. Trusted adapters hold them. The agent loop offers the model only the blueprint's tools, each a declared operation, and one control that takes back an action not yet admitted. It turns on none of the model provider's own tools. Model calls go through the execution layer, which charges them against the spending caps.
  - **No code from a Skill.** The model reads a Skill's instructions and files. Version 1 runs none of its scripts, because it has no sandbox to run them in.
  - **Fixed arguments.** A blueprint can fix some of a tool's arguments, such as the recipient of an email. The agent fills in only the rest, and the Kernel refuses a proposal that changes a fixed one.
  - **A limit on how often.** A blueprint can say [how many times at most](../architecture/rules/effects.md#terms) the agent may use a tool in one conversation, such as two emails. The Kernel refuses one more before anybody is asked for a yes (owner decision 2026-12-26).
  - **Safe rendering.** The widget shows no remote images from the agent's replies, and links only to allowed domains.
  - **The record beside the agent's words.** A model can say that an email was sent while it still waits for a yes. So the chat page and the widget show the real state of the agent's actions, from the Kernel's record. A visitor sees only the actions that the builder labeled for visitors (owner decision 2026-12-25, [rules](../architecture/rules/runtime-patterns.md#telling-the-systems-words-from-other-peoples)).

### What comes next

The [first application](first-application.md), an agent that applies for jobs (owner decision 2027-01-01). Until the owner has judged its first step, the factory gets repairs and no new features. What is still missing from the goal above, such as the FAQ agent (S3) and the improvement against saved tests (S2), stays in version 1 and comes later.

A [test](dify-test.md) builds the same agent on ArrokothI, on Dify and on no platform (owner decision 2027-01-02). Whether the factory goes on, and on which base, is decided after it.

### Before real visitors use it

Two things are still to be settled:

- **Masking.** S6 promises that personal data is masked before any model sees it. But the agent needs the phone number to write the email. One way to try: the execution layer puts a placeholder where the number stood, and puts the number back into the email that the visitor sees and approves. Phone numbers and email addresses are easy to find in a text. Names are not.
- **Old conversations.** Nothing deletes them yet. Version 1 needs a period after which they [are deleted](../architecture/rules/evidence.md#deleting-retained-data).

### How it runs

One backend process holds one Kernel Worker, one Driver and the Runtime code, over a Postgres database. On a Mac, ArrokothI brings its own Postgres, and starts and stops it, so a builder needs no Docker. Everywhere else it uses an ordinary Postgres that somebody runs (owner decision 2026-12-26). Every decision is committed to that database; in-memory storage is only for tests. Execution is [trusted](../architecture/rules/hosts.md#rules-for-trusted-and-isolated-execution): the Runtime runs in the same process without a sandbox. A factory-run program still acts outside only through declared operations: it holds no keys, and can act only by calling the tools declared for it. A Runtime written by hand gets no such guarantee without a sandbox. The core is written in Python and served over HTTP; the web UI is TypeScript, using a client generated from the service's OpenAPI description.

### Where agents run

Version 1 installs the factory and the execution layer together, as one package. A builder runs it on their own machine or server, which keeps their data with them (S9). A website reaches a published agent through the widget snippet or an API key (S6, S7). A provider that serves several businesses runs one install for each of them; the owner chose this over hosting many businesses in one install for version 1 (2026-12-19). The factory and the execution layer meet only through the catalog's functions and the published blueprint file ([catalog rule 6](../architecture/rules/catalog.md#rules)), so later versions can install them apart.

Later, in this order:

1. A hosted factory website with a shared gallery of blueprints, whose agents still run on the builders' own installs (S8).
2. One install hosting the agents of many businesses, each with its own settings, allowed domains and limits (S6). This needs [isolated execution](../architecture/rules/hosts.md#rules-for-trusted-and-isolated-execution), because the provider runs code from people it does not control.
3. One-click deployment to a business's own cloud account, and using ArrokothI as a library in an application's own processes, each when a story needs it. The service is built on the library from the start, so this adds support and documentation, not a second Kernel.

### Blueprints: decided for now, and still open

The owner accepted the first, second and fourth rows below for now (2026-12-22), and expects to change the design after using the factory. Chapter 18 states it, based on a [comparison of seven systems](../research/2026-12-blueprint-comparison.md). Nothing in the execution layer depends on the answers. The Kernel needs only a blueprint version that never changes, the operations and the other blueprints it declares, their fixed arguments, how often each operation may be used, and which actions need a yes. The model gateway needs its spending cap.

| Question | Answer | Version |
| --- | --- | --- |
| What is a blueprint? | One program with the limits on what it may do. The limits are enforced; the program can be an agent, a workflow or code | v1 for agents and linear workflows; code later |
| How do people see the limits? | A card made from the blueprint, shown before it is published, copied or run | v1 |
| Can one blueprint contain another? | Proposed: it uses another by naming an exact version. Each use is a child Execution | later, with children; the file format leaves room for it in v1 |
| Can a blueprint be kept as a file? | Yes: a readable file that a developer can keep in git, with `blueprint.export` and `blueprint.import` | v1 |
| Does the spending of a child count toward its owner's cap? | Open | with children |
| What does a copy bring of the blueprints it uses? | Open. The name of a blueprint gives no right to use it | with the gallery (S8) |
| Is there one factory, or one for each kind of agent? | One factory with several [starting points](../architecture/rules/catalog.md#starting-points), which have no functions of their own (owner decision 2026-12-29) | v1: a business that talks with its customers, then answers from documents |

What the factory has so far is made for a business that talks with its customers: the text that every agent hears and the wizard's task both say so. That is the first starting point. It is separated from the general part when the second one is built, because only two show what they share, and what they share is the general factory. The second is the agent that answers from documents (S3), first made for a builder who asks it about their own documents, such as research papers. It has no visitor, no details to collect and no email, so it shows more of what is general than another agent for a website would.

### What version 1 imports

Each import needs the license review in [AGENTS.md](../../AGENTS.md) before it is added. The rows on transactions and on the agent loop were decided by [the spike](#the-spike).

| Need | Candidate | Where it is used |
| --- | --- | --- |
| Atomic commits and conditional writes | PostgreSQL transactions, with no durable-workflow engine on top | [atomic decisions](../architecture/rules/exchange.md#rules-for-decisions-the-kernel-commits-atomically) |
| A Postgres on a Mac, without Docker | The Postgres programs in the package pixeltable-pgserver. On Macs only, because its Linux files also contain software under the GPL | [storage](../architecture/rules/hosts.md#rules-for-storage) |
| Agent loop, pausing on a tool call and resuming with its result, conversation state | Pydantic AI | [mediated tool sequence](../architecture/rules/drivers.md#rules-for-a-tool-call-that-goes-through-the-kernel) |
| Tool argument and result validation | jsonschema | [value and schema fidelity](../architecture/rules/drivers.md#rules-for-keeping-values-and-schemas-intact) |
| Canonical JSON for hashing approved payloads | an RFC 8785 (JCS) library | [values](../architecture/rules/values.md#comparing-two-values) |
| Retrieval for S3 | pgvector | [views and retrieval](../architecture/rules/runtime-patterns.md#reading-and-sending) |
| Skill packages | the Agent Skills format | [skill and package](../architecture/rules/runtime-patterns.md#rules-for-skills-and-templates) |
| MCP, for the tools of other servers and for the builder's own assistant | the MCP Python SDK | [mapping worksheet](../architecture/rules/drivers.md#rules-for-mapping-a-protocol) |

### The spike

It ran on 2026-12-22, before the build. It asked three questions on S1's path, with a process killed at each step:

1. Does a Pydantic AI run paused on a deferred tool call resume correctly from history saved in Postgres after the process is killed? This is the seam both approval and, later, children rely on.
2. Which of ArrokothI's own promises can DBOS carry: retry-safe creation through workflow IDs, dispatch, cancellation, a durable mailbox, timers? And which steps does it re-run on its own, so that no step that may have sent the email is ever re-run [automatically](../architecture/rules/hosts.md#rules-for-an-engine-that-repeats-steps)?
3. Can the saved conversation and the accepted Outcome commit in one transaction? If they can, a separate native checkpoint store, with its retention problem, is not needed.

**Result** ([full account](../research/2026-12-durability-spike.md)):

1. Yes. Pydantic AI resumes correctly, so version 1 uses it.
2. Only some of them. An ordinary DBOS step that was running when the process died sent the email again, and a repeated request with changed content was accepted without an error.
3. Yes. One Postgres transaction holds both.

**Decision** (owner, 2026-12-22): the execution layer uses plain Postgres transactions, without DBOS. ArrokothI builds its own dispatch, mailbox, cancellation and deadline. DBOS can still join such a transaction later, for example as a queue for many workers.

What follows for the build:

- Postgres came first, and is the only database since 2026-12-26 ([W19](withdrawn.md#w19)).
- The spike found three gaps in the rules, which now state:
  - [which Events end a wait for an Effect](../architecture/rules/waits.md#waiting-for-an-effect);
  - [how an Outcome withdraws a waiting action](../architecture/rules/effects.md#withdrawing-an-action), and what the agent is told when the action was admitted first;
  - that the agent loop may offer the model [this one control](../architecture/rules/catalog.md#rules) besides the blueprint's tools.
- The model decides whether a message is a correction. The build has to test that with a real model, because the spike used a scripted one. If the model misses a correction, the old action keeps waiting.

### How it is tested

- **An independent oracle.** A fake email API that counts sends, drops replies and commits late. It is written by a different model family from the implementation, so the implementation cannot hide a duplicate.
- **Real faults from the first day.** Process kills against a real Postgres, not an in-memory fake.
- **One model check.** The effect chain (intent, approval, dispatch, unknown, reconcile) is specified once in TLA+ or a similar checker. The prose is not reviewed again after that.
- **Reviews** block only on a failing test, a production defect or a claim the code contradicts.

## Later

These stay on their pages as goals. Each comes in when a story needs it.

| Goal | Brought in by | Where it is described |
| --- | --- | --- |
| Child Executions in the smaller form: spawn, wait, cancel, account for required results, a spawn budget. Blueprints that use one another arrive with them | S4, S5 | [children](../architecture/rules/children.md#creating-a-child) |
| Messages between Executions, likely through A2A | S4, S5 | [addressed messages](../architecture/rules/children.md#sending-a-message) |
| Waits on other alternatives than a message and one approval, and wait timeouts | a story with a deadline on one wait | [waits](../architecture/rules/waits.md#what-a-wait-may-name) |
| Steering an agent while it works (owner's idea, 2026-12-22). Whoever sends a message chooses when the agent reads it: after its current work, which is how version 1 works; after the current step; or at once, dropping the model call under way. For the last two, the agent ends its Activation early with `continue`, and the next one carries the message. The [spike](../research/2026-12-durability-spike.md#1-does-a-paused-pydantic-ai-run-survive-a-kill) tried both. Neither takes back an action already sent. The builder sets the default, and website visitors get no choice | a story with an agent that works for minutes, such as S4 | [the next exchange](../architecture/rules/exchange.md#rules-for-a-retry-a-takeover-and-a-new-exchange) |
| Continuing an old website conversation in a new Execution, with its earlier messages (owner decision 2026-12-24). The widget goes on in the same Execution until that one has ended, or until a newer version is deployed and no action waits for a decision. In version 1, a visitor whose conversation has ended starts an empty one. An application with its own API key can already create a new Execution with earlier messages as its input | a story whose visitors come back | [website widget](../architecture/rules/requests.md#accepting-a-request-through-a-website-widget), [sessions](../architecture/rules/waits.md#opening-a-human-input-request) |
| A note that only the business sees, such as how urgent a case is (owner's wish, 2026-12-29). Proposed: a separate step writes it after the conversation. The agent that talks with the visitor never has it, so it cannot give it away, and the email that the visitor approves does not contain it | an intake agent whose owner sorts cases (S2) | [the fields an agent collects](../architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects) |
| Changing an Execution deadline after creation (owner decision 2026-12-24). The application can, the agent never. Version 1 keeps the deadline in a field of its own, so this is easy to add | a story whose work outlasts its first deadline | [changing an Execution deadline](../architecture/rules/lifecycle.md#changing-an-execution-deadline) |
| Resumable output subscriptions | live dashboards or replay | [output](../architecture/rules/output.md#answering-a-read-of-output) |
| Several Kernel Workers, and taking over work from one that has gone silent. One of them at a time still admits actions | load beyond one process | [attempt token](../architecture/rules/exchange.md#rules-for-the-attempt-token), [which worker admits and sends](../architecture/rules/effects.md#which-worker-admits-and-sends) |
| Runtimes outside the process: remote jobs, exposing blueprints over A2A | a remote Runtime | [Driver](../architecture/rules/recovery.md#rules-for-a-drivers-recovery-contract) |
| A crash test that comes with ArrokothI and that every author of a Driver can run (owner decision 2026-12-26). It stops the process at each point where work can stop, and checks the Driver's three answers against what really happens. It grows out of the kill tests of version 1. Kubernetes has [such a test](https://github.com/kubernetes-csi/csi-test) for its storage drivers | the first Driver written by somebody else | [the three questions](../architecture/rules/recovery.md#rules-for-a-drivers-recovery-contract), [evidence before support](../architecture/rules/drivers.md#rules-for-evidence-before-support) |
| Isolated Execution through an imported sandbox | running untrusted code | [containment](../architecture/rules/hosts.md#what-an-isolation-claim-tests) |
| Managed resources: reattachment, cleanup, capacity | sandboxes or workspaces | [resources](../architecture/rules/hosts.md#rules-for-resources) |
| Progress migrations and forks | long-lived Executions across releases | [compatibility and migration](../architecture/rules/recovery.md#checking-compatibility) |
| Policy rules evaluated by Cedar | approval rules beyond "who may approve" | [check the concrete request](../architecture/rules/authority.md#checking-a-concrete-request) |

## Future experiments

Ideas kept to be tested, each with the test that keeps or drops it.

| Experiment | Test | Kept if |
| --- | --- | --- |
| Child supervision: detaching or handing off a child, replacement by policy, control when the parent closes | Once children exist, run S4 or S5 with and without it | It prevents a failure the smaller children goal cannot handle |
| ArrokothI's own Agent and Workflow implementations, with stage barriers, joins, memory and context handling | Build one story both ways: on the imported framework and on the own implementation | The own implementation is clearly better on that story |
| A sandbox that makes a Driver's answers true, instead of leaving them a promise (owner decision 2026-12-26). The Runtime can reach nothing outside except through the Kernel and the model gateway, so a second run cannot repeat a hidden action. Snapshots of its files and processes bring back its saved state without its help, as in the research system [Crab](https://arxiv.org/abs/2604.28138). It needs [isolated Execution](../architecture/rules/hosts.md#rules-for-trusted-and-isolated-execution) first | Run an agent framework unchanged in the sandbox. Kill it at many points, while fake services count what reaches them | Work always goes on from the state the Kernel accepted, or is held. Nothing outside happens twice. The snapshots cost less than doing the lost work again |
| A wizard that also learns from tries of the agent, not only from what the builder writes in [its rounds](../architecture/rules/catalog.md#the-wizards-rounds): the builder tries the agent, says what it should have done instead, and the assistant turns that into a change and a saved scenario, until the agent does what the builder meant (owner's idea, 2026-12-22) | People who have never built an agent build S2 twice, with the rounds alone and with this loop. Both are tried on conversations the builder did not use while building | Agents built with this loop do what their builders wanted clearly more often |
