# Input, waits and time

## What arrives

Whatever the Runtime needs from outside — an editor's answer, a service's result — reaches it the same way: accepted as an Event, held in the mailbox, and carried to the Runtime in a batch.

### Event

An Outcome often ends by asking for something the Runtime cannot produce by itself: an editor's answer, a service's result, a reply from another Execution. What eventually arrives is an Event.

An **Event** is an immutable accepted observation addressed to an Execution. It has [identity](requests-and-identity.md#request-key-and-input-id), a destination, a kind, a payload and trusted ingress provenance; <!-- OPEN(unassigned): trusted ingress provenance has no defining section of its own. Whoever writes one: define it there, reduce this clause to a link, and delete this marker. open-choices.md §4 --> correlation is included when needed.

Each of those fields answers a different question. The **destination** says which Execution the observation is addressed to. The **kind** is a short label naming what sort of observation this is — an editor's correction, a publication result — which a Runtime can branch on and a [wait](#wait-subscription-and-generation) can select by. The **payload** carries the content. **Trusted ingress provenance** records the path the observation arrived through, and is the subject of the rest of this entry. **Correlation**, where it is present, ties the observation to the request or dependency it concerns.

The word *accepted* does most of the work in that definition. Things arrive at a system constantly; an Event is what one of those arrivals becomes once the Kernel has authenticated its path, checked it and recorded it. Something refused at ingress never becomes an Event at all — it is not a rejected Event, it is nothing. This is why an Event can be treated as fact everywhere downstream: by the time any other rule mentions one, the question of whether to believe it has already been answered.

Once accepted, an Event takes its place in that Execution's own [accepted order](requests-and-identity.md#acceptance-boundary-and-receipt). That order is local and says nothing about another Execution's order, and nothing about which of two independent deliveries "really" happened first. There is no global clock here, and asking for one would mean promising an ordering the Kernel cannot observe.

Every Event also has a **source category**, which comes from the trusted path that accepted or minted it: application input, a Kernel timeout, or another trusted result or routed observation. The category is decided by the ingress path and never by the payload or the kind. A payload that describes itself as a settlement does not become one, and an Event whose kind is spelled to look like a Kernel timeout is still ordinary application input when application input is how it arrived.

That rule reads like bureaucratic caution until you see what it protects. [Wait eligibility](#eligibility-comes-from-trusted-source-category) — which arriving Events are allowed to wake a paused Execution — is decided by source category. Application input is untrusted and freely shaped: anyone who learned a correlation identifier could compose input that looks exactly like a service's settlement. If eligibility were decided by what a payload claimed about itself, that imitation would work. Deciding by the path it came in on keeps the two apart even when the payloads are identical.

### Mailbox

Accepted Events do not go straight into an Activation. They wait in the mailbox until the Kernel pins some of them into a batch.

The **mailbox** is the accepted Events addressed to an Execution, each with an independent processing disposition.

Each Event in the mailbox carries its own record of what has happened to it. An Event can be waiting with no disposition recorded yet, still unacknowledged and available for a later batch; acknowledged, because an accepted Outcome accounted for it; or given a [terminal disposition](#batch-reservation-and-acknowledgment), because the Execution ended before anything processed it. Each of those is a fact about one Event, recorded against that Event alone.

That independence rules out the arrangement most systems reach for first: a single cursor, one position meaning "everything before here has been handled." Suppose two things arrive while the report is being prepared — first an editor's correction, then the publication result the Execution is waiting for. The next Activation carries the publication result. A cursor advancing to that result would drag the correction along with it, marking as handled an Event no Runtime has ever been shown. With a per-Event disposition the correction simply stays unacknowledged, and a later batch can still carry it.

The same property is what lets an early result survive. Suppose the service publishes the report and answers while the Execution is still busy computing, before it has even declared that it is waiting for that answer. The result is accepted and sits in the mailbox; when the Runtime later says it is waiting for exactly that, the answer is already there. Nothing is lost because something newer arrived after it, and nothing had to be replayed to notice it.

The mailbox is not a transport queue and not a delivery mechanism. It is the accepted record of what has been addressed to this Execution, which is why it survives restarts in a deployment whose storage does, and why reading it acknowledges nothing and changes nothing. Which Events leave it and when is decided by [batch selection](#selecting-the-batch).

### Batch, reservation and acknowledgment

Three terms cover one Event's passage from the mailbox into an Activation and out again, and they are separated because each names a different moment with different consequences.

A **batch** is the finite, enumerable set of accepted Event references pinned in one Activation. Finite and enumerable, rather than "everything since position N": the Activation carries a set the Kernel can list, and a later Outcome can be checked against it exactly.

**Reservation** is the Kernel decision that fixes that batch as part of [dispatch intent](exchange.md#dispatch-and-delivery). Which Events get fixed is decided by [the batch selection rules](#selecting-the-batch), not by arrival order alone.

Two numbers meet at reservation, and they are easy to confuse. The **bound** is the largest number of Events any one batch may carry; the implementation chooses that number, and it must be at least one. The **size of a particular batch** is whatever selection actually produced, never above the bound and sometimes zero.

Each number has its own rule. A bound of zero is forbidden, because a batch that could never carry an Event could never tell a woken Execution which Event woke it. An empty batch, by contrast, is ordinary in one particular case: when the Runtime proposes `continue` and nothing is queued, the next Activation carries no Events at all, because the Runtime asked to keep going rather than to read something. A batch that follows a wait is never empty. It always carries the Event or the timeout that ended that wait, unless an accepted terminal decision suppresses the dispatch entirely.

Reservation acknowledges nothing, and that separation is what makes a crash between dispatch and answer survivable. Reserving records the Kernel's intent to send these exact Events; if the sending fails, or the host dies, or the Runtime never answers, those Events are still unacknowledged and the same exchange can be delivered again unchanged. Had reservation counted as acknowledgment, the Events would look accounted for by a Runtime that never saw them.

**Acknowledgment** records that the Runtime accounted for an Event. An accepted Outcome acknowledges the whole reserved batch, not only the members the Runtime happened to use.

Whole-batch acknowledgment sounds blunt, but it follows from keeping two questions apart. Both hide inside "did the Runtime handle this Event?" One is *accounting*: has the Runtime taken this Event into its accepted state? The Kernel answers that, and only that, by accepting the Outcome. The other is *compliance*: did the Runtime do what the Event asked? The Kernel does not answer that at all, because it cannot — judging compliance would mean reading progress it does not interpret, or parsing a model's prose, and being wrong about either would be worse than not answering.

So a Runtime that does not want to act on an Event yet has two honest options, both recorded in its own progress: carry the Event forward, for example as `{phase: "draft", pendingCorrection: eventId}`, or record a decision to refuse what the Event asked for. Neither changes the Event's acknowledgment. It is accounted for either way, and there is no separate per-Event "rejected" disposition for the Kernel to record.

That leaves exactly two dispositions an Event can end up with, and no others. **Acknowledgment** is one. A **terminal disposition** is the other: it records that the Execution [ended](lifecycle.md) before this input was processed. A terminal disposition must not masquerade as acknowledgment, because the two describe opposite situations — one says the Runtime accounted for this, the other says nobody ever will.

## Waiting for what arrives

A Runtime that cannot continue until something arrives says so in its Outcome. Three entries cover that pause: the wait it declares, the readiness that carries a woken Execution to its next dispatch, and the timeout Event that ends a wait when nothing else does.

### Wait, subscription and generation

This entry describes the pause itself: what a wait declares, the rules that decide what matches it, and the identity of one registration.

A **wait** is a Runtime-declared need for a Kernel-visible observation, registered by an accepted Outcome. It contains finite dependency alternatives and declared input subscriptions, an optional deadline, and a **generation** identifying this registration.

Sketched, not as a wire schema:

```text
wait
  dependency alternatives      [ { correlation: "publish-P" } ]      any one may match
  declared input subscriptions [ "editor-correction" ]               a class of application input
  deadline                     optional
  generation                   this registration
```

A **dependency alternative** selects non-application, non-timeout Events by envelope identity, kind or correlation. A **declared input subscription** names a class of ordinary application input eligible to wake this wait. Each is a **selector** — a rule for testing Events against the wait. In the report example, "the publication result for intent P" is a dependency alternative and "any editor correction" is a declared input subscription, and one wait can hold both.

The two lists are distinct kinds rather than one generic facility, and the reason is the trust asymmetry from the [Event](#event) section: Kernel-minted and routed Events are already trusted, so a selector may safely match them by identity, kind or correlation, while application input is untrusted and needs its own explicitly declared class. This is not a general pub/sub service, and [waits](#declare-what-can-wake-the-execution) owns the exact grammar, the source-category rules and what makes a declaration well-formed.

The word "Kernel-visible" in the definition draws the boundary that gives waits their meaning. A wait is not "the Runtime is blocked" — it is "the Runtime has told the Kernel it needs something the Kernel can actually observe and deliver." A Runtime awaiting its own model API is not waiting in this sense at all; that call is not mediated, the Kernel was never asked to coordinate it, and it has no record of it. The practical consequence is that [`WAITING`](lifecycle.md) is the Kernel's bookkeeping about dispatch and not a report about a process: it means the Kernel will not send another Activation until the declared observation arrives or the wait's deadline expires. A wait whose answer is already in the mailbox never reaches that state at all — the Execution is ready again immediately, and [registering a wait](#registering-a-wait) owns which of the two happens.

A **generation** belongs to the wait, not to the work being awaited, and that is the distinction this term exists to make. If the Runtime registers a similar wait again later, that is a new generation even though the publication it is waiting on is the same external thing. Generations identify registrations so that artifacts created for one — a timer, above all — can be recognized as belonging to a registration that has since been retired and replaced. Without that, a timer set for an earlier, long-finished wait could expire and appear to answer the current one. [Ending a wait](#ending-a-wait) owns retirement and the fencing that depends on it.

### Readiness

**Readiness** is accepted state from which a scheduler can reconstruct the need for dispatch.

Put plainly: readiness is the Kernel's record that an Execution is due for another Activation, together with enough information to say why. It is written at the moment something makes the Execution dispatchable, and it is read later, when the Kernel actually prepares that Activation.

Those two moments are not the same moment, and that gap is the whole reason the concept exists. An Event arrives and ends a wait at one instant. The Activation carrying that Event is prepared at another — perhaps a moment later, perhaps after a restart, perhaps on a different [Kernel Worker](hosts-and-resources.md#kernel-worker). Something has to cross the gap carrying "this Execution is due, and here is why." Readiness is that something, and it is accepted state rather than merely a scheduler notification. It survives a crash inside the gap under a [persistent operating profile](hosts-and-resources.md#operating-profile-and-durability) whose storage survives that failure.

An Execution can become ready in more than one way, and the ways are not equally simple. An Execution whose Runtime just proposed `continue` is ready in [the ordinary way](#selecting-the-batch), and its next batch is drawn from whatever happens to be queued. An Execution that was waiting needs more care, and that case has its own term.

**Wait-ended readiness** is the one-dispatch selection information retained when an eligible Event or wait expiry ends a wait and makes the Execution ready: the retired selector and, for expiry, its mandatory [timeout Event](#timeout-event).

Retaining the retired selector stops an Execution from being woken for one thing and then handed another. Return to the report. The Execution is waiting for the publication result, and an unrelated editor correction has been sitting in the mailbox since before that wait was registered. The publication result arrives, ends the wait, and the Execution becomes ready.

The Kernel now prepares the next Activation — and the wait that explained what this Execution needed is gone, because ending a wait retires it. The obvious rule at this point, oldest Events first, would hand the Runtime the old correction and leave the publication result queued. Wait-ended readiness prevents that by carrying the retired selector forward, so the next batch is assembled under the rule the wait actually stated, and the publication result is what arrives.

A **selector** — one of the rules a wait used for testing arriving Events — retires with its registration. Two paths create wait-ended readiness: a matching Event is accepted, whether that Event was already queued when the wait was registered or arrived while the Execution was waiting, or the wait's deadline expires. Accepted [cancellation](lifecycle.md#cancellation-order), including Execution-deadline cancellation, also ends a live wait, but creates no wait-ended readiness and permits no further Activation.

Retirement takes the whole registration with it, not only the rule that matched. A wait naming both the publication result and an editor correction is entirely over once either one arrives, and the other selector retires unsatisfied. [Ending a wait](#ending-a-wait) owns that rule.

A retired selector is finished, not paused. After a wake or wait expiry, it survives only inside the wait-ended readiness above, where its one remaining job is to filter the next batch, and it is consumed along with that readiness. If the Runtime still needs what it did not get — the publication result that never came before the deadline expired — its next Outcome registers a new wait under a new generation. The need can be word for word the same; the registration is a new one regardless. So there is nothing to send to a retired selector, nothing to re-arm, and nothing to inspect that would answer "is this dependency still outstanding": that answer lives in whatever the Runtime most recently registered.

Readiness is consumed by the one dispatch it describes. It does not accumulate, it does not span two exchanges, and it does not re-arm when an Activation is redelivered or taken over, because both of those reuse the batch that was already pinned. [Selecting the batch](#selecting-the-batch) owns how readiness becomes an actual batch, and the [small distinguishing examples](#small-distinguishing-examples) there are worth reading once: several plausible-sounding selection rules give the wrong answer, and one example cannot tell them apart.

### Timeout Event

A **timeout Event** is a Kernel-minted observation that one wait generation expired. It has stable Event identity, a destination, a distinct timeout class, exact generation correlation and trusted timer provenance.

It is an Event, and that is a design decision rather than a formality. Every member of a batch is an accepted Event — one kind of member, not two — so the object that tells a Runtime "your deadline passed" has to be an Event too, or batches would need a second kind of member with its own acknowledgment rules, its own disposition and its own place in the accepted order. Minting it as an ordinary Event means it is acknowledged, disposed and ordered exactly like every other member, and nothing about batches needs a special case.

It is carried as a mandatory next-batch member rather than selected by a dependency alternative or a subscription. Nothing matches it, and nothing needs to: the Kernel knows which wait expired because it minted the timeout for that generation, and correlating the Event to the generation is what makes a timer for a superseded registration recognizable as stale. [Wait expiry](#ending-a-wait) owns its creation, including the rule that one generation produces at most one timeout however many times a timer fires.

A timeout Event says that a deadline passed, and nothing else. In particular it says nothing about whether the external work succeeded. If the report's publication had a deadline that expired, the publication may have succeeded a moment later, may have failed, or may be in an unknown state that only [settlement or reconciliation](actions.md#settlement-and-reconciliation) can resolve. The wait ended; the world did not report in. Treating expiry as evidence of failure is how a system comes to record a confident answer it never actually obtained — and the [three clocks](#three-clocks) section makes the same point about the other two deadlines an Execution lives under, each of which expires for its own unrelated reason.

Next in the reading order: [actions](actions.md) — what an Execution can ask the world to do, and what decides whether it may.

## Time

Three different questions in this architecture have a time limit, and each is answered by its own clock.

### Three clocks

| Clock | The question it bounds | What expiry does |
|---|---|---|
| Wait deadline | How long one wait registration stays open | Ends that wait and produces a [timeout Event](#timeout-event) |
| Execution deadline | How long the logical Execution may live | Sends the Execution into ordered [cancellation](lifecycle.md#cancellation-order) |
| Scheduler lease | How long one worker's exclusive claim on advancing it lasts | Lets [recovery](state-and-recovery.md) inspect the claim and, if warranted, reassign it |

These are the three clocks the Kernel's own semantics turn on, not an inventory of every timer in a deployment. A Driver's heartbeat, a provider's call timeout, a request's expiry, a cleanup schedule: all of those can run alongside, and none of them is one of these three or inherits what these three mean.

The report example shows why they stay apart. Its wait for the editor is measured in days, its Execution deadline in months, and each lease any process holds while advancing it is measured in seconds. Nothing renews that lease across the dormant week: while the report sits waiting for the editor, no process needs to hold a claim on it, and a stored wait needs no worker standing over it. The lease is short because a claim to be working on something now should lapse quickly when the claimant goes quiet. Fold these into one "timeout" field and something breaks immediately: either the editor's week-long wait expires every thirty seconds, or a dead worker's claim stands unchallenged for a week while nothing advances the report. There is no single duration correct for both, because they bound unrelated things.

Each expiry also proves less than it looks, and the three non-inferences below are the ones that cause real defects.

**A wait deadline expiring proves that one [wait](#wait-subscription-and-generation) generation ran out of time — nothing else.** Not that the editor refused, not that the publication service failed, not that the external work is dead. Only the Execution's side of the arrangement has changed. What expiry produces is an ordinary Event, carried as a mandatory member of the next batch, and the Runtime decides what that means, because the Kernel has no way to know. [Ending a wait](#ending-a-wait) owns what the Runtime may conclude.

**An Execution deadline is set when the Execution is created**, as part of its [creation](requests-and-identity.md) content, and cannot change afterwards. **An Execution deadline expiring is a cancellation, not a wake.** Expiry runs through the same control path as an application's cancellation request, so it is ordered against [Outcome acceptance](exchange.md#outcome-acceptance) the same way, with the same referee: whichever decision the Kernel accepted first wins outright. Unlike a wait deadline, it mints no timeout Event and leads to no further Activation — an Execution that was `WAITING` ends up [cancelled](lifecycle.md#cancellation-order) rather than runnable.

**A scheduler lease expiring proves that time passed.** A lease lapses when its term runs out, which is equally consistent with a dead worker and a slow one still writing — to a clock the two look identical. So expiry makes recovery inspection and reassignment *eligible*, and decides nothing by itself. It does not move the [writer epoch](exchange.md#writer-epoch); only an accepted takeover does that. And it does not license replacing native work, because [deciding permission before replacing work](state-and-recovery.md#decide-permission-before-replacing-work) needs a guarantee from the Driver that a lapsed timer cannot supply. Treating either as proof is a guess about a process that may still be running, and [shared mutation](hosts-and-resources.md#shared-mutation) owns what a wrong guess costs.

How the clocks are spelled — units, precision, where the instant comes from, whether a lease is renewed by heartbeat or simply runs a fixed term — is left to the implementation. The architecture fixes only that these three are distinct, that they mean different things, and that no implementation may serve two of them from one field.

<!-- OPEN(implementation): clock units, precision, the instant source, and the lease expiry model (heartbeat renewal or a fixed TTL; WS §4 "Left open"). The architecture fixes only the three clocks' separate identities and expiry consequences; all four representations are settled by each implementation for itself. The durations used in this section (a week, a quarter, thirty seconds) are illustrative and fix no unit, precision, lease term or renewal interval. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place — the architecture still fixes nothing. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4 -->
<!-- In-process binding choice (K1.3): readings are safe integers of at least 0 on a host-chosen scale (milliseconds recommended) from an injected KernelClock; no monotonicity is assumed; a wait already due when it registers expires in that decision, while a live wait's deadline and an Execution deadline take effect only when the host fires them; no lease model. Written down in docs/development/002-implemented-kernel-baseline.md#waits-timers-and-cancellation-api. -->

## Waiting for observations and selecting the next batch

A [wait](#wait-subscription-and-generation) lets the Kernel pause dispatch until a declared observation or deadline permits another Activation. It does not represent an internal Runtime promise. This page is the single owner of eligibility, wait retirement, batch selection and when the wait deadline is read (K0.1 B-1–B-8, W-1–W-9 and CL-3), including how a timeout and a later result both survive (CL-2). The three clocks and what an expiry does and does not prove (CL-1, CL-2) are defined in [three clocks](#three-clocks) and [timeout Event](#timeout-event).

**Status:** Required Kernel contract. Introduced by K1.3. This is target specification, not shipped behavior.

### A first example

Before the rules: the Runtime finishes a draft and proposes `await` with one input subscription matching a correction from the editor, no deadline set. The Execution enters `WAITING`. When the editor's correction arrives as an application-input Event, it matches that subscription, the wait retires, and the next Activation's batch carries that Event. Had a deadline been set instead and no correction arrived in time, the wait would retire on expiry with a timeout Event in the batch instead. The sections below give the exact selector, eligibility and batch-selection rules this example simplifies; read the [small distinguishing examples](#small-distinguishing-examples) near the end alongside them.

### Declare what can wake the Execution

A wait contains two finite lists: **dependency alternatives** and **declared input subscriptions**, plus optional deadline and registration generation. Either list may be empty; both empty is malformed, even with a deadline. There is no third list, Runtime-local-work arm or `interleave` field.

Each dependency alternative supplies a nonempty subset of these fields:

| Field | Allowed test |
|---|---|
| Event identity | Equal to one exact identity |
| Kind | Equal to one kind, or member of a nonempty finite kind set |
| Correlation | Equal to one exact correlation |

All supplied fields within an alternative must match (AND). Any matching alternative can qualify an Event (ANY-OF). An Outcome that proposes [Effects](actions.md#effect) may instead name one of them in an alternative by its local proposal key; [acceptance](exchange.md#outcome-acceptance) binds the reference to the Effect ID. Which Events a bound reference matches is fixed with Effect result ingress: until then, a wait whose only arms are such references ends only by its deadline or by cancellation, and its input subscriptions keep their eligibility. Empty alternatives and empty supplied kind sets are invalid. Unsupported: payload selectors, labels as extra fields, ranges, prefixes, regex, arbitrary predicates, negation and all-of. Input subscriptions instead match a declared application-input class by identity equality; their concrete spelling is implementation-owned.

Well-formedness is structural, **not a test that the wait can ever be satisfied**. A valid alternative naming an application-input or timeout kind is inert but still counts toward a nonempty declaration. A well-formed wait with only inert alternatives can remain waiting indefinitely without a deadline. The Kernel does not infer intent or guarantee general deadlock prevention.

### Eligibility comes from trusted source category

First use the Event's trusted ingress/mint [provenance](#event), then select within that category:

| Source category | Eligible exactly when |
|---|---|
| Ordinary application input | At least one declared input subscription matches |
| Kernel [timeout Event](#timeout-event) | Never through matching; expiry supplies it by the mandatory-member rule below |
| Every other trusted Kernel Event (settlement, child result, peer message, etc.) | At least one dependency alternative matches |

A kind string cannot change the category. A dependency alternative cannot bypass the subscription requirement for application input; a subscription cannot match a peer message or settlement. The reason is that the two lists guard against different mistakes. Application input is untrusted and freely shaped, so if it could satisfy a dependency alternative, any caller who learned a correlation ID could wake a wait meant for a service's settlement by sending input that imitates it. Kernel-minted and routed Events are already trusted, so for them the selector can safely use identity, kind and correlation. Deciding by ingress path rather than by payload keeps that separation even when the payloads look identical. Any later extension for peer subscriptions requires explicit versioning and refusal of unsupported semantics.

Example: waiting for child C and for an application correction uses a child-result dependency plus a correction subscription. A peer question uses a peer-message dependency. A subscription-only “continue when the editor replies” wait is valid with no dependencies. Choosing `kind: external.input` as a dependency alone does not wake on ordinary application input.

### Registering a wait

After the whole Outcome has passed validation, evaluate in this order **inside its single acceptance transaction**:

1. Acknowledge this [Outcome](exchange.md#outcome)'s entire reserved [batch](#batch-reservation-and-acknowledgment). Those Events no longer qualify.
2. Create the registration/generation and check all accepted, still-unacknowledged [mailbox](#mailbox) Events against its eligibility rule. If any qualify, retire the registration immediately and record Event-triggered [wait-ended readiness](#readiness); next state is `READY`.
3. Otherwise, if a deadline exists, compare it with **one accepted-time observation** for this transaction. `now >= deadline` is due. If due, retire the registration, create its one timeout Event and record deadline-triggered readiness; next state is `READY`. Do not persist an already-expired `WAITING` state.
4. Otherwise persist `WAITING`, the live generation and its deadline.

An already accepted eligible Event wins over an already-due deadline, so that path creates no timeout. The current batch cannot wake the wait it just registered. The check also applies to subscription-only waits. These are ordered evaluations, not four separately observable commits.

### Ending a wait

A generation is live exactly while `WAITING`. Any eligible wake retires the **entire** registration. No partial “dependency satisfied” flag survives. If work remains needed, the Runtime registers it again in its next Outcome with a new generation. Retiring everything at once is deliberate: the Runtime, not the Kernel, decides what a partially satisfied wait means. Waking on the editor's correction may make the pending publication irrelevant, or it may not — only the Runtime knows, and it says so by what it registers next.

| Trigger | Atomic facts | Next batch must contain |
|---|---|---|
| Registration finds eligible mailbox Event | Outcome's accepted set + create/retire wait + Event-triggered readiness | Earliest eligible Event |
| Eligible Event accepted while `WAITING` | Event/mailbox acceptance + wait retirement + Event-triggered readiness | Earliest eligible Event |
| Registration finds no eligible Event and deadline is due | Outcome's accepted set + create/retire wait + timeout Event + deadline readiness | That timeout Event |
| Current live generation expires | Kernel timeout Event + wait retirement + deadline readiness | That timeout Event |

The Event's destination acceptance owns the second row. A [child's](children-and-messages.md#child-and-ownership) source-side [routing obligation](observing.md#observation-cursor-and-routing) alone cannot wake the parent: readiness starts only when the destination Event actually exists. Durable routing may bridge the two transactions.

Expiry creates at most one timeout Event per generation. Repeated timer delivery creates no second Event, readiness or logical timeout. A timer for a retired/replaced generation is a no-op. Timeout acceptance is Kernel-internal, not a seventh external receipt API.

Generation fencing applies to wait-created artifacts such as timers, **not ordinary authenticated results**. A late result stays an accepted mailbox fact and can match a later explicitly correlated wait. It is not discarded because an earlier wait ended.

Events arriving in `READY` or `RUNNING` create no additional wait-ended readiness and do not change a reserved batch. Terminal ordinary input is refused; permitted late evidence follows its [terminal disposition](lifecycle.md). Only retirement of a live or newly-created registration can create wait-ended readiness.

### Selecting the batch

There is no dispatch or batch selection while `WAITING`. Once `READY`, there are two cases:

**Ordinary readiness:** select unacknowledged Events in per-Execution acceptance order, up to the finite batch bound (at least one). A `continue` with no mailbox Events may produce an empty batch.

**Wait-ended readiness:** for this one reservation, use Events unacknowledged **at reservation**, filtered by the retired wait's eligibility rule. For deadline-triggered readiness, also include the timeout Event independently of matching. Then:

1. Retain the mandatory member first: the earliest-accepted eligible Event for an Event wake, or the exact timeout Event for expiry.
2. Fill remaining capacity with earliest-accepted remaining eligible candidates.
3. Present the selected batch in acceptance order, regardless of which member was mandatory.

Ineligible backlog is never a candidate, even with spare capacity. Selection priority and presentation order are different rules. A wait-ended batch is never empty unless an accepted terminal decision suppresses the dispatch entirely.

Wait-ended readiness [survives a crash](state-and-recovery.md) and is consumed at **durable reservation**. It never re-arms during redelivery/takeover or spans two exchanges: those use the already pinned batch. After the Outcome, `continue` produces ordinary readiness; another `await` needs a new registration. A materialized candidate set is permitted only if it stays equivalent to evaluating the selector through reservation, including eligible arrivals after the wake. A stale snapshot taken at wake is insufficient.

### Small distinguishing examples

Let U be older ineligible input, E1 and E2 be eligible Events in that acceptance order.

| Situation at reservation | Correct batch | What remains queued |
|---|---|---|
| Event wake, bound 1, U/E1/E2 present | E1 | U and E2 |
| Event wake, bound 3, U/E1 present | E1 only | U, despite spare capacity |
| E2 arrives after wake, before reservation; bound 2 | E1, E2 | U |
| Expiry T accepted, eligible result R follows, bound 1 | T | R and U |
| Same expiry, bound 2 | T, R in acceptance order | U |

Each row isolates one variable, which is why five are needed. Row 1 fixes the mandatory member: with room for one, the earliest eligible Event is the one that must travel. Row 2 removes the capacity excuse — spare room does not promote ineligible backlog into a candidate, so U stays queued even though nothing is competing for the space. Row 3 moves eligibility later in time: a candidate set frozen at the moment of waking would miss E2, so the selector has to still be evaluated at reservation. Row 4 puts a timeout and an eligible result in the same window and shows the timeout travels although it matches nothing: it is a member because it is mandatory. Row 5 repeats row 4 with room for both, separating which member had to be present from the order the batch is presented in.

These distinguish the timeout's membership, earliest-member selection, candidate exclusion, late eligibility and ordering. One bound-1 example cannot prove all of them: it would pass against an implementation that ignored eligibility, froze its candidates at wake, or left the timeout out of the batch.

They cannot separate retaining the mandatory member first from sorting the correct candidates and truncating. Registration checks queued Events before it creates a timeout, and an eligible arrival ends a live wait before any timer can, so every eligible Event beside a real timeout arrived after it. The mandatory-first rule still holds; on reachable histories the two orderings select the same batch.

If R ends the live wait *before* its timer is accepted, the timer is stale and no T exists. If T was accepted first, a later R does not retract it. Both facts survive; neither establishes external failure. If [cancellation](lifecycle.md#cancellation-order) wins before reservation, all unacknowledged Events receive terminal disposition and no Activation is dispatched.

### Accounting and limits

Only accepted Outcome acknowledges the whole reserved batch. If the Runtime defers or refuses what an acknowledged Event asked for, that decision lives in its progress; the Kernel does not infer it from output text, and records no per-Event disposition beyond [acknowledgment or terminal disposition](#batch-reservation-and-acknowledgment). Nonselected Events keep independent disposition, never disappearing behind a global cursor. Terminal disposition records nonprocessing, not acknowledgment.

The wait deadline is checked only at registration and while its generation is live in `WAITING`. [Execution deadline and scheduler lease](#three-clocks) have different effects. Long human waits may last indefinitely while stored state and autonomous work stay bounded. No store lock survives an external call or human wait. Admission fairness/load limits are [operating claims](hosts-and-resources.md#operating-profile-and-durability), not consequences of asynchrony.

## Human input requests

A person is not a service. The response may come in seconds or next week, the process holding the request will probably restart in between, and the same question must not turn into two forms that can each resume the run. That is why a human request is a durable object with one owner rather than a callback.

A human request is an Effect with immutable response schema/revision, recipient eligibility, expiry if used, requesting Execution and one resume owner. Accept its intent and same-Outcome wait together. Authorized admission then opens one durably discoverable request; denial/refusal creates a correlated observation so the wait cannot hang on a request that never opened — a wait for an answer that was never going to be asked for would otherwise sit there until its deadline, or forever if it has none. Request creation/disclosure permission is separate from responder eligibility. Application UI/auth owns presentation.

An authenticated, schema-valid response binds stable response identity/content, closes the request, settles its dependency and records Event/[readiness](#readiness) atomically or through an idempotent routing obligation. Restart reconstructs the same request; displaying it again is not creating a new one. The form a person sees is a view of a durable request, so rendering it twice costs nothing and answering it twice is refused by the request's own closure. Exact retry returns the original receipt/disposition within [retention](state-and-recovery.md#retention-pin-and-tombstone). Invalid schema, wrong responder, changed reuse and new responses after closure/expiry are refused. Ordinary input cannot settle it.

Request expiry closes that request and yields an observation. Wait timeout alone does not close it. A later accepted response may wake a current wait deliberately correlated to the still-open request, but cannot revive an unrelated generation. Cancellation/terminal disposition closes or abandons pending requests under policy without reopening the Execution on a late response. Showing a form is neither a response nor acknowledgment of Runtime processing.

Human feedback is not [exact consent](authority.md#exact-action-consent). Native forms keep one owner; a [Driver](execution.md#execution-driver) maps the dependency instead of creating a second form that can independently resume the same run. A conversational Execution can emit and wait many times; an application may instead create one job per turn with session grouping outside Kernel. Neither choice silently renews authority or spending limits.
