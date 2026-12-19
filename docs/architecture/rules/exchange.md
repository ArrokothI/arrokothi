# Rules: one exchange

This page serves [chapter 2, Who writes the report](../02-who-writes-the-report.md), and [chapter 10, Two workers, one question](../10-two-workers-one-question.md). The chapters explain the ideas; this page states each decision exactly.

## What the Kernel, the Runtime and the Driver each own

### The Kernel

- The [Kernel](../01-starting-a-report.md) accepts and records three kinds of thing for each [Execution](../01-starting-a-report.md): changes to its state, inputs addressed to it, and requests for actions that go through the Kernel.
- It works the same way whichever model provider or framework the Runtime uses.
- The Kernel owns:
  - the Execution's lifecycle;
  - authority checks on every path that goes through it: creating an Execution, sending it input, inspecting or cancelling it, and the actions it requests;
  - the rules for which Execution is ready to run next, while the machinery that runs work on time can be imported;
  - communication between Executions;
  - recovery of what it has accepted.
- The Kernel does not own the algorithm that does the work. It accepts and records. It does not compute, and it does not supervise.
- A [Runtime](../02-who-writes-the-report.md)'s report is a claim until the Kernel accepts it. Once accepted, it is accepted state.
- Every later question is answered from that accepted record, not from anyone's memory and not from a live connection. Those questions include what to send the Runtime next, what work is still owed, and what to rebuild after a crash.
- The Kernel is a set of responsibilities, not a process, a service or a deployment unit.
- Any process that carries out those responsibilities plays the role of a [Kernel Worker](../17-where-it-runs.md). One process can play that role alongside the Driver and the Runtime. Another deployment can spread it across machines.

### What the Kernel checks

- The Kernel checks only what goes through it.
- An action is *mediated* when it goes through the Kernel's [admission and settlement](../04-publishing-the-report.md): the Kernel deciding whether it may happen, and recording what came of it.
- A Runtime that already has filesystem or network access can act without asking. No Kernel decision reaches what it does with that access.
- Stopping that takes one of two guarantees. Mediation is the Kernel's: route the action through the Kernel. Physical isolation is the deployment's: take the access away.
- Logging what the Runtime did is neither guarantee.
- [Exposure and mediation](../core/authority.md#exposure-and-mediation) owns all three ideas.

### The Runtime

- The Runtime owns the meaning of its own saved state, its [progress](../02-who-writes-the-report.md). Its algorithms and internal workers are hidden from the Kernel.
- The Runtime can put whatever its code needs into progress: a small structured value, a reference to a native checkpoint, or a pointer to a job still running elsewhere.
- The Kernel stores progress and hands it back unchanged at the next Activation. It never interprets it. [Progress](../core/state-and-recovery.md#progress) sets out exactly what keeping it involves.
- So the Kernel cannot tell whether a saved value can still be resumed. The Driver answers that question.
- [Agent and Workflow](../14-inside-a-runtime.md) are patterns for building a Runtime, not kinds the Kernel can see. No such label appears anywhere in the Kernel's model.
- A Runtime is not a language runtime, such as a Python interpreter or a JavaScript engine.
- A Runtime is not the process it runs in. The process that runs Runtime code plays the role of an [Execution Host](../core/hosts-and-resources.md#execution-host), a different concept with a different owner. One machine can run several such processes.
- A Runtime is not the helpers it runs inside itself. Those are [local workers](../core/runtime-patterns.md#local-worker). A local worker is neither a child Execution (an Execution owned by another Execution) nor a Kernel Worker.

### The Driver

- A [Driver](../02-who-writes-the-report.md) adapts a Runtime to the Kernel's protocol.
- It also declares which guarantees it can keep about resuming the Runtime's work and about the Runtime's actions.
- The declaration is part of what a Driver is, not optional documentation attached to one.
- The Kernel relies on these declarations when it recovers an Execution. They decide whether the Driver may reattach to the running work, resume it from a checkpoint, replay it safely, or must hold it.
- Declaring honestly includes declaring that a guarantee is not there. The [support record](../16-adapting-a-framework.md) lists the questions a Driver answers.
- A Driver is not a second scheduler, a required service or a necessary process boundary. It can be a function in the same process, a client for a subprocess, or an adapter for a remote job.
- The route Kernel → Driver → Runtime does not mean two physical hops, whether over a network or between processes.
- A Driver adapts one Runtime, not one Execution. Any number of Executions can share one Driver.
- An Execution's creation fixes versions, and none of them names a Driver. So the Driver behind an Execution can be replaced, even in the middle of a long-lived Execution.
- The replacement must follow the same Runtime contract version. Whether the work may then continue is still decided by [recovery](../core/state-and-recovery.md#decide-permission-before-replacing-work).
- An Execution or an Activation does not have to match one native run, session or job. A Driver may map one Activation onto several native calls, or several Activations onto one long-lived session.
- Each Driver declares in its support record how the identities line up.

### The two directions of translation

- **Outbound.** The Kernel hands the Driver an Activation. The Driver forwards its exact input to the Runtime by whatever route reaches it, such as starting a local function or submitting a remote job.
  - The hand-off returns once the work is handed over, not when the work is done.
  - The Kernel does not read, inspect or wait on what the hand-off returns.
  - The Driver decides nothing here. The Activation already fixes which program runs and what state the work resumes from.
- **Inbound.** When the Runtime produces a result, the Driver turns it into an Outcome. Nobody fixes in advance when that happens.
  - The Driver submits the Outcome with the [submission authority](#submission-authority) it received with the Activation.
  - The Outcome is still only a proposal until [acceptance](#accepting-an-outcome) decides on it.
  - No part of the outbound call is held open waiting for it.
- Whether the hand-off reached the Runtime is a separate report: [Reporting a delivery](#reporting-a-delivery).

### The Runtime contract

- A [Runtime contract](../02-who-writes-the-report.md) is a separate, versioned agreement that the Driver follows to translate the exchange.
- It says how an Activation becomes a call to the Runtime, and how the Runtime's result becomes an Outcome, including the progress inside it.
- The Kernel holds only its pinned version.
- Whether a Driver can read an Execution's exchange is decided by this pin, never by a label such as "Agent" or "Workflow".
- A new [Definition](../01-starting-a-report.md) version is a different program. A new Runtime contract version is the same program, translated differently. Each has its own pin.
- Matching pins is necessary for an Execution to continue, but not sufficient.
- Continuing also needs current ownership of the work, its resources, current authority, and a Driver guarantee for the exact point the work stopped at. [Decide permission before replacing work](../core/state-and-recovery.md#decide-permission-before-replacing-work) owns that full check.
- The Runtime contract is not the progress [codec](../core/values.md#codec). The codec turns stored bytes into a value. The contract says what that value means when the work resumes.
- Old progress can still decode perfectly and yet mean something different under a new contract. An Execution in that state must be held, not resumed.

## Activations

- The Kernel and a Runtime never share a call stack. They trade one question and one answer at a time.
- An [Activation](../02-who-writes-the-report.md) is one fixed exchange in which the Kernel asks a Runtime to advance an Execution.
- It starts from pinned progress, and takes a fixed batch of [Events](../03-waiting-for-the-editor.md) into account. *Pinned* means fixed to one exact accepted revision.
- It carries a [finite batch](waits.md#batches-reservation-and-acknowledgment) and [bounded values](../core/values.md#fixed-semantic-limits), values that stay within fixed size limits.
- The work it asks for has no time limit.
- An Activation is fixed when it is created. New input requires a new Activation, after this one is resolved.
- Everything that fixes the question is recorded before anything is sent. [Before sending](#before-sending) lists all of it.
- An Activation is a question, not a physical send. Its identity survives a resend, and even a [takeover](../10-two-workers-one-question.md) by a new attempt.
- The Kernel does not block on an Activation. It hands it over and stops waiting.
- Concurrency between Executions comes from the protocol, not from the operating system. So one Runtime running a tight loop that never gives up control can still starve everything that shares its process.
- One Execution has at most one current Activation whose Outcome may be accepted.
- That rule limits who may commit. It does not limit how much work is running anywhere: a disconnected old attempt may still be computing, and a native job may still be running.
- When two answers to the same question arrive, at most one of them becomes accepted state.
- An Activation is not a conversation turn, a model call or a native run.

### Activation IDs

- An **Activation ID** names one fixed exchange for as long as that exchange is unresolved: its pinned progress revision, its fixed Event batch and the rest of its input.
- The Kernel mints a new Activation ID only when a genuinely new exchange begins. That happens after the previous exchange is resolved, when the Kernel prepares a fresh dispatch.
- Resending bytes never mints one.
- A *binding* is one concrete implementation of this contract for a particular language or transport. Each binding chooses how an Activation ID is represented, and what counts as well-formed.

Whatever representation a binding chooses, these rules hold:

- The binding accepts every ID its Kernel can mint, wherever the exchange is addressed. That covers Outcome submission, including the lookup of an already accepted Outcome, and controls on the exchange. A minted ID comes back unchanged through each of them.
- Building an ID from parts that are each valid must not leave the exchange impossible to answer within the binding's engine allocation limits. This includes the derived identities the binding is required to compose from it.
- A well-formed ID neither proves that an exchange exists nor authorizes answering it.

These rules are separate from the limits on [boundary values](../core/values.md#boundary-value-and-root), the values that cross between the Kernel and the parties it talks to.
<!-- OPEN(implementation): Activation-identity representation and well-formedness. Every minted ID must round-trip unchanged through every control and replay, and must be usable by its consumers within the allocation qualification above. Record each binding's choice here; leave this marker until an architectural decision fixes the representation. open-choices.md §4 -->

## Sending an Activation

*Activation dispatch* is the Kernel preparing one Activation and sending it through a Driver toward a Runtime. Dispatch is not Execution creation. It is not the choice of which Runtime implements the work either.

### Before sending

- A dispatch's **dispatch intent** is the accepted record that fixes the exchange's input, its reserved batch and its current attempt.
- The Kernel records the dispatch intent first and sends second. So a restart finds a pinned exchange it can redeliver unchanged.

As one decision, the Kernel atomically reserves the exact Event [batch](../03-waiting-for-the-editor.md) and records:

- the dispatch intent;
- the current [writer epoch](#writer-epochs);
- the accepted progress and its base revision, the revision this exchange starts from;
- the progress codec, which says how progress is stored;
- the pinned Runtime contract and Definition versions;
- the supplied authorized [execution view](../15-what-the-model-sees.md): which fields and objects the current principal may read, and, separately, which targets the Runtime may write.

The same decision:

- fixes the current [Runtime attempt](#runtime-attempts), with its submission authority;
- makes the Execution [`RUNNING`](../03-waiting-for-the-editor.md).

The accepted intent can be reconstructed even if the notification about it is lost. Sending then goes through the Driver, which may call a local function or submit a remote job.

- The intent settles which question to resend. It does not settle whether resending is safe.
- A lost hand-off acknowledgment can hide native work that started successfully. So the intent records the Kernel's decision, and is not a license to repeat the world's work.
- [Crash windows](../core/state-and-recovery.md#crash-windows) and what the Driver can preserve own that question.

### Who decides when to dispatch

- The Kernel decides which Executions are `READY` and which timers are due.
- The Kernel has no scheduler of its own to decide when.
- Whatever runs the Kernel Worker decides when to dispatch a `READY` Execution and when to fire the timers the Kernel reports due. Examples are the host process and an imported durable-execution engine.
- [Deadlines at acceptance](#deadlines-at-acceptance) covers the exact timer cases.

### What each message carries

The data each message carries, as a concept rather than a frozen wire schema:

```text
Activation: execution_id, activation_id, writer_epoch, base_progress_revision,
            runtime_contract_version, definition_version, progress codec,
            accepted_progress, events[], permitted execution view, optional limits
Outcome:    execution_id, activation_id, writer_epoch, base_progress_revision,
            progress, emissions[], effects[], next
next:       continue | await(wait) | complete(result) | fail(error)
presented:  the attempt's submission authority, beside the Outcome, not inside it
```

### Naming a delivery

- *Delivery* is an ordinary transport verb. Always say what was delivered, and to whom.
- Two named hops need the distinction. Activation delivery to the Driver may be a function call inside one process. Driver submission to the native Runtime may cross a network to a job API.
- Naming two hops does not imply two physical sends. One process can hold all three roles.
- Neither hop is Outcome acceptance. Bytes arriving somewhere are a property of a transport, not a decision of the Kernel.

Three other operations are also, in plain English, a dispatch or a delivery. Each has its own owner.

| Operation | What it does | Owner |
| --- | --- | --- |
| Action dispatch | Sends a mediated action toward an external service | [Admission and physical action attempt](../core/actions.md#admission-and-physical-action-attempt) |
| Destination-mailbox acceptance | Makes sending a message successful | [Message request and correlation](../core/children-and-messages.md#message-request-and-correlation) |
| External output delivery | Gets accepted output to somebody outside the protocol | [External delivery](../core/observing.md#external-delivery) |

Bare "Execution delivery" names none of them and is not written.

## Reporting a delivery

Between sending an Activation and receiving an Outcome, the Kernel wants exactly one fact from the Driver: did the hand-off reach the Runtime? These rules define how the Driver reports that one fact, and nothing else.

- The Driver reports it explicitly. The Kernel does not infer it from whatever the dispatching call happened to return.
- The report does not travel as the hand-off call's return value, because a return value blurs "I delivered it" with "the work finished".
- The rule is exact even when the Kernel and the Driver share one process.
- The Kernel owns the record of each delivery attempt. The Driver owns its own asynchronous work, including that work's failures.

How a delivery is reported:

1. The Kernel records the delivery attempt, as `pending`, before invoking the Driver.
2. The Kernel hands the Driver the Activation, the attempt's submission authority beside it, and a fresh *reporting capability*.
   - A reporting capability is a fixed handle bound to that exact physical delivery. Its only use is to report `delivered` or `failed`.
   - It exposes no Kernel record that the Driver could change.
3. A conforming Driver returns promptly from the hand-off call. It reports explicitly, either during the call or later. Returning normally is not a delivery acknowledgment.

What a report means:

- The first report wins. `pending` becomes `delivered` or `failed` once.
- Reporting, or raising an error, changes none of these: a dispatch receipt, accepted progress or its revision, the writer epoch, submission authority, a reservation, an acknowledgment, a mailbox disposition, or the Execution's lifecycle.
- `delivered` reports the Driver's delivery acknowledgment. It does not report native completion or Outcome acceptance.
- `failed` does not prove that native work never started. It does not authorize repeating it.
- Outcome acceptance and safe native retry keep their own owners.
- The reporting capability lives for one physical delivery, a shorter life than submission authority. Neither stands in for the other.
- A delivery report cannot propose anything. Submission authority reports nothing about delivery.

### Repeated, missing and late reports

- Repeated or contradictory reports change nothing.
- With no report at all, the delivery attempt stays `pending`. That neither blocks another Execution nor creates a wait the Kernel can see.
- A Driver that never gives up the processor is a deployment concern. This rule does not prevent it.
- A report touches only its own delivery. Every physical delivery, including ordinary redelivery, gets a fresh reporting capability.
- A late report can settle only its own retained delivery attempt, if that is still pending. That holds even after a newer delivery attempt has reported. It cannot overwrite the newer attempt.
- After the exchange is resolved, cancelled or taken over, a report may update only its own retained operational record. It never updates the current exchange or any logical state.
- If that record has been retired, the capability does nothing. It cannot recreate the record.

### What the Kernel ignores

- The Kernel does not read, classify, absorb or subscribe to whatever the hand-off call returns, even if a nonconforming Driver returns something.
- There is no compatibility path for a Driver that reports through its return value.
- A remote Driver translates its authenticated operational reports into this same local reporting capability. The capability is not a serialized callback or a new wire protocol.
- These rules establish nothing about persistence, native fidelity or isolation.
- The Kernel does not protect its process against arbitrary Driver code running in the same process. Physical containment remains a deployment guarantee.

## Who may answer an Activation

Two identities answer two questions about any answer that arrives. The Activation ID says which question it answers. The Runtime attempt says whose effort produced it.

### Runtime attempts

- A [Runtime attempt](../10-two-workers-one-question.md) is the currently authorized effort to perform one unresolved Activation.
- It is a separate identity from the Activation because one question can outlive more than one effort to answer it.
- A Runtime attempt is not a model call, a conversation turn or a native run. How attempts line up with the Runtime's own runs and sessions is the Driver's mapping to declare.
- A *physical action attempt* is one invocation of a mediated action by a trusted adapter. [Admission](../core/actions.md#admission-and-physical-action-attempt) defines it.
- The two kinds of attempt are not nested sizes of one idea. A Runtime attempt is an effort to answer the Kernel's question. A physical action attempt is an effort to change something in the world.
- Each kind is guarded against stale attempts separately, and they fail for unrelated reasons.

### Writer epochs

- A [writer epoch](../10-two-workers-one-question.md) identifies which Runtime attempt's Outcome may be accepted for the current Activation.
- It is an integer that only increases, or an equivalent total order, within that one exchange.
- An authenticated takeover decision advances it. Nothing else does.
- The epoch is a *fence*: every write carries the epoch it was issued under, and a write under an outdated epoch is refused.

The epoch fences the whole of an Outcome acceptance, not progress alone. A stale attempt that arrives late is refused every part of the decision it proposed:

- the acknowledgment of its batch;
- its progress;
- its [Emissions](../06-the-team-follows-along.md);
- its [Effect](../04-publishing-the-report.md) intents;
- its wait and deadline;
- the readiness they imply, the Kernel's record that the Execution is due for another Activation;
- its next state.

Letting any of these through under a superseded epoch would blend two attempts into one accepted record.

A stale attempt and a repeating one are different cases. Only the stale one is refused. When the current attempt resubmits an Outcome that was already accepted, it gets the original receipt, not a second application of the decision. [Accepting an Outcome](#accepting-an-outcome) owns the order of checks that keeps the two apart.

What the epoch is not:

- **It is not authentication.** It says which attempt may commit. It assumes that trusted ingress, the authenticated entry point, has already settled who is calling.
- **It does not follow liveness.** A host that is still answering has not thereby kept the right to commit. An expired [scheduler lease](../11-a-machine-restarts.md) has not thereby taken it away.
- Only an accepted takeover moves the epoch. So between a lease lapsing and that decision, nothing about the epoch stops the original attempt's Outcome from being accepted.
- **It is not a lock on anything physical.** It locks no native session, no filesystem and no other Execution's shared state.
- A fenced-out attempt may keep running native code, and keep touching a native session, for hours. It cannot make the Kernel believe any of it.
- Single-writer acceptance decides only whose write becomes accepted state. [Shared mutation](../core/hosts-and-resources.md#shared-mutation) remains its own problem with its own owner.

A superseded attempt may still hold live native work. So authorizing a takeover needs a separate guarantee from the Driver: that native continuation is exclusive, or otherwise safe to replace.

- Where no such guarantee can be established, takeover is refused or held rather than assumed.
- [Decide permission before replacing work](../core/state-and-recovery.md#decide-permission-before-replacing-work) owns that decision.

How an epoch is spelled is an implementation choice: an integer, a fencing token or something else. So is whether the sequence restarts or continues when a genuinely new Activation begins. A deployment may number each exchange from 1, or carry one order across exchanges. Both keep the only property the architecture requires: a stale epoch for the *current* exchange is rejected. <!-- OPEN(implementation): writer-epoch representation, and whether the sequence restarts or continues across a later Activation. The architecture requires only that a stale epoch for the current exchange is rejected; both questions are settled by each implementation for itself. The epoch numbers used in this section are illustrative and fix no representation, no starting value, and no relationship between one exchange's epochs and the next's — a conformance fixture comparing epoch values across different Activation IDs over-constrains conforming implementations. The in-process binding's choice, recorded in BASELINE #outcome-acceptance-api: an integer that restarts at 1 for each new exchange and advances by exactly 1 per accepted takeover; that is the binding's choice, not architecture. An implementation that settles either question: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS ID-4 -->

### The attempt envelope

- An **attempt envelope** is the transport or protocol wrapper that carries attempt details around the fixed exchange.
- It is only a container. It is not a second epoch, not an identity of its own, and not a recovery mechanism.
- A takeover replaces what the envelope carries without touching the exchange's input. That keeps the Activation ID meaningful across a takeover.

### Submission authority

- [Submission authority](../10-two-workers-one-question.md) is the Kernel-issued proof that a submitter is the current Runtime attempt of an unresolved exchange.
- The dispatch intent fixes the current attempt with its submission authority. A takeover replaces both.
- The Driver receives submission authority together with the Activation, and presents it back beside that attempt's Outcome.
- The writer epoch cannot show that a submitter *is* the allowed attempt. Anyone who may inspect the Execution can read the current Activation ID and epoch.
- Nothing that inspection, the Activation or an envelope reveals can reproduce submission authority. Inspection never exposes it.
- A submission that copies the Activation ID and epoch without the proof is not the current attempt's. It gets no fresh Outcome accepted.
- Submission authority belongs to one attempt, and is replaced when the attempt is. [Retry, takeover and the next exchange](#retry-takeover-and-the-next-exchange) shows which operations keep the attempt.

Submission authority adds a power and replaces none.

- A fresh Outcome still needs an authenticated caller who may see the Execution.
- Seeing the Execution without submission authority is not enough.
- Holding the [separate power](../core/authority.md#establish-identity-at-trusted-ingress) that control commands such as takeover require is not enough either. [Inspection is not control](../core/observing.md#inspection-grows-with-the-supported-mechanism).
- Exception: an exact replay of an already accepted Outcome needs no submission authority, because it accepts nothing. [Accepting an Outcome](#accepting-an-outcome) fixes where the check sits.

What the authority physically is belongs to each binding. These rules fix no token, wire format, remote credential or policy language. How a persistent deployment keeps one attempt's authority valid across a Kernel restart, as ordinary redelivery requires, is not decided yet. <!-- OPEN(K3.2): how submission authority survives a Kernel restart in a persistent profile, so that redelivery after recovery keeps the same attempt's authority while a superseded attempt's stays dead. The in-process binding has no restart. When this is settled: state the rule here and delete this marker. open-choices.md §4 -->

## Retry, takeover and the next exchange

A Runtime can be asked to work on the same thing again in three ways. They differ in which identities they keep.

- An **ordinary delivery retry** sends the same dispatch again, because the first send may not have arrived.
  - It continues the same attempt. Nothing about who is working has been re-decided.
  - So a reply produced by the first send is still a valid reply to the current exchange.
- An **authorized takeover** happens when [recovery](../11-a-machine-restarts.md) has decided that the original attempt may no longer commit.
  - Within one exchange, only a takeover replaces the effort: a second attempt at the very same exchange.
  - The superseded attempt's authority stops working when the epoch advances.
  - A takeover is a new attempt at the same question, not a new question. The question stays live, and only the right to answer it moves.
  - So the earlier attempt's answer is now stale. It is rejected in full, even if its content is correct.
- A **new exchange** begins only after the previous one is resolved.
  - It replaces the question itself, and begins with a new attempt and a new authority.
  - Nothing computed against the old question applies.

| Operation | Activation ID | Writer epoch | Submission authority | Pinned input |
|---|---|---|---|---|
| Ordinary delivery retry | Same | Same | Same | Same |
| Authorized takeover | Same | Advances | Replaced | Same |
| Next exchange after resolution | New | Implementation chooses starting epoch | New | Newly selected |

Every physical delivery, in all three rows, gets a fresh [reporting capability](#reporting-a-delivery).

Because the question stays the same across a retry or a takeover, the Kernel checks a late Outcome against what was pinned:

| A late Outcome that | Is |
| --- | --- |
| Comes from the current attempt, when no answer has been accepted yet | Still acceptable |
| Repeats an answer already accepted | A harmless duplicate |
| Differs from an accepted answer, or comes from a replaced attempt | [Rejected](#accepting-an-outcome) |

### The three must stay apart

An implementation that merges any two of the three operations cannot say what a reconnecting host's Outcome means.

- Merging the first two removes the fence that stops a disconnected attempt from overwriting the work of the attempt that replaced it.
- Merging either of them with the third lets fresh input be slipped into an exchange whose answer was already computed from different input. An accepted Outcome would then no longer match any fixed question.

### Four limits

- Retrying delivery is not permission to repeat native work. [Recovery](../core/state-and-recovery.md) establishes permission for the specific phase before a takeover or a replay.
- New mailbox arrivals cannot replace the batch under an existing Activation ID.
- Current policy may forbid showing the Runtime the pinned view again. Then the Kernel holds or refuses the exchange, or explicitly abandons it.
- The Kernel never silently trims the pinned view and calls the result an identical replay.

## Outcomes and the four next steps

- An [Outcome](../02-who-writes-the-report.md) is the Runtime's proposal that ends an Activation.
- It holds new progress, Emissions (output the Runtime produced), Effects (actions it asks for through the Kernel) and one next step: `continue`, `await`, `complete` or `fail`.
- Nothing in an Outcome is true because the Runtime said it. It becomes accepted state only through [acceptance](#accepting-an-outcome).

### All of it or none of it

- The parts of an Outcome describe one decision the Runtime made: its progress, the acknowledgment of the Events it accounted for, the output it produced, and the [action intents](../core/actions.md#logical-action-and-intent) it proposed.
- An *acknowledgment* is the record that the Runtime took an Event into account. Action intents become obligations to carry out their Effects once accepted.
- An accepted Outcome advances every one of those facts. A rejected Outcome advances none of them.

### Rejection is not an undo

- When the Kernel rejects an Outcome, none of it becomes accepted state.
- In some cases the Kernel keeps a record of the rejected proposal, so that an exact retry gets the same answer. [Accepting an Outcome](#accepting-an-outcome) says when.
- While computing, the Runtime may already have called a model, written a file or moved a native session forward. Rejecting its proposal undoes none of that.
- The Kernel decides what counts as accepted. It cannot reverse what has already happened.

### The four next steps

| Next step | What it says |
| --- | --- |
| `continue` | There is more to do and nothing to wait for. The Execution becomes eligible for another Activation right away. |
| `await` | The Runtime cannot go further until something arrives that the Kernel can observe. The Outcome carries the [wait](../03-waiting-for-the-editor.md) that says what. |
| `complete` | The work is finished, with a result. The Kernel checks this claim rather than taking it on trust. [Completion is an accounting check](../core/lifecycle.md#completion-is-an-accounting-check) says what it is checked against. |
| `fail` | The work ended without a result. Like `complete`, it ends this logical lifetime. By itself it says nothing about work still running elsewhere. |

### Other traffic is not an Outcome

- Dispatch acknowledgments, heartbeats, cancellation signals, and diagnostic or streaming output travel between Kernel and Runtime without being Outcomes.
- They are operational traffic. None of them can write progress.
- One Activation is answered by at most one accepted Outcome. Everything else that crosses between them is a report about the exchange, not a move within it.

## Accepting an Outcome

The Outcome is a proposal until this procedure accepts it. Each position in the order has a reason:

- Authentication comes before anything is read, so an unauthenticated caller learns nothing. Copying the caller's own fields at entry reads no Execution state.
- The duplicate lookup comes before fresh validation. So a retried Outcome gets the same answer it got the first time, even if policy has changed since.
- The exchange is checked before submission authority. So a superseded attempt is refused as stale, which is what it is, rather than as unauthorized.
- Submission authority is checked before content validation decides a refusal or discloses its diagnostics.
- The commit is a single atomic step. So no observer can ever see acknowledged Events without the progress that accounted for them, or progress without the intents it proposed.

The Kernel validates one owned snapshot of each value it accepts: a private copy taken before validation, checked by [core admission](../core/values.md#canonical-bytes-core), the strict check that accepts only exact canonical bytes. Validating may compute diagnostics, the details of what is wrong with the content, early. That does not move a content refusal, or its disclosure, ahead of the submission authority check.

The Kernel performs these steps in order.

1. **Authenticate.** Authenticate the caller and scope its access to the Execution before inspecting or disclosing any content. Every submission needs this. For a fresh proposal it is not enough (step 3).
2. **Look for an accepted duplicate.** Look for an already accepted matching Outcome.
   - An exact duplicate returns its original [receipt](../09-the-reply-is-lost.md). It repeats no mutation or publication, and needs no submission authority.
   - Different content under the accepted identity is a conflict.
   - Only a well-formed [Activation identity](#activation-ids), under the binding's producer-compatible rule, addresses an accepted Outcome. A missing, malformed or unobservable one matches none, and the proposal continues as fresh.
   - This lookup comes before all fresh validation, including after later policy changes or cancellation.
3. **Validate a new proposal.** Validate the whole submitted Outcome, in three groups, in this order:
   - *The exchange:* the cancellation fence or a terminal state, the current Activation, the writer epoch and the base progress revision. The *cancellation fence* is the recorded line after which the Kernel accepts no new progress, because a [cancellation](../08-finishing.md) was accepted; [cancellation order](../core/lifecycle.md#cancellation-order) owns it.
   - *The attempt:* the current attempt's submission authority.
   - *The content:* bounded values, unique proposal and emission keys, a supported next step, wait references and completion obligations ([what a `complete` Outcome must account for](../core/lifecycle.md#what-a-complete-outcome-must-account-for)).

   A proposal states which exchange and attempt it answers through three *coordinates*, which the Kernel compares with its records: the Activation identity, the writer epoch and the base progress revision. The refusals follow from the order above.
   - A proposal that no longer answers the current exchange is refused as stale, whatever authority it presents. Only a current proposal without the current authority is refused as unauthorized.
   - Only Kernel state and well-formed coordinates decide an exchange refusal.
   - Each coordinate is checked independently. When no exchange is unresolved, or when a well-formed coordinate does not match the unresolved exchange, the whole proposal is refused as stale. That holds even when another coordinate is missing or malformed, and whatever submission authority or content the proposal carries.
   - A missing, malformed or unobservable coordinate never establishes staleness. It is a content refusal, reached only after submission authority succeeds.
   - Capturing the envelope may compute content diagnostics. On a refusal reached before submission authority succeeds, those diagnostics do not decide the refusal, and are neither returned nor kept.

   Bind any reference to an Effect in the same Outcome by its local proposal key.
4. **Commit atomically.** In one step: acknowledge the entire batch; install the progress and its accepted revision; record the Emissions and [output obligations](../06-the-team-follows-along.md) (the promise to keep accepted output available for authorized reading), all Effect intents, the next state, and any wait, deadline or [readiness](waits.md#readiness).
   - The validation and the commit are ordered against cancellation. A check made before a cancellation cannot authorize a commit after it.
   - For `await`, follow the exact internal order in [registering a wait](waits.md#registering-a-wait).
5. **Return the receipt.** Return the accepted receipt. Dispatchers and output readers act on accepted records.

### When a proposal is rejected

- An envelope or reference error rejects the whole proposal.
- Nothing changes: no acknowledgment, progress, Emission, Effect intent, wait, deadline, readiness or next state.
- The Kernel records the reason. It never silently drops the proposal or retries it endlessly.
- Exception: an invalid response from the current Runtime that cannot be classified does not simply get rejected. It ends or holds the exchange, under a protocol-failure or recovery decision that can be inspected.
- In every case, rejection does not roll back native mutations.
- [What a losing Outcome leaves behind](../core/lifecycle.md#what-a-losing-outcome-leaves-behind) owns what an exact retry returns when the Outcome was rejected because a cancellation was accepted first. Do not confuse it with a retry of an already accepted Outcome.

### Accepted intents are separate records

- Operation-specific validation, or a policy denial at [admission](../core/actions.md#admission-and-sending), can later settle one accepted intent without discarding the others.
- A dispatcher acts only on intents that an accepted Outcome committed. It never acts on a proposal or a refused Outcome.
- It records each physical attempt separately from the intent it serves.
- An [operating profile](../17-where-it-runs.md) that supports no Effects refuses an Outcome containing one, at whole-envelope validation. No Effect ID, "denied action", admission or settlement record is created for it.

## Deadlines at acceptance

Whatever runs the Kernel Worker fires the timers the Kernel reports due ([who decides when to dispatch](#who-decides-when-to-dispatch)). Two cases are exact:

- A wait can have a deadline that is already due when its Outcome is accepted, with no queued Event that qualifies. That wait expires inside the acceptance decision, without waiting for a host to fire a timer ([registering a wait](waits.md#registering-a-wait), step 3).
- For a live wait's deadline and an [Execution deadline](../08-finishing.md), these rules set nothing about what triggers expiry, such as a host firing a timer. Each implementation chooses that. [The three clocks](waits.md#the-three-clocks) owns what each expiry means.

## Decisions the Kernel commits atomically

An Outcome is one of several decisions in which the Kernel commits a group of facts together.

| Decision | Facts committed together | Detailed owner |
|---|---|---|
| Create/input | Identity/content, input, applicable readiness | [Creation](requests.md#creating-an-execution) |
| Dispatch intent | Pinned exchange, batch reservation and current attempt | [Before sending](#before-sending) |
| Outcome | Acknowledgment, progress, output, intents and next state | [Accepting an Outcome](#accepting-an-outcome) and [registering a wait](waits.md#registering-a-wait) |
| Action admission | Current policy/consent decision and attempt intent | [Authority](../core/authority.md) |
| Action settlement | Evidence, action observation, Event and applicable readiness | [Actions](../core/actions.md) |
| Child/message operation | Creation/routing responsibility, correlation, applicable budget | [Communication](../core/children-and-messages.md) |

- A transaction, a journal or a mature durable store may implement these decisions. Check first [what that store re-runs on its own](../../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own).
- Derived queues are allowed. No second source of accepted truth is required.
- Atomicity across shards is not implied. Neither are exactly-once external effects.
