# Rules: input, waits and time

This page serves [chapter 3, Waiting for the editor](../03-waiting-for-the-editor.md). It also serves the questions to people in [chapter 7, Asking others](../07-asking-others.md), and the three clocks in [chapter 8, Finishing](../08-finishing.md). The chapters explain the ideas; this page states each decision exactly.

This page is the only owner of wait eligibility, wait retirement, batch selection and when the wait deadline is read, including how a timeout and a later result both survive.

## Which arrivals become Events

- An [Event](../03-waiting-for-the-editor.md) is an immutable accepted observation addressed to an [Execution](../01-starting-a-report.md).
- Everything that reaches the Runtime through the [Kernel](../01-starting-a-report.md) arrives the same way. It is accepted as an Event, held in the [mailbox](../03-waiting-for-the-editor.md), and carried to the Runtime in a [batch](../03-waiting-for-the-editor.md).
- That includes an application's input, the result of a mediated action and a reply from another Execution.
- A result a [Runtime](../02-who-writes-the-report.md) gets directly, from a native call to a provider or service, never passes through the Kernel. It is not an Event.

Each Event has an identity and these fields. An exact repeat of the input an Event was accepted from returns that same Event ([answering a repeated request](requests.md#answering-a-repeated-request)). <!-- OPEN(unassigned): trusted ingress provenance has no defining section of its own. Whoever writes one: define it there, reduce this clause to a link, and delete this marker. open-choices.md §4 -->

| Field | What it says |
| --- | --- |
| Destination | Which Execution the observation is addressed to. |
| Kind | A short label for what sort of observation this is, such as an editor's correction or a publication result. A Runtime can branch on it, and a [wait](../03-waiting-for-the-editor.md) can select by it. |
| Payload | The content. |
| Trusted ingress provenance | The trusted path the observation arrived through. |
| Correlation | Present when needed. It ties the observation to the request or dependency it concerns. |

- An arrival becomes an Event only once the Kernel has authenticated its path, checked it and recorded it.
- Something refused on arrival never becomes an Event. It is not a rejected Event; it is nothing.
- So every later rule treats an Event as fact.
- Once accepted, an Event takes its place in its Execution's own accepted order.
- That order is local to the one Execution. It says nothing about another Execution's order. It says nothing about which of two independent deliveries happened first.
- There is no global clock, because the Kernel cannot observe such an order.

### Source category

Every Event has a **source category**:

- application input;
- a Kernel timeout;
- another trusted result or routed observation.

The category comes from the trusted path that accepted or minted the Event. It never comes from the payload or the kind.

- A payload that describes itself as a [settlement](../04-publishing-the-report.md), the recorded result of an action that went through the Kernel, does not become one.
- An Event whose kind is spelled to look like a Kernel timeout is still ordinary application input if it arrived as application input.
- The category decides which Events may end a wait ([which Events can end a wait](#which-events-can-end-a-wait)).

## The mailbox

- The mailbox is the accepted Events addressed to an Execution, each with an independent processing *disposition*: its own record of what has happened to it.
- An Event in the mailbox is in one of three conditions:
  - no disposition yet: it is unacknowledged and available for a later batch;
  - acknowledged: an accepted [Outcome](../02-who-writes-the-report.md) accounted for it;
  - a **terminal disposition**: a record that the Execution [ended](lifecycle.md) before this input was processed.
- Each disposition is a fact about one Event, recorded against that Event alone.
- No single cursor marks "everything before here has been handled". So no Event is marked handled because something newer was.
- An Event left out of a batch stays unacknowledged when that batch's Outcome is accepted. A later batch can still carry it.
- A result accepted before the Runtime declares that it is waiting for it stays in the mailbox. When the Runtime later waits for exactly that, the result is already there.
- The mailbox is not a transport queue and not a delivery mechanism. It is the accepted record of what has been addressed to this Execution.
- So it survives restarts.
- Reading the mailbox acknowledges nothing and changes nothing.
- Which Events leave it, and when, is decided by [selecting the batch](#selecting-the-batch).
- A mailbox has a declared capacity. [Sending input](requests.md#sending-input-to-an-execution) owns the refusal of input beyond it.

## Batches, reservation and acknowledgment

- A batch is the finite, enumerable set of accepted Event references pinned in one [Activation](../02-who-writes-the-report.md).
- It is a set the Kernel can list, not "everything since position N". So a later Outcome can be checked against it exactly.
- **Reservation** is the Kernel decision that fixes that batch as part of the [dispatch intent](exchange.md#before-sending), the accepted record that fixes the exchange before anything is sent.
- Which Events get fixed is decided by the [selection rules](#selecting-the-batch), not by arrival order alone.

### Bound and size

- The *bound* is the largest number of Events any one batch may carry. The implementation chooses it.
- The bound must be at least one. A batch that could never carry an Event could never tell a woken Execution which Event woke it.
- The *size* of a particular batch is however many Events selection actually produced. It is never above the bound, and it is sometimes zero.
- An empty batch is ordinary in one case: the Runtime proposed `continue` and nothing is queued. The Runtime asked to keep going rather than to read something.
- A batch that follows a wait is never empty. It always carries the Event or the timeout that ended the wait.
- Exception: an accepted terminal decision, such as an accepted cancellation, can suppress that dispatch entirely.

### Reservation acknowledges nothing

- Reserving records the Kernel's intent to send these exact Events. It acknowledges none of them.
- If the send fails, the host dies or the Runtime never answers, those Events are still unacknowledged. The same exchange can then be delivered again unchanged.

### Acknowledgment

- **Acknowledgment** records that the Runtime accounted for an Event.
- An accepted Outcome acknowledges the whole reserved batch, not only the Events the Runtime happened to use.
- Only an accepted Outcome acknowledges anything.
- Reading an Execution's output or result only observes it. A reader, such as a UI showing the finished report, acknowledges no Event and sends no message.
- The Kernel answers *accounting*: has the Runtime taken this Event into its accepted state? It answers this only by accepting the Outcome.
- The Kernel does not answer *compliance*: did the Runtime do what the Event asked? Answering would mean reading progress it does not interpret, or parsing a model's prose.
- A Runtime that does not want to act on an Event yet has two options, both recorded in its own progress. It can carry the Event forward, or record a decision to refuse what the Event asked for.
- Neither option changes the Event's acknowledgment. The Kernel infers neither from output text. The Event is accounted for either way.
- An Event can end with exactly one of two dispositions: acknowledgment or terminal disposition. There is no per-Event "rejected" disposition.
- A terminal disposition must not pass for acknowledgment. One says the Runtime accounted for this Event. The other says nobody ever will.

## Readiness

- **Readiness** is accepted state from which a scheduler can reconstruct the need for dispatch: the Kernel's record that an Execution is due for another Activation, with enough information to say why.
- It is written when something makes the Execution dispatchable. It is read later, when the Kernel actually prepares that Activation.
- That Activation may be prepared a moment later, after a restart, or on a different [Kernel Worker](../17-where-it-runs.md).
- Readiness is accepted state rather than only a notice to the scheduler.
- It survives a crash between those two moments.
- An Execution whose Runtime's `continue` was just accepted has *ordinary readiness*. Its next batch is drawn from whatever is queued.
- An Execution whose wait just ended has wait-ended readiness, which [the batch after a wait](#the-batch-after-a-wait) covers.
- Readiness is consumed by the one dispatch it describes.
- It does not accumulate, and it does not span two exchanges.
- It does not re-arm when an Activation is redelivered or taken over, because both of those reuse the batch that was already pinned.

## Selecting the batch

1. While an Execution is [`WAITING`](../03-waiting-for-the-editor.md), there is no dispatch and no batch selection.
2. Once it is `READY`, selection depends on how it became ready.
   - With ordinary readiness, the Kernel selects unacknowledged Events in the Execution's acceptance order, up to the batch bound. A `continue` with no Events in the mailbox may produce an empty batch.
   - When a wait has just ended, [the batch after a wait](#the-batch-after-a-wait) applies.

## Declaring a wait

- A wait is a Runtime-declared need for a Kernel-visible observation, registered by an accepted Outcome that proposes `await`.
- It contains two finite lists of rules, an optional deadline, and a **generation** that identifies this one registration.
- The two lists are *dependency alternatives*, which match trusted Events other than timeouts, such as a service's result, and *declared input classes*, which match named kinds of application input.
- Each rule in either list is a *selector*: a rule for testing arriving Events against the wait.

Sketched, not as a wire schema:

```text
wait
  dependency alternatives      [ { correlation: "publish-P" } ]      any one may match
  declared input classes       [ "editor-correction" ]               a kind of application input
  deadline                     optional
  generation                   this registration
```

- One wait can hold both lists. A wait is not a general publish-and-subscribe service.
- A generation belongs to the registration, not to the work being awaited. A later, similar wait is a new generation, even if it waits on the same external thing.
- Generations let the Kernel recognize artifacts made for one registration, above all a timer, after that registration has been retired and replaced.

### What a wait may name

- Either list may be empty.
- Both empty is malformed, even with a deadline.
- There is no third list. No entry waits on work local to the Runtime, and there is no `interleave` field, a name from the earlier implementation's vocabulary ([common search terms](../reference.md#common-search-terms)).

A dependency alternative selects Events that are neither application input nor timeouts. Each alternative supplies a nonempty subset of these fields:

| Field | Allowed test |
| --- | --- |
| Event identity | Equal to one exact identity |
| Kind | Equal to one kind, or a member of a nonempty finite set of kinds |
| Correlation | Equal to one exact correlation |

- Every field an alternative supplies must match.
- Any one matching alternative can qualify an Event.
- Invalid: an empty alternative, and an empty supplied set of kinds.
- Unsupported: selectors on the payload, labels as extra fields, ranges, prefixes, regular expressions, arbitrary predicates, negation, and requiring all of several alternatives.

An Outcome that proposes [Effects](../04-publishing-the-report.md) may instead name one of them in an alternative by its local proposal key.

- [Outcome acceptance](exchange.md#accepting-an-outcome) binds that reference to the Effect ID.
- Which Events a bound reference matches is not fixed yet. It will be fixed together with how Effect results arrive.
- Until then, a wait made up only of such references, with no other alternative and no input class, ends only by its deadline or by cancellation.
- In a wait that also has other alternatives or input classes, those keep their eligibility and can end it as usual.

A declared input class names a kind of ordinary application input that may wake this wait.

- It matches a declared application-input class by identity equality.
- How a class is spelled is up to the implementation.
- The two lists are separate kinds of rule, not one generic facility, because they treat trust differently ([which Events can end a wait](#which-events-can-end-a-wait)).

Well-formedness is structural. It is **not a test that the wait can ever be satisfied**.

- A valid alternative naming an application-input or timeout kind is inert: it can never match. It still counts toward a nonempty declaration.
- So a well-formed wait with only inert alternatives and no deadline can remain waiting indefinitely.
- The Kernel does not infer what the Runtime meant. It does not guarantee general deadlock prevention.
- Any later extension for subscribing to peers needs explicit versioning. It must refuse semantics that are not supported.

### What a wait means and holds

- *Kernel-visible* means the Runtime has told the Kernel it needs something the Kernel can observe and deliver.
- A Runtime waiting on its own model API call is not waiting in this sense. That call is not mediated, and the Kernel has no record of it.
- `WAITING` is the Kernel's bookkeeping about dispatch, not a report about a process. The Kernel sends no further Activation until the declared observation arrives or the wait's deadline expires.
- It neither requires nor shows that the Runtime has stopped. A Runtime may keep working during a wait. The Kernel cannot see that work, does not record it, and does not notice if it dies.
- The Runtime can put work done during a wait into the Kernel's record only through an accepted Outcome, and an Outcome answers an Activation. So until the wait ends, that work cannot save progress, commit an Emission or ask for an Effect. The next Activation starts from the last accepted progress, whatever the Runtime did meanwhile.
- Input is a separate path. If the work finds something that should not wait, a caller allowed to [send input](requests.md#sending-input-to-an-execution) can send input of a class the wait names. The Kernel treats it like any other application input.
- A deployment never infers from `WAITING` that a Runtime has stopped. One that shuts workers down during a wait says so in its published settings.
- A wait whose answer is already in the mailbox never reaches `WAITING`. The Execution is ready again at once ([registering a wait](#registering-a-wait)).
- Waiting holds no Kernel resources open. No store lock survives an external call or a human wait. A stored wait needs no worker standing over it.
- Native resources are another matter. A Runtime's own connection, process or provider slot may stay occupied during a wait. That is the Runtime's and the deployment's concern.
- A long human wait may last indefinitely. Even so, what is stored for it, and any work that runs without a person, stay bounded.
- Work being asynchronous does not by itself share capacity fairly between callers or limit load. Those are operating claims, promises a deployment makes in its published [settings and limits](../17-where-it-runs.md).

## Which Events can end a wait

An Event is eligible to end a wait according to its source category first. Only then do the selectors of that category apply:

| Source category | Eligible exactly when |
| --- | --- |
| Ordinary application input | At least one declared input class matches |
| Kernel [timeout Event](#timeout-events) | Never through matching; expiry supplies it as a mandatory member of the next batch |
| Every other trusted Kernel Event (settlement, child result, peer message, and so on) | At least one dependency alternative matches |

- A kind string cannot change the category.
- A dependency alternative cannot bypass the input-class requirement for application input.
- An input class cannot match a peer message or a settlement.
- Application input is untrusted and freely shaped. If it could satisfy a dependency alternative, any caller who learned a correlation ID could imitate a service's settlement and wake a wait meant for the real one.
- Kernel-minted and routed Events are already trusted, so their selectors can safely use identity, kind and correlation.
- Deciding by the arrival path keeps the two apart even when the payloads are identical.

Examples, where a [child](../07-asking-others.md) is an Execution created and owned by another Execution, and a peer is another existing Execution:

- Waiting for child C and for an application correction uses a child-result dependency plus a correction input class.
- Waiting for a peer's question uses a peer-message dependency.
- "Continue when the editor replies" can be a wait with only an input class, and no dependencies.
- Choosing `kind: external.input` as a dependency alone does not wake on ordinary application input.

## Registering a wait

When an Outcome proposes `await`, the Kernel first validates the whole Outcome. Then, **inside its single acceptance transaction**, it evaluates these steps in order:

1. Acknowledge this Outcome's entire reserved batch. Those Events no longer qualify.
2. Create the registration and its generation. Check every accepted, still-unacknowledged mailbox Event against its eligibility rule. If any qualifies, retire the registration at once and record Event-triggered wait-ended readiness. The next state is `READY`.
3. Otherwise, if there is a deadline, compare it with **one accepted-time observation** for this transaction. The deadline is due when `now >= deadline`. If it is due, retire the registration, create its one timeout Event, and record deadline-triggered readiness. The next state is `READY`. An already-expired `WAITING` state is never stored.
4. Otherwise store `WAITING`, the live generation and its deadline.

These are ordered evaluations, not four separately observable commits. Three consequences:

- An eligible Event already accepted wins over an already-due deadline, so that path creates no timeout.
- The current batch cannot wake the wait it just registered, because step 1 acknowledges it first.
- The check in step 2 applies to waits with only input classes too.

## Ending a wait

- A generation is live exactly while the Execution is `WAITING`.
- A wait ends in one of three ways: an eligible Event arrives, its deadline expires, or the Execution is cancelled.
- Any eligible wake retires the **entire** registration, not only the selector that matched. The other selectors retire unsatisfied.
- No partial "dependency satisfied" flag survives.
- If work is still needed, the Runtime registers it again in its next Outcome, under a new generation. Only the Runtime knows what a partly satisfied wait means.
- A result that arrives while the Runtime is handling an earlier wake waits in the mailbox like any accepted Event. When the next Outcome registers a wait that names it, registration finds it there, and the Execution is ready again at once.

### What each way of ending a wait commits

Four triggers end a wait and make the Execution ready. Each commits its facts together:

| Trigger | Facts committed together | Next batch must contain |
| --- | --- | --- |
| Registration finds an eligible mailbox Event | The Outcome's accepted set, plus create and retire the wait, plus Event-triggered readiness | The earliest eligible Event |
| An eligible Event is accepted while `WAITING` | Accepting the Event into the mailbox, plus retiring the wait, plus Event-triggered readiness | The earliest eligible Event |
| Registration finds no eligible Event, and the deadline is due | The Outcome's accepted set, plus create and retire the wait, plus a timeout Event, plus deadline readiness | That timeout Event |
| The current live generation expires | A Kernel timeout Event, plus retiring the wait, plus deadline readiness | That timeout Event |

- In the second row, the wake belongs to the Event's acceptance at its destination.
- A child's [routing obligation](children.md#routing-a-childs-result), its recorded duty to deliver its result later, cannot wake the parent on its own.
- Readiness starts only when the Event actually exists at the destination. Durable routing may bridge the two transactions.
- [Cancellation](../08-finishing.md), including cancellation when the Execution's own deadline expires, also ends a live wait. It creates no wait-ended readiness and permits no further Activation. [Cancellation order](lifecycle.md#cancelling-an-execution) owns it.

### Arrivals after the wait ended

- Events that arrive while the Execution is `READY` or `RUNNING` create no further wait-ended readiness. They do not change a batch already reserved.
- [Sending input](requests.md#sending-input-to-an-execution) owns the refusal of new ordinary input to a terminal Execution.
- Late evidence that is still permitted follows its terminal disposition under [lifecycle](lifecycle.md).
- Only retiring a live or newly created registration can create wait-ended readiness.
- Generation fencing applies to artifacts a wait created, such as timers. It does **not apply to ordinary authenticated results**.
- A late result stays an accepted fact in the mailbox. It can match a later wait that is explicitly correlated to it. It is not discarded because an earlier wait ended.

## Timeout Events

- A **timeout Event** is a Kernel-minted observation that one wait generation expired.
- It has a stable Event identity, a destination, a distinct timeout class, exact correlation to its generation, and trusted timer provenance.
- It is an ordinary Event, because every member of a batch is an accepted Event. It is acknowledged, disposed of and ordered like every other member.
- It is a mandatory member of the next batch. No dependency alternative or input class selects it, and nothing needs to.
- The Kernel knows which wait expired because it minted the timeout for that generation. That correlation also makes a timer for a replaced registration recognizable as stale.
- Expiry creates at most one timeout Event per generation.
- A timer that fires more than once creates no second Event, readiness or logical timeout.
- A timer for a retired or replaced generation does nothing.
- Accepting a timeout is bookkeeping inside the Kernel. No caller sent it, so it has no request key and no [stored answer](requests.md#answering-a-repeated-request) for a caller.
- A timeout Event says that a deadline passed, and nothing else. It says nothing about whether the external work succeeded.
- The work may have succeeded a moment later, may have failed, or may be in an unknown state that only [settlement or reconciliation](effects.md#settling-an-action-attempt) can resolve.

## The batch after a wait

**Wait-ended readiness** is the one-dispatch selection information the Kernel keeps when an eligible Event or wait expiry ends a wait and makes the Execution ready. It holds the retired selectors and, for expiry, the mandatory timeout Event. Keeping the retired selectors stops an Execution being woken for one thing and then handed another.

For this one reservation, the candidates are the Events unacknowledged **at reservation** that pass the retired wait's eligibility rule. For deadline-triggered readiness, the timeout Event is also included, whether or not it matches. Then the Kernel:

1. Keeps the mandatory member first: the earliest-accepted eligible Event for an Event wake, or the exact timeout Event for expiry.
2. Fills the remaining capacity with the earliest-accepted remaining eligible candidates.
3. Presents the selected batch in acceptance order, whichever member was mandatory.

- Ineligible backlog is never a candidate, even when there is spare capacity.
- Which members are selected and the order they are presented in are separate rules.
- Wait-ended readiness [survives a crash](recovery.md#reconstructing-what-a-crash-interrupted) and is consumed at **durable reservation**.
- Like all [readiness](#readiness), it never re-arms for a redelivery or takeover, which use the batch already pinned. It never spans two exchanges.
- A retired selector is finished, not paused. After a wake or an expiry it survives only inside wait-ended readiness, where its one remaining job is to filter the next batch. It is consumed along with that readiness.
- After the next Outcome, `continue` produces ordinary readiness. Another `await` needs a new registration under a new generation, even for a need that is word for word the same.
- Nothing can be sent to a retired selector or re-armed. Nothing about it can be inspected to answer "is this dependency still outstanding?" That answer lives in whatever the Runtime registered most recently.
- An implementation may store the candidate set instead of evaluating the selectors at reservation. It may do so only if the result stays equivalent to evaluating the selectors through reservation, including eligible Events that arrive after the wake. A snapshot taken at the wake and left to go stale is not enough.

### Small distinguishing examples

Let U be older input that is not eligible, and E1 and E2 be eligible Events, accepted in that order.

| Situation at reservation | Correct batch | What remains queued |
| --- | --- | --- |
| Event wake, bound 1, U, E1 and E2 present | E1 | U and E2 |
| Event wake, bound 3, U and E1 present | E1 only | U, despite spare capacity |
| E2 arrives after the wake, before reservation; bound 2 | E1, E2 | U |
| Expiry T accepted, eligible result R follows, bound 1 | T | R and U |
| Same expiry, bound 2 | T, R in acceptance order | U |

1. Row 1 fixes the mandatory member. With room for one, the earliest eligible Event is the one that must travel.
2. Row 2 shows that spare room does not make ineligible backlog a candidate.
3. Row 3 shows that the selectors are still evaluated at reservation. A candidate set frozen at the wake would miss E2.
4. Row 4 shows that the timeout travels although it matches nothing, because it is mandatory.
5. Row 5 separates which member had to be present from the order the batch is presented in.

A single bound-1 example would pass an implementation that ignored eligibility, froze its candidates at the wake, or left the timeout out of the batch. These five rows catch each of those.

An implementation could instead sort the candidates, the eligible Events plus the timeout Event when the wait expired, in acceptance order and keep the first ones that fit. On every history that can actually occur, that picks the same batch as "keep the mandatory member first". Registration checks queued Events before it creates a timeout, and an eligible arrival ends a live wait before any timer can. So every eligible Event beside a real timeout was accepted after it. The mandatory-first rule still holds.

Races:

- If R ends the live wait *before* its timer is accepted, the timer is stale and no T exists.
- If T was accepted first, a later R does not retract it. Both facts survive, and neither establishes that the external work failed.
- If [cancellation](lifecycle.md#cancelling-an-execution) wins before reservation, every unacknowledged Event receives a terminal disposition and no Activation is dispatched.

## The three clocks

| Clock | The question it bounds | What expiry does |
| --- | --- | --- |
| Wait deadline | How long one wait registration stays open | Ends that wait and produces a [timeout Event](#timeout-events) |
| Execution deadline | How long the logical Execution may live | Sends the Execution into ordered [cancellation](lifecycle.md#cancelling-an-execution) |
| [Scheduler lease](../11-a-machine-restarts.md) | How long one worker's exclusive claim on advancing the Execution lasts | Lets [recovery](recovery.md#deciding-permission-before-replacing-work) inspect the claim and, if warranted, reassign it |

- These are the three clocks the Kernel's own rules turn on. They are not an inventory of every timer in a deployment.
- A Driver's heartbeat, a provider's call timeout, a request's expiry and a cleanup schedule can run alongside them. None of those is one of the three, and none inherits what the three mean.
- The three clocks are distinct, and they mean different things. No implementation may serve two of them from one field.

### Wait deadline

- A wait deadline expiring proves that one wait generation ran out of time, and nothing else.
- It does not prove that the person refused, that the service failed, or that the external work is dead. The Runtime decides what the timeout means.
- The wait deadline is checked only at registration and while its generation is live in `WAITING`.

### Execution deadline

- An [Execution deadline](../08-finishing.md) is set when the Execution is created. [Creating an Execution](requests.md#creating-an-execution) fixes it as creation content that cannot change afterward.
- An Execution deadline expiring is a cancellation, not a wake.
- Expiry runs through the same control path as an application's cancellation request. So it is ordered against [Outcome acceptance](exchange.md#accepting-an-outcome) the same way: whichever decision the Kernel accepted first wins outright.
- Unlike a wait deadline, it mints no timeout Event and leads to no further Activation.
- An Execution that was `WAITING` ends up [cancelled](lifecycle.md#cancelling-an-execution), not runnable.

### Scheduler lease

- A scheduler lease expiring proves only that time passed. A lapse is equally consistent with a dead worker and with a slow one still writing.
- So expiry makes recovery inspection and reassignment *eligible*. It decides nothing by itself.
- It does not replace the [attempt token](exchange.md#the-attempt-token), the secret that says which attempt's Outcome may be accepted. Only an accepted takeover does that.
- It does not license replacing native work. [Deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work) needs a guarantee from the Driver, and a lapsed timer cannot supply one.
- Treating either expiry as proof is a guess about a process that may still be running. [Shared mutation](../core/hosts-and-resources.md#shared-mutation) owns what a wrong guess costs.

### How clocks are represented

How the clocks are represented is left to the implementation: units, precision, where the current time comes from, and whether a lease is renewed by heartbeat or runs a fixed term.

<!-- OPEN(implementation): clock units, precision, the instant source, and the lease expiry model (heartbeat renewal or a fixed TTL; WS §4 "Left open"). The architecture fixes only the three clocks' separate identities and expiry consequences; all four representations are settled by each implementation for itself. The durations used in this section (a week, a quarter, thirty seconds) are illustrative and fix no unit, precision, lease term or renewal interval. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place — the architecture still fixes nothing. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4 -->

## Human input requests

A question to a person is a durable request with one owner, not a callback. The same question must not turn into two forms that could each resume the work.

A [human input request](../07-asking-others.md) is an Effect that fixes:

- the response schema and its revision, which cannot change;
- who is eligible to respond;
- an expiry, if one is used;
- the requesting Execution;
- one resume owner, so that no second form can resume the same work.

### Opening a request

The Kernel accepts the request's intent and the wait for its answer together, in the same Outcome. Then:

- If [admission](effects.md#admitting-an-action-attempt) authorizes the request, exactly one request opens. It is stored durably, so it can be found again for as long as the deployment's retention keeps it.
- If admission is denied or refused, the Kernel creates an observation correlated to the request. Otherwise the wait would hang on a request that never opened, until its deadline, or forever if it has none.

Permission to create or disclose the request is separate from eligibility to respond to it. How the request is shown to people belongs to the application's interface and authentication.

### Answering a request

An authenticated response that is valid under the schema does four things. It does them either in one atomic step, or through an idempotent routing obligation, a recorded duty to deliver that is safe to repeat:

1. It binds a stable response identity and content.
2. It closes the request.
3. It settles the request's dependency.
4. It records the resulting Event and readiness.

- A restart reconstructs the same request.
- Showing the request again does not create a new one. The form a person sees is a view of the durable request.
- Rendering it twice costs nothing. A new, different answer is refused, because the request has already closed.
- An exact retry of a response returns its [stored answer](requests.md#answering-a-repeated-request) or disposition, within [retention](evidence.md#retaining-records).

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

### Related limits

- Human feedback is not [exact consent](../05-the-editor-approves.md), the approval a person binds to one exact action.
- An agent framework's own form for asking a person keeps one owner, the one that resumes it.
- Where that form has a durable way to be matched or queried, a [Driver](../02-who-writes-the-report.md) can map its dependency onto a Kernel wait.
- Where it does not, the Driver can keep polling natively while the Execution stays `RUNNING`.
- Either way, the Driver does not create a second form that could resume the same work independently.
- A conversational Execution can produce output and wait many times. An application may instead create one Execution per turn, and group the turns into a session outside the Kernel.
- Neither choice silently renews authority or spending limits.
