# Agents, workflows and other Runtime patterns


The pages before this one name what the [Kernel](execution.md#kernel) decides about. This page opens the box the Kernel deliberately leaves shut — the [Runtime](execution.md#execution-runtime) — and names what is commonly built inside it: how a Runtime divides its work, what it shows a model and how it reads the answer, and what it may see, send, load and call. Throughout, a *model* means an AI model such as a large language model: something a Runtime may call, usually through an API run by an outside *provider*.

The earlier terms had to be exact because Kernel and deployment guarantees are stated in them. These are optional. A Runtime can be a short function, a workflow engine, a remote service behind its [Driver](execution.md#execution-driver), or an Agent looping around a model. It can build the structures named here, build them under other names, or build none of them, and still be a correct Runtime. The Kernel sees one [Execution](execution.md#execution) either way. That gives every definition below the same boundary: **a Runtime-internal structure has no Kernel mailbox, no authority of its own and no Kernel lifecycle**, whatever native lifecycle its own framework gives it.

Optional does not mean unconstrained, though. When a Runtime calls a model, sends content outside itself or loads a Skill, some of the entries below carry rules it must keep, and link to the pages that own them.

ArrokothI is more than its Kernel, and these terms are also the vocabulary for its own optional [reference Runtime](#reference-runtime-acceptance) facilities. Those facilities are optional for Kernel conformance, not as a product direction: ArrokothI's own Agent and Workflow systems use this vocabulary, and the [roadmap's product sequence](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/001-current-status-and-roadmap.md#sequence-and-ownership) places them after the Kernel/Driver foundation. A native framework keeps its own names.

The terms fall into three groups, which do not build on one another:

- **How a Runtime is shaped** — [Workflow](#workflow) and [Agent](#agent), the two ways control flow gets decided, plus the [Stage and local branch](#stage-and-local-branch) and [local worker](#local-worker) that divide work inside one of them.
- **What a Runtime shows a model, and how it reads the reply** — the [context](context-and-memory.md#context) it assembles, the [projection and invocation binding](context-and-memory.md#projection-and-invocation-binding) that keep a displayed name attached to what it actually invokes, and the [invocation snapshot](context-and-memory.md#invocation-snapshot-and-cache) that survives long enough to interpret a late answer.
- **What a Runtime is allowed to see, and to package** — [view and disclosure](context-and-memory.md#view-and-disclosure), the [Skill](#skill-and-package) whose manifest carries requests rather than grants, and the [service, interaction template and async handle](#service-and-interaction-template) that a Runtime uses to reach work behind someone else's contract.

[Local composition](#), [context construction](context-and-memory.md) and [state and memory](context-and-memory.md) are the mechanism pages that specify how these pieces behave together. This page says what each one is.

## A first example

Open up the weekly report from [the core vocabulary](execution.md) and look inside the Runtime. Everything visible from here is invisible to the Kernel, which continues to see exactly one Execution running one pinned [Definition](execution.md#definition) revision, answering Activations with Outcomes.

The team that wrote this Runtime built it as a **Workflow**: fetch, then summarize, then draft, then route for review, in an order fixed before anything ran. A second team, whose reports vary more from week to week, built theirs as an **Agent**: a model reads the brief and decides for itself what to do next — search, summarize, draft, ask. Each Runtime does the work of its own Execution, and the Kernel records nothing that says which pattern either one used — deliberately so.

Follow the first team's Workflow into its summarize step, which is a **Stage** — a defined unit with its own input, computation, output and transition to whatever comes next. The Stage needs three sources read and has no reason to read them one at a time, so it opens three **local branches**. The third branch hands its actual work to a summarization service running on someone else's machines. That is still a **local worker**: the report Runtime remains the party answerable for it, and the Kernel has not been told it exists.

Now turn to the second team's Agent, which faces a question the Workflow's code answered in advance: what should happen next? Answering it means deciding what a model gets to see. The Agent assembles a **context**: the brief, last quarter's figures, three retrieved passages, a note it left itself two Activations ago. A **context compiler** did that assembling. Alongside the information it sends a list of things the model may call — an **operation projection** of the mediated [operations](actions.md#operation) this Execution is permitted to use. `publish_report` appears under the **callable alias** "Publish this week's report", because that is the phrase a model handles well. An **invocation binding** records, for this one request only, that the alias means `publish_report` at revision 2 — and that `note_update`, which arrives in the provider's tool syntax looking exactly the same, is a **local control** that touches nothing but the Runtime's own scratch state.

The model answers ninety seconds later, choosing "Publish this week's report". By then the catalog has been republished and that phrase points at revision 3, but the Runtime reads the answer as revision 2, from the **invocation snapshot** it saved of the request it sent.

A few more terms are already in play without having been named. What the compiler was allowed to put into that context came from a **view**: the fields and objects that the [principal](authority.md#principal-and-authority) the report runs on behalf of may read. What the Agent then actually sent to the model's provider was **disclosure**, and it cannot be taken back. And the Agent's drafting machinery was not written by the second team at all — it was imported as a **Skill**, a package of instructions and scripts whose **package manifest** lists the operations it would like to use. The deployment answered that list. The manifest did not.

The Kernel interprets none of this. It accepted the report's Outcomes without knowing that any of these words applied.

## How a Runtime is shaped

The first two terms describe who decides what a Runtime does next: code written in advance, or a model at run time. The second two name the pieces a Runtime divides its work into.

### Workflow

A **Workflow** is a Runtime, or a part of one, that primarily follows a control flow fixed before the work runs. That control flow may include branches and loops that models select among.

A model can do a great deal inside a Workflow without making it something else. It can pick which of four prepared paths a request takes. It can review a draft and send it back for revision until the draft passes. It can read the brief, split it into as many subtasks as the brief needs, and hand each to its own model call before the results are merged. In every case the model decides what goes into a step — which path, how many subtasks, what each one covers, whether a draft is good enough. The code still decides the shape: what kind of step comes next, and what ends the work. These three are the routing, evaluator-optimizer and orchestrator-workers patterns from Anthropic's [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), whose line between workflows and agents this page follows.

### Agent

An **Agent** is a Runtime, or a part of one, whose control flow a model or policy directs while the work is running, rather than one fixed in advance.

An Agent goes one step further than a Workflow. The model or policy decides not only what goes into a step but what the next step is and when the work is done, usually in a loop that acts, looks at the result and decides again. That suits work whose steps cannot be laid out in advance: the report may need three sources or thirty, and which ones matter depends on what the first one turned up. The price is predictability. Nobody can read the path in advance, and two runs over the same input may take different ones, which is why, as that article advises, an Agent is usually worth reaching for only when a Workflow cannot express the work.

While an Agent waits ninety seconds for its model to answer, the Execution shows `RUNNING`, not [`WAITING`](input-and-waits.md#wait-subscription-and-generation). The model call is the Runtime's own work, and `RUNNING` means only that an Activation is still unresolved; `WAITING` is reserved for a dependency the Runtime declared to the Kernel in an accepted Outcome. So a long `RUNNING` is neither a sign that the Agent is stuck nor proof that it is healthy.

Agent and Workflow are not exclusive, and the Kernel never asks which one a Runtime is. Each can use the other, in two ways. Inside one Runtime, a Workflow's review step can run an Agent loop, and an Agent can call a small Workflow as a function; the Kernel sees neither. Or either one can hand work to a separate [child Execution](children-and-messages.md#child-and-ownership), whose own Runtime may be an Agent or a Workflow; that child is Kernel work with a lifetime of its own. The next two entries name the pieces for the first case, and the Stage entry is where the choice between the two comes up.

Planner, evaluator, router, critic and retriever are application roles inside either kind of Runtime. They are not separate kinds of anything, and adding one does not add a Kernel concept. A Runtime that calls one part of itself "the planner" has named a function; it has not created something the protocol can address, authorize, cancel or recover.

### Stage and local branch

A **Stage**, also called a local node, is a defined unit of input, computation, output and transition inside a [Workflow](#workflow) Runtime. A **local branch** is control flow that owns its own intermediate steps and its own result within the enclosing Runtime.

The two name different things. A Stage is a *step*: the report Workflow's fetch, summarize and draft are three Stages, one after another, each handing its output to the next. A branch is a *path running alongside others*: the summarize Stage opens three branches so that three sources are read at once, and each branch keeps its own steps and result until a join collects them. A branch can contain several Stages, and branches are not limited to Workflows — an Agent that runs three searches side by side has opened three branches too.

Both follow this page's shared rule. The three Stages are not three Executions, and the three branches are not three more: the Kernel cannot address or cancel any of them, and does not know how many there are. Each term still earns its name, because each marks a different decision a Runtime author makes.

A Stage marks the choice between a step inside one Execution and a [child Execution](children-and-messages.md#child-and-ownership). The Stage is the cheap side: it costs nothing the Kernel has to track and buys nothing the Kernel can offer. A child buys a lifetime the Kernel can address on its own, and pays for everything a lifetime carries, including a parent that cannot finish until it has accounted for the child. [Children](children-and-messages.md#children) owns when that price is worth paying.

A branch marks the point where work inside one Execution becomes concurrent, without any of the protection the Kernel gives between Executions. The Kernel's single-writer rule fences accepted progress, not the files, rows or native sessions that two branches can both reach. [Forks, joins and corrections](#forks-joins-and-corrections) owns what a Runtime has to do about that, along with joins and merges.

### Local worker

A **local or delegated worker** is internal work that a Runtime or a native framework manages on its own.

Stages and branches describe how a Runtime arranges its work. A local worker is a piece of that work the Runtime hands off and keeps track of: a background task, a subprocess, a subagent its framework starts, or a call to an outside service like the summarization service in the first example.

*Local* describes who answers for the work, not where it runs. A local worker may run in another process, on another machine or inside a vendor's service, with its own IDs, retries and cancellation. It is still local, because the Runtime, with its Driver, answers for all of that. It stops being local only when the application explicitly creates it as Kernel work — an Execution of its own, such as a child — and from then on it has everything an Execution has.

That makes *worker* on its own ambiguous. A local worker is not a child Execution, and it is not a [Kernel Worker](hosts-and-resources.md#kernel-worker), the process role that performs Kernel transitions; that entry lists every kind of worker in this vocabulary and the qualifier each one needs.

Supervising delegated work — judging its results, deciding whether to retry — is likewise an application or Runtime job, not a Kernel facility. The Kernel helps only when the supervised work is child Executions, because only those are Kernel work: [supervision](children-and-messages.md#child-and-ownership) names what it contributes, and [finite expansion and supervision](children-and-messages.md#finite-expansion-and-supervision) owns the accounting and controls a supervisor's choices use.

## What a Runtime is allowed to see, and to package

Unlike the previous group, these entries apply to any Runtime, whether or not it calls a model: they are about permission rather than the mechanics of a request.

Each entry separates something that looks like permission from what actually decides it. A view says what may be read, but a scope label does not grant one, and what was actually sent is a separate fact. A Skill's manifest asks for operations but is not given them by asking. A service, a template's defaults and an async handle help a Runtime reach outside work, and none of them authorizes anything.

## Skill and package

A runtime **Skill** packages instructions, references, assets or scripts, and optionally a root composition. It can enrich a Runtime, or invoke work, without being an Execution and without being an authority grant. A **package manifest** describes the package's source, version, entry points, bindings and requested requirements.

A Skill is assembled in one place to be loaded in another. It may be written by the team that uses it or imported from elsewhere, as the drafting Skill in the first example was, and elsewhere can include a party the deployment does not control. The rules below hold either way.

The manifest is a request, never a grant. A manifest listing `publish_report` says what the package would like to use. It reads like configuration, and that is the hazard: configuration records a decision the operator made, while a manifest records what the package's author wanted, even when author and operator are on the same team. Enabling the package is the deployment's decision, and it decides only that: what the package may then do is still bounded by the Execution's [authority](authority.md#principal-and-authority) and current policy. Preflight checks whether what a manifest names is present and resolvable, not whether it is permitted, and an imported list of allowed tools cannot widen that bound. The manifest is one case of the wider rule that [content is not authority](authority.md#content-is-not-authority).

The package's contents follow the same distinction. Its descriptions are content: they can shape what a Runtime proposes and can settle nothing. Its scripts run only where the Runtime and isolation requirements stated for them are met. And credentials, local sessions and private memory do not belong in a package at all, because whatever is packed into it reaches everywhere it is loaded. [Notes, controls and packages](#notes-controls-and-packages) owns what a deployment pins before enabling one.

This repository also contains coding-agent workflow skills under `.agents/skills/`. They are tooling for people and agents working *on* ArrokothI, not runtime Skills, and not part of the architecture this page describes.

## Service and interaction template

A **service** exposes selected input, result and interaction contracts while keeping its implementation private. An **interaction template** supplies parameterized predefined or context input. An **async handle** correlates native external work.

Each of the three is easy to mistake for a term defined elsewhere, and the three mistakes are different.

A service is not an [operation](actions.md#operation). An operation is a pre-declared contract for one kind of mediated work, and admission, consent and evidence all attach to it. A service is an implementation boundary that may stand behind several operations, or behind none. The summarization service in the first example stands behind none: the report Runtime calls it directly, through a local worker, and no admission is involved.

An interaction template is not a grant, and it is not [exact consent](authority.md#exact-consent). A template is a prepared request with blanks — say, "publish this week's report to {account}" — where the Runtime fills each blank from a default or from context. Filling in a blank decides what is being asked for. It does not make the request any more allowed, and it does not count as anyone approving the value it filled in. If a person approved publishing to the team account and the template then fills in the company-wide account, the request being sent is not the one they approved. It is a new request, and it needs its own decision.

An async handle is not permission, and it is not a [correlation identifier](children-and-messages.md#message-request-and-correlation) in the Kernel's sense. It is a native value that lets a Runtime find its own outstanding external work again. Like every identifier in this architecture, holding one authorizes nothing.

None of the three implies a new mandatory Kernel entity, and none requires a portable descriptor hierarchy that every Runtime must adopt.

Next in the reading order: [state](state-and-recovery.md) — what an Execution keeps, and who stands behind each thing it keeps.

## Composing work inside a Runtime

[Agent, Workflow, Stage and local branch](#) are optional Runtime role concepts. They do not introduce Kernel schedulers or kind unions. A native Crew/Flow or ordinary code may supply this composition more simply.

**Status:** Optional Runtime design, R2. Foreign Runtimes keep their own composition. This is target specification, not shipped behavior.

This page is optional in a way the Kernel pages are not: nothing here is a Kernel guarantee, and a native framework that already composes work well should keep doing so. What it offers is the set of problems that reliably appear when work is broken into pieces inside one Execution — passing typed values between them, knowing when a piece is genuinely finished, running pieces concurrently and merging what they produce, and keeping their scratch state apart. The Kernel is present throughout only as a constraint: it accepts one writer's progress per Execution, and that does nothing to serialize whatever the branches are touching.

### Typed work and completion barriers

Pass local values directly between functions/nodes. A transform validates or changes values; its enclosing Runtime chooses retry/branch/failure. Keep Stage output distinct from computed terminal result. Across the Kernel protocol, use supported [JSON values](values.md#boundary-value-and-root) or explicit application references, refusing unsupported values.

```text
extract → {claims, sourceRef} → validate → two local analyses
        → declared-order join → report reference
        → mediated publication → observed receipt → completion
```

No memory write, JSON-as-text convention or extra model call is needed just to transfer that object. Keep Stage completion barriers inside the Workflow: finish required local work, account for required action/[child](children-and-messages.md#child-and-ownership) results, finish transforms and commit selected output before transition. A late callback cannot mutate a later Stage's assumptions. Nonblocking work needs an explicit continuation/result owner. A function returning is not evidence that every task it started has finished. That is the whole reason barriers are explicit: a Stage that fires off work and returns looks identical, from the outside, to one that waited for it.

Independent [Effects](actions.md#effect) may share an Outcome. Dependent actions follow evidence in later [Activations](exchange.md#activation). Native async work stays inside an unresolved Activation until yielding an Outcome; do not restore a Kernel `ControllerResumption` or ad-hoc second action API.

### Forks, joins and corrections

Branching is where local composition most often goes wrong, because concurrency inside a Runtime gets none of the protection the Kernel provides between Executions. The five steps below are ordered to keep each branch's inputs, workspace and results separate until an explicit merge brings them back together.

1. Capture immutable branch input and explicit read views at fork.
2. Give branches separate [progress](state-and-recovery.md#progress), [scratch frames](context-and-memory.md#working-notes) and result slots. Qualify local proposal keys by branch and visit so loops/retries cannot collide.
3. Compute concurrently but serialize aggregate commits or use equivalent native ownership. Kernel single-writer acceptance does not serialize native shared mutation: it fences which attempt may write accepted progress, not which of two branches may write the same file or row.
4. Join required terminal results in declared order, including failures/conflicts.
5. Use an explicit merge/reducer or refuse conflicts before downstream work starts.

Result collection is not semantic synthesis: a join produces the set of what the branches returned, and deciding what that set means together is separate work somebody still has to do. Declared display order does not order external writes; use service preconditions. Reducers tolerate reordering only when their associativity/commutativity actually permits it. Side-effecting reducers need normal action contracts. Wait-all, cancel-siblings and partial-result policies are declared in advance; cancellation does not prove losing branches stopped.

When a correction arrives during computation, a native continuation binds its relevant input/state version and re-evaluates, discards, explicitly merges or restricts interleaving. Callback arrival order cannot decide which answer is current. This is [Driver fidelity](drivers-and-protocols.md), even though Kernel progress remains single-writer.

### Notes, controls and packages

Two things travel between the pieces of a composition and should not be confused: results, which are the point, and scratch notes, which are a convenience. A third thing — a Skill — can bring in whole pieces from outside, which makes the question of what it is allowed to bring with it worth stating plainly.

Use explicit [handoff](context-and-memory.md#notes-and-handoff) between scratch frames. Important data travels through results/state, not a hidden ever-growing ancestry notes stack. [Context construction](context-and-memory.md) keeps local controls distinguishable from mediated operations, even under one provider tool namespace. Model-based transforms still cost money even when they perform no external business action.

A [Skill](#skill-and-package) can load instructions into the current Runtime or invoke a composition through a function/child according to lifetime needs. Pin source/publisher/version, entry points, input/default bindings, requested operations/resources and supported Runtime/isolation requirements where used. These are preflight inputs, not grants; imported `allowed-tools` cannot widen [authority](authority.md). A package declaring what it wants is a request the deployment answers, never a self-service grant. Descriptions remain untrusted; scripts require the stated execution profile. Do not package credentials, local sessions or private memory.

Metadata-first/instructions-on-use/assets-on-demand loading is a context strategy. Exporting a composition-backed Skill to an instruction-only format must disclose lost semantics or expose a service. No universal Skill schema, registry or signing service is required for R2/S1.

### Reference Runtime acceptance

Maintain a supported build matrix: direct, helper-only, custom Runtime/host or unsupported. Preflight detects missing static bindings, not permission or all dynamic policy outcomes. Exercise stable public SDK imports in examples. R2 checks typed extraction/validation/child/join/results, stale branches, notes isolation and barriers. Quality experiments hold Kernel fixed and compare context, retrieval, planning and tool wording separately. Count failures, repeat native billing and evaluator cost; verify outcomes in the environment, not through model self-approval.

Richer joins, context IR and multi-agent strategy remain [future questions](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/future-plan.md). Useful native implementations can replace unnecessary reference machinery.
