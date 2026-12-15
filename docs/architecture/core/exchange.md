# One exchange: Activation and Outcome

## One exchange

The Kernel and a Runtime never share a call stack. They trade one question and one answer at a time: an Activation asks, and an Outcome answers.

### Activation

An **Activation** is one immutable semantic exchange asking a Runtime to advance an Execution from pinned progress and a fixed [Event](input-and-waits.md#event) batch — a fixed set of observations the Kernel has already accepted on this Execution's behalf, defined two sections below. It carries a [finite batch](input-and-waits.md#batch-reservation-and-acknowledgment) and [bounded values](values.md#fixed-semantic-limits); the computation it requests is not time-bounded. An [Activation ID](#runtime-attempt) names this exchange.

Immutability is the property everything else rests on, and the reason is short: an accepted answer has to correspond to a fixed question. If new mailbox arrivals could be slipped into an Activation that was already in flight, the Outcome that eventually came back would have been computed from one set of inputs and accepted against another, and no later reader could tell which. So the exchange is fixed when it is created, and new semantic input requires a new Activation after this one resolves.

Everything that fixes the exchange is recorded before anything is sent. [Before sending](#before-sending) owns the full list, which includes:

- the [dispatch intent](#dispatch-and-delivery) and the current [writer epoch](#writer-epoch);
- the pinned progress and its [base revision](requests-and-identity.md#revision);
- the reserved batch;
- the progress codec, and the Definition and Runtime contract revisions;
- the authorized [execution view](context-and-memory.md#view-and-disclosure).

An Activation is not a request-response call that the caller blocks on. The Kernel hands it over and stops waiting; the Runtime may answer in a millisecond or in an hour, and the Kernel's own loop is free the whole time. If you are picturing a synchronous function call, replace that picture. Two useful consequences follow. Slow work stays inside the Runtime, where it belongs, rather than occupying the Kernel. And different Executions can be worked on concurrently — though that concurrency comes from the protocol and not from the operating system, so a tight synchronous loop in one Runtime can still starve everything sharing its process.

Because the exchange is a *semantic* object rather than a physical send, its identity survives things that look like they should change it. An ordinary delivery retry — the same dispatch sent again because the first attempt may not have arrived — keeps the Activation ID and the pinned input, and keeps the [writer epoch](#writer-epoch) that says which attempt may commit. An authorized takeover, where recovery has decided the original attempt may no longer commit, keeps the same Activation ID and the same pinned input and advances only the writer epoch: a new attempt at the same question, not a new question. This is exactly what lets a late Outcome be checked against the pins and then either recognized as a harmless duplicate or [rejected as stale](#outcome-acceptance). [Retry versus takeover](#retry-versus-takeover) shows the three cases side by side.

One Execution has at most one current Activation allowed to have an Outcome accepted. That is a statement about who may commit, not about how much work can be in flight anywhere: a disconnected old attempt may still be computing, and a native job may still be running. What the rule guarantees is that when two answers to the same question arrive, at most one of them becomes accepted state.

Finally, an Activation is not a conversation turn, a model call or a native run. A Driver may map one Activation onto several native calls, or several Activations onto one long-lived session. The mapping is the Driver's to declare.

### Outcome

An **Outcome** is the Runtime's proposal ending an Activation: progress, [Emissions](observing.md#emission-result-and-output-obligation), [Effects](actions.md#effect) and one next step — `continue`, `await`, `complete` or `fail`.

It is a proposal, and that is the most important word in the definition. Nothing in an Outcome is true because the Runtime said it. It becomes accepted state only through [Outcome acceptance](#outcome-acceptance), where the Kernel validates the whole envelope and then commits every part of it in one step. The gap between submission and acceptance is where staleness, duplication and cancellation are decided, and collapsing it would remove the only place those questions can be answered.

Committing the parts together, rather than one at a time, is what makes the accepted record coherent. An Outcome's progress, the acknowledgment of the Events it accounted for, the output it produced and the [action intents](actions.md#logical-action-and-intent) it proposed all describe a single decision the Runtime made, so the rule is all or nothing: an accepted proposal advances every one of those facts, and a rejected proposal advances none of them.

Two examples show what partial acceptance would cost. Suppose the Kernel accepted the acknowledgment of the editor's correction but not the progress that took that correction into account. The correction is now marked as accounted for, so it will never be carried to the Runtime again, and the state that accounted for it has been discarded. Suppose instead the Kernel accepted an intent to publish the report but not the progress that decided to publish it. The Kernel is now holding an obligation to publish, while the Runtime's progress has no record of ever having asked for publication. Neither record describes a decision anyone actually made.

Rejection is not an undo. When the Kernel rejects an Outcome, it records none of it. But the Runtime has already done whatever it did while computing — called a model, written a file, moved a native session forward — and rejecting its proposal does not undo any of that. The Kernel decides what counts as accepted. It cannot reverse what has already happened. [Outcome acceptance](#outcome-acceptance) owns what a rejection records.

The four next steps say what should happen to the Execution, and each means something the others do not:

- `continue` — there is more to do and nothing to wait for. The Execution becomes eligible for another Activation right away.
- `await` — the Runtime cannot go further until something the Kernel can observe arrives. The proposal carries the [wait](input-and-waits.md#wait-subscription-and-generation) that says what.
- `complete` — the work is finished, with a result. This is a claim the Kernel checks rather than takes on trust; [completion is an accounting check](lifecycle.md#completion-is-an-accounting-check) says what it is checked against.
- `fail` — the work ended without a result. Like completion, it ends this logical lifetime and does not by itself say anything about work still running elsewhere.

Several things that travel between Kernel and Runtime are not Outcomes. Dispatch acknowledgments, heartbeats, cancellation signals and diagnostic or streaming output are [operational traffic](#before-sending): useful, sometimes necessary, and incapable of writing progress. One Activation is answered by at most one accepted Outcome, but everything else that flows across the boundary is a report about the exchange rather than a move within it.

## Runtime attempt

An **Activation ID** names one immutable semantic exchange — the pinned progress revision, the fixed Event batch, and the input that [Activation](#activation) defines — for as long as that exchange remains unresolved. It answers *what is being asked?* A new Activation ID is minted only when a genuinely new exchange begins, which is to say after the previous one resolves and the Kernel prepares a fresh dispatch. Resending bytes never mints one.

A binding's Activation-identity representation must admit every ID its Kernel can mint, on
both Outcome submission (including replay lookup) and controls on the exchange. Composing an
ID from individually valid parts must not make that exchange unanswerable within the binding's
engine allocation limits, including required derived-identity compositions. This is separate
from the limits on [boundary values](values.md#boundary-value-and-root).

The representation and well-formedness rule belong to the binding. The in-process binding uses
opaque primitive JavaScript strings with exact UTF-16 code-unit equality, including empty strings,
lone surrogates and strings without an additional semantic length limit. JavaScript's string
allocation limits still constrain individual representations and their composition; admitting an
ID as a coordinate does not guarantee that every larger derived string fits in the engine.
Structural validity neither proves that an exchange
exists nor authorizes answering it. [The implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#outcome-acceptance-api)
records that choice; it does not fix a wire format.
<!-- OPEN(implementation): Activation-identity representation and well-formedness. Every minted ID
must be usable by its consumers within the allocation qualification above. The in-process binding chooses any primitive JavaScript string,
compared unchanged by exact code-unit equality, without a value-string length or Unicode check;
BASELINE #outcome-acceptance-api records it. Record each binding's choice here and in its baseline;
leave this marker until an architectural decision fixes the representation. open-choices.md §4 -->

A **Runtime attempt** is the currently authorized effort to perform one unresolved Activation exchange. It answers *whose work is this?*, and it is a separate identity from the Activation because one question can outlive more than one effort to answer it. Sending the same dispatch again, because the first send may not have arrived, continues the same attempt — nothing about who is working has been re-decided. Only an authorized takeover replaces the effort, and what it produces is a second attempt at the very same exchange.

Keeping the two identities apart is what makes a late answer classifiable at all. Three situations look identical from outside — a Runtime is being asked to work on something again — and they differ only in which identity survived: ordinary redelivery keeps both, takeover keeps the exchange and replaces the effort, and a new exchange after resolution replaces both.

[Retry versus takeover](#retry-versus-takeover) sets the three side by side. It is worth reading once: an implementation that conflates any two of them cannot say what a reconnecting host's Outcome means — a valid reply to the live question, a ghost of an effort that may no longer commit, or an answer computed against an exchange that has already closed.

A Runtime attempt is not a model call, a conversation turn, or a native run. How efforts at an exchange line up with the Runtime's own runs and sessions is the [Driver's](execution.md#execution-driver) mapping to declare.

A **physical action attempt** — one invocation of a mediated action through a trusted adapter — borrows the word *attempt* for a different concept with a different owner, defined under [admission](actions.md#admission-and-physical-action-attempt). The two are not nested sizes of one idea. A Runtime attempt is an effort to answer the Kernel's question; a physical action attempt is an effort to change something in the world. They are fenced separately and fail for unrelated reasons.

## Writer epoch

A **writer epoch** identifies which Runtime attempt's Outcome may be accepted for the current Activation. It is a monotonically increasing integer, or an equivalent total order, within that one exchange. An authenticated takeover decision advances it. Nothing else does — ordinary redelivery of the same dispatch preserves it, because redelivery re-decides nothing about who is working.

Numbers make the fence easy to follow. The first attempt at the report's unresolved Activation carries epoch 1. Takeover is authorized, and the current epoch becomes 2; both attempts still name the same Activation and still start from the same accepted progress. When the first host submits its never-accepted Outcome under epoch 1, the Kernel refuses it, because the right to commit has moved.

The epoch fences **the whole of an Outcome acceptance**, not progress alone. A stale attempt arriving late is refused every part of the decision it proposed: the acknowledgment of its batch, its progress, its [Emissions](observing.md#emission-result-and-output-obligation), its [Effect](actions.md#effect) intents, its wait and deadline, the [readiness](input-and-waits.md#readiness) they imply, and its next state. Letting any of those through under a superseded epoch would blend two attempts into one accepted record, describing a decision that neither of them made.

A stale attempt and a merely repeating one are different cases, and only the first is refused. If the current attempt resubmits an Outcome that has already been accepted — because it never heard the answer — what comes back is the original receipt, not a second application of the decision. A repeated submission is not a second proposal, and [Outcome acceptance](#outcome-acceptance) owns the order of checks that keeps the two cases apart.

The epoch resembles three things it is not. It is **not authentication**: it says which attempt may commit, having assumed the answer to who is calling, which trusted ingress settles beforehand. It is **not derived from liveness**: a host that is still answering has not thereby kept the right to commit, and an expired scheduler lease has not thereby taken it away. Only an accepted takeover moves the epoch — so in the gap between a lease lapsing and that decision, nothing about the epoch stops the original attempt's Outcome from being accepted.

And it is **not a lock on anything physical** — not on a native session, not on a filesystem, not on another Execution's shared state. A fenced-out attempt may keep running native code and keep touching a native session for hours; what it cannot do is make the Kernel believe any of it. Single-writer acceptance decides whose write becomes accepted state, which is a narrower guarantee than it sounds — and exactly why [shared mutation](hosts-and-resources.md#shared-mutation) remains its own problem with its own owner.

That last limit has a consequence the Kernel cannot discharge by itself. Because a superseded attempt may still hold live native work, authorizing a takeover needs a separate guarantee from the [Driver](execution.md#execution-driver) that native continuation is exclusive or otherwise safe to replace. Where no such guarantee can be established, takeover is refused or held rather than assumed. [Deciding permission before replacing work](state-and-recovery.md#decide-permission-before-replacing-work) owns that decision.

Knowing the current epoch is not the right to use it. Anyone who may inspect the Execution can read the epoch, so an Outcome that merely quotes it proves nothing about who produced it. The Kernel therefore gives each attempt a [submission authority](#submission-authority) that only that attempt holds: the epoch says which attempt may commit, and the authority shows that a submission comes from it.

Two representation questions stay deliberately open. How an epoch is spelled — an integer, a fencing token, something else — is an implementation choice. So is whether the sequence restarts or continues when a genuinely new Activation begins: a deployment may number each exchange from 1 or carry one order across exchanges, and both preserve the only property the architecture requires, which is that a stale epoch for the *current* exchange is rejected. <!-- OPEN(implementation): writer-epoch representation, and whether the sequence restarts or continues across a later Activation. The architecture requires only that a stale epoch for the current exchange is rejected; both questions are settled by each implementation for itself. The epoch numbers used in this section are illustrative and fix no representation, no starting value, and no relationship between one exchange's epochs and the next's — a conformance fixture comparing epoch values across different Activation IDs over-constrains conforming implementations (K0.2 round 13, K02-R13-01). The in-process binding's choice, recorded in BASELINE #outcome-acceptance-api: an integer that restarts at 1 for each new exchange and advances by exactly 1 per accepted takeover; that is the binding's choice, not architecture. An implementation that settles either question: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS ID-4 -->

An **attempt envelope** is the transport or protocol wrapper that carries attempt metadata around the immutable exchange. It is a container: not a second epoch, not an identity of its own, and not a recovery mechanism. A takeover replaces what the envelope carries without touching the exchange's semantic input, which is precisely the property that keeps the Activation ID meaningful across it.

## Dispatch and delivery

**Activation dispatch** is the Kernel preparing one Activation and sending it through a Driver toward a Runtime. It is not Execution creation, and it is not the choice of which Runtime implements the work.

A dispatch's **dispatch intent** is the accepted record that fixes the exchange's input, its reserved batch, and its current attempt *before* anything is sent. Recording first and sending second is the whole design, and the reason is a crash window. A Kernel that sent first and recorded afterwards could die in between, leaving a Runtime at work on an exchange the survivors cannot reconstruct: which Events were handed over, from which pinned progress, as which attempt?

With no record of what was asked, neither safe redelivery of the same question nor a safe new question is possible. With the intent accepted first, a restart instead finds a pinned exchange it can redeliver unchanged. [Before sending](#before-sending) owns the full list of what gets pinned.

What that record settles is which question to resend. It does not settle whether resending is safe, because a lost hand-off acknowledgment can hide native work that started successfully. That question belongs to [crash windows](state-and-recovery.md#crash-windows) and to what the Driver can preserve — the intent is a record of the Kernel's decision, not a license to repeat the world's work.

**Delivery** is an ordinary transport verb, and this page's rule about it is a naming rule: always say what was delivered, and to whom. Two named hops need the distinction. Activation delivery to the Driver may be a function call inside one process. Driver submission to the native Runtime may cross a network to a job API.

The route Kernel → Driver → Runtime is a statement about responsibility rather than about machines, so naming two hops implies no two physical sends — one process can hold all three roles. And neither hop is Outcome acceptance: bytes arriving somewhere is a property of a transport, not a decision of the Kernel.

Between send and answer, the Kernel wants exactly one fact from the Driver — *did the hand-off reach the Runtime* — and it is reported explicitly rather than inferred from whatever the dispatching call happened to return. [The delivery reporting boundary](#delivery-reporting-boundary) owns how that fact is reported, what an unreported or late report means, and how little either kind of report proves about the native work itself.

Three other operations in this architecture are also, in plain English, a dispatch or a delivery, and each has its own owner. [Action dispatch](actions.md#admission-and-physical-action-attempt) sends a mediated action toward an external service. [Destination-mailbox acceptance](children-and-messages.md#message-request-and-correlation) is what makes sending a message successful. [External output delivery](observing.md#external-delivery) gets accepted output to somebody outside the protocol.

Bare "Execution delivery" names none of them and should not be written. The cost of leaving the word unqualified is not pedantry: "it was delivered" is true of a byte arriving at a Driver, of a message reaching a mailbox, and of a report landing in the editor's inbox — and those three facts support wildly different conclusions.

## Activation → Runtime attempt → Outcome acceptance

An [Activation](#activation) fixes the input for one exchange. A [Runtime attempt](#runtime-attempt) performs it. An [Outcome](#outcome) proposes the next accepted state. This page owns dispatch and acceptance; [waits](input-and-waits.md) owns input selection.

**Status:** Required Kernel contract. Introduced by K1.1–K1.2; Effect intents by K2.1. This is target specification, not shipped behavior.

### A first example

Before the protocol details: the application creates Execution E for a weekly report. The Kernel sends Activation A1, writer epoch 1, base progress revision 0. The Runtime drafts the report and returns an Outcome proposing progress 1 and `await` for the editor's correction. The Kernel accepts progress, the wait registration and the next state together, as one decision. When the correction later arrives as an Event, the Kernel dispatches Activation A2 carrying it, still under epoch 1. The sections below cover retries, takeover and the exact validation order; the [worked trace](#worked-trace) extends this same scenario with a lost reply and an epoch takeover.

### Before sending

As one decision, the Kernel atomically reserves the exact Event [batch](input-and-waits.md#batch-reservation-and-acknowledgment) and records: [dispatch intent](#dispatch-and-delivery), the current [writer epoch](#writer-epoch), accepted [progress](state-and-recovery.md#progress) and base revision, the progress [codec](values.md#codec), pinned Runtime/[Definition](execution.md#definition) revisions, and the supplied authorized [execution view](context-and-memory.md#view-and-disclosure). It also fixes the current [Runtime attempt](#runtime-attempt), with its [submission authority](#submission-authority). This makes the Execution `RUNNING`. The accepted intent is reconstructible even if notification is lost. Recording all of this before sending is what makes a crash between "decided to dispatch" and "the Runtime heard about it" recoverable: on restart the Kernel finds a pinned exchange it can redeliver unchanged, rather than having to guess which Events it had meant to hand over.

Sending proceeds through the [Driver](execution.md#execution-driver) without synchronously waiting for native work in the coordinator loop. The Driver may call a local function or submit a remote job. Dispatch acknowledgment, heartbeat, cancellation signals and diagnostic streaming are operational traffic, not extra progress-writing Outcomes.

The Kernel has no scheduler of its own. The host that owns an in-process coordinator decides when to dispatch a `READY` Execution and when to fire the timers the Kernel reports due. A [wait](input-and-waits.md) whose deadline is already due when its Outcome is accepted, and for which no queued Event qualifies, expires inside that acceptance decision with no host fire ([registering a wait](input-and-waits.md#registering-a-wait), step 3). A live wait's deadline and an Execution deadline take effect only when the host fires them, so a host that never pumps timers never expires either of those.

Conceptual data shape (not a frozen wire schema):

```text
Activation: execution_id, activation_id, writer_epoch, base_progress_revision,
            runtime_contract_revision, definition_revision, progress codec,
            accepted_progress, events[], permitted execution view, optional limits
Outcome:    execution_id, activation_id, writer_epoch, base_progress_revision,
            progress, emissions[], effects[], next
next:       continue | await(wait) | complete(result) | fail(error)
presented:  the attempt's submission authority, beside the Outcome, not inside it
```

### Submission authority

The [writer epoch](#writer-epoch) says which attempt may commit. It cannot show that a submitter *is* that attempt. Anyone who may inspect the Execution can read the current Activation ID and epoch, and a caller who copied them into an envelope would pass the fence without being the attempt the fence protects. The current attempt needs something to present that nobody else can produce.

**Submission authority** is the Kernel-issued proof that a submitter is the current Runtime attempt of an unresolved exchange. The Kernel issues it with the attempt, hands it to the Driver together with the Activation, and the Driver presents it back with the attempt's Outcome. Nothing that inspection, the Activation or an envelope reveals can reproduce it, and inspection never exposes it.

It lives exactly as long as its attempt. Ordinary delivery retry keeps the attempt, so it keeps the same authority. Authorized takeover replaces the attempt, so it replaces the authority, and the superseded attempt's authority stops working when the epoch advances. The next exchange begins with a new attempt and a new authority. The [delivery reporting capability](#delivery-reporting-boundary) is a different thing with a shorter life, one physical delivery. Neither stands in for the other: a delivery report cannot propose anything, and submission authority reports nothing about delivery.

Submission authority adds a power; it replaces none. A fresh Outcome still needs an authenticated caller who may see the Execution. Seeing the Execution without the authority is not enough, and neither is the separate power that control commands such as takeover require ([separate powers](authority.md#establish-identity-at-trusted-ingress); [inspection is not control](observing.md#inspection-grows-with-the-supported-mechanism)). An exact replay of an accepted Outcome needs no authority, because it accepts nothing. [Outcome acceptance](#outcome-acceptance) fixes where the check sits.

What the authority physically is belongs to each binding: the in-process binding's representation is recorded in [the implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#outcome-acceptance-api), and it fixes no token, wire format, remote credential or policy language. How a persistent deployment keeps one attempt's authority valid across a Kernel restart, as ordinary redelivery requires, is not decided yet. <!-- OPEN(K3.2): how submission authority survives a Kernel restart in a persistent profile, so that redelivery after recovery keeps the same attempt's authority while a superseded attempt's stays dead. The in-process binding has no restart. When K3.2 settles it: state the rule here and delete this marker. open-choices.md §4 -->

### Delivery reporting boundary

Between "the Kernel handed an Activation to the Driver" and "the Runtime answered with an Outcome" there is one small fact the Kernel still needs: did the hand-off itself succeed? This section defines how the Driver reports that one fact and nothing else. The design question it settles is whether the Driver should report by returning a Promise the Kernel then observes; the answer is no, because a returned Promise blurs "I delivered it" with "the work finished", and lets a Driver's unhandled rejection become the Kernel's problem. The rules below are exact because the in-process binding cannot rely on a network boundary to keep the two sides apart.

**Introduced by:** K1.1-correction-01; the in-process call's third argument by K1.2. Implementation status belongs to the [status ledger](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/007-work-packets.md); this page states the contract. Nothing here establishes persistence, native fidelity or isolation.

The Kernel owns delivery-attempt evidence. The Driver owns its asynchronous work and handles its internal Promise rejections. For the in-process TypeScript binding, delivery uses a Kernel-created reporting capability, carries the attempt's [submission authority](#submission-authority) beside it, and returns only `undefined`:

```ts
interface DeliverySettlement {
  delivered(): void;
  failed(reason: unknown): void;
}
// SubmissionGrant: this binding's representation of submission authority (see BASELINE).
// No Outcome or Promise is returned through this call.
deliver(activation: Activation, settlement: DeliverySettlement, submission: SubmissionGrant): undefined;
```

`undefined` is intentional: TypeScript's `void` return assignability alone does not exclude an async implementation. A conforming Driver returns promptly and explicitly reports delivery, either during the call or later. Returning normally is not a delivery acknowledgment. No report leaves that delivery attempt `pending`; it neither blocks another Execution nor creates a Kernel-visible wait. CPU preemption remains a deployment concern. Remote Drivers translate authenticated operational reports to this local capability; it is not a serialized callback or a new wire protocol.

The Kernel records the delivery attempt before invoking the Driver and supplies a fresh, immutable reporting capability bound to that exact physical delivery. The reporting capability's methods work without a receiver and expose no mutable Kernel record. Each method returns normally with no Promise. The first report wins: `pending` becomes `delivered` or `failed` once. A synchronous invocation throw is an implicit failure report through the same first-report rule. Thus a report followed by a throw retains the report; a throw followed by a late report retains the failure. Repeated or contradictory calls are inert, including calls reentering during diagnostics. Claim the attempt before inspecting a reason. Diagnostic handling must be total and must not execute caller-owned getters, coercions or thenables; retain at most the first 1,024 UTF-16 code units of a primitive string reason, or the fixed text `Driver delivery failed` for any other value. Use captured string operations, and retain no caller-owned error object. This is an operational diagnostic limit, independent of canonical boundary-value limits.

Ordinary redelivery supplies a fresh reporting capability for the new physical delivery while preserving the exact Activation and the Runtime attempt, with its writer epoch and submission authority. A late report can settle only its original retained pending attempt, even after a newer delivery attempt reports; it cannot overwrite that newer attempt. After exchange resolution, cancellation or takeover, a report may only update that original retained operational record, never the current exchange or logical state. If its record has been retired, the capability is inert and cannot recreate it. These latter lifecycle interactions belong to K1.2/K1.3 and retention to K5; this rule does not bring those implementations into K1.1.

Reporting or throwing changes no dispatch receipt, accepted progress/revision, writer epoch, submission authority, reservation, acknowledgment, mailbox disposition or Execution lifecycle. `delivered` reports the Driver's delivery acknowledgment, not native completion or Outcome acceptance. `failed` does not prove that native work never started and does not authorize repeating it. Outcome acceptance and safe native retry retain their separate owners.

The Kernel does not read, classify, assimilate or subscribe to the return value of `deliver`, even if a nonconforming Driver returns an object. It creates no Promise for reporting and does not sanitize Promise constructor/species state to invoke the Driver. There is no Promise-return compatibility path. Drivers must handle rejections of every Promise they create or use, including asynchronous reporting work. Returning an already unhandled Promise violates this authoring contract; ignoring its return does not make that Promise handled. The Kernel guarantees no unhandled rejection from its delivery reporting mechanism for conforming Drivers, not process survival against arbitrary same-process Driver code. Physical containment remains a deployment guarantee.

### Retry versus takeover

Three operations look the same from outside — the Runtime is asked to work on something again — and they differ only in which identities they keep. Read the table as a statement about what a late answer can still be recognized as. **Ordinary delivery retry** changes nothing, so a reply produced by the first send is still a valid reply to the current exchange. **Authorized takeover** keeps the question and replaces who may answer it, so the earlier attempt's answer is now stale and is rejected in full even if its content is correct. **A new exchange** replaces the question itself, so nothing computed against the old one applies.

Conflating the first two removes the fence that stops a disconnected attempt from overwriting the work of the attempt that replaced it. Conflating either with the third lets fresh input be slipped into an exchange whose answer was already computed from different input, so an accepted Outcome would no longer correspond to any fixed question.

| Operation | Activation ID | Writer epoch | [Submission authority](#submission-authority) | Pinned semantic input |
|---|---|---|---|---|
| Ordinary delivery retry | Same | Same | Same | Same |
| Authorized takeover | Same | Advances | Replaced | Same |
| Next exchange after resolution | New | Implementation chooses starting epoch | New | Newly selected |

Every physical delivery, in all three rows, gets a fresh [reporting capability](#delivery-reporting-boundary).

Retrying delivery is not permission to repeat native work. [Recovery](state-and-recovery.md) establishes phase-specific permission before takeover/replay. New mailbox arrivals cannot replace the batch under an existing Activation ID. If fresh policy forbids redisclosing the pinned view, hold/refuse or explicitly abandon the exchange; do not silently sanitize it and call it identical replay.

### Outcome acceptance

The Outcome is a proposal until this procedure accepts it. The order matters: authentication comes before anything is read so an unauthenticated caller learns nothing (copying the caller's own fields at entry reads no Execution state); the duplicate lookup comes before fresh validation so a retried Outcome gets the same answer it got the first time even if policy has since changed; exchange currency is checked before submission authority so a superseded attempt is refused as stale, which is what it is, rather than as unauthorized; submission authority is checked before content validation decides a refusal or discloses its diagnostics; and the commit is a single atomic step so no observer can ever see acknowledged Events without the progress that accounted for them, or progress without the intents it proposed.

The byte binding copies and validates each value root at its own-field observation point, using
[core admission](values.md#canonical-bytes-core). This can compute diagnostics eagerly;
it does not move content refusal or disclosure ahead of submission authority.

Perform these steps in order:

1. Authenticate and scope access to the Execution before inspecting or disclosing content. Every submission needs this; for a fresh proposal it is not enough (step 3).
2. Look for an already accepted matching Outcome. An exact duplicate returns its original [receipt](requests-and-identity.md#acceptance-boundary-and-receipt) without repeating any mutation or publication, and without requiring submission authority. Different content under the accepted identity conflicts. Only a well-formed [Activation identity](#runtime-attempt), under the binding's producer-compatible rule, addresses an accepted Outcome; a missing, malformed or unobservable one matches none, and the proposal continues as fresh. This lookup precedes all fresh validation, including after later policy changes or cancellation.
3. For a new proposal, validate the whole envelope in this order. First the exchange: cancellation fence or terminal state, current Activation, writer epoch and base progress revision. Then the current attempt's [submission authority](#submission-authority). Then the content: bounded values, unique proposal/emission keys, supported next step, wait references and completion obligations. A proposal that no longer answers the current exchange is refused as stale whatever authority it presents; only a current proposal without the current authority is refused as unauthorized. Only Kernel state and well-formed coordinates decide an exchange refusal. The Activation identity, writer epoch and base progress revision are each checked independently: when no exchange is unresolved, or a well-formed coordinate does not match the unresolved exchange, the whole proposal is refused as stale, even when another coordinate is missing or malformed and whatever submission authority or content the proposal carries. A missing, malformed or unobservable coordinate never establishes staleness; it is a content-group refusal after submission authority succeeds. Capturing the envelope may compute content diagnostics, but on a refusal reached before submission authority succeeds they neither decide the refusal nor are returned or retained. Bind any same-Outcome [Effect](actions.md#effect) reference by its local proposal key.
4. Atomically: acknowledge the entire batch; install progress and its accepted revision; record [emissions and output obligations](observing.md#emission-result-and-output-obligation), all Effect intents, next state, and any wait/deadline/[readiness](input-and-waits.md#readiness). The validation and commit are ordered against cancellation; a pre-cancel check cannot authorize a post-cancel commit. For `await`, follow the exact internal order in [wait registration](input-and-waits.md#registering-a-wait).
5. Return the accepted receipt. Dispatchers and output readers act on accepted records.

An envelope/reference error rejects the whole proposal: no acknowledgment, progress, emission, Effect intent, wait, deadline, readiness or next-state mutation. Record the reason; never silently drop or endlessly retry it. An invalid current Runtime response that cannot be classified instead ends or holds the exchange, under an inspectable protocol-failure/recovery decision. Rejection does not roll back native mutations.

[Cancellation](lifecycle.md#cancellation-order) owns exact replay of a cancellation-losing rejection. It must not be confused with replay of an already accepted Outcome.

Accepted intents are independent records: operation-specific validation or policy denial at [admission](actions.md#admission-and-sending) can later settle an individual accepted intent without discarding the others. A dispatcher acts only on intents an accepted Outcome committed, never on a proposal or on a refused Outcome, and records each physical attempt apart from the intent it serves. A profile that supports no Effects refuses an Outcome containing one at whole-envelope validation; no Effect ID, “denied action,” admission or settlement record is created for it.

### Worked trace

The example uses K2 target actions to connect the protocol; it is not a shipped API.

| Step | Accepted fact and consequence |
|---|---|
| 1 | Application retries a lost create response with the same scoped key. Both calls identify Execution E. |
| 2 | Kernel reserves input I for Activation A, progress 0, epoch 1. Driver delivery can repeat without changing those fields. |
| 3 | Runtime proposes draft progress, Effect `publish`, and `await(publish)`. Kernel accepts all intent/progress together at progress 1. |
| 4 | The submitter loses the response. Its exact Outcome retry returns the original receipt; it creates no second intent to publish the report. |
| 5 | Publication is separately admitted. Trusted service evidence is accepted as result Event R with applicable readiness. |
| 6 | Activation B carries R and progress 1. Runtime accounts for R and proposes completion without new Effects. |
| 7 | Kernel accepts the terminal result and output obligation. A UI's later observation does not acknowledge any Event or send a message. |

Change step 3: if epoch 2 takeover was authorized before the old attempt submitted, epoch 1's never-accepted Outcome is rejected **in full**, even if its draft looks correct. Change step 5: if publication may have happened but the receipt is missing, the action is unknown. The Runtime cannot complete merely by acknowledging that uncertainty. The [action mechanism](actions.md) handles reconciliation.

### Atomic decisions across the system

| Decision | Facts committed together | Detailed owner |
|---|---|---|
| Create/input | Identity/content, input, applicable readiness | [Creation](requests-and-identity.md) |
| Dispatch intent | Pinned exchange, batch reservation and current attempt | This page |
| Outcome | Acknowledgment, progress, output, intents and next state | This page and [wait evaluation](input-and-waits.md) |
| Action admission | Current policy/consent decision and attempt intent | [Authority](authority.md) |
| Action settlement | Evidence, action observation, Event and applicable readiness | [Actions](actions.md) |
| Child/message operation | Creation/routing responsibility, correlation, applicable budget | [Communication](children-and-messages.md) |

A transaction, journal or mature durable substrate may implement these decisions; check first [what that substrate re-runs on its own](../../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own). Derived queues are allowed; no second source of accepted truth is required. Cross-shard atomicity and exactly-once external effects are not implied.
