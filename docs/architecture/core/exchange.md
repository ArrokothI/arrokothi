# One exchange: Activation and Outcome

> **Replaced.** Chapters [1](../01-starting-a-report.md), [2](../02-who-writes-the-report.md) and [3](../03-waiting-for-the-editor.md) and the rules pages for [requests](../rules/requests.md), [the exchange](../rules/exchange.md) and [waits](../rules/waits.md) now hold this material. This page stays only until the pages that link to it are rewritten. Where the two disagree, the new pages win.

*Read first:* the [overview article](../../articles/overview.md), [Executions and who does the work](execution.md), and [Requests, identity and receipts](requests-and-identity.md).

The Kernel and a Runtime never share a call stack. They trade one question and one answer at a time: an Activation asks, and an Outcome answers. This page defines that pair. It also defines the identities that let the Kernel judge an answer that arrives late or twice: which question it answers, which effort produced it, and whether that effort may still commit. Finally, it states how the Kernel sends a question and how it decides to accept an answer.

## A first example

The application has created an Execution for the weekly report. The Kernel now asks the Runtime its first question.

Before sending anything, the Kernel writes the question down exactly. Start from progress revision 0, the Runtime's saved state before any work. Take into account this fixed batch of Events, the inputs the Kernel has already accepted for this Execution. The Kernel names this question Activation A1.

In the same decision, the Kernel records who may answer A1: the first attempt, under writer epoch 1. It gives that attempt a proof, its submission authority, that nobody else holds. Only then does the Kernel hand A1 and the proof to the Driver, which passes A1 on to the Runtime.

The Runtime drafts the report. It cannot go further until the editor sends a correction. Its Outcome proposes new progress, which holds the draft, built on base progress revision 0, and the next step `await`: wait for the editor's correction. The Driver submits that Outcome together with the attempt's proof. The Kernel checks it. Then it accepts the new progress, the wait and the Execution's next state together, as one decision. Accepting the progress gives it revision 1; the Kernel assigns that number, not the Runtime.

Later the correction arrives as an Event. The Kernel asks a new question, Activation A2, which carries the correction and starts from progress revision 1.

Now make the first attempt go wrong. Suppose the host process running it goes quiet before answering. The Kernel cannot tell whether that process died or is only slow. It has two different ways to try again:

- It can send A1 again, because the first send may never have arrived. This is a delivery retry. The question, the attempt and the epoch stay the same.
- If recovery establishes that the native work can safely be replaced, a takeover can be authorized. A second attempt starts on the same question A1, from the same progress, under writer epoch 2 and with a new proof.

After a takeover, suppose the first host comes back and submits a perfectly good draft under epoch 1. The Kernel refuses all of it, because the right to commit has moved to epoch 2.

The rest of this page defines each of these pieces. [Retry versus takeover](#retry-versus-takeover) sets the two ways of trying again beside a new exchange. The [worked trace](#worked-trace) follows the same report through a lost reply and a publication.

## Activation

An **Activation** is one fixed exchange in which the Kernel asks a Runtime to advance an Execution, starting from pinned progress and taking a fixed batch of [Events](input-and-waits.md#event) into account. *Pinned* means fixed to one exact accepted revision. An Event is an observation the Kernel has already accepted on this Execution's behalf. An Activation carries a [finite batch](input-and-waits.md#batch-reservation-and-acknowledgment) and [bounded values](values.md#fixed-semantic-limits), values that stay within fixed size limits. The work it asks for has no time limit. An [Activation ID](#runtime-attempt) names the exchange.

### An Activation never changes

An Activation is fixed when it is created. New input requires a new Activation, after this one is resolved.

The reason is that an accepted answer has to match a fixed question. Suppose a second note from the editor reached the mailbox while A1 was in flight, and the Kernel slipped it into A1. The Outcome that came back would have been computed from one set of inputs and accepted against another. No later reader could tell which.

So everything that fixes the question is recorded before anything is sent. [Before sending](#before-sending) lists all of it.

An Activation is a question, not a physical send. So its identity survives a resend, and even a takeover by a new attempt. [Retry versus takeover](#retry-versus-takeover) explains both.

### The Kernel does not wait for the answer

An Activation is not a call the Kernel blocks on. The Kernel hands it over and stops waiting. The Runtime may answer in a millisecond or in an hour, and the Kernel's own loop is free the whole time.

Two things follow. Slow work stays inside the Runtime, where it belongs, instead of occupying the Kernel. And different Executions can be worked on at the same time. That concurrency comes from the protocol, not from the operating system. So one Runtime running a tight loop that never gives up control can still starve everything that shares its process.

### Only one answer can count

One Execution has at most one current Activation whose Outcome may be accepted. This limits who may commit. It does not limit how much work is running anywhere. A disconnected old attempt may still be computing, and a native job may still be running. What the rule guarantees is that when two answers to the same question arrive, at most one of them becomes accepted state.

### What an Activation is not

An Activation is not a conversation turn, a model call or a native run. A Driver may map one Activation onto several native calls, or several Activations onto one long-lived session. The Driver declares the mapping.

## Outcome

An **Outcome** is the Runtime's proposal that ends an Activation. It holds new progress, [Emissions](observing.md#emission-result-and-output-obligation) (output the Runtime produced), [Effects](actions.md#effect) (actions it asks for through the Kernel, which checks and records them while a trusted adapter performs them) and one next step: `continue`, `await`, `complete` or `fail`.

### An Outcome is only a proposal

Nothing in an Outcome is true because the Runtime said it. It becomes accepted state only through [Outcome acceptance](#outcome-acceptance), a fixed sequence of checks. In short, the Kernel:

1. checks who is submitting, before reading anything;
2. looks for an Outcome it already accepted for this exchange, so an exact retry gets the same answer and different content is a conflict;
3. checks that the Outcome still answers the current exchange; an answer to a replaced attempt or an old question is refused as *stale*;
4. checks that it comes from the attempt allowed to answer; a current answer without that permission is refused as *unauthorized*;
5. checks the content itself;
6. commits every part of it in one step.

The order matters: each check runs before anything it could leak or misjudge. *Exact rules* gives every step in full.

The gap between submission and acceptance is where staleness, duplication and cancellation are decided. Removing that gap would remove the only place those questions can be answered.

### All of it or none of it

The parts of an Outcome describe one decision the Runtime made. They are its progress, the acknowledgment of the Events it accounted for, the output it produced, and the [action intents](actions.md#logical-action-and-intent) it proposed, which become obligations to carry out its Effects once accepted. An *acknowledgment* is the record that the Runtime took an Event into account. Because the parts belong to one decision, the rule is all or nothing. An accepted Outcome advances every one of those facts. A rejected Outcome advances none of them.

Two examples show what partial acceptance would cost.

- Suppose the Kernel accepted the acknowledgment of the editor's correction, but not the progress that took the correction into account. The correction is now marked as accounted for, so it will never be carried to the Runtime again. Yet the state that accounted for it has been discarded.
- Suppose instead the Kernel accepted an intent to publish the report, but not the progress that decided to publish it. The Kernel now holds an obligation to publish. The Runtime's progress has no record of ever asking for publication.

Neither record describes a decision anyone actually made.

### Rejection is not an undo

When the Kernel rejects an Outcome, none of it becomes accepted state. (In some cases the Kernel keeps a record of the rejected proposal, so that an exact retry gets the same answer; [Outcome acceptance](#outcome-acceptance) says when.) But while computing, the Runtime has already done whatever it did. It may have called a model, written a file or moved a native session forward. Rejecting its proposal undoes none of that. The Kernel decides what counts as accepted; it cannot reverse what has already happened.

### The four next steps

Each next step says what should happen to the Execution, and each means something the others do not.

- `continue`: there is more to do and nothing to wait for. The Execution becomes eligible for another Activation right away.
- `await`: the Runtime cannot go further until something arrives that the Kernel can observe. The Outcome carries the [wait](input-and-waits.md#wait-subscription-and-generation) that says what.
- `complete`: the work is finished, with a result. The Kernel checks this claim rather than taking it on trust. [Completion is an accounting check](lifecycle.md#completion-is-an-accounting-check) says what it is checked against.
- `fail`: the work ended without a result. Like `complete`, it ends this logical lifetime. By itself it says nothing about work still running elsewhere.

### Other traffic is not an Outcome

Several things travel between Kernel and Runtime without being Outcomes: dispatch acknowledgments, heartbeats, cancellation signals, and diagnostic or streaming output. They are operational traffic. They are useful, sometimes necessary, and unable to write progress. One Activation is answered by at most one accepted Outcome. Everything else that crosses the boundary is a report about the exchange, not a move within it.

## Runtime attempt

Two identities answer two different questions about any answer that arrives. The Activation ID says which question it answers. The Runtime attempt says whose effort produced it.

### The Activation ID names the question

An **Activation ID** names one fixed exchange for as long as that exchange is unresolved. The exchange is what [Activation](#activation) defines: the pinned progress revision, the fixed Event batch and the rest of its input. The ID answers *what is being asked?* In the first example, A1 names "start from revision 0, with this batch".

The Kernel mints a new Activation ID only when a genuinely new exchange begins. That happens after the previous exchange is resolved, when the Kernel prepares a fresh dispatch. Resending bytes never mints one.

How an Activation ID is represented, and what counts as well-formed, belongs to each *binding*: one concrete implementation of this contract for a particular language or transport. [How an Activation ID is represented](#how-an-activation-id-is-represented) gives the rules every binding must keep.

### The Runtime attempt names the effort

A **Runtime attempt** is the currently authorized effort to perform one unresolved Activation. It answers *whose work is this?* In the first example, the first host working on A1 is one attempt. After the takeover, the replacement working on the same A1 is a second attempt.

The attempt is a separate identity from the Activation because one question can outlive more than one effort to answer it. [Retry versus takeover](#retry-versus-takeover) says which operations keep the attempt and which replace it.

### What an attempt is not

A Runtime attempt is not a model call, a conversation turn or a native run. How attempts line up with the Runtime's own runs and sessions is the [Driver's](execution.md#driver) mapping to declare.

A **physical action attempt** is a different concept that borrows the word *attempt*. It is one invocation of a mediated action, one that goes through the Kernel's admission and settlement, by a trusted adapter. [Admission](actions.md#admission-and-physical-action-attempt) defines it. The two are not nested sizes of one idea. A Runtime attempt is an effort to answer the Kernel's question. A physical action attempt is an effort to change something in the world. Each is guarded against stale attempts separately, and they fail for unrelated reasons.

## Writer epoch

A **writer epoch** identifies which Runtime attempt's Outcome may be accepted for the current Activation. It is an integer that only increases, or an equivalent total order, within that one exchange. [How a writer epoch is represented](#how-a-writer-epoch-is-represented) says what each implementation chooses.

In the first example, the first attempt at A1 carries epoch 1. A takeover is authorized, and the current epoch becomes 2. Both attempts still name A1 and still start from the same accepted progress. When the first host submits its never-accepted Outcome under epoch 1, the Kernel refuses it, because the right to commit has moved.

A check like this is called *fencing*: every write carries the epoch it was issued under, and a write under an outdated epoch is refused.

The rule for moving the epoch is short. An authenticated takeover decision advances it. Nothing else does.

### The epoch fences the whole Outcome

The epoch fences the whole of an Outcome acceptance, not progress alone. A stale attempt that arrives late is refused every part of the decision it proposed:

- the acknowledgment of its batch;
- its progress;
- its [Emissions](observing.md#emission-result-and-output-obligation);
- its [Effect](actions.md#effect) intents;
- its wait and deadline;
- the [readiness](input-and-waits.md#readiness) they imply, the Kernel's record that the Execution is due for another Activation;
- its next state.

Letting any of these through under a superseded epoch would blend two attempts into one accepted record. That record would describe a decision neither attempt made.

### A stale attempt is not a repeating one

A stale attempt and a repeating one are different cases, and only the stale one is refused. Suppose the current attempt resubmits an Outcome that was already accepted, because it never heard the answer. What comes back is the original receipt, not a second application of the decision. A repeated submission is not a second proposal. [Outcome acceptance](#outcome-acceptance) owns the order of checks that keeps the two cases apart.

### What the epoch is not

The epoch resembles three things it is not.

**It is not authentication.** It says which attempt may commit. It assumes the answer to who is calling, which trusted ingress, the authenticated entry point, settles beforehand.

**It does not follow liveness.** A host that is still answering has not thereby kept the right to commit. An expired scheduler lease, the time-limited claim a host holds on the work, has not thereby taken it away. Only an accepted takeover moves the epoch. So between a lease lapsing and that decision, nothing about the epoch stops the original attempt's Outcome from being accepted.

**It is not a lock on anything physical.** It locks no native session, no filesystem and no other Execution's shared state. A fenced-out attempt may keep running native code, and keep touching a native session, for hours. What it cannot do is make the Kernel believe any of it. Single-writer acceptance decides whose write becomes accepted state. That is a narrower guarantee than it sounds, and it is why [shared mutation](hosts-and-resources.md#shared-mutation) remains its own problem with its own owner.

That last limit has a consequence the Kernel cannot handle alone. A superseded attempt may still hold live native work. So authorizing a takeover needs a separate guarantee from the [Driver](execution.md#driver): that native continuation is exclusive, or otherwise safe to replace. Where no such guarantee can be established, takeover is refused or held rather than assumed. [Decide permission before replacing work](state-and-recovery.md#decide-permission-before-replacing-work) owns that decision.

### The attempt envelope

An **attempt envelope** is the transport or protocol wrapper that carries attempt details around the fixed exchange. It is only a container. It is not a second epoch, not an identity of its own, and not a recovery mechanism. A takeover replaces what the envelope carries without touching the exchange's input. That is what keeps the Activation ID meaningful across a takeover.

## Submission authority

**Submission authority** is the Kernel-issued proof that a submitter is the current Runtime attempt of an unresolved exchange.

In the first example, the Kernel issues one to the first attempt when it records A1. The Driver receives it together with A1, and presents it back with that attempt's Outcome. Someone who only inspected the Execution could copy A1 and epoch 1 into a submission. Without the proof, that submission is not the current attempt's, and it gets no fresh Outcome accepted.

### Why the epoch is not enough

The [writer epoch](#writer-epoch) says which attempt may commit. It cannot show that a submitter *is* that attempt. Anyone who may inspect the Execution can read the current Activation ID and epoch. A caller who copied them into an envelope would pass the fence without being the attempt it protects. The current attempt needs something to present that nobody else can produce.

Nothing that inspection, the Activation or an envelope reveals can reproduce submission authority. Inspection never exposes it.

### It lives as long as its attempt

Submission authority belongs to one attempt, and is replaced when the attempt is. [Retry versus takeover](#retry-versus-takeover) shows which operations keep the attempt. [What submission authority physically is](#what-submission-authority-physically-is) says what is left to each binding, and what is still undecided.

### It adds a power and replaces none

A fresh Outcome still needs an authenticated caller who may see the Execution. Seeing the Execution without submission authority is not enough. Holding the separate power that control commands such as takeover require is not enough either ([separate powers](authority.md#establish-identity-at-trusted-ingress); [inspection is not control](observing.md#inspection-grows-with-the-supported-mechanism)).

Exception: an exact replay of an already accepted Outcome needs no submission authority, because it accepts nothing. [Outcome acceptance](#outcome-acceptance) fixes where the check sits.

## Retry versus takeover

A Runtime can be asked to work on the same thing again in three ways. From outside they look the same. They differ only in which identities they keep, and so in what a late answer can still be recognized as.

- An **ordinary delivery retry** sends the same dispatch again, because the first send may not have arrived. It keeps the Activation ID and the pinned input. It continues the same attempt, so it also keeps the writer epoch and the same submission authority. Nothing about who is working has been re-decided. So a reply produced by the first send is still a valid reply to the current exchange.
- An **authorized takeover** happens when recovery has decided that the original attempt may no longer commit. It keeps the same Activation ID and the same pinned input. Within one exchange, only a takeover replaces the effort: a second attempt at the very same exchange, under an advanced writer epoch and with new submission authority. The superseded attempt's authority stops working when the epoch advances. A takeover is a new attempt at the same question, not a new question. So the earlier attempt's answer is now stale, and is rejected in full even if its content is correct.
- A **new exchange** begins only after the previous one is resolved. It replaces the question itself, and begins with a new attempt and a new authority. So nothing computed against the old question applies.

| Operation | Activation ID | Writer epoch | [Submission authority](#submission-authority) | Pinned input |
|---|---|---|---|---|
| Ordinary delivery retry | Same | Same | Same | Same |
| Authorized takeover | Same | Advances | Replaced | Same |
| Next exchange after resolution | New | Implementation chooses starting epoch | New | Newly selected |

Every physical delivery, in all three rows, gets a fresh [reporting capability](#delivery-reporting-boundary): a handle the Driver uses to report whether that one hand-off arrived.

Because the question stays the same across a retry or a takeover, a late Outcome can be checked against what was pinned. If no answer has been accepted yet and it comes from the current attempt, it can still be accepted. If it repeats an answer already accepted, it is recognized as a harmless duplicate. If it differs from an accepted answer, or comes from a replaced attempt, it is [rejected](#outcome-acceptance).

### Why the three must stay apart

An implementation that merges any two of these cannot say what a reconnecting host's Outcome means. It might be a valid reply to the live question. It might come from an effort that may no longer commit. Or it might be an answer computed for an exchange that has already closed.

- Merging the first two rows removes the fence that stops a disconnected attempt from overwriting the work of the attempt that replaced it.
- Merging either of them with the third lets fresh input be slipped into an exchange whose answer was already computed from different input. An accepted Outcome would then no longer match any fixed question.

A takeover that minted a new Activation ID would also misreport the first example. The first host's late draft would be refused for naming a question that no longer existed. In fact the question was live the whole time. Only the right to answer it had moved.

### Four limits

- Retrying delivery is not permission to repeat native work. [Recovery](state-and-recovery.md) establishes permission for the specific phase before a takeover or a replay.
- New mailbox arrivals cannot replace the batch under an existing Activation ID.
- Current policy may forbid showing the Runtime the pinned view again. Then the Kernel holds or refuses the exchange, or explicitly abandons it.
- The Kernel never silently trims the pinned view and calls the result an identical replay.

## Dispatch and delivery

**Activation dispatch** is the Kernel preparing one Activation and sending it through a Driver toward a Runtime. In the first example, dispatching A1 means recording A1 and then handing it to the Driver. Dispatch is not Execution creation. It is not the choice of which Runtime implements the work either.

### Record first, send second

A dispatch's **dispatch intent** is the accepted record that fixes the exchange's input, its reserved batch and its current attempt, *before* anything is sent.

Recording first and sending second is the whole design. The reason is a *crash window*: a moment where a crash leaves two facts that belong together with only one of them written. Suppose a Kernel sent first and recorded afterwards, and died in between. A Runtime would be at work on an exchange the survivors cannot reconstruct. Which Events were handed over? From which pinned progress? As which attempt?

With no record of what was asked, neither a safe resend of the same question nor a safe new question is possible. With the intent accepted first, a restart finds a pinned exchange it can redeliver unchanged. [Before sending](#before-sending) owns the full list of what gets pinned.

The record settles which question to resend. It does not settle whether resending is safe. A lost hand-off acknowledgment can hide native work that started successfully. That question belongs to [crash windows](state-and-recovery.md#crash-windows) and to what the Driver can preserve. The intent records the Kernel's decision; it is not a license to repeat the world's work.

### Before sending

As one decision, the Kernel atomically reserves the exact Event [batch](input-and-waits.md#batch-reservation-and-acknowledgment) and records:

- the [dispatch intent](#dispatch-and-delivery);
- the current [writer epoch](#writer-epoch);
- the accepted [progress](state-and-recovery.md#progress) and its base revision, the revision this exchange starts from;
- the progress [codec](values.md#codec), which says how progress is stored;
- the pinned Runtime contract and [Definition](execution.md#definition) revisions;
- the supplied authorized [execution view](context-and-memory.md#view-and-disclosure): which fields and objects the current principal may read, and, separately, which targets the Runtime may write.

The same decision fixes the current [Runtime attempt](#runtime-attempt), with its [submission authority](#submission-authority). It makes the Execution `RUNNING`. The accepted intent can be reconstructed even if the notification about it is lost.

Sending goes through the [Driver](execution.md#driver). The Driver may call a local function or submit a remote job.

The Kernel decides which Executions are `READY` and which timers are due. It has no scheduler of its own to decide when. Whatever runs the Kernel Worker, such as the host process or an imported durable-execution engine, decides when to dispatch a `READY` Execution and when to fire the timers the Kernel reports due. [Deadlines at acceptance](#deadlines-at-acceptance) covers the exact cases, and [What each message carries](#what-each-message-carries) lists the fields of both messages.

### Always say what was delivered, and to whom

**Delivery** is an ordinary transport verb. This page's rule about it is a naming rule: always say what was delivered, and to whom.

Two named hops need the distinction. Activation delivery to the Driver may be a function call inside one process. Driver submission to the native Runtime may cross a network to a job API.

The route Kernel → Driver → Runtime is about responsibility, not machines. Naming two hops does not imply two physical sends; one process can hold all three roles. Neither hop is Outcome acceptance. Bytes arriving somewhere is a property of a transport, not a decision of the Kernel.

Between send and answer, the Kernel wants exactly one fact from the Driver: did the hand-off reach the Runtime? The Driver reports it explicitly. The Kernel does not infer it from whatever the dispatching call happened to return. [The delivery reporting boundary](#delivery-reporting-boundary) owns how that fact is reported and how little a report proves about the native work itself; [delivery reports: edge cases](#delivery-reports-edge-cases) says what a missing or late report means.

### Delivery reporting boundary

Between "the Kernel handed an Activation to the Driver" and "the Runtime answered with an Outcome", the Kernel still needs one small fact: did the hand-off itself succeed? This section defines how the Driver reports that one fact, and nothing else.

The report does not travel as the hand-off call's return value. A return value blurs "I delivered it" with "the work finished". It would also make a failure in the Driver's own background work the Kernel's problem. The rule has to be exact even when the Kernel and the Driver share one process, where no network boundary keeps the two apart.

Ownership is split. The Kernel owns the record of each delivery attempt. The Driver owns its own asynchronous work, including that work's failures.

**How a delivery is reported.**

1. The Kernel records the delivery attempt, as `pending`, before invoking the Driver.
2. The Kernel hands the Driver the Activation, the attempt's [submission authority](#submission-authority) beside it, and a fresh *reporting capability*. This is a fixed handle bound to that exact physical delivery, whose only use is to report `delivered` or `failed`. It exposes no Kernel record that the Driver could change.
3. A conforming Driver returns promptly from the hand-off call. It reports explicitly, either during the call or later. Returning normally is not a delivery acknowledgment.

**The first report wins.** `pending` becomes `delivered` or `failed` once. [Delivery reports: edge cases](#delivery-reports-edge-cases) covers repeated, missing and late reports.

**A report proves little.** Reporting, or raising an error, changes none of these: a dispatch receipt, accepted progress or its revision, the writer epoch, submission authority, a reservation, an acknowledgment, a mailbox disposition, or the Execution's lifecycle.

- `delivered` reports the Driver's delivery acknowledgment. It does not report native completion or Outcome acceptance.
- `failed` does not prove that native work never started, and does not authorize repeating it.

Outcome acceptance and safe native retry keep their own owners.

**It is not submission authority.** The reporting capability has a shorter life than submission authority: one physical delivery. Neither stands in for the other. A delivery report cannot propose anything, and submission authority reports nothing about delivery.

### Other things called dispatch or delivery

Three other operations in this architecture are also, in plain English, a dispatch or a delivery. Each has its own owner.

| Operation | What it does | Owner |
| --- | --- | --- |
| Action dispatch | Sends a mediated action toward an external service | [Admission and physical action attempt](actions.md#admission-and-physical-action-attempt) |
| Destination-mailbox acceptance | Makes sending a message successful | [Message request and correlation](children-and-messages.md#message-request-and-correlation) |
| External output delivery | Gets accepted output to somebody outside the protocol | [External delivery](observing.md#external-delivery) |

Bare "Execution delivery" names none of them and should not be written. This is not pedantry. "It was delivered" is true of a byte arriving at a Driver, of a message reaching a mailbox, and of a report landing in the editor's inbox. Those three facts support very different conclusions.

## Worked trace

This trace follows the weekly report from creation to completion, including one lost reply and one publication. The publication uses the [action mechanism](actions.md).

```text
1  The application retries a lost create response with the same key,
   scoped to the caller. Both calls identify Execution E.
2  The Kernel reserves input I for Activation A1, at progress 0, epoch 1.
   Driver delivery can repeat without changing those fields.
3  The Runtime proposes draft progress, Effect `publish` and await(publish).
   The Kernel accepts the intent and the progress together, at progress 1.
4  The submitter loses the response. Its exact Outcome retry returns the
   original receipt. It creates no second intent to publish the report.
5  Publication is admitted separately. Trusted evidence from the service is
   accepted as result Event R, with any readiness it implies.
6  Activation A2 carries R and starts from progress 1. The Runtime accounts
   for R and proposes completion, with no new Effects.
7  The Kernel accepts the terminal result and its output obligation.
   A UI that later reads the result only observes it: it acknowledges
   no Event and sends no message.
```

Two variations show the rules at their edges.

- **Change step 3.** Suppose a takeover to epoch 2 was authorized before the old attempt submitted. Then epoch 1's never-accepted Outcome is rejected in full, even if its draft looks correct.
- **Change step 5.** Suppose publication may have happened but the receipt is missing. Then the action's result is unknown. The Runtime cannot complete merely by acknowledging that uncertainty. The [action mechanism](actions.md) handles reconciliation.

## What this page does not cover

- Events, the mailbox, how a batch is selected, and waits: [Input, waits and time](input-and-waits.md).
- The states an Execution moves through, cancellation and completion: [lifecycle](lifecycle.md).
- Effects, admission and physical action attempts: [Actions on the outside world](actions.md).
- When native work may be replaced or replayed after a crash: [Saved state and recovery](state-and-recovery.md).
- How values are bounded and validated: [Values, codecs and canonicalization](values.md).
- What a Driver declares about the Runtime it adapts: [Drivers and external protocols](drivers-and-protocols.md).

## What to remember

- An Activation is one fixed question. The Kernel records it before sending it, and it never changes; new input needs a new Activation.
- An Outcome is a proposal. The Kernel accepts all of it or none of it, and rejecting it does not undo what the Runtime already did.
- Four identities judge an answer: the Activation ID names the question, the Runtime attempt names the effort, the writer epoch says which attempt may commit, and submission authority proves the submitter is that attempt.
- A delivery retry keeps all of them. A takeover keeps the question and moves the right to commit, so the old attempt's Outcome is refused in full.
- A delivery report says only whether the hand-off was acknowledged. It changes no accepted state and proves nothing about the native work.

## Exact rules

This part gives the precise rules behind the ideas above: representation choices, edge cases and the order of acceptance checks. A first reader can skip it.

### How an Activation ID is represented

Whatever representation a binding chooses, these rules hold:

- The binding accepts every ID its Kernel can mint, wherever the exchange is addressed. That covers Outcome submission, including the lookup of an already accepted Outcome, and controls on the exchange. A minted ID comes back unchanged through each of them.
- Building an ID from parts that are each valid must not leave the exchange impossible to answer within the binding's engine allocation limits. This includes the derived identities the binding is required to compose from it.
- A well-formed ID neither proves that an exchange exists nor authorizes answering it.

These rules are separate from the limits on [boundary values](values.md#boundary-value-and-root), the values that cross between the Kernel and the parties it talks to.
<!-- OPEN(implementation): Activation-identity representation and well-formedness. Every minted ID must round-trip unchanged through every control and replay, and must be usable by its consumers within the allocation qualification above. Record each binding's choice here; leave this marker until an architectural decision fixes the representation. open-choices.md §4 -->

### How a writer epoch is represented

How an epoch is spelled is an implementation choice: an integer, a fencing token or something else. So is whether the sequence restarts or continues when a genuinely new Activation begins. A deployment may number each exchange from 1, or carry one order across exchanges. Both keep the only property the architecture requires: a stale epoch for the *current* exchange is rejected. <!-- OPEN(implementation): writer-epoch representation, and whether the sequence restarts or continues across a later Activation. The architecture requires only that a stale epoch for the current exchange is rejected; both questions are settled by each implementation for itself. The epoch numbers used in this section are illustrative and fix no representation, no starting value, and no relationship between one exchange's epochs and the next's — a conformance fixture comparing epoch values across different Activation IDs over-constrains conforming implementations. The in-process binding's choice, recorded in BASELINE #outcome-acceptance-api: an integer that restarts at 1 for each new exchange and advances by exactly 1 per accepted takeover; that is the binding's choice, not architecture. An implementation that settles either question: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS ID-4 -->

### What submission authority physically is

What the authority physically is belongs to each binding. This page fixes no token, wire format, remote credential or policy language. How a persistent deployment keeps one attempt's authority valid across a Kernel restart, as ordinary redelivery requires, is not decided yet. <!-- OPEN(K3.2): how submission authority survives a Kernel restart in a persistent profile, so that redelivery after recovery keeps the same attempt's authority while a superseded attempt's stays dead. The in-process binding has no restart. When this is settled: state the rule here and delete this marker. open-choices.md §4 -->

### What each message carries

The data each message carries, as a concept rather than a frozen wire schema:

```text
Activation: execution_id, activation_id, writer_epoch, base_progress_revision,
            runtime_contract_revision, definition_revision, progress codec,
            accepted_progress, events[], permitted execution view, optional limits
Outcome:    execution_id, activation_id, writer_epoch, base_progress_revision,
            progress, emissions[], effects[], next
next:       continue | await(wait) | complete(result) | fail(error)
presented:  the attempt's submission authority, beside the Outcome, not inside it
```

### Deadlines at acceptance

Whatever runs the Kernel Worker fires the timers the Kernel reports due ([Before sending](#before-sending)). Two cases are exact:

- A [wait](input-and-waits.md) can have a deadline that is already due when its Outcome is accepted, with no queued Event that qualifies. That wait expires inside the acceptance decision, without waiting for a host to fire a timer ([registering a wait](input-and-waits.md#registering-a-wait), step 3).
- For a live wait's deadline and an Execution deadline, this page sets no rule about what triggers expiry, such as a host firing a timer. Each implementation chooses that. [Three clocks](input-and-waits.md#three-clocks) owns what each expiry means.

### Delivery reports: edge cases

**Repeated and missing reports.**

- Repeated or contradictory reports change nothing.
- With no report at all, the delivery attempt stays `pending`. That neither blocks another Execution nor creates a wait the Kernel can see.
- A Driver that never gives up the processor is a deployment concern, not something this rule prevents.

**A report touches only its own delivery.** Ordinary redelivery supplies a fresh reporting capability for the new physical delivery.

- A late report can settle only its own retained delivery attempt, if that is still pending, even after a newer delivery attempt has reported. It cannot overwrite the newer attempt.
- After the exchange is resolved, cancelled or taken over, a report may update only its own retained operational record. It never updates the current exchange or any logical state.
- If that record has been retired, the capability does nothing and cannot recreate it.

**What the Kernel ignores.** The Kernel does not read, classify, absorb or subscribe to whatever the hand-off call returns, even if a nonconforming Driver returns something. There is no compatibility path for a Driver that reports through its return value.

A remote Driver translates its authenticated operational reports into this same local reporting capability. The capability is not a serialized callback or a new wire protocol.

This rule establishes nothing about persistence, native fidelity or isolation. The Kernel does not protect its process against arbitrary Driver code running in the same process. Physical containment remains a deployment guarantee.

### Outcome acceptance

The Outcome is a proposal until this procedure accepts it. The order of the steps matters, and each position has a reason:

- Authentication comes before anything is read, so an unauthenticated caller learns nothing. Copying the caller's own fields at entry reads no Execution state.
- The duplicate lookup comes before fresh validation. So a retried Outcome gets the same answer it got the first time, even if policy has changed since.
- The exchange is checked before submission authority. So a superseded attempt is refused as stale, which is what it is, rather than as unauthorized.
- Submission authority is checked before content validation decides a refusal or discloses its diagnostics.
- The commit is a single atomic step. So no observer can ever see acknowledged Events without the progress that accounted for them, or progress without the intents it proposed.

The Kernel validates one owned snapshot of each value it accepts: a private copy taken before validation, checked by [core admission](values.md#canonical-bytes-core), the strict check that accepts only exact canonical bytes. Validating may compute diagnostics, the details of what is wrong with the content, early. That does not move a content refusal, or its disclosure, ahead of the submission authority check.

The Kernel performs these steps in order.

1. **Authenticate.** Authenticate the caller and scope its access to the Execution before inspecting or disclosing any content. Every submission needs this. For a fresh proposal it is not enough (step 3).
2. **Look for an accepted duplicate.** Look for an already accepted matching Outcome.
   - An exact duplicate returns its original [receipt](requests-and-identity.md#acceptance-boundary-and-receipt). It repeats no mutation or publication, and needs no submission authority.
   - Different content under the accepted identity is a conflict.
   - Only a well-formed [Activation identity](#how-an-activation-id-is-represented), under the binding's producer-compatible rule, addresses an accepted Outcome. A missing, malformed or unobservable one matches none, and the proposal continues as fresh.
   - This lookup comes before all fresh validation, including after later policy changes or cancellation.
3. **Validate a new proposal.** Validate the whole submitted Outcome, in three groups, in this order:
   - *The exchange:* the [cancellation](lifecycle.md#cancellation-order) fence (the recorded line after which the Kernel accepts no new progress, because a cancellation was accepted) or a terminal state, the current Activation, the writer epoch and the base progress revision.
   - *The attempt:* the current attempt's [submission authority](#submission-authority).
   - *The content:* bounded values, unique proposal and emission keys, a supported next step, wait references and completion obligations ([what a `complete` Outcome must account for](lifecycle.md#what-a-complete-outcome-must-account-for)).

   The refusals follow from that order. A proposal states which exchange and attempt it answers through three *coordinates*, which the Kernel compares with its records: the Activation identity, the writer epoch and the base progress revision.
   - A proposal that no longer answers the current exchange is refused as stale, whatever authority it presents. Only a current proposal without the current authority is refused as unauthorized.
   - Only Kernel state and well-formed coordinates decide an exchange refusal.
   - Each coordinate is checked independently. When no exchange is unresolved, or when a well-formed coordinate does not match the unresolved exchange, the whole proposal is refused as stale. That holds even when another coordinate is missing or malformed, and whatever submission authority or content the proposal carries.
   - A missing, malformed or unobservable coordinate never establishes staleness. It is a content refusal, reached only after submission authority succeeds.
   - Capturing the envelope may compute content diagnostics. On a refusal reached before submission authority succeeds, those diagnostics do not decide the refusal, and are neither returned nor kept.

   Bind any reference to an [Effect](actions.md#effect) in the same Outcome by its local proposal key.
4. **Commit atomically.** In one step: acknowledge the entire batch; install the progress and its accepted revision; record the [Emissions and output obligations](observing.md#emission-result-and-output-obligation) (the promise to keep accepted output available for authorized reading), all Effect intents, the next state, and any wait, deadline or [readiness](input-and-waits.md#readiness).
   - The validation and the commit are ordered against cancellation. A check made before a cancellation cannot authorize a commit after it.
   - For `await`, follow the exact internal order in [registering a wait](input-and-waits.md#registering-a-wait).
5. **Return the receipt.** Return the accepted receipt. Dispatchers and output readers act on accepted records.

**When a proposal is rejected.** An envelope or reference error rejects the whole proposal. Nothing changes: no acknowledgment, progress, Emission, Effect intent, wait, deadline, readiness or next state. The Kernel records the reason. It never silently drops the proposal or retries it endlessly.

Exception: an invalid response from the current Runtime that cannot be classified does not simply get rejected. It ends or holds the exchange, under a protocol-failure or recovery decision that can be inspected.

In every case, rejection does not roll back native mutations.

[What a losing Outcome leaves behind](lifecycle.md#what-a-losing-outcome-leaves-behind) owns what an exact retry returns when the Outcome was rejected because a cancellation was accepted first. Do not confuse it with a retry of an already accepted Outcome.

**Accepted intents are separate records.** Operation-specific validation, or a policy denial at [admission](actions.md#admission-and-sending), can later settle one accepted intent without discarding the others.

- A dispatcher acts only on intents that an accepted Outcome committed. It never acts on a proposal or a refused Outcome.
- It records each physical attempt separately from the intent it serves.
- An [operating profile](hosts-and-resources.md#operating-profile-and-durability) that supports no Effects refuses an Outcome containing one, at whole-envelope validation. No Effect ID, "denied action", admission or settlement record is created for it.

### Atomic decisions across the system

An Outcome is one of several decisions in which the Kernel commits a group of facts together. This table lists them.

| Decision | Facts committed together | Detailed owner |
|---|---|---|
| Create/input | Identity/content, input, applicable readiness | [Creation](requests-and-identity.md) |
| Dispatch intent | Pinned exchange, batch reservation and current attempt | This page |
| Outcome | Acknowledgment, progress, output, intents and next state | This page and [wait evaluation](input-and-waits.md) |
| Action admission | Current policy/consent decision and attempt intent | [Authority](authority.md) |
| Action settlement | Evidence, action observation, Event and applicable readiness | [Actions](actions.md) |
| Child/message operation | Creation/routing responsibility, correlation, applicable budget | [Communication](children-and-messages.md) |

A transaction, a journal or a mature durable store may implement these decisions. Check first [what that store re-runs on its own](../../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own). Derived queues are allowed. No second source of accepted truth is required. Atomicity across shards is not implied, and neither are exactly-once external effects.
