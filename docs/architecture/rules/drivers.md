# Rules: Drivers and external protocols

This page states the rules behind [chapter 16, Adapting a framework](../16-adapting-a-framework.md): how much a Driver connects, what its support record answers, how a tool call goes through the Kernel, how native pauses, results and cancellation are translated, and how outside protocols are mapped. [What a Driver is](exchange.md#the-driver) and [its recovery contract](recovery.md#rules-for-a-drivers-recovery-contract) are stated on their own pages. These are obligations of a Driver or an adapter, not decisions the Kernel makes.

## Terms

| Term | Meaning |
| --- | --- |
| Native | Belonging to the framework or service a Driver adapts, not to ArrokothI. |
| Support record | A Driver's published statement of which guarantees it keeps for which versions, with the evidence ([chapter 16](../16-adapting-a-framework.md)). |
| Import | Mapping an outside protocol's tools, jobs or notifications into operations and Events. |
| Export | Offering selected Executions, operations or results through an outside protocol. |

## Rules for choosing a connection

| Connection | What the Kernel can manage | What the native system keeps |
| --- | --- | --- |
| One operation | The exact action around it | Its internal run, tools, context and recovery |
| One managed native job | The enclosing Execution, its input and its result | Its session, its algorithm and how it saves its state |
| Selected tools through the Kernel | The same, plus the action paths proven to go through the Kernel | Every other path, and native continuation |
| ArrokothI's own agent loop | The same protocol, with optional helper libraries | Its algorithm and local state |

- Choose the smallest connection that does the job. The rows are not a ranking of trust.
- Mediation, recovery, isolation and fidelity are reported separately. None implies another.
- If direct use of the native system is simpler for the whole job, not using ArrokothI is a valid result.

## Rules for the support record

A support record names the versions it covers, and answers every row with a declaration and its evidence:

| Subject | Required answers |
| --- | --- |
| Identity | How Execution, Activation, native run and native session map to one another; who owns the account and any shared session |
| Input | The exact native input and configuration; the [name that the Driver gives each submission](recovery.md#rules-for-a-drivers-recovery-contract) before it sends it, to find the work again when the answer is lost; what happens on a duplicate or a lost answer |
| Progress | Whether it holds the whole state, or names something kept elsewhere; format and code versions; resources; retention; what happens when state is missing |
| Recovery | For each point at which work can stop, the answers to [the three questions](recovery.md#rules-for-a-drivers-recovery-contract), as far as they are known in advance; how a second run is kept apart from a first one that still goes on; what a repeat costs |
| Actions | Direct, indirect, fallback and delegated paths; who actually holds each credential; which paths are proven to go through the Kernel |
| Pauses and input | The native pause's identity; the one party that resumes it; expiry; a duplicate reply |
| Output | What completion means; typed and invalid results; provisional output; who delivers it |
| Cancellation | Whether it can signal, interrupt or kill; loss of the host; late results; native work that remains |
| Native supervision | Which descendants stay native, and what happens to them when a parent closes; retries and limits; who stays responsible |
| Resources | Acquire, release, destroy and restore; a lost resource; cleanup across owners |
| Fidelity and upgrades | Native features kept; quality, cost and latency compared with native use; at least one upgrade of the native system |

- "Unsupported" is a valid answer to any row.
- A tool that stays native is recorded as native, so nobody takes it for one the Kernel governs.
- Before an Execution is started, a request for durability or for mediation is refused if the record does not prove it.
- A part built for one Driver becomes a portable extension only after a second, independently designed Runtime needs it.

## Rules for evidence before support

- A claim rests on tests against the pinned version. Reading the native system's code proves nothing about production.
- Tests with stand-ins for models and services come first: identity, pauses, typed values, cancellation and unknown results. Verified live results come after.
- The comparison runs the same useful task with and without the Driver. It pins versions, input, configuration and the margins that count as a difference, and it discloses any adjustment that removes an advantage of the native system.
- An adapter for an outside protocol is tested, before support is claimed, on: actual values sent and returned unchanged; unsupported schemas; results that are not objects; callbacks that are repeated, out of order or from the wrong owner; late replies; gaps in a replay; a task's state against its final result; and upgrades.
- A new native version needs the evidence again.

## Rules for a tool call that goes through the Kernel

1. The native engine chooses the tool and the final arguments. Anything that rewrites arguments has finished before consent and [admission](effects.md#admitting-an-action-attempt).
2. The Driver resolves the exact operation, saves the native continuation as progress, and submits an Outcome with the Effect.
3. The Kernel accepts the intent, then admits the exact action.
4. The trusted adapter makes the call and establishes the result.
5. A later Activation carries the matching Event, and the Driver hands it to the native continuation that is waiting for it.

- If another Event wakes the Runtime while the call still waits, such as a person's message, the Driver first closes the open call with a provisional result, for example "Not sent. It waits for a person's yes". Many frameworks take no new input while a call has no result. The provisional result is text for the model. It settles nothing, and the action's real result is handed over later as new input.
- A hook that runs after a tool has executed prevents nothing.
- Nested tools, fallbacks, caches, delegation, terminals and code execution are inspected before the claim is made. Each is a path around the sequence.
- A hook may reword a result for the model. It cannot change the recorded result: a failure in gentler words is still a failure.
- A pause held only in a process's memory can continue only in that process, unless the native system offers durable suspension or safe replay. It is not saved state.
- A Driver never serializes a live callback. It never blindly repeats a part of the work that is billed or that called tools.
- No Effect is sent outside an Outcome while an Activation is unanswered.
- If pausing at the call would damage the native behavior, the tool stays native and the Kernel governs an outer action, or the stronger claim is refused.
- A native retry of a tool call that goes through the Kernel becomes a new Effect, which is a new logical action unless an application's idempotency key matches the two ([accepting an Effect](effects.md#accepting-an-effect)). The support record says what happens to such retries: turned off, matched by such a key, or outside the Driver's control.

## Rules for native pauses, results and cancellation

- A native status is translated by what it means, not by its label. A native "succeeded" with a form still open for a person is a pause, not a completion.
- One party resumes a pause. A [wait](waits.md#registering-a-wait) in the Kernel needs something durable to match: a correlation, a subscription or a job that can be queried. Native polling may stay inside `RUNNING`.
- A reply is authenticated, and handed only to the pause it belongs to. Before native work resumes, its account and its resources are authorized again, even when neither has changed.
- A person's feedback is consent only if it satisfies the exact action's [consent](authority.md#binding-exact-consent).
- When a correction arrives while native work is under way, the native continuation is tied to the version of the input and of the state it used. The Driver re-evaluates, discards, explicitly merges or restricts interleaving. The order in which callbacks arrive never decides which answer is current.
- Cancellation is translated by its effect. A native request may only schedule a cooperative stop, and a native termination may leave outside activity running. An acknowledgment proves neither that a process stopped nor that outside work did.
- A correct native result that arrives after cancellation may be kept for diagnosis. It never becomes accepted progress.
- A native session may span several runs. An ended Execution never reopens. The Driver declares how the two line up.
- Automatic native retries are declared before a job that uses tools is wrapped. Evidence of an unknown action survives any native replacement.
- A limit on native model spending is enforced by the Runtime, the provider or the deployment's gateway. An estimate stays labeled as one.

### A Runtime that keeps its own mailbox

These rules cover a Driver that runs in the same process as a native Runtime with its own store of sessions. When its Outcome handles the batch, the Driver accounts for each Event of the batch in one of three ways: forwarded into the native store; discarded by a final decision and reported as discarded; or reported as unknown, when forwarding failed before the native side answered.

- [Handling](../03-waiting-for-the-editor.md) an Event in an accepted Outcome does not mean that the native side processed it.
- An Event reported as unknown is never forwarded a second time.
- What the native side did with an Event is output of the Runtime, carried as an Emission. It is not a fact the Kernel vouches for.

## Rules for import and export

- An adapter for an outside protocol sits in the application, in a Driver or behind an operation. It never writes an Execution's state itself.
- **Import** authenticates the endpoint and the account, reads metadata only where that is allowed, validates it and maps stable identities.
- Remote descriptions and schemas are untrusted claims by the other side. So is a server's word that a tool only reads. Discovery grants no authority, copies no credential into Runtime state, and authorizes no destination that the server chooses.
- A change to the operation's [contract](effects.md#declaring-an-operation), such as its schema or what an argument means, is a new version of the operation. It never reinterprets an earlier approval. New wording in a remote description is not by itself such a change.
- **Export** offers only what was explicitly selected. It never exposes Effects, the Execution History, tools, related Executions or memory by default.
- Creating, sending input, inspecting, cancelling and subscribing are each authenticated, and the caller's policy maps to a bounded authority for the Execution. An ID, a handle or a trace ID is never a permission.
- An export that loses meaning, such as offering a composed Skill as instructions only, says what is lost.

## Rules for keeping values and schemas intact

- An adapter declares its schema dialect, the keywords it supports, its size limits and any normalization.
- An adapter's validation never changes a value, fills in a default or converts a type, unless the declared contract includes that step and it happens before consent. The Kernel's own validation never does ([declaring an operation](effects.md#declaring-an-operation)).
- An unknown keyword is supported, ignored or refused by an explicit rule. A keyword that restricts security is never ignored.
- Two schemas with the same fields can still disagree, for example on whether an unnamed property is allowed. A mapping is lossless only if both sides accept the same values with the same meaning.
- A narrower schema shown to a model is a documented restriction. The action is still validated in full.
- Results that are single values, lists or null are supported as they are. Rich content is kept by reference or explicitly refused.
- A transport's success, such as HTTP 200, says that a request arrived and was answered. It does not say that the work was done.
- An answer may make no sense after the work may have run. If the adapter can tell "it ran" from "its result is invalid", it records both. Otherwise the result is unknown.

## Rules for mapping a protocol

Each outside thing has more than one honest meaning here. The adapter chooses one, against a pinned protocol version, and preserves what the last column names.

| Outside | May become | Must preserve |
| --- | --- | --- |
| MCP tool | A native tool, or an operation | Stable identity, schema, exact arguments, owner, certainty of the result |
| MCP resource | A native or application resource, or a read through the Kernel | Access owner, version, retention |
| MCP prompt | A template with parameters | That it is untrusted; its parameters; that it grants nothing |
| MCP task, or an outside job | A handle inside one action, or a managed native job | Submission identity, endpoint, account, recovery, cancellation, state mapping |
| MCP elicitation | Native or application input, or a [human input request](waits.md#opening-a-human-input-request) | One party that resumes, schema, expiry, an authenticated respondent |
| A2A service or agent card | A chosen service whose inside stays hidden | Endpoint, authentication, supported interactions |
| A2A task, message or artifact | An Execution, a turn or a deliverable | Lifetime apart from session, typed result, pause and unknown, access |
| HTTP, a queue or a webhook | Transport | Authentication, where an identity is valid, retries, acceptance, ordering |
| A UI or telemetry protocol | A view of the record | Origin, version, cursor, accepted apart from provisional |

- An outside session groups interactions. It never decides an Execution's lifetime.

## Rules for logins and notifications

- Logging in to a remote service, answering a question and approving an action are three different things. Logging in to another account changes which account an action uses, and needs a new decision.
- A notification may refresh a screen without entering a [mailbox](../03-waiting-for-the-editor.md). It becomes an Event only under an authorized subscription to that kind of news.
- A callback is authenticated against its origin and against the original endpoint, account and task. Its content cannot choose a different action to settle.
- A promise to wake an Execution durably needs a recorded [duty to deliver](output.md#terms) and a way to query for notifications that were lost.
- A missing handle, an expired handle or a lost connection does not prove that the outside work failed. "Resume unsupported", "unknown", "incomplete" and "cancelled" stay distinct.

## At a glance

| Situation | Answer |
| --- | --- |
| How much to connect | The smallest connection that does the job |
| A guarantee without evidence for this version | Not claimed. A request for durability or mediation is refused |
| A gap in support | Written as "unsupported" |
| A native tool that stays native | Recorded as native |
| A tool call through the Kernel | Paused before it runs; Effect in an Outcome; result handed back by a later Activation |
| A message arrives while such a call waits | The Driver closes the call with a provisional result, and hands over the real one when it comes |
| A native retry of such a call | A new Effect. The support record says whether such retries are turned off, matched by a key or outside the Driver's control |
| A native "succeeded" with a person still to answer | A pause, not a completion |
| A native cancel is acknowledged | Proves no process and no outside work stopped |
| A remote tool's description | An untrusted claim; grants nothing |
| Export | Only what was selected; an ID is no permission |
| HTTP 200 | The request was answered, not that the work was done |
| A callback | Settles only the action its original endpoint, account and task belong to |
| A lost connection to outside work | Proves no failure. A result already established stands; otherwise it is unknown |
