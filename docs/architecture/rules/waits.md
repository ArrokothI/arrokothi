# Rules: input, waits and time

This page states the exact decisions behind [chapter 3, Waiting for the editor](../03-waiting-for-the-editor.md), the questions to people in [chapter 7, Asking others](../07-asking-others.md), and the clocks of [chapter 8, Finishing](../08-finishing.md): accepting an arrival as an Event, registering a wait, ending it, selecting a batch, acknowledging a batch, and opening and answering a question to a person. It closes with the rules for the mailbox, for what `WAITING` means and for the three clocks.

## Terms

| Term | Meaning |
| --- | --- |
| Event | An immutable accepted observation addressed to one [Execution](../01-starting-a-report.md) ([chapter 3](../03-waiting-for-the-editor.md)). |
| Source category | The kind of trusted path an Event came through: application input, a Kernel timeout, or another trusted result or routed observation. |
| Mailbox | The accepted Events addressed to an Execution, each with its own disposition ([chapter 3](../03-waiting-for-the-editor.md)). |
| Disposition | An Event's own record of what has happened to it: none yet, acknowledged, or terminal. |
| Acknowledgment | The record that the Runtime accounted for an Event. The chapters say that the Event is marked *handled*. |
| Terminal disposition | The record that the Execution [ended](lifecycle.md) before this Event was processed. |
| Batch | The finite set of accepted Events pinned in one [Activation](../02-who-writes-the-report.md) ([chapter 3](../03-waiting-for-the-editor.md)). |
| Bound | The largest number of Events any one batch may carry. A batch's *size* is the number it does carry. |
| Reservation | The Kernel decision that fixes a batch, as part of the [dispatch intent](exchange.md#sending-an-activation). |
| Readiness | Accepted state that says an Execution is due for another Activation, with enough information to say why. |
| Wait | A Runtime's declared need for something the Kernel can observe and deliver ([chapter 3](../03-waiting-for-the-editor.md)). An accepted [Outcome](../02-who-writes-the-report.md) that proposes `await` registers it. |
| Selector | One rule in a wait that tests arriving Events. It is a dependency alternative or a declared input class. |
| Dependency alternative | A selector for trusted Events other than timeouts, such as a service's result. |
| Declared input class | A selector for one named kind of application input. |
| Generation | The identity of one registration of a wait. |
| Timeout Event | The Event the Kernel creates when a wait's deadline expires ([chapter 3](../03-waiting-for-the-editor.md)). |
| Human input request | A question to a person, opened by an [Effect](../04-publishing-the-report.md) ([chapter 7](../07-asking-others.md)). |

## Accepting an arrival as an Event

**When it applies.** Something for an Execution reaches the [Kernel](../01-starting-a-report.md): an application's input, the result of a mediated action, a child's result, or a message or reply from another Execution. The Kernel's own timeout becomes an Event too ([ending a wait](#ending-a-wait)).

**What the Kernel checks, in order.**

1. **The path it arrived through.** The Kernel authenticates it. The path fixes the Event's source category. The payload and the kind never do.
2. **The checks of that path.** They are stated where each arrival is decided: [sending input](requests.md#sending-input-to-an-execution), [settling an action attempt](effects.md#settling-an-action-attempt), [routing a child's result](children.md#routing-a-childs-result), [sending a message](children.md#sending-a-message) and [accepting a reply](children.md#accepting-a-reply). Something refused here never becomes an Event. It is not a rejected Event; it is nothing.

**What it commits.** The Event, in its place in this Execution's own accepted order, with an identity and these fields:

| Field | What it says |
| --- | --- |
| Destination | Which Execution the observation is addressed to |
| Kind | A short label for what sort of observation this is, such as an editor's correction or a publication result. A Runtime can branch on it, and a wait can select by it |
| Payload | The content |
| Provenance | The trusted path the observation arrived through, as the Kernel established it |
| Correlation | Present when needed. It ties the observation to the request or dependency it concerns |

If the Event ends a live wait, the same decision retires the wait and records the readiness ([ending a wait](#ending-a-wait)).

The rules that follow from it:

- Everything that reaches the [Runtime](../02-who-writes-the-report.md) through the Kernel arrives this way: accepted as an Event, held in the mailbox, and carried in a batch. Every later rule treats an Event as fact.
- An exact repeat of the input an Event was accepted from returns that same Event ([answering a repeated request](requests.md#answering-a-repeated-request)).
- The accepted order is local to one Execution. It says nothing about another Execution's order, or about which of two independent deliveries happened first. There is no global clock, because the Kernel cannot observe such an order.

**Cases.**

| Situation | Answer |
| --- | --- |
| A Runtime gets a result directly, from a native call to a provider or a service | Not an Event. It never passed through the Kernel |
| An application's input describes itself as a [settlement](../04-publishing-the-report.md) | Application input. A payload cannot change the category |
| An application's input has a kind spelled like a Kernel timeout | Application input |

**Open choices.** None.

## Registering a wait

**When it applies.** An Outcome proposes `await`.

**What the Kernel checks, in order.** The wait's form is part of the content checks of [accepting an Outcome](exchange.md#accepting-an-outcome). A malformed wait refuses the whole Outcome.

1. **It names something.** Either list of selectors may be empty. Both empty is malformed, even with a deadline.
2. **Every selector is one the Kernel supports** ([what a wait may name](#what-a-wait-may-name)).

Then, **inside the single transaction that accepts the Outcome**, the Kernel goes through these steps in order:

1. **Acknowledge this Outcome's entire batch.** Those Events no longer qualify. Events that the Outcome's own [withdrawals](effects.md#withdrawing-an-action) create are in the mailbox from this point.
2. **Create the registration and its generation,** and test every accepted, still unacknowledged Event in the mailbox against the wait ([which Events can end a wait](#which-events-can-end-a-wait)). If any qualifies, retire the registration at once, and record readiness caused by an Event. The next state is `READY`.
3. **Otherwise, look at the deadline,** if there is one. Compare it with **one accepted-time observation** for this transaction. It is due when `now >= deadline`. If it is due, retire the registration, create its one timeout Event, and record readiness caused by the deadline. The next state is `READY`.
4. **Otherwise store `WAITING`,** the live generation and its deadline.

These are ordered evaluations, not four commits that can be observed separately.

**What it commits.** Together with the rest of the Outcome, one of three results: `READY` with an eligible Event, `READY` with a timeout Event, or `WAITING` with a live registration. [Ending a wait](#ending-a-wait) lists the facts of the first two.

The rules that follow from it:

- An eligible Event that was already accepted wins over a deadline that is already due. That path creates no timeout.
- The current batch cannot end the wait it just registered, because step 1 acknowledges it first.
- Step 2 applies to a wait with only input classes too.
- An expired `WAITING` state is never stored.
- A wait whose answer is already in the mailbox never reaches `WAITING`.
- A generation belongs to the registration, not to the thing awaited. A later, similar wait is a new generation, even for the same outside work. So the Kernel can recognize what was made for an earlier registration, above all a timer, after that registration was replaced.

### What a wait may name

Sketched, not as a wire schema:

```text
wait
  dependency alternatives      [ { correlation: "publish-P" } ]      any one may match
  declared input classes       [ "editor-correction" ]               a kind of application input
  deadline                     optional
  generation                   this registration
```

A **dependency alternative** either names an Effect ([waiting for an Effect](#waiting-for-an-effect)) or supplies a nonempty subset of these fields:

| Field | Allowed test |
| --- | --- |
| Event identity | Equal to one exact identity |
| Kind | Equal to one kind, or a member of a nonempty finite set of kinds |
| Correlation | Equal to one exact correlation |

- Every field an alternative supplies must match. Any one matching alternative can qualify an Event.
- Invalid: an empty alternative, and an empty set of kinds.
- Unsupported: selectors on the payload, labels as extra fields, ranges, prefixes, regular expressions, arbitrary predicates, negation, and requiring all of several alternatives.

A **declared input class** names a kind of ordinary application input that may end this wait. It matches a class by equality.

- The two lists are separate kinds of rule, because they treat trust differently ([which Events can end a wait](#which-events-can-end-a-wait)). There is no third list. No entry waits on work local to the Runtime.
- One wait can hold both lists. A wait is not a general publish-and-subscribe service.
- Any later extension for subscribing to peers needs explicit versioning, and refuses semantics it does not support.

Being well formed is about structure. It is **not a test that the wait can ever end**.

- An alternative that names an application-input kind or a timeout kind is valid and inert: it can never match. It still counts as an entry. So a well-formed wait with only inert alternatives and no deadline can wait without end.
- The Kernel does not infer what the Runtime meant, and does not promise to prevent deadlocks.

### Waiting for an Effect

A dependency alternative can name one of this Execution's own Effects.

- An Effect proposed in the same Outcome is named by its [proposal key](effects.md#terms). Acceptance binds that name to the Effect ID.
- An Effect accepted from an earlier Outcome is named by the Activation that proposed it together with its proposal key. The Runtime knows both. A name that fits no accepted Effect of this Execution refuses the Outcome.

It matches every Event that tells this Execution how the Effect ended, or what became known about it later. A step on the way ends no wait:

| The Effect | Events that match | Steps that end no wait |
| --- | --- | --- |
| Names an operation | The action closed without an action attempt: refused at admission, turned down by the approver, expired or withdrawn. The result of an action attempt, "unknown" included. What became known after an unknown, through [reconciliation](effects.md#reconciling-an-unknown-result), a late answer or [a person's report](effects.md#what-a-person-can-report), "nobody can tell" included | The approver's yes. The admission |
| Asks a person | The answer. The request was refused before it opened, or it expired | The request opens, or is shown |
| Creates a child | The child's terminal result. The creation was refused | The child is created |
| Sends a message that asks for no reply | The destination's mailbox accepted it. The send was refused | |
| Sends a message that asks for a reply | The reply. The send was refused | The destination's mailbox accepted it |

- Only Events that are still unacknowledged can match. So a wait for an Effect whose result the Runtime has already accounted for can be ended only by something new about that Effect.
- If something else ends the wait first, such as a message, the Effect stays as it is. The Runtime names it again in its next wait if it still needs it.

**Cases.**

| Situation | Answer |
| --- | --- |
| A3 proposes the publication, and waits for it | The editor's yes does not end the wait. The publication's result does. So does the editor's no |
| The agent proposed an email that waits for a person's yes, and its wait names the email and the visitor's messages | A message ends the wait. The email goes on waiting for its yes. The agent's next wait names both again |
| The result was accepted before the Runtime declared that it waits for it | The result stayed in the mailbox. Registration finds it, and the Execution goes straight to `READY` |
| Waiting for child C and for an application's correction | A dependency on the child's creation Effect, plus a correction input class |
| Waiting for a peer's question | A dependency on a message from that peer |
| "Continue when the editor replies" | A wait with only an input class |
| A dependency alternative with `kind: external.input`, and nothing else | Never ended by ordinary application input |

**Open choices.** How an input class is spelled.

## Ending a wait

**When it applies.** An Execution is `WAITING`, and an Event is accepted for it, its wait's deadline expires, or it is cancelled. Registration itself can also end a wait at once ([registering a wait](#registering-a-wait)).

**What the Kernel checks, in order.**

1. **The generation is live.** It is live exactly while the Execution is `WAITING` under it. A timer for a retired or replaced generation does nothing. An Event accepted while the Execution is `READY` or `RUNNING` ends nothing, and changes no batch already reserved.
2. **For an Event: it is eligible,** by its source category first and then by the selectors of that category ([which Events can end a wait](#which-events-can-end-a-wait)).
3. **For the deadline: it is due.** Expiry creates at most one timeout Event for each generation. A timer that fires more than once creates no second Event and no second readiness.

**What it commits.** Each trigger commits its facts together:

| Trigger | Facts committed together | The next batch must contain |
| --- | --- | --- |
| Registration finds an eligible Event in the mailbox | The accepted Outcome, the wait created and retired, readiness caused by the Event | The earliest eligible Event |
| An eligible Event is accepted while `WAITING` | The Event in the mailbox, the wait retired, readiness caused by the Event | The earliest eligible Event |
| Registration finds no eligible Event, and the deadline is due | The accepted Outcome, the wait created and retired, a timeout Event, readiness caused by the deadline | That timeout Event |
| The live generation expires | A timeout Event, the wait retired, readiness caused by the deadline | That timeout Event |
| The Execution is cancelled, also by its own deadline | What [cancelling an Execution](lifecycle.md#cancelling-an-execution) states. No readiness, and no further Activation | There is none |

The rules that follow from it:

- Whatever ends a wait retires the **entire** registration, not only the selector that matched. No partial "dependency satisfied" flag survives.
- If work is still needed, the Runtime registers it again in its next Outcome, under a new generation. Only the Runtime knows what a partly satisfied wait means.
- Only retiring a live or newly created registration creates wait-ended readiness.
- A wake belongs to the Event's acceptance at its destination. A child's [routing obligation](children.md#routing-a-childs-result), its recorded duty to deliver its result later, cannot wake the owner on its own. Durable routing may bridge the two transactions.
- Generations fence what a wait created, such as its timer. They do **not** fence ordinary authenticated results. A late result stays an accepted fact in the mailbox, and can match a later wait that names it.

### Which Events can end a wait

| Source category | Eligible exactly when |
| --- | --- |
| Ordinary application input | At least one declared input class matches |
| Kernel timeout Event | Never by matching. Expiry makes it a mandatory member of the next batch |
| Every other trusted Kernel Event: a settlement, a child's result, a peer's message and so on | At least one dependency alternative matches |

- A kind cannot change the category. A dependency alternative cannot let application input through, and an input class cannot match a peer's message or a settlement.
- Application input is untrusted and freely shaped. If it could satisfy a dependency alternative, any caller who learned a correlation could imitate a service's settlement and end a wait meant for the real one.
- Events the Kernel created or routed are already trusted, so their selectors can safely use identity, kind and correlation. Deciding by the path keeps the two apart even when the payloads are identical.

### What a timeout Event says

- It says that one wait generation expired, and nothing else. The outside work may have succeeded a moment later, may have failed, or may be in an unknown state that only [settlement or reconciliation](effects.md#settling-an-action-attempt) can resolve.
- It has a stable identity, a destination, a distinct timeout class, an exact correlation to its generation, and trusted timer provenance. It is acknowledged, disposed of and ordered like every other Event.
- No caller sent it. So it has no request key, and no [stored answer](requests.md#answering-a-repeated-request) for a caller.

**Cases.**

| Situation | Answer |
| --- | --- |
| Result R ends the live wait before its timer is accepted | The timer is stale. No timeout Event exists |
| The timeout was accepted first, and R arrives later | R does not retract it. Both facts stay, and neither shows that the outside work failed |
| R arrives while the Runtime handles an earlier wake | R waits in the mailbox. If the next Outcome's wait names it, the Execution is `READY` again at once |

**Open choices.** What triggers expiry for a live wait, such as a host that fires a timer ([deadlines](exchange.md#who-decides-when-to-dispatch)).

## Selecting the batch

**When it applies.** The Kernel prepares an Activation for a `READY` Execution. While an Execution is `WAITING`, nothing is dispatched and no batch is selected.

**What the Kernel checks, in order.**

1. **Why the Execution is ready.**
   - *Ordinary readiness:* it was just created, or its Runtime's `continue` was accepted. Go to step 2.
   - *Wait-ended readiness:* a wait just ended. [The batch after a wait](#the-batch-after-a-wait) applies instead of step 2.
2. **Take the unacknowledged Events in accepted order,** up to the bound.

**What it commits.** The reservation of exactly these Events, as part of the [dispatch intent](exchange.md#sending-an-activation). It consumes the readiness. It acknowledges nothing.

The rules that follow from it:

- A batch is a set the Kernel can list, not "everything since position N". So a later Outcome can be checked against it exactly.
- The implementation chooses the bound. It is at least one: a batch that could carry nothing could never tell a woken Execution what woke it.
- A batch may be empty in one case: the Runtime proposed `continue`, and nothing is queued. A batch that follows a wait is never empty.
- If the send fails, the host dies or the Runtime never answers, the Events are still unacknowledged. The same exchange can be delivered again unchanged.
- Readiness survives a crash between the moment it is recorded and the dispatch. That dispatch may happen a moment later, after a restart, or on another [Kernel Worker](../17-where-it-runs.md).
- Readiness does not accumulate, and never spans two exchanges. A redelivery or a takeover does not bring it back, because both use the batch already pinned.
- An accepted terminal decision, such as a cancellation, can suppress the dispatch entirely.

### The batch after a wait

Wait-ended readiness holds the retired selectors and, after an expiry, the timeout Event. That stops an Execution from being woken for one thing and handed another. The candidates are the Events that are unacknowledged **at reservation** and eligible under the retired wait, plus the timeout Event after an expiry. The Kernel:

1. **Keeps the mandatory member:** the earliest accepted eligible Event after a wake by an Event, or the exact timeout Event after an expiry.
2. **Fills the remaining capacity** with the earliest accepted of the other candidates.
3. **Presents the batch in accepted order,** whichever member was mandatory.

- Events that are not eligible are never candidates, even when there is room.
- A retired selector is finished, not paused. Its one remaining job is to filter this batch. Nothing can be sent to it, and nobody can ask it whether a dependency is still open. That answer is in whatever the Runtime registered last.
- The next `continue` gives ordinary readiness. Another `await` is a new registration, even if it is word for word the same.
- An implementation may store the candidates instead of testing the selectors at reservation, if the result stays the same, including for eligible Events that arrive after the wake. A list made at the wake and left to go stale is not enough.
- It may also sort all candidates by accepted order and keep the first that fit. On every history that can occur, that picks the same batch: registration looks at queued Events before it creates a timeout, and an eligible arrival ends a live wait before any timer can. So every eligible Event beside a timeout was accepted after it. The mandatory rule still holds.

**Cases.** U is older input that is not eligible. E1 and E2 are eligible, accepted in that order. T is a timeout Event, and R an eligible result accepted after it.

| Situation at reservation | Batch | Still queued | What it shows |
| --- | --- | --- | --- |
| Ended by an Event, bound 1, U, E1 and E2 present | E1 | U and E2 | With room for one, the earliest eligible Event travels |
| Ended by an Event, bound 3, U and E1 present | E1 | U | Spare room makes nothing eligible |
| E2 arrives after the wake and before reservation, bound 2 | E1, E2 | U | The selectors are tested at reservation, not at the wake |
| Ended by expiry, bound 1 | T | R and U | The timeout travels although it matches nothing |
| Ended by expiry, bound 2 | T, R | U | Which member must be present, and the order of the batch, are separate rules |
| A cancellation is accepted before reservation | None | Nothing | Every unacknowledged Event gets a terminal disposition, and no Activation is dispatched |

**Open choices.** The bound.

## Acknowledging a batch

**When it applies.** The Kernel [accepts an Outcome](exchange.md#accepting-an-outcome). Nothing else acknowledges an Event.

**What the Kernel checks.** Nothing beyond the checks of that acceptance.

**What it commits.** An acknowledgment for every Event of the reserved batch, not only for those the Runtime used.

The rules that follow from it:

- An acknowledgment answers one question: has the Runtime taken this Event into its accepted state? It does not say that the Runtime did what the Event asked. To know that, the Kernel would have to read progress it does not interpret, or a model's prose.
- A Runtime that does not want to act on an Event yet records that in its own progress. It carries the Event forward, or notes that it refuses what the Event asked for. The Event is acknowledged either way.
- An Event ends with exactly one of two dispositions: acknowledged or terminal. There is no "rejected" disposition for one Event.
- A terminal disposition never passes for an acknowledgment. One says that the Runtime accounted for the Event. The other says that nobody ever will.

**Cases.**

| Situation | Answer |
| --- | --- |
| An Event was left out of the batch | It stays unacknowledged when that batch's Outcome is accepted. A later batch can carry it |
| Someone reads the Execution's output or its result | That only observes it. It acknowledges nothing and sends no message |

**Open choices.** None.

## Opening a human input request

**When it applies.** An accepted Outcome carries an Effect that asks a person for input.

**What the Kernel checks, in order.**

1. **The form of the request.** It fixes:
   - the response schema and its revision, which cannot change;
   - who is eligible to respond;
   - an expiry, if one is used;
   - the requesting Execution;
   - one resume owner, so that no second form can resume the same work.
2. **Admission.** [Admission](effects.md#admitting-an-action-attempt) authorizes the request, or refuses it. Permission to create or disclose the request is separate from being eligible to answer it.

**What it commits.** Exactly one open request. It is stored durably, so it can be found again for as long as the deployment's [retention](evidence.md#retaining-records) keeps it. If admission refuses, no request opens, and the Kernel records an Event that says so. Otherwise a wait for the answer could wait without end.

The rules that follow from it:

- A question to a person is a durable request with one owner, not a callback. The same question never turns into two forms that could each resume the work.
- The Outcome that asks the question can also register the wait for its answer.
- How the request is shown to people belongs to the application's interface and authentication. The form a person sees is a view of the request. Showing it again creates no new request. It is no response, and no sign that the Runtime processed anything.

**Cases.**

| Situation | Answer |
| --- | --- |
| An agent framework has its own form for asking a person | It keeps one owner, the one that resumes it. The Driver never creates a second form that could resume the same work |
| That form can be matched or queried durably | The [Driver](../02-who-writes-the-report.md) can map it onto a Kernel wait |
| It cannot | The Driver can keep polling natively while the Execution stays `RUNNING` |

**Open choices.** None.

## Answering a human input request

**When it applies.** Someone answers a human input request, or the request expires.

**What the Kernel checks, in order.**

1. **The responder** is authenticated and eligible. Anyone else is refused.
2. **A repeat.** An exact repeat of a response returns its [stored answer](requests.md#answering-a-repeated-request) or its disposition, within [retention](evidence.md#retaining-records). The same response identity with changed content is refused.
3. **The request is open.** A new response after it closed or expired is refused.
4. **The response fits the schema.** One that does not is refused, and the request stays open.

**What it commits.** Either in one atomic step, or through a routing obligation that is safe to repeat:

- the response, bound to a stable identity and its content;
- the request, closed;
- the request's dependency, settled;
- the resulting Event, with the readiness it creates.

When a request expires, the Kernel closes it and records an Event that says so.

The rules that follow from it:

- Ordinary application input cannot settle the request.
- An answer is an observation. It is not [exact consent](../05-the-editor-approves.md), the yes a person gives to one exact action.
- A restart reconstructs the same request.
- Cancelling the Execution, or a terminal disposition, closes or abandons its pending requests under policy. A late response does not reopen the Execution.

**Cases.**

| Situation | Answer |
| --- | --- |
| The wait times out first | That alone does not close the request. A later accepted response can end a later wait that names the request. It cannot revive the old generation |
| A person sends a second, different answer | Refused. The first answer closed the request |
| A conversation produces output and waits many times | One Execution can do that. An application may instead create one Execution for each turn, and group them into a session outside the Kernel. Neither choice silently renews authority or spending limits |
| An application wants a session to go on after its Execution has ended, or with another blueprint version, such as one with a newer model | It creates a new Execution and gives it what it chooses from the old one, such as the earlier messages and which actions were carried out. When to do that, and with which version, is the application's choice. The old Execution keeps the version it was created with. As in [restarting from input](recovery.md#restarting-from-input), none of its grants, consent or action idempotency keys come along |
| The old Execution of that session is still open, and its email waits for a person's yes | The email belongs to the old Execution, and can still be decided there. An agent in the new Execution cannot [withdraw](effects.md#withdrawing-an-action) it. An application that wants to avoid this goes on in the old Execution until the email is decided or withdrawn |

**Open choices.** None.

## Rules for the mailbox

- Each disposition is a fact about one Event. No single cursor marks "everything before here has been handled". So no Event is marked handled because a newer one was.
- The mailbox is not a transport queue. It is the accepted record of what has been addressed to this Execution, so it survives restarts.
- Reading the mailbox acknowledges nothing and changes nothing.
- A mailbox has a declared capacity. [Sending input](requests.md#sending-input-to-an-execution) owns the refusal of input beyond it, and of new input to an Execution that has ended.
- Late evidence that is still permitted after the end follows [lifecycle](lifecycle.md#ending-with-work-outstanding).

## Rules for what `WAITING` means

- `WAITING` is the Kernel's bookkeeping about dispatch, not a report about a process. The Kernel sends no further Activation until the wait ends.
- A Runtime that waits for its own model call is not `WAITING`. The Kernel has no record of that call.
- `WAITING` neither requires nor shows that the Runtime has stopped. A Runtime may keep working during a wait. The Kernel cannot see that work, does not record it, and does not notice if it dies.
- That work enters the Kernel's record only through an accepted Outcome, and an Outcome answers an Activation. So until the wait ends, it cannot save progress, commit an Emission or ask for an Effect. The next Activation starts from the last accepted progress, whatever the Runtime did meanwhile.
- Input is a separate path. If that work finds something that should not wait, a caller allowed to [send input](requests.md#sending-input-to-an-execution) can send input of a class the wait names. The Kernel treats it like any other application input.
- A deployment never infers from `WAITING` that a Runtime has stopped. One that shuts workers down during a wait says so in its published settings.
- Waiting holds no Kernel resource open. No store lock survives an external call or a human wait, and a stored wait needs no worker standing over it.
- Native resources are another matter. A Runtime's own connection, process or provider slot may stay occupied. That is the Runtime's and the deployment's concern.
- A wait for a person may last indefinitely. What is stored for it, and any work that runs without a person, still stay bounded.
- Work being asynchronous does not by itself share capacity fairly between callers, or limit load. Those are promises a deployment makes in its published [settings and limits](../17-where-it-runs.md).

## Rules for the three clocks

| Clock | The question it bounds | What expiry does |
| --- | --- | --- |
| Wait deadline | How long one registration of a wait stays open | Ends that wait, with a timeout Event |
| Execution deadline | How long the logical Execution may live | Sends the Execution into ordered [cancellation](lifecycle.md#cancelling-an-execution) |
| [Scheduler lease](../11-a-machine-restarts.md) | How long one worker's exclusive claim on advancing the Execution lasts | Lets [recovery](recovery.md#deciding-permission-before-replacing-work) inspect the claim and, if warranted, reassign it |

- These are the three clocks the Kernel's own rules turn on, not every timer in a deployment. A Driver's heartbeat, a provider's call timeout, a request's expiry and a cleanup schedule can run beside them. None inherits what the three mean.
- The three mean different things. No implementation serves two of them from one field.
- How they are represented is left to the implementation: units, precision, where the current time comes from, and whether a lease is renewed by heartbeat or runs a fixed term.

### Wait deadline

- Its expiry proves that one wait generation ran out of time, and nothing else. It does not prove that the person refused, that the service failed, or that the outside work is dead. The Runtime decides what the timeout means.
- It is checked only at registration, and while its generation is live in `WAITING`.

### Execution deadline

- An [Execution deadline](../08-finishing.md) can be set when the Execution is [created](requests.md#creating-an-execution). Afterward only the application can [change it](lifecycle.md#changing-an-execution-deadline).
- Its expiry is a cancellation, not a wake. It runs through the same control path as an application's cancellation request. So it is ordered against [Outcome acceptance](exchange.md#accepting-an-outcome) the same way: whichever decision the Kernel accepted first wins outright.
- It creates no timeout Event and leads to no further Activation. An Execution that was `WAITING` ends as `CANCELLED`, not `READY`.

### Scheduler lease

- Its expiry proves only that time passed. A dead worker and a slow one that is still writing look the same.
- So expiry makes inspection and reassignment *eligible*. It decides nothing by itself.
- It does not replace the [attempt token](exchange.md#rules-for-the-attempt-token), which says whose Outcome may be accepted. Only an accepted takeover does that.
- It does not license replacing native work. [Deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work) needs a guarantee from the Driver, and a lapsed timer cannot supply one.
- Treating expiry as proof is a guess about a process that may still be running. [Shared mutation](hosts.md#rules-for-shared-mutation) states what a wrong guess costs.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| Something arrives and is refused | Never an Event |
| Input that calls itself a settlement or a timeout | Application input. The path decides, never the content |
| A wait that names nothing | Malformed, even with a deadline. The Outcome is refused |
| A wait that can never end | Accepted if it is well formed |
| `await`, and an eligible Event is already in the mailbox | `READY` at once, even if the deadline is due too |
| `await`, no eligible Event, and the deadline already due | `READY` at once, with a timeout Event |
| `await`, and neither | `WAITING` |
| A wait names an Effect | Ended by the Effect's end, or by news about it. Not by a yes, an admission, a child's creation or the delivery of a question |
| Any eligible Event | Retires the whole wait. The Runtime registers again what it still needs |
| An eligible Event while `READY` or `RUNNING` | Stays in the mailbox. A later wait that names it finds it |
| A timer for a wait that has ended | Does nothing |
| A wait expired | Says that time passed. Nothing about the outside work |
| Batch after `continue` | Unacknowledged Events in accepted order, up to the bound. May be empty |
| Batch after a wait | What ended the wait, plus other Events the wait named. Never empty |
| An accepted Outcome | Acknowledges its whole batch, used or not |
| A failed send, a dead host | Acknowledges nothing |
| A question to a person | One durable request, however often it is shown |
| A second, different answer, or one after the request closed | Refused |
| An answer to a question | An observation, never consent |
| `WAITING` | No Activation is sent. Says nothing about whether the Runtime stopped |
| Execution deadline passed | Cancellation, not a wake |
| A lapsed lease | Recovery may look. Nothing is decided yet |
