# Executions and who does the work


These are the canonical definitions of the terms every other page assumes. Each one is defined here and nowhere else.

## A first example

An application wants a weekly report prepared, and hands that request to ArrokothI. ArrokothI records it as one piece of work with an identity of its own: an **Execution**. From now on the application can address that work — ask about it, send it something, stop it — without knowing anything about who is doing it or how far along they are.

Something has to actually write the report, and that something is a **Runtime**: ordinary code, an agent framework, a workflow engine, whatever the application chose. The Runtime is not the Kernel. It keeps its own model loop, its own graph, its own memory, and the Kernel never looks inside any of them.

So there are two parties who are deliberately ignorant of each other, and the gap between them is this page's whole subject. On one side, the **Kernel** knows what has been accepted about the report — who asked for it, how far it has got, what it is waiting for — and knows nothing about how a report gets written. On the other, the Runtime knows how to write a report and needs to be told when to continue and with what.

The Kernel bridges that gap by asking, one question at a time. Its question is an **Activation**: advance this Execution, starting from exactly this saved state, taking exactly these observations into account. The Kernel does not call the Runtime's native API itself — it hands the Activation to a **Driver**, a small adapter that knows this particular Runtime's interface and translates in both directions.

The Runtime's answer is an **Outcome**: here is my new saved state, here is anything I produced, and here is what should happen next. Suppose our Runtime drafts the report and then cannot go further until the editor approves it. It says exactly that: progress saved, and now waiting for the editor. None of this is true yet. An Outcome is a proposal, and it becomes accepted state only when the Kernel accepts it — in one decision, all of it or none of it.

The Kernel accepts, and the Execution settles into waiting. Later the editor replies. That reply arrives through a trusted path, the Kernel accepts it, and it becomes an **Event**: an observation addressed to this Execution. An Event never goes straight to the Runtime. It sits in the Execution's **mailbox** until the Kernel pins it into a **batch** and carries it to the Runtime in a new Activation. The Runtime picks up from its saved state, reads the editor's answer, and finishes the report.

That is the entire loop, and the fourteen terms below name its pieces precisely. They fall into four groups, in the order the story used them:

- **Who is involved** — [Kernel](#kernel), [Execution](#execution), [Execution Runtime](#execution-runtime) and [Execution Driver](#execution-driver), plus the [Definition](#definition) that pins *which program* an Execution runs and the [Runtime contract](#runtime-contract) that separately pins *how the exchange is read*.
- **One exchange** — [Activation](exchange.md#activation) asks; [Outcome](exchange.md#outcome) answers.
- **What arrives** — an [Event](input-and-waits.md#event), the [mailbox](input-and-waits.md#mailbox) that holds it, and the [batch](input-and-waits.md#batch-reservation-and-acknowledgment) that pins some of it into an Activation.
- **Waiting for what arrives** — a [wait](input-and-waits.md#wait-subscription-and-generation), the [readiness](input-and-waits.md#readiness) that survives it, and the [timeout Event](input-and-waits.md#timeout-event) that ends it when nothing else does.

The same report appears throughout as the running example. [The worked trace](exchange.md#worked-trace) adds the identities, lost replies and retries that this page's version leaves out.

## Who is involved

Six terms name the parties and what an Execution is bound to: the Kernel that accepts, the Execution it accepts things about, the Runtime that does the work, the Driver between them, and the Definition and Runtime contract, whose revisions an Execution pins when it is created.

### Kernel

The **Kernel** is the provider-neutral coordinator that accepts and records Execution state changes, addressed observations and mediated action requests. It owns lifecycle, authority enforcement on mediated paths, scheduling semantics, communication and recovery of accepted state. It does not own the work's algorithm.

The verbs in that definition are narrow on purpose. The Kernel accepts and records. The Kernel does not compute, and the Kernel does not supervise. What the Kernel decides is what counts as having happened. When the Runtime reports "I made progress and I need the editor," that report is only a claim. Once the Kernel accepts the claim, the claim is accepted state, and every later question — what to dispatch next, what work is still owed, what to reconstruct after a crash — is answered from the accepted record rather than from anyone's memory or from a live connection.

The Kernel's job stays this small for a practical reason. The Kernel and the Runtime have to agree on one thing only: what has been accepted so far. How the report actually gets written never has to be agreed, because the Kernel never asks.

A larger job would not pay for itself. Suppose the Kernel also understood model loops, graph nodes, context compaction and provider checkpoints. The Kernel would then have to be correct about behavior inside code the Kernel cannot see, and would need changing whenever any of those frameworks changed its own internals. Leaving those details to the Runtime avoids both costs. [The Kernel page](../../articles/kernel.md) says more about what the Kernel owns; [the Runtime page](../../articles/runtime.md) says more about what the Runtime keeps.

Two limits on the Kernel are worth stating now, because both are easy to read too broadly.

First, the Kernel is not a process, a service or a deployment unit. The Kernel is a set of responsibilities. One backend process can carry those responsibilities alongside the Driver and the Runtime; another deployment can split them across machines. The operational role that actually executes Kernel transitions is a [Kernel Worker](hosts-and-resources.md#kernel-worker), and [deployment](../../articles/deployment.md) owns the question of where anything runs.

Second, "authority enforcement on mediated paths" is a deliberately narrow claim, not loose wording. A path is mediated when the Kernel is actually asked to authorize it, and a Runtime that already holds filesystem or network access need never ask — no Kernel decision reaches what it does then. Stopping that takes mediation or physical isolation, two different guarantees with two different owners, and telemetry is neither. [Exposure and mediation](authority.md#exposure-and-mediation) owns all three.

### Execution

An **Execution** is one independently addressable logical lifetime of work, with an authority binding, accepted progress and an eventual result, failure or cancellation. Its ID is never reused, even after deletion.

"Independently addressable" means four concrete things the application can do: create the Execution, submit input to it, inspect it, and cancel it. Anything the application needs to name, steer, inspect, cancel, or account for independently is a candidate for its own Execution. Work the application is content to treat as part of a larger unit can remain internal to that Execution's Runtime.

The application therefore chooses the granularity, and no rule on this page can choose it on the application's behalf. A chat session can contain several Executions — one per request worth tracking on its own — while an entire multi-agent workflow can be a single Execution whose internal structure the Kernel never sees. Both are correct. The question is not how big the work is but whether it needs its own identity, its own authority and its own recovery decision.

The never-reused rule keeps late arrivals from landing in the wrong lifetime. A service's result, a person's answer or a result routed back from another Execution can reach the Kernel long after the work it concerns has ended — a service answering an hour later, a person answering next week. If an Execution ID could be recycled, one of those late arrivals could be delivered, correctly by its own address, into a piece of work that had nothing to do with it. Never reissuing an ID makes "this is for an Execution that no longer exists" a fact the Kernel can always establish. A store that recycles primary keys therefore has to remap through a separate logical ID that is never reused.

Several familiar things are not Executions, and each one tempts for a different reason. A native session is not: it belongs to the Runtime and can outlive or predate the work. A process is not: processes die and are replaced while the Execution continues. A user or a tenant is not: those are [principals](authority.md#principal-and-authority), the identities work is done *on behalf of*. That last distinction runs the other way too: an Execution is not itself a principal. What it holds is an [authority binding](authority.md#principal-and-authority), defined with principals on the next page.

The states an Execution moves through, and the transitions between them, belong to [lifecycle](lifecycle.md). How one comes into being belongs to [creation](requests-and-identity.md#one-atomic-creation).

### Execution Runtime

An **Execution Runtime**, shortened to **Runtime**, is code or a service that performs an Execution's work and owns the meaning of its continuation data. Native algorithms and internal workers stay opaque to the Kernel.

"Owns the meaning of its continuation data" is the clause the whole boundary rests on. The Runtime's saved state — its [progress](state-and-recovery.md#progress) — is stored by the Kernel and handed back unchanged at the next Activation. The Kernel never interprets it. So the Runtime can put in it whatever its own code needs: a small structured value like `{phase: "await-editor", draftRef}`, a reference to a native [checkpoint](state-and-recovery.md#checkpoint-and-locator), a locator for a job still running somewhere else. The Kernel's side of that is custody only, set out under [progress](state-and-recovery.md#progress); the Runtime owns what it says.

That opacity buys the architecture its reach and charges a specific price. The reach: a Runtime can be a fifty-line function, an [Agent](runtime-patterns.md#agent) whose model decides its own control flow, a [Workflow](runtime-patterns.md#workflow) following a predefined graph, or an entire third-party framework kept whole. None of those needs to be rewritten in Kernel vocabulary, and Agent and Workflow are patterns for building a Runtime rather than kinds the Kernel can see. The price: because the Kernel does not interpret progress, it cannot tell whether a saved value is still resumable. Something else has to answer that, which is exactly what the Driver below exists for.

The word *Runtime* carries associations that do not apply here, so two of them need cancelling explicitly. This Runtime is not the JavaScript VM, and it is not the deployment host — the machine or container that happens to run the code is an [Execution Host](hosts-and-resources.md#execution-host), a different concept with a different owner. Where a page needs to talk about work managed inside a Runtime, it says [local worker](runtime-patterns.md#local-worker), which is not a child Execution and not a Kernel Worker.

### Execution Driver

An **Execution Driver**, shortened to **Driver**, adapts a Runtime to the Kernel protocol and declares which native continuation and action guarantees it can preserve.

The definition has two halves, and the second is the surprising one. Adapting is the obvious job: turn an Activation into whatever native call this Runtime understands, and turn the native response back into an Outcome. Declaring is the job that follows from the Kernel's own ignorance. The Kernel cannot discover, by inspection or by asking, whether a particular native system can be resumed after a crash, whether repeating a submission would create a second job, or whether a stale host can still mutate a session that has been handed to someone else. Only something that knows this Runtime can say. That is the Driver, and because the Kernel's recovery behavior depends on the answer, the declaration is part of what a Driver *is* rather than optional documentation attached to one.

Declaring honestly includes declaring nothing. "This integration cannot prove safe resumption" and "this works only within one process" are useful, supported answers, and a Driver that answers every question affirmatively is either unusually complete or untested. [The support record](drivers-and-protocols.md#support-record) owns the dimensions a Driver answers on.

A Driver is an adapter, not a second scheduler, a required service or a necessary process boundary. A Driver can be an in-process function, a subprocess client or a remote-job adapter, and the logical route Kernel → Driver → Runtime does not imply two physical hops.

The Driver translates in both directions, but the two directions are not mirror images. They happen at different moments, and they travel by different routes.

Outbound is the simple one. The Kernel hands the Driver an Activation; the Driver forwards its exact input to the Runtime by whatever route reaches that Runtime, calling a local function or submitting a remote job, and the call ends. Whatever that call returns, the Kernel does not read it, inspect it or wait on it. Nothing here is the Driver deciding anything, either: the Activation it was handed already fixes which program this is and what state the work resumes from, and the Runtime is what then does the work.

Inbound comes later, by its own route. When the native side eventually produces a result, the Driver turns that result into an Outcome — a separate act, at a time nobody fixed in advance. It submits the Outcome with the [submission authority](exchange.md#submission-authority) it was handed with the Activation, which shows the answer comes from the attempt allowed to give it. What it produces is still only a proposal until [Outcome acceptance](exchange.md#outcome-acceptance) rules on it. No part of the outbound call is held open waiting for it.

Between those two moments the Kernel is missing exactly one fact: did the hand-off reach the Runtime? The Driver answers that explicitly, through a reporting capability the Kernel supplies alongside the Activation, rather than by returning an answer the Kernel would then have to watch — which would blur "I delivered it" into "the work finished."

That answer stays deliberately small. It says the hand-off was acknowledged, or that it was not. It does not say the Runtime finished, it does not say any Outcome was accepted, and a reported failure does not prove that native work never started. [The delivery reporting boundary](exchange.md#delivery-reporting-boundary) owns the exact rule, including what an unreported or late report means; [the Driver page](../../articles/driver.md) covers what a Driver's translation must preserve.

The identities on the two sides do not line up one-to-one either. Each Driver declares, in [the support record](drivers-and-protocols.md#support-record), how Execution and Activation identities line up with the Runtime's native runs, sessions and jobs. One native session may span several native runs, and one Activation is not automatically one conversation turn.

How many Executions one Driver serves is not yet established. <!-- OPEN(unassigned): how many Executions one Driver serves. Only the two facts below are settled. Whoever assigns an owner: state the rule here and delete this marker; until then prose must not imply an arrangement. open-choices.md §4 -->

Two facts bound the question without answering it. A Driver adapts one particular Runtime, not one particular Execution. And what an Execution pins at [creation](requests-and-identity.md#one-atomic-creation) are revisions, the [Runtime contract](#runtime-contract)'s among them, not an adapter — that binding names no Driver at all — so it neither requires nor forbids a Driver per Execution.

Whether a deployment shares one Driver across many Executions, builds one per Execution, or replaces the Driver behind a long-lived Execution, is not decided here. The absence of a rule is an open question, not permission to assume whichever arrangement is convenient.

### Definition

A **Definition** is the versioned executable code or configuration <!-- OPEN(unassigned): the exact form a Definition and its pinned revision take. When an owner fixes the form: replace "code or configuration" here, rewrite this entry's closing paragraph, and delete this marker. open-choices.md §4 --> selected for an Execution. What the Kernel holds is the pinned revision; it does not interpret the code. It answers *which program*, not just a friendly name.

Two things are named in that first sentence, and keeping them apart makes the rest of this entry easier to follow. The Definition is the program itself: the code or configuration that prepares the weekly report. A Definition [revision](requests-and-identity.md#revision) is one exact version of that program. The revision is enough to say which program an Execution runs without the Kernel knowing anything about what the program does.

Pinning one revision, rather than resolving a name whenever the program is needed, is what makes that answer survive time. A name resolves to whatever it points at the moment someone looks, which is fine for a call that returns in a second and wrong for an Execution that may live for a week across several restarts. Between the first Activation and the last, the code behind a name can be redeployed, renamed or replaced. A pinned revision lets every later Activation say which program this exchange belongs to, and lets recovery ask whether that exact program is still available rather than hoping the current one is close enough.

Creation binds that revision together with the Execution's authority and its initial input in one accepted decision. Binding them together rather than in sequence is what stops an Execution from existing in a state with no accepted meaning — a lifetime that has an ID but no answer yet to who may act for it or which code reads its progress. [One atomic creation](requests-and-identity.md#one-atomic-creation) owns that rule.

Because the revision is bound at creation, a retried creation request cannot quietly change it. Retrying with the same [Creation request ID](requests-and-identity.md#request-key-and-input-id) but different Definition content is a conflict that creates nothing, not an update to the program. The complete identity includes the caller's creation key and its caller context; letting different content through under that identity would turn the retry path into a way of changing what an Execution runs without anyone deciding to.

What form a pinned Definition revision actually takes is still open, as the first sentence of this entry marks. What is fixed is that the Kernel holds it and does not interpret it.

### Runtime contract

A **Runtime contract** is the separate versioned agreement through which the Driver interprets an Activation into a native call and a native result into an Outcome and progress. The Kernel holds only its pinned revision. Compatibility is decided by this pin, never by an Agent or Workflow tag.

Two different questions hide in "can this code still run this work," and the Definition answers only the first. *Which program* is one question. *How this exchange is read* — how an Activation becomes a native invocation, how a native response becomes progress the Runtime will recognize later — is another. Giving each question its own pin means a change to either can be detected rather than inferred.

The definition's last clause rules out a tempting shortcut. It is easy to believe that knowing an Execution is "an Agent" or "a Workflow" tells you something about whether its progress can be read. It does not. Those are patterns for structuring a Runtime, shared freely between implementations; two Agents can disagree completely about their progress format, and an Agent and a Workflow can share one. That is why no such tag appears anywhere in the Kernel's model.

A Runtime contract is also not the progress [codec](values.md#codec), and the two are easy to run together because both are versioned and both are about reading accepted progress. The codec decodes stored bytes into a value. The contract interprets what that value *means* for resumption. The gap between them is real and has a concrete failure case: the same bytes under a newer contract that renamed a progress field decode perfectly and mean something different. That state must be held rather than resumed, and only a separate contract pin makes the situation detectable at all.
