# Input, waits and time

> **Replaced.** Chapters [1](../01-starting-a-report.md), [2](../02-who-writes-the-report.md) and [3](../03-waiting-for-the-editor.md) and the rules pages for [requests](../rules/requests.md), [the exchange](../rules/exchange.md) and [waits](../rules/waits.md) now hold this material. This page stays only until the pages that link to it are rewritten. Where the two disagree, the new pages win.

*Read first:* the [overview article](../../articles/overview.md), [Executions and who does the work](execution.md), then [One exchange: Activation and Outcome](exchange.md).

This page follows one piece of input from the moment it arrives to the moment a Runtime reads it. Input arrives and is accepted as an Event. It waits in the Execution's mailbox. Some of it is chosen to travel in the next Activation. In between, an Execution may pause until something specific arrives, and this page says what it may wait for, how a wait ends, and which clocks bound the waiting. It ends with the one input that needs a section of its own: an answer from a person.

These rules decide whether an input can be lost, marked as handled without the Runtime seeing it, or handed over in place of the input the Runtime actually asked for. They also decide what a deadline that passes does and does not prove.

## A first example

The Runtime writing the weekly report has drafted it and asked a publication service to publish it. It cannot finish until the service answers. So its Outcome, the Runtime's proposed answer to an Activation, ends with `await`: wake me when the publication result arrives, or when the editor sends a correction, and stop waiting after a week. The Kernel accepts the Outcome. The Execution is now waiting, and no Runtime needs to be running.

Two days later the editor sends a correction through a trusted path, an authenticated route the Kernel accepts input from. The Kernel accepts it as an **Event**, an input recorded for this Execution, and puts it in the Execution's **mailbox**, where accepted Events wait. The correction is one of the things the wait named, so the wait ends. The Kernel then prepares the next Activation and fixes its **batch**, the set of Events that Activation carries. The batch carries the correction. The Runtime reads it, revises the draft, and proposes a new wait for the publication result.

Had nothing arrived within the week, the Kernel would have created a timeout Event instead and carried that to the Runtime. The timeout says that the week passed. It does not say that the publication failed.

The rest of this page takes each step in turn: what an Event is, how it waits, which Events travel in a batch, what a wait may name, how it ends, the clocks, and how a person's answer becomes an Event.

## What arrives

Everything that reaches the Runtime through the Kernel arrives the same way. The editor's correction, the result of a mediated action and a reply from another Execution are each accepted as an Event, held in the mailbox, and carried to the Runtime in a batch. (A Runtime can also get results directly, from a native call to a provider or service. Those never pass through the Kernel and are not Events.)

### Event

An **Event** is an immutable accepted observation addressed to an Execution.

Each Event has an [identity](requests-and-identity.md#request-key-and-input-id) and the fields below. <!-- OPEN(unassigned): trusted ingress provenance has no defining section of its own. Whoever writes one: define it there, reduce this clause to a link, and delete this marker. open-choices.md §4 -->

| Field | What it says |
| --- | --- |
| Destination | Which Execution the observation is addressed to. |
| Kind | A short label for what sort of observation this is, such as an editor's correction or a publication result. A Runtime can branch on it, and a [wait](#wait-subscription-and-generation) can select by it. |
| Payload | The content. |
| Trusted ingress provenance | The trusted path the observation arrived through. |
| Correlation | Present when needed. It ties the observation to the request or dependency it concerns. |

The word *accepted* carries the definition. Things arrive at a system all the time. An arrival becomes an Event only once the Kernel has authenticated its path, checked it and recorded it. Something refused on arrival never becomes an Event at all. It is not a rejected Event; it is nothing. So every later rule can treat an Event as fact. Whether to believe it was decided before the Event existed.

Once accepted, an Event takes its place in its Execution's own [accepted order](requests-and-identity.md#acceptance-boundary-and-receipt). That order is local to the one Execution. It says nothing about another Execution's order. It also says nothing about which of two independent deliveries "really" happened first. There is no global clock here, because the Kernel cannot observe such an order and so cannot promise one.

Every Event also has a **source category**: application input, a Kernel timeout, or another trusted result or routed observation. The category comes from the trusted path that accepted or minted the Event. It never comes from the payload or the kind. A payload that describes itself as a settlement, the recorded result of an action that went through the Kernel, does not become one. An Event whose kind is spelled to look like a Kernel timeout is still ordinary application input if it arrived as application input.

The category matters because it decides which Events may end a wait. [Eligibility comes from trusted source category](#eligibility-comes-from-trusted-source-category) explains what deciding by the arrival path protects.

## Where accepted input waits

An accepted Event does not go straight into an Activation. It waits in the mailbox until the Kernel puts it into a batch.

### Mailbox

The **mailbox** is the accepted Events addressed to an Execution, each with an independent processing disposition.

A disposition is an Event's own record of what has happened to it. An Event in the mailbox is in one of three conditions:

- No disposition yet: it is unacknowledged and available for a later batch.
- Acknowledged: an accepted Outcome accounted for it. [Batch, reservation and acknowledgment](#batch-reservation-and-acknowledgment) defines this.
- Given a **terminal disposition**: a record that the Execution [ended](lifecycle.md) before this input was processed.

Each disposition is a fact about one Event, recorded against that Event alone.

That rules out the arrangement most systems reach for first: a single cursor, one position that means "everything before here has been handled". Suppose two things arrive while the report is being prepared: first an editor's correction, then the publication result the Execution is waiting for. The next Activation carries the publication result. A cursor moved past that result would mark the correction as handled too, although no Runtime has ever been shown it. With a disposition per Event, the correction stays unacknowledged, and a later batch can still carry it.

The same property lets an early result survive. Suppose the service publishes the report and answers while the Runtime is still working, before it has declared that it is waiting for that answer. The result is accepted and sits in the mailbox. When the Runtime later says it is waiting for exactly that, the answer is already there. Nothing is lost because something newer arrived after it, and nothing had to be replayed to notice it.

The mailbox is not a transport queue and not a delivery mechanism. It is the accepted record of what has been addressed to this Execution. So it survives restarts in a deployment whose storage survives them. And reading it acknowledges nothing and changes nothing. Which Events leave it, and when, is decided by [selecting the batch](#selecting-the-batch).

## Which input travels in the next Activation

The mailbox holds what has arrived. This section says which of it the next Activation carries, and what it takes for an Event to count as handled.

### Batch, reservation and acknowledgment

Three terms cover an Event's passage from the mailbox into an Activation and out again. Each names a different moment with different consequences.

A **batch** is the finite, enumerable set of accepted Event references pinned in one Activation. It is a set the Kernel can list, not "everything since position N", so a later Outcome can be checked against it exactly.

**Reservation** is the Kernel decision that fixes that batch as part of [dispatch intent](exchange.md#dispatch-and-delivery), the accepted record that fixes the exchange before anything is sent. Which Events get fixed is decided by [the batch selection rules](#selecting-the-batch), not by arrival order alone.

Two numbers meet at reservation, and they are easy to confuse:

- The *bound* is the largest number of Events any one batch may carry. The implementation chooses it, and it must be at least one.
- The *size* of a particular batch is however many Events selection actually produced. It is never above the bound, and it is sometimes zero.

A bound of zero is forbidden. A batch that could never carry an Event could never tell a woken Execution which Event woke it.

An empty batch is ordinary in one case. When the Runtime proposes `continue` and nothing is queued, the next Activation carries no Events, because the Runtime asked to keep going rather than to read something. A batch that follows a wait is never empty. It always carries the Event or the timeout that ended the wait. Exception: an accepted terminal decision, such as an accepted cancellation, can suppress that dispatch entirely.

Reservation acknowledges nothing, and that is what makes a crash between sending and answering survivable. Reserving records the Kernel's intent to send these exact Events. If the send fails, the host dies or the Runtime never answers, those Events are still unacknowledged. The same exchange can then be delivered again unchanged. If reservation counted as acknowledgment, the Events would look accounted for by a Runtime that never saw them.

**Acknowledgment** records that the Runtime accounted for an Event. An accepted Outcome acknowledges the whole reserved batch, not only the Events the Runtime happened to use. Only an accepted Outcome acknowledges anything.

Acknowledging the whole batch follows from keeping two questions apart. Both hide inside "did the Runtime handle this Event?"

- *Accounting:* has the Runtime taken this Event into its accepted state? The Kernel answers this, and only by accepting the Outcome.
- *Compliance:* did the Runtime do what the Event asked? The Kernel does not answer this at all. Answering would mean reading progress it does not interpret, or parsing a model's prose, and being wrong would be worse than not answering.

So a Runtime that does not want to act on an Event yet has two honest options. Both are recorded in its own progress. It can carry the Event forward, for example as `{phase: "draft", pendingCorrection: eventId}`. Or it can record a decision to refuse what the Event asked for. Neither changes the Event's acknowledgment, and the Kernel does not infer either one from output text. The Event is accounted for either way.

That leaves exactly two dispositions an Event can end up with: acknowledgment and terminal disposition. There is no separate per-Event "rejected" disposition. A terminal disposition must not pass for acknowledgment, because the two describe opposite situations. One says the Runtime accounted for this Event. The other says nobody ever will.

### Readiness

**Readiness** is accepted state from which a scheduler can reconstruct the need for dispatch.

Put plainly, readiness is the Kernel's record that an Execution is due for another Activation, with enough information to say why. It is written when something makes the Execution dispatchable. It is read later, when the Kernel actually prepares that Activation.

The gap between those two moments is the reason the term exists. An Event may end a wait at one instant. The Activation that carries it may be prepared a moment later, after a restart, or on a different [Kernel Worker](hosts-and-resources.md#kernel-worker), a process playing the Kernel's role. Something has to carry "this Execution is due, and here is why" across that gap. Readiness does, and it is accepted state rather than only a notice to the scheduler. It survives a crash inside the gap under a [persistent operating profile](hosts-and-resources.md#operating-profile-and-durability) whose storage survives that failure.

An Execution can become ready in more than one way. An Execution whose Runtime's `continue` was just accepted has *ordinary readiness*, and its next batch is drawn from whatever is queued. An Execution whose wait just ended needs more care, which [the batch after a wait](#the-batch-after-a-wait) covers.

Readiness is consumed by the one dispatch it describes. It does not accumulate, and it does not span two exchanges. It does not re-arm when an Activation is redelivered or taken over, because both of those reuse the batch that was already pinned.

### Selecting the batch

There is no dispatch and no batch selection while an Execution is `WAITING`, the lifecycle state of an Execution with a live wait. Once it is `READY`, due for another Activation, selection depends on how it became ready.

With ordinary readiness, the Kernel selects unacknowledged Events in the Execution's acceptance order, up to the batch bound. A `continue` with no Events in the mailbox may produce an empty batch.

When a wait has just ended, a narrower rule applies. [The batch after a wait](#the-batch-after-a-wait) gives it, once the terms it needs are in place.

## What an Execution may wait for

A Runtime that cannot continue until something arrives says so in its Outcome, by proposing `await` with a wait. This section says what a wait contains, what may go in it, and which Events can end it. This page is the only owner of wait eligibility, wait retirement, batch selection and when the wait deadline is read, including how a timeout and a later result both survive.

### Wait, subscription and generation

A **wait** is a Runtime-declared need for a Kernel-visible observation, registered by an accepted Outcome. It contains two finite lists of rules, an optional deadline, and a **generation** that identifies this one registration.

The two lists are dependency alternatives, which match trusted Events other than timeouts, such as a service's result, and declared input subscriptions, which match named classes of application input. Each rule in either list is a **selector**: a rule for testing arriving Events against the wait. Sketched, not as a wire schema:

```text
wait
  dependency alternatives      [ { correlation: "publish-P" } ]      any one may match
  declared input subscriptions [ "editor-correction" ]               a class of application input
  deadline                     optional
  generation                   this registration
```

In the report example, "the publication result for intent P" is a dependency alternative, and "any editor correction" is a declared input subscription. One wait can hold both. This is not a general publish-and-subscribe service. [Declare what can wake the Execution](#declare-what-can-wake-the-execution) gives the exact grammar.

*Kernel-visible* is the word that gives a wait its meaning. A wait does not mean "the Runtime is blocked". It means "the Runtime has told the Kernel it needs something the Kernel can observe and deliver". A Runtime waiting on its own model API call is not waiting in this sense. That call is not mediated, which means it does not go through the Kernel's admission and settlement. The Kernel was never asked to coordinate it and has no record of it.

So [`WAITING`](lifecycle.md) is the Kernel's bookkeeping about dispatch, not a report about a process. It means the Kernel will not send another Activation until the declared observation arrives or the wait's deadline expires. A wait whose answer is already in the mailbox never reaches `WAITING`: the Execution is ready again at once. [Registering a wait](#registering-a-wait), in Exact rules, gives the order in which the Kernel decides.

Waiting holds no Kernel resources open. No store lock survives an external call or a human wait, and a stored wait needs no worker standing over it. (Native resources are another matter: a Runtime's own connection, process or provider slot may stay occupied during a wait, and that is the Runtime's and the deployment's concern.) A long human wait may last indefinitely. Even so, what is stored for it and any work that runs without a person stay bounded. Work being asynchronous does not by itself share capacity fairly between callers or limit load. Those are [operating claims](hosts-and-resources.md#operating-profile-and-durability): promises a deployment's published operating profile makes.

A generation belongs to the registration, not to the work being awaited. If the Runtime later registers a similar wait, that is a new generation, even though the publication it waits on is the same external thing. Generations let the Kernel recognize artifacts made for one registration, above all a timer, after that registration has been retired and replaced. Without them, a timer set for an earlier, long-finished wait could expire and appear to answer the current one. [Ending a wait](#ending-a-wait) owns retirement and the fencing that depends on generations.

### Eligibility comes from trusted source category

An Event is eligible to end a wait according to its [source category](#event) first. Only then do the selectors of that category apply:

| Source category | Eligible exactly when |
| --- | --- |
| Ordinary application input | At least one declared input subscription matches |
| Kernel [timeout Event](#timeout-event) | Never through matching; expiry supplies it as a mandatory member of the next batch |
| Every other trusted Kernel Event (settlement, child result, peer message, and so on) | At least one dependency alternative matches |

Three consequences follow:

- A kind string cannot change the category.
- A dependency alternative cannot bypass the subscription requirement for application input.
- A subscription cannot match a peer message or a settlement.

The two lists guard against different mistakes. Application input is untrusted and freely shaped. If it could satisfy a dependency alternative, any caller who learned a correlation ID could send input that imitates a service's settlement and wake a wait meant for the real one. Kernel-minted and routed Events are already trusted, so their selectors can safely use identity, kind and correlation. Deciding by the arrival path rather than by the payload keeps the two apart even when the payloads are identical.

Some examples, where a child is an Execution created and owned by another Execution, and a peer is another existing Execution:

- Waiting for child C and for an application correction uses a child-result dependency plus a correction subscription.
- Waiting for a peer's question uses a peer-message dependency.
- "Continue when the editor replies" can be a subscription-only wait, with no dependencies.
- Choosing `kind: external.input` as a dependency alone does not wake on ordinary application input.

## How a wait ends

A wait ends in one of three ways: an eligible Event arrives, its deadline expires, or the Execution is cancelled. This section says what each leaves behind, and which Events the next Activation then carries.

### Ending a wait

A generation is live exactly while the Execution is `WAITING`. Any eligible wake retires the **entire** registration, not only the selector that matched. A wait naming both the publication result and an editor correction is over once either one arrives, and the other selector retires unsatisfied. No partial "dependency satisfied" flag survives. If work is still needed, the Runtime registers it again in its next Outcome, under a new generation.

If the publication result arrives while the Runtime is still handling the correction, it waits in the mailbox like any accepted Event. When the next Outcome registers a new wait that names it, [registration](#registering-a-wait) finds it there, and the Execution is ready again at once.

Retiring everything at once is deliberate, because only the Runtime knows what a partly satisfied wait means. Waking on the editor's correction may make the pending publication irrelevant, or it may not. The Runtime says which by what it registers next.

[What each way of ending a wait commits](#what-each-way-of-ending-a-wait-commits) lists the four triggers that end a wait and make the Execution ready, and the facts each one commits together.

[Cancellation](lifecycle.md#cancellation-order), including cancellation when the Execution's own deadline expires, also ends a live wait. It creates no wait-ended readiness and permits no further Activation.

Generation fencing applies to artifacts a wait created, such as timers. It does **not apply to ordinary authenticated results**. A late result stays an accepted fact in the mailbox. It can match a later wait that is explicitly correlated to it. It is not discarded because an earlier wait ended.

### Timeout Event

A **timeout Event** is a Kernel-minted observation that one wait generation expired. It has a stable Event identity, a destination, a distinct timeout class, exact correlation to its generation, and trusted timer provenance.

It is an Event by design. Every member of a batch is an accepted Event; there is one kind of member, not two. So the object that tells a Runtime "your deadline passed" has to be an Event too. Otherwise batches would need a second kind of member, with its own acknowledgment rules, its own disposition and its own place in the accepted order. As an ordinary Event, the timeout is acknowledged, disposed of and ordered like every other member.

The timeout is a mandatory member of the next batch, not something a dependency alternative or subscription selects. Nothing matches it, and nothing needs to. The Kernel knows which wait expired because it minted the timeout for that generation. That correlation to the generation is also what makes a timer for a replaced registration recognizable as stale.

A timeout Event says that a deadline passed, and nothing else. In particular, it says nothing about whether the external work succeeded. If the report's publication had a deadline that expired, the publication may have succeeded a moment later, may have failed, or may be in an unknown state that only [settlement or reconciliation](actions.md#settlement-and-reconciliation) can resolve. The wait ended; the world did not report in. Treating expiry as evidence of failure is how a system records a confident answer it never obtained. [Three clocks](#three-clocks) makes the same point about the other two deadlines an Execution lives under.

### The batch after a wait

**Wait-ended readiness** is the one-dispatch selection information the Kernel keeps when an eligible Event or wait expiry ends a wait and makes the Execution ready. It holds the retired selectors and, for expiry, the mandatory timeout Event.

Keeping the retired selectors stops an Execution being woken for one thing and then handed another. Return to the report. The Execution is waiting for the publication result. An unrelated editor correction has been in the mailbox since before that wait was registered. The publication result arrives, ends the wait, and the Execution becomes ready.

When the Kernel prepares the next Activation, the wait itself is gone, because ending a wait retires it. The obvious rule, oldest Events first, would hand the Runtime the old correction and leave the publication result queued. Wait-ended readiness prevents that. It carries the retired selectors forward, so the next batch is assembled under the rule the wait actually stated, and the publication result is what the Runtime receives.

So the batch after a wait follows three ideas. It always carries what ended the wait: the earliest eligible Event, or the timeout Event. Apart from a timeout Event, which travels whenever the wait expired, it carries only Events the retired wait would have accepted, even when there is room for more. And it lists its members in acceptance order, whichever one had to be there. [Batch selection after a wait](#batch-selection-after-a-wait) gives the exact procedure, and [small distinguishing examples](#small-distinguishing-examples) shows why each part of it is needed.

## Time

Three different questions in this architecture have a time limit, and each is answered by its own clock.

### Three clocks

| Clock | The question it bounds | What expiry does |
| --- | --- | --- |
| Wait deadline | How long one wait registration stays open | Ends that wait and produces a [timeout Event](#timeout-event) |
| Execution deadline | How long the logical Execution may live | Sends the Execution into ordered [cancellation](lifecycle.md#cancellation-order) |
| Scheduler lease | How long one worker's exclusive claim on advancing the Execution lasts | Lets [recovery](state-and-recovery.md) inspect the claim and, if warranted, reassign it |

These are the three clocks the Kernel's own rules turn on. They are not an inventory of every timer in a deployment. A Driver's heartbeat, a provider's call timeout, a request's expiry and a cleanup schedule can all run alongside them. None of those is one of these three, and none inherits what these three mean.

The report shows why they stay apart. Its wait for the editor is measured in days. Its Execution deadline is measured in months. Each lease that a process holds while advancing it is measured in seconds. Nothing renews that lease across the dormant week: while the report waits for the editor, no process needs a claim on it. The lease is short because a claim to be working on something now should lapse quickly when the claimant goes quiet.

Fold the three into one "timeout" field and something breaks at once. Either the editor's week-long wait expires every thirty seconds, or a dead worker's claim stands unchallenged for a week while nothing advances the report. No single duration is right for both, because they bound unrelated things.

Each expiry also proves less than it seems to. These three non-inferences are the ones that cause real defects.

**A wait deadline expiring proves that one [wait](#wait-subscription-and-generation) generation ran out of time, and nothing else.** It does not prove that the editor refused, that the publication service failed, or that the external work is dead; [Timeout Event](#timeout-event) explains why. The Runtime decides what the timeout means, because the Kernel has no way to know. The wait deadline is checked only at registration and while its generation is live in `WAITING`.

**An Execution deadline is set when the Execution is created**, as part of its [creation](requests-and-identity.md) content. It cannot change afterward. **An Execution deadline expiring is a cancellation, not a wake.** Expiry runs through the same control path as an application's cancellation request. So it is ordered against [Outcome acceptance](exchange.md#outcome-acceptance) the same way: whichever decision the Kernel accepted first wins outright. Unlike a wait deadline, it mints no timeout Event and leads to no further Activation. An Execution that was `WAITING` ends up [cancelled](lifecycle.md#cancellation-order), not runnable.

**A scheduler lease expiring proves that time passed.** A lease lapses when its term runs out. That is equally consistent with a dead worker and with a slow one still writing; to a clock the two look identical. So expiry makes recovery inspection and reassignment *eligible*, and decides nothing by itself.

- It does not move the [writer epoch](exchange.md#writer-epoch), the number that says which attempt's Outcome may be accepted. Only an accepted takeover does that.
- It does not license replacing native work. [Deciding permission before replacing work](state-and-recovery.md#decide-permission-before-replacing-work) needs a guarantee from the Driver, and a lapsed timer cannot supply one.

Treating either as proof is a guess about a process that may still be running. [Shared mutation](hosts-and-resources.md#shared-mutation) owns what a wrong guess costs.

How the clocks are represented is left to the implementation: units, precision, where the current time comes from, and whether a lease is renewed by heartbeat or runs a fixed term. The architecture fixes only three things. The three clocks are distinct. They mean different things. And no implementation may serve two of them from one field.

<!-- OPEN(implementation): clock units, precision, the instant source, and the lease expiry model (heartbeat renewal or a fixed TTL; WS §4 "Left open"). The architecture fixes only the three clocks' separate identities and expiry consequences; all four representations are settled by each implementation for itself. The durations used in this section (a week, a quarter, thirty seconds) are illustrative and fix no unit, precision, lease term or renewal interval. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place — the architecture still fixes nothing. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4 -->

## Human input requests

A person is not a service. The answer may come in seconds or next week, and the process holding the question will probably restart in between. The same question must not turn into two forms that could each resume the work. So a question to a person is a durable request with one owner, not a callback.

A **human input request** is an [Effect](actions.md#effect) that fixes these things:

- the response schema and its revision, which cannot change;
- who is eligible to respond;
- an expiry, if one is used;
- the requesting Execution;
- one resume owner, so that no second form can resume the same work.

### Opening the request

The Kernel accepts the request's intent and the wait for its answer together, in the same Outcome. Then:

- If admission authorizes the request, exactly one request opens. It is stored durably, so it can be found again for as long as the deployment's storage and retention keep it.
- If admission is denied or refused, the Kernel creates an observation correlated to the request. Otherwise the wait would hang on a request that never opened, until its deadline, or forever if it has none.

Permission to create or disclose the request is separate from eligibility to respond to it. How the request is shown to people belongs to the application's interface and authentication.

### Answering the request

An authenticated response that is valid under the schema does four things, either in one atomic step or through an idempotent routing obligation, a recorded duty to deliver that is safe to repeat:

1. It binds a stable response identity and content.
2. It closes the request.
3. It settles the request's dependency.
4. It records the resulting Event and [readiness](#readiness).

A restart reconstructs the same request. Showing it again does not create a new one. The form a person sees is a view of the durable request. Rendering it twice costs nothing, and answering it twice is refused because the request has already closed. An exact retry of a response returns the original receipt or disposition, within [retention](state-and-recovery.md#retention-pin-and-tombstone).

[Responses the Kernel refuses](#responses-the-kernel-refuses) and [when the request or the wait ends first](#when-the-request-or-the-wait-ends-first) give the edge cases.

### What a human input request is not

Human feedback is not [exact consent](authority.md#exact-action-consent), the approval a person binds to one exact action.

An agent framework may have its own form for asking a person. That form keeps one owner, the one that resumes it. Where the form has a durable way to be matched or queried, a [Driver](execution.md#driver) can map its dependency onto a Kernel wait. Where it does not, the Driver can keep polling natively while the Execution stays `RUNNING`. Either way, it does not create a second form that could resume the same work independently.

A conversational Execution can produce output and wait many times. An application may instead create one Execution per turn, and group the turns into a session outside the Kernel. Neither choice silently renews authority or spending limits.

## What this page does not cover

- How an input request is identified and retried, and what a receipt proves: [Requests, identity and receipts](requests-and-identity.md).
- Dispatch intent, Outcome acceptance and the writer epoch: [One exchange](exchange.md).
- The states `READY`, `RUNNING`, `WAITING` and the terminal states, and the cancellation path: [lifecycle](lifecycle.md).
- Effects, admission and settlement: [Actions on the outside world](actions.md).
- Routing results between Executions: [Children and messages](children-and-messages.md) and [routing obligations](observing.md#observation-cursor-and-routing).
- Recovery after a crash and the lease's role in it: [Saved state and recovery](state-and-recovery.md).

## What to remember

- An Event is an observation whose arrival path the Kernel has already authenticated, and which it has checked and recorded. Its source category comes from the path it arrived by, never from its content.
- The mailbox keeps a disposition per Event, so nothing is marked handled because something newer was. An accepted Outcome acknowledges its whole batch; the Kernel judges accounting, never compliance.
- A wait names Kernel-visible observations: dependency alternatives for trusted results, subscriptions for application input. Any eligible Event retires the whole registration, and the next batch is chosen by the retired wait's rule.
- A timeout Event says only that a deadline passed. Wait deadline, Execution deadline and scheduler lease are three clocks that mean three different things.
- A human input request is one durable request with one owner. Showing it again creates nothing, and it is answered at most once.

## Exact rules

This part gives the precise rules behind the ideas above: the grammar of a wait, the order of checks at registration, what each way of ending a wait commits, batch selection after a wait, and the edge cases of human input requests. A first reader can skip it.

### Declare what can wake the Execution

A [wait](#wait-subscription-and-generation) holds two finite lists, dependency alternatives and declared input subscriptions. These rules govern them:

- Either list may be empty.
- Both empty is malformed, even with a deadline.
- There is no third list. No entry waits on work local to the Runtime, and there is no `interleave` field, a name from the earlier implementation's vocabulary ([common search terms](../reference.md#common-search-terms)).

A dependency alternative selects Events that are neither application input nor timeouts. Each alternative supplies a nonempty subset of these fields:

| Field | Allowed test |
| --- | --- |
| Event identity | Equal to one exact identity |
| Kind | Equal to one kind, or a member of a nonempty finite set of kinds |
| Correlation | Equal to one exact correlation |

Every field an alternative supplies must match. Any one matching alternative can qualify an Event.

An Outcome that proposes [Effects](actions.md#effect), actions that go through the Kernel's checks and records, may instead name one of them in an alternative by its local proposal key. [Outcome acceptance](exchange.md#outcome-acceptance) binds that reference to the Effect ID. Which Events a bound reference matches is not fixed yet; it will be fixed together with how Effect results arrive. Until then, a wait made up only of such references, with no other alternative and no input subscription, ends only by its deadline or by cancellation. In a wait that also has other alternatives or input subscriptions, those keep their eligibility and can end it as usual.

These are invalid: an empty alternative, and an empty supplied set of kinds. These are unsupported: selectors on the payload, labels as extra fields, ranges, prefixes, regular expressions, arbitrary predicates, negation, and requiring all of several alternatives.

A declared input subscription names a class of ordinary application input that may wake this wait. It matches a declared application-input class by identity equality. How a class is spelled is up to the implementation.

The two lists are separate kinds of rule, not one generic facility, because they treat trust differently. [Eligibility comes from trusted source category](#eligibility-comes-from-trusted-source-category) explains the difference.

Well-formedness is structural. It is **not a test that the wait can ever be satisfied**. A valid alternative naming an application-input or timeout kind is inert: it can never match. It still counts toward a nonempty declaration. So a well-formed wait with only inert alternatives and no deadline can remain waiting indefinitely. The Kernel does not infer what the Runtime meant, and it does not guarantee general deadlock prevention.

Any later extension for subscribing to peers needs explicit versioning, and must refuse semantics that are not supported.

### Registering a wait

When an Outcome proposes `await`, the Kernel first validates the whole Outcome. Then, **inside its single acceptance transaction**, it evaluates these steps in order:

1. Acknowledge this [Outcome](exchange.md#outcome)'s entire reserved [batch](#batch-reservation-and-acknowledgment). Those Events no longer qualify.
2. Create the registration and its generation. Check every accepted, still-unacknowledged [mailbox](#mailbox) Event against its eligibility rule. If any qualifies, retire the registration at once and record Event-triggered [wait-ended readiness](#the-batch-after-a-wait). The next state is `READY`.
3. Otherwise, if there is a deadline, compare it with **one accepted-time observation** for this transaction. The deadline is due when `now >= deadline`. If it is due, retire the registration, create its one timeout Event, and record deadline-triggered readiness. The next state is `READY`. An already-expired `WAITING` state is never stored.
4. Otherwise store `WAITING`, the live generation and its deadline.

These are ordered evaluations, not four separately observable commits. Three consequences:

- An eligible Event already accepted wins over an already-due deadline, so that path creates no timeout.
- The current batch cannot wake the wait it just registered, because step 1 acknowledges it first.
- The check in step 2 applies to subscription-only waits too.

### What each way of ending a wait commits

Four triggers end a wait and make the Execution ready. Each commits its facts together:

| Trigger | Facts committed together | Next batch must contain |
| --- | --- | --- |
| Registration finds an eligible mailbox Event | The Outcome's accepted set, plus create and retire the wait, plus Event-triggered readiness | The earliest eligible Event |
| An eligible Event is accepted while `WAITING` | Accepting the Event into the mailbox, plus retiring the wait, plus Event-triggered readiness | The earliest eligible Event |
| Registration finds no eligible Event, and the deadline is due | The Outcome's accepted set, plus create and retire the wait, plus a timeout Event, plus deadline readiness | That timeout Event |
| The current live generation expires | A Kernel timeout Event, plus retiring the wait, plus deadline readiness | That timeout Event |

In the second row, the wake belongs to the Event's acceptance at its destination. A [child's](children-and-messages.md#child-and-ownership) [routing obligation](observing.md#observation-cursor-and-routing), the child's recorded duty to deliver its result later, cannot wake the parent on its own. Readiness starts only when the Event actually exists at the destination. Durable routing may bridge the two transactions.

Expiry creates at most one timeout Event per generation:

- A timer that fires more than once creates no second Event, readiness or logical timeout.
- A timer for a retired or replaced generation does nothing.
- Accepting a timeout is internal to the Kernel. It is not a seventh [receipt](requests-and-identity.md#acceptance-boundary-and-receipt) boundary for callers.

Events that arrive while the Execution is `READY` or `RUNNING` create no further wait-ended readiness, and they do not change a batch already reserved. New ordinary input to a terminal Execution is refused. Late evidence that is still permitted follows its [terminal disposition](lifecycle.md). Only retiring a live or newly created registration can create wait-ended readiness.

### Batch selection after a wait

For this one reservation, the candidates are the Events unacknowledged **at reservation** that pass the retired wait's eligibility rule. For deadline-triggered readiness, the timeout Event is also included, whether or not it matches. Then the Kernel:

1. Keeps the mandatory member first: the earliest-accepted eligible Event for an Event wake, or the exact timeout Event for expiry.
2. Fills the remaining capacity with the earliest-accepted remaining eligible candidates.
3. Presents the selected batch in acceptance order, whichever member was mandatory.

Ineligible backlog is never a candidate, even when there is spare capacity. Which members are selected and the order they are presented in are separate rules.

Wait-ended readiness [survives a crash](state-and-recovery.md) and is consumed at **durable reservation**. Like all [readiness](#readiness), it never re-arms for a redelivery or takeover, which use the batch already pinned, and it never spans two exchanges.

A retired selector is finished, not paused. After a wake or an expiry it survives only inside wait-ended readiness, where its one remaining job is to filter the next batch, and it is consumed along with that readiness. After the next Outcome, `continue` produces ordinary readiness, and another `await` needs a new registration under a new [generation](#wait-subscription-and-generation), even for a need that is word for word the same. So nothing can be sent to a retired selector or re-armed. Nothing about it can be inspected to answer "is this dependency still outstanding?" That answer lives in whatever the Runtime registered most recently.

An implementation may store the candidate set instead of evaluating the selectors at reservation. It may do so only if the result stays equivalent to evaluating the selectors through reservation, including eligible Events that arrive after the wake. A snapshot taken at the wake and left to go stale is not enough.

### Small distinguishing examples

Several plausible selection rules give the wrong answer, and one example cannot tell them apart. Let U be older input that is not eligible, and E1 and E2 be eligible Events, accepted in that order.

| Situation at reservation | Correct batch | What remains queued |
| --- | --- | --- |
| Event wake, bound 1, U, E1 and E2 present | E1 | U and E2 |
| Event wake, bound 3, U and E1 present | E1 only | U, despite spare capacity |
| E2 arrives after the wake, before reservation; bound 2 | E1, E2 | U |
| Expiry T accepted, eligible result R follows, bound 1 | T | R and U |
| Same expiry, bound 2 | T, R in acceptance order | U |

Each row isolates one thing:

1. Row 1 fixes the mandatory member. With room for one, the earliest eligible Event is the one that must travel.
2. Row 2 removes the capacity excuse. Spare room does not make ineligible backlog a candidate, so U stays queued although nothing competes for the space.
3. Row 3 moves eligibility later in time. A candidate set frozen at the wake would miss E2, so the selectors must still be evaluated at reservation.
4. Row 4 puts a timeout and an eligible result in the same window. The timeout travels although it matches nothing, because it is mandatory.
5. Row 5 repeats row 4 with room for both. It separates which member had to be present from the order the batch is presented in.

A single bound-1 example would pass an implementation that ignored eligibility, froze its candidates at the wake, or left the timeout out of the batch. These five rows catch each of those.

One difference these rows cannot show. An implementation could instead sort the candidates, meaning the eligible Events plus the timeout Event when the wait expired, in acceptance order and keep the first ones that fit. On every history that can actually occur, that picks the same batch as "keep the mandatory member first". The reason is timing. Registration checks queued Events before it creates a timeout, and an eligible arrival ends a live wait before any timer can. So every eligible Event beside a real timeout was accepted after it. The mandatory-first rule still holds.

Two races remain. If R ends the live wait *before* its timer is accepted, the timer is stale and no T exists. If T was accepted first, a later R does not retract it. Both facts survive, and neither establishes that the external work failed. If [cancellation](lifecycle.md#cancellation-order) wins before reservation, every unacknowledged Event receives a terminal disposition and no Activation is dispatched.

### Responses the Kernel refuses

The Kernel refuses:

- a response that fails the schema;
- a response from someone not eligible to respond;
- a reused response identity with changed content;
- a new response after the request closed or expired.

Ordinary application input cannot settle the request.

### When the request or the wait ends first

- When the request expires, it closes and produces an observation.
- A wait timing out does not, by itself, close the request.
- A later accepted response may wake a current wait that is deliberately correlated to the still-open request. It cannot revive an unrelated generation.
- Cancellation or terminal disposition closes or abandons pending requests under policy. A late response does not reopen the Execution.
- Showing a form is neither a response nor an acknowledgment that the Runtime processed anything.
