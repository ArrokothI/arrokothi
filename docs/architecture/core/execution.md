# Executions and who does the work

*Read first:* the [overview article](../../articles/overview.md). This is the first architecture page; every later page assumes its terms.

This page defines the parties every other page talks about: the Kernel, the Execution, the Runtime and the Driver. It also defines the two things an Execution is pinned to when it is created: the Definition, which says which program runs, and the Runtime contract, which says how the exchange with that program is read.

## A first example

An application wants a weekly report prepared, and hands that request to ArrokothI. ArrokothI records it as one piece of work with an identity of its own: an **Execution**. From then on, the application can address that work. It can ask about it, send it something, or stop it, without knowing who is doing the work or how far along it is.

Something has to write the report. That something is a **Runtime**: ordinary code, an agent framework, a workflow engine, whatever the application chose. The Runtime keeps its own model loop, its own memory and its own way of working, and nothing on the ArrokothI side looks inside them.

The **Kernel** is the other party. It knows what has been accepted about the report: who asked for it, how far it has got, what it is waiting for. It knows nothing about how a report gets written. The Runtime is the opposite: it knows how to write a report, and it needs to be told when to continue and with what. The two are deliberately ignorant of each other, and this page is about the gap between them.

The Kernel bridges the gap one question at a time. Its question is an **Activation**: advance this Execution, starting from exactly this saved state, taking exactly these new inputs into account. The Kernel does not call the Runtime's API itself. It hands the Activation to a **Driver**, a small adapter that knows this Runtime's interface and translates in both directions.

The Runtime's answer is an **Outcome**: here is my new saved state, here is anything I produced, and here is what should happen next. Suppose the Runtime drafts the report and then cannot go further until the editor approves it. Its Outcome says exactly that: progress saved, now waiting for the editor. None of this is true yet. An Outcome is a proposal. It becomes accepted state only when the Kernel accepts it, all of it or none of it, in one decision.

The Kernel accepts, and the Execution waits. Later the editor replies through a trusted path, and the Kernel accepts the reply as an **Event**: an input addressed to this Execution. The Event does not go straight to the Runtime. It waits in the Execution's **mailbox** until the Kernel fixes it into a **batch** and carries it to the Runtime in a new Activation. The Runtime picks up from its saved state, reads the editor's answer, and finishes the report.

That is the whole loop. This page defines the parties in it. The exchange itself, Activation and Outcome, is defined on [One exchange](exchange.md). Events, the mailbox, batches and waiting are defined on [Input, waits and time](input-and-waits.md). The [worked trace](exchange.md#worked-trace) follows the same report with the identities, lost replies and retries this version leaves out.

## Kernel

The **Kernel** is the coordinator that accepts and records three kinds of thing for each Execution: changes to its state, inputs addressed to it, and requests for actions that go through the Kernel. It works the same way whichever model provider or framework the Runtime uses.

The Kernel owns:

- the Execution's lifecycle;
- authority checks on the actions that go through it;
- what scheduling means, such as which Execution is ready to run;
- communication between Executions;
- recovery of what it has accepted.

It does not own the algorithm that does the work.

### The Kernel decides what has happened

The Kernel accepts and records. It does not compute, and it does not supervise. What it decides is what counts as having happened.

When the Runtime reports "I made progress and I need the editor", that report is a claim. Once the Kernel accepts the claim, it is accepted state. Every later question is answered from that accepted record, not from anyone's memory and not from a live connection. Those questions include what to send the Runtime next, what work is still owed, and what to rebuild after a crash.

### Why the Kernel's job is small

The Kernel and the Runtime have to agree on only one thing: what has been accepted so far. How the report gets written never has to be agreed, because the Kernel never asks.

A larger job would not pay for itself. Suppose the Kernel also understood model loops, graph nodes, context compaction and each framework's checkpoints. It would then have to be correct about code it cannot see. It would also need changing whenever one of those frameworks changed its internals. Leaving those details to the Runtime avoids both costs. The [Kernel article](../../articles/kernel.md) says more about what the Kernel owns, and the [Runtime article](../../articles/runtime.md) about what the Runtime keeps.

### Two limits that are easy to miss

**The Kernel is not a process.** It is a set of responsibilities, not a service or a deployment unit. One backend process can carry those responsibilities alongside the Driver and the Runtime. Another deployment can split them across machines. The role that actually executes Kernel decisions is a [Kernel Worker](hosts-and-resources.md#kernel-worker). The [deployment article](../../articles/deployment.md) covers where anything runs.

**The Kernel checks only the actions that go through it.** An action is *mediated* when the Kernel is asked to authorize it. A Runtime that already has filesystem or network access never needs to ask, and no Kernel decision reaches what it does with that access. Stopping that takes either mediation or physical isolation. These are two different guarantees with two different owners. Logging what the Runtime did is neither of them. [Exposure and mediation](authority.md#exposure-and-mediation) owns all three ideas.

## Execution

An **Execution** is one piece of work that can be addressed on its own for its whole lifetime. It has an authority binding, accepted progress, and in the end a result, a failure or a cancellation. Its ID is never reused, even after the Execution is deleted.

### What "addressed on its own" means

The application can do four things to an Execution: create it, send it input, inspect it, and cancel it. Anything the application needs to name, steer, inspect, cancel or account for on its own is a candidate for its own Execution. Work the application is content to treat as part of something larger can stay inside that larger Execution's Runtime.

So the application chooses how big an Execution is, and no rule here can choose for it. A chat session can contain several Executions, one per request worth tracking on its own. A whole workflow of several agents can be one Execution, with an inner structure the Kernel never sees. Both are correct. The question is not how big the work is. It is whether the work needs its own identity, its own authority and its own recovery decision.

### Why an ID is never reused

Results can arrive long after the work they belong to has ended. A service may answer an hour later. A person may answer next week. A result may come back from another Execution.

If an Execution ID could be recycled, one of those late arrivals could be delivered, correctly by its own address, into a new piece of work that has nothing to do with it. Because an ID is never reissued, the Kernel can always tell that an arrival belongs to an Execution that no longer exists. A store that recycles its primary keys must therefore map them to a separate logical ID that is never reused.

### What is not an Execution

Several familiar things look like Executions and are not.

| Not an Execution | Why not |
| --- | --- |
| A native session | It belongs to the Runtime, and it can start before the work or outlive it. |
| A process | Processes die and are replaced while the Execution continues. |
| A user or a tenant | These are [principals](authority.md#principal-and-authority): the identities work is done *on behalf of*. |

The last row also holds in reverse: an Execution is not a principal. What an Execution holds is an [authority binding](authority.md#principal-and-authority), which links it to the principals it acts for.

The states an Execution moves through belong to [lifecycle](lifecycle.md). How one is created belongs to [one atomic creation](requests-and-identity.md#one-atomic-creation).

## Runtime

An **Execution Runtime**, or **Runtime** for short, is code or a service that performs an Execution's work. It owns the meaning of its own saved state. Its algorithms and internal workers are hidden from the Kernel.

### The Runtime owns what its saved state means

The Runtime's saved state is called its [progress](state-and-recovery.md#progress). The Kernel stores progress and hands it back unchanged at the next Activation. It never interprets it.

So the Runtime can put whatever its code needs into progress. It can be a small structured value such as `{phase: "await-editor", draftRef}`. It can be a reference to a native [checkpoint](state-and-recovery.md#checkpoint-and-locator). It can be a locator for a job still running somewhere else. The Kernel's side is custody only, as [progress](state-and-recovery.md#progress) sets out. What the progress says is the Runtime's business.

### What that buys, and what it costs

What it buys is reach. A Runtime can be a fifty-line function. It can be an [Agent](runtime-patterns.md#agent), whose model decides its own next step. It can be a [Workflow](runtime-patterns.md#workflow), which follows a predefined graph. It can be a whole third-party framework, kept intact. None of them needs rewriting in the Kernel's vocabulary. Agent and Workflow are patterns for building a Runtime, not kinds the Kernel can see.

What it costs is knowledge. Because the Kernel does not interpret progress, it cannot tell whether a saved value can still be resumed. Something else has to answer that question, and the Driver, below, exists to answer it.

### What "Runtime" does not mean

The word carries associations that do not apply here.

- **It is not a language runtime**, such as a Python interpreter or a JavaScript engine.
- **It is not the machine it runs on.** The machine or container that runs the code is an [Execution Host](hosts-and-resources.md#execution-host), a different concept with a different owner.
- **Work managed inside a Runtime is a [local worker](runtime-patterns.md#local-worker).** A local worker is neither a child Execution nor a Kernel Worker.

## Driver

An **Execution Driver**, or **Driver** for short, adapts a Runtime to the Kernel's protocol. It also declares which guarantees it can keep about resuming the Runtime's work and about the Runtime's actions.

### Declaring is part of the job

Adapting is the obvious half. The Driver turns an Activation into a call this Runtime understands, and turns the Runtime's response back into an Outcome.

Declaring is the half that follows from the Kernel's ignorance. The Kernel cannot find out for itself whether a particular framework can resume after a crash. Nor can it find out whether repeating a submission would start a second job, or whether a stale host can still change a session that has been handed to someone else. Only something that knows this Runtime can say. That is the Driver. Because the Kernel's recovery behavior depends on the answers, the declaration is part of what a Driver is, not optional documentation attached to one.

Declaring honestly includes declaring that a guarantee is not there. "This integration cannot prove safe resumption" and "this works only within one process" are useful answers. A Driver that claims every guarantee is either unusually complete or untested. The [support record](drivers-and-protocols.md#support-record) lists the questions a Driver answers.

### A Driver is only an adapter

A Driver is not a second scheduler, a required service or a necessary process boundary. It can be a function in the same process, a client for a subprocess, or an adapter for a remote job. The logical route Kernel → Driver → Runtime does not mean two network hops.

### The two directions are not mirror images

The Driver translates in both directions, but the two happen at different moments and travel by different routes.

**Outbound** is simple. The Kernel hands the Driver an Activation. The Driver forwards its exact input to the Runtime by whatever route reaches it, such as calling a local function or submitting a remote job, and the call ends. The Kernel does not read what that call returns, and does not wait on it. The Driver decides nothing here either. The Activation already fixes which program runs and what state the work resumes from, and the Runtime does the work.

**Inbound** comes later, by its own route. When the Runtime produces a result, the Driver turns it into an Outcome. Nobody fixed in advance when that happens. The Driver submits the Outcome with the [submission authority](exchange.md#submission-authority) it received with the Activation. That authority shows the answer comes from the attempt that is allowed to give it. The Outcome is still only a proposal until [Outcome acceptance](exchange.md#outcome-acceptance) decides on it. No part of the outbound call is held open waiting for it.

### Reporting that the hand-off arrived

Between those two moments, the Kernel is missing one fact: did the hand-off reach the Runtime? The Driver answers that question explicitly. It uses a reporting capability that the Kernel supplies along with the Activation. The Driver does not answer by returning a value for the Kernel to watch, because that would blur "I delivered it" into "the work finished".

The report stays small on purpose. It says the hand-off was acknowledged, or that it was not. It does not say the Runtime finished. It does not say any Outcome was accepted. A reported failure does not prove that the Runtime's work never started. The [delivery reporting boundary](exchange.md#delivery-reporting-boundary) owns the exact rule, including what a missing or late report means. The [Driver article](../../articles/driver.md) covers what a Driver's translation must preserve.

### Identities on the two sides do not line up

An Execution or an Activation does not have to match one native run, session or job. One native session may span several native runs. One Activation is not automatically one conversation turn. Each Driver declares in its [support record](drivers-and-protocols.md#support-record) how the identities line up.

### How many Executions one Driver serves

This is not decided yet. <!-- OPEN(unassigned): how many Executions one Driver serves. Only the two facts below are settled. Whoever assigns an owner: state the rule here and delete this marker; until then prose must not imply an arrangement. open-choices.md §4 -->

Two facts are settled:

- A Driver adapts one particular Runtime, not one particular Execution.
- What an Execution pins at [creation](requests-and-identity.md#one-atomic-creation) are revisions, including the [Runtime contract](#runtime-contract)'s. It pins no Driver. So the pins neither require nor forbid a Driver per Execution.

A deployment might share one Driver across many Executions, build one per Execution, or replace the Driver behind a long-lived Execution. None of these is decided here. The missing rule is an open question, not permission to assume whichever arrangement is convenient.

## Definition

A **Definition** is the versioned code or configuration that an Execution runs. When the factory creates an Execution, the Definition is a published [blueprint](../factory/README.md#blueprints) version. The Kernel holds the pinned revision and does not interpret it. The pin answers *which program*, not just a friendly name.

### The program and its revision

Two things are named here, and keeping them apart helps. The Definition is the program itself: the code or configuration that prepares the weekly report. A Definition [revision](requests-and-identity.md#revision) is one exact version of that program. The revision is enough to say which program an Execution runs, without the Kernel knowing what the program does.

### Why pin a revision rather than a name

A name resolves to whatever it points at when someone looks. That is fine for a call that returns in a second. It is wrong for an Execution that may live for a week across several restarts. Between the first Activation and the last, the code behind a name can be redeployed, renamed or replaced.

A pinned revision avoids that. Every later Activation can say which program the exchange belongs to. Recovery can ask whether that exact program is still available, rather than hoping the current one is close enough.

### Fixed at creation

Creation binds the Definition revision, the Execution's authority and its first input in one accepted decision. Binding them together, rather than one after another, means an Execution never exists without an accepted meaning. It never has an ID while still lacking an answer to who may act for it or which code reads its progress. [One atomic creation](requests-and-identity.md#one-atomic-creation) owns that rule.

Because creation fixes the revision, a retried creation request cannot quietly change it. A retry that reuses the same [creation request ID](requests-and-identity.md#request-key-and-input-id) but carries different Definition content is a conflict. It creates nothing, and it does not update the program. That identity includes the caller's creation key and the caller's context. Letting different content through under it would turn the retry path into a way to change what an Execution runs without anyone deciding to.

## Runtime contract

A **Runtime contract** is a separate, versioned agreement that the Driver uses to read the exchange. It says how an Activation becomes a call to the Runtime, and how the Runtime's result becomes an Outcome and progress. The Kernel holds only its pinned revision. Whether a Runtime can continue an Execution is decided by this pin, never by a label such as "Agent" or "Workflow".

### Two questions, two pins

"Can this code still run this work?" hides two questions, and the Definition answers only the first.

1. *Which program* runs?
2. *How is the exchange read?* That is, how does an Activation become a call to the Runtime, and how does the Runtime's response become progress it will recognize later?

Giving each question its own pin means a change to either can be detected, not guessed.

### Why a label does not tell you

It is tempting to think that knowing an Execution is "an Agent" or "a Workflow" says whether its progress can be read. It does not. Those are patterns for building a Runtime, and many implementations share them. Two Agents can store progress in completely different formats, and an Agent and a Workflow can share one. That is why no such label appears anywhere in the Kernel's model.

### The contract is not the codec

A Runtime contract is also not the progress [codec](values.md#codec). The two are easy to confuse: both have versions, and both concern reading accepted progress. The codec turns stored bytes into a value. The contract says what that value *means* when the work resumes.

The difference has a concrete failure case. Suppose a newer contract renamed a field in the progress. The same bytes still decode perfectly, and they now mean something different. An Execution in that state must be held, not resumed. Only a separate contract pin makes that situation detectable at all.

## What this page does not cover

- The exchange between Kernel and Runtime: [One exchange](exchange.md).
- Events, the mailbox, batches and waits: [Input, waits and time](input-and-waits.md).
- The states an Execution moves through: [lifecycle](lifecycle.md).
- How an Execution is created and how retried requests are recognized: [Requests, identity and receipts](requests-and-identity.md).
- Where each piece runs: [Hosts, trust and resources](hosts-and-resources.md).

## What to remember

- The Kernel decides what counts as having happened. It records; it does not compute or supervise.
- An Execution is one piece of work the application can create, send input to, inspect and cancel. Its ID is never reused.
- The Runtime does the work and owns what its saved progress means. The Kernel stores progress without reading it.
- The Driver adapts the Runtime and declares which guarantees it can keep. The Kernel's recovery depends on those declarations.
- An Execution pins two revisions at creation: its Definition (which program) and its Runtime contract (how the exchange is read).
