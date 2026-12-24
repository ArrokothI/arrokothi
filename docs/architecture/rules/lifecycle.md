# Rules: states and finishing

This page states the exact decisions behind the states of [chapter 3, Waiting for the editor](../03-waiting-for-the-editor.md), and behind [chapter 8, Finishing](../08-finishing.md): moving an Execution between states, cancelling it, changing its deadline, answering an Outcome that lost to a cancellation, accepting completion, and ending with work outstanding. The three clocks, the Execution deadline among them, are in [input, waits and time](waits.md#rules-for-the-three-clocks).

## Terms

| Term | Meaning |
| --- | --- |
| Lifecycle state | One of the six [states](../03-waiting-for-the-editor.md) an Execution is always in: `READY`, `RUNNING`, `WAITING`, `COMPLETED`, `FAILED` or `CANCELLED`. |
| Terminal state | `COMPLETED`, `FAILED` or `CANCELLED`. The other three are live. |
| Cancellation | A Kernel control that ends an Execution as `CANCELLED` ([chapter 8](../08-finishing.md)). |
| Cancellation fence | The recorded line after which the Kernel accepts no new progress and admits no new action, because it accepted a cancellation. |
| Native interrupt | The Runtime framework's own way of stopping. |
| Required work | The mediated actions and children an Execution owns ([terms](children.md#terms)). |
| Known disposition | A required action's or child's end state is known. |
| Transfer | Handing responsibility for outstanding work to a named durable owner that explicitly accepts it ([chapter 8](../08-finishing.md)). [Detachment](children.md#detaching-a-child) is the transfer of a child. |
| Abandonment | An explicit policy decision to give up outstanding work ([chapter 8](../08-finishing.md)). |
| Operational marker | An implementation's own bookkeeping that shows a cancellation as pending or applied. |

## Moving an Execution between states

**When it applies.** Every time the Kernel accepts a decision about an Execution.

**What the Kernel checks, in order.**

1. **An accepted Kernel decision.** Only creation, a dispatch intent, an Outcome acceptance, a wake or expiry, or a cancellation control moves an Execution between states. Nothing a Runtime does on its own moves it. A Runtime only proposes.
2. **The transition.** The decision moves the Execution as this table states.

| From | Accepted decision | To |
| --- | --- | --- |
| (no Execution yet) | One atomic [creation](requests.md#creating-an-execution), with the initial input | `READY` |
| `READY` | The [dispatch intent](exchange.md#sending-an-activation) for the next Activation | `RUNNING` |
| `RUNNING` | An Outcome proposing `continue` | `READY` |
| `RUNNING` | An Outcome proposing `await` | `WAITING`, or `READY` if the wait ends at once |
| `RUNNING` | An Outcome proposing `complete` | `COMPLETED` |
| `RUNNING` | An Outcome proposing `fail` | `FAILED` |
| `WAITING` | An eligible Event, or expiry of the current wait's deadline | `READY` |
| Any live state | A cancellation control | `CANCELLED` |

An *eligible* Event is one that matches what the wait declared it can be woken by ([which Events can end a wait](waits.md#which-events-can-end-a-wait)). The *current* wait's deadline is the deadline of the wait registration that is live now, not of an earlier one.

```mermaid
stateDiagram-v2
  [*] --> READY: atomic creation with initial input
  READY --> RUNNING: dispatch intent
  RUNNING --> READY: continue, or await whose wait ends at once
  RUNNING --> WAITING: await
  RUNNING --> COMPLETED: complete
  RUNNING --> FAILED: fail
  WAITING --> READY: eligible Event, or current wait deadline expires
  READY --> CANCELLED: cancellation
  RUNNING --> CANCELLED: cancellation
  WAITING --> CANCELLED: cancellation
```

**What it commits.** The new state, in the same decision that causes it.

The rules that follow from it:

- `RUNNING` means an Activation is unresolved: the Kernel recorded its dispatch intent and has accepted no Outcome for it. It does not mean a process is healthy.
- A process that dies is not an accepted decision, so the Execution stays `RUNNING`.
- Work lost that way can stay visibly [recovery-held](recovery.md#deciding-permission-before-replacing-work). It is still `RUNNING`, held with a reason that those allowed to inspect the Execution can read, because no way of continuing it can be shown to be safe.
- `WAITING` exists only for an accepted dependency the Runtime declared on something the Kernel can observe ([what a wait means and holds](waits.md#rules-for-what-waiting-means)).
- [Registering a wait](waits.md#registering-a-wait) decides whether an accepted `await` leads straight to `READY` instead, for example when what the wait needs is already in the mailbox.
- A terminal state never reopens.
- Running the same work again on purpose creates a new Execution, with a new ID. It does not move the old one out of its terminal state. [Recovery and re-execution](recovery.md#restarting-from-input) says how the new one points back at the old one.

**Cases.**

| Situation | Answer |
| --- | --- |
| The machine running the agent dies during A2 | Week 37 stays `RUNNING`. A crash is not an accepted decision |
| The agent waits on its own model call | Week 37 stays `RUNNING`. It declared nothing to the Kernel |
| Chapter 3's variation: the editor's correction is already in the mailbox when A1's Outcome is accepted | Week 37 goes from `RUNNING` straight to `READY` |
| A terminal Execution receives new ordinary input | Refused ([sending input](requests.md#sending-input-to-an-execution)) |

**Open choices.** None.

## Cancelling an Execution

**When it applies.** The Kernel accepts a cancellation control: an application's cancel request, or the expiry of the [Execution deadline](../08-finishing.md), which uses the same control path.

**What the Kernel checks, in order.**

1. **Order against Outcome acceptance.** The Kernel orders accepting the cancellation against accepting any Outcome. Whichever it accepts first wins outright. The two never partly overlap.
   - It never orders them by submission time, which it cannot trust or even observe consistently. It never orders them by the moment the work physically stops, which may never come.
2. **The state the cancellation meets.**
   - A live state: the cancellation applies.
   - A terminal state, because an Outcome won first: the cancellation reports that result and changes nothing.

**What it commits.**

- `CANCELLED`;
- the cancellation fence, at once. From then on the Kernel accepts no new progress and admits no action;
- the closing of every action of this Execution that was not yet admitted, with the cancellation as the reason ([decision of 2026-12-24](../../plan/roadmap.md#what-version-1-promises)). One that waits for a person's yes stops waiting. A later decision about it [is refused](authority.md#recording-an-approvers-decision).

The cancellation control path also gives every unprocessed Event a [terminal disposition](waits.md#rules-for-the-mailbox), and ends any live wait ([what each way of ending a wait commits](waits.md#ending-a-wait)).

The rules that follow from it:

- The Kernel requests a native interrupt. It does not wait for the Runtime to cooperate. Stopping the native work may happen later.
- A cancellation is independent of the Execution's mailbox. It is not an input queued for the Runtime to read.
- If the Outcome won, its whole atomic result stands. A later cancellation acts on the state that result left, if that state is live.
- If the cancellation won, every new losing Outcome is rejected in full, whatever its next step: `continue`, `await`, `complete` or `fail` ([answering an Outcome that lost to a cancellation](#answering-an-outcome-that-lost-to-a-cancellation)).
- Physical termination, child cancellation, compensation and cleanup each follow separately declared policies. `CANCELLED` cannot promise that any of them succeeded.
- An implementation may keep an operational marker. The marker cannot delay the fence. It cannot install the losing Outcome's progress. It adds no lifecycle state.

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 8's variation: the application cancels week 37 while A4's completion is being accepted | If the Kernel accepts the cancellation first, week 37 is `CANCELLED` and A4's Outcome is rejected in full. If it accepts the Outcome first, week 37 is `COMPLETED`, and the cancellation reports that result |
| Chapter 8's variation: Friday 18:00 passes before week 37 ends | The Kernel cancels week 37 through the same path ([Execution deadline](waits.md#execution-deadline)) |
| An email waits for a person's yes, and the application cancels the Execution | The email is closed and never sent. It no longer waits for approval, and a later yes is refused, with the cancellation as the reason |
| An action was admitted before the cancellation | It may still execute. Cancellation undoes nothing in the world. The action keeps its evidence and its owner ([who answers for an action](effects.md#who-answers-for-an-action)) |

**Open choices.** None.

## Changing an Execution deadline

**When it applies.** The application asks for a new [Execution deadline](../08-finishing.md) for an Execution: a later one, an earlier one, or none ([decision of 2026-12-24](../../plan/roadmap.md#later)).

**What the Kernel checks, in order.**

1. **The caller holds this power** for this Execution. It is a [power](authority.md#establishing-who-is-asking) of its own. A caller that may not see the Execution gets the same answer as for one that does not exist. The Execution itself never holds this power: no part of an [Outcome](../02-who-writes-the-report.md) can ask for a new deadline.
2. **Answer a repeat** under [the rule every repeated request follows](requests.md#answering-a-repeated-request).
3. **The Execution has not ended.** The Kernel orders the change against a cancellation, the one from the old deadline included. Whichever it accepts first counts. An Execution that ended never reopens.
4. **The new time lies in the future.** A time that has passed is refused. A caller that wants to stop the work now [cancels](#cancelling-an-execution) it.

**What it commits.** The new deadline, or that there is none; the old one, with who changed it; and the request identity, its fingerprint and the stored answer.

The rules that follow from it:

- Only the newest accepted deadline can cancel the Execution. A timer that was set for an older one does nothing.
- The change wakes nothing and creates no Event. A current Activation goes on under the same token.
- Wait deadlines, the expiry of a yes, spending caps and the deadlines of [children](children.md) are separate limits, and stay as they are.
- The create request keeps its content. Its exact repeat still returns its stored answer, and does not bring the old deadline back.

**Cases.**

| Situation | Answer |
| --- | --- |
| An email still waits for a person's yes, and the deadline is an hour away | The application can set a later deadline. Otherwise the deadline cancels the Execution, and the email can no longer be sent |
| An agent writes "I need two more days" | Text. It changes no deadline. The application may read it and decide |
| The old deadline has passed, and the Kernel has not yet accepted the cancellation | The change can still be accepted first, and then the Execution goes on |

**Open choices.** None.

## Answering an Outcome that lost to a cancellation

**When it applies.** The Kernel accepted a cancellation before an Outcome for the same Execution.

**What the Kernel checks.** The Outcome meets the cancellation fence among the exchange checks of [accepting an Outcome](exchange.md#accepting-an-outcome), step 3, and is rejected in full.

**What it commits.** A record of the losing proposal, holding:

- its Execution, its Activation, the Runtime attempt it came from, and its base progress revision;
- its content, compared by its [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) canonical bytes;
- the classification `cancellation/terminal-conflict`;
- the reason "cancellation accepted before Outcome acceptance".

The rules that follow from it:

- An exact, authenticated retry of the losing Outcome returns the same recorded rejection. This holds even after the cancellation's later steps, such as the native interrupt, are done.
- The retry never manufactures an acceptance.
- [Retention](evidence.md#retaining-records) expiry never removes the terminal fence.
- The losing Outcome's reserved batch stays unacknowledged. The cancellation control path gives each of its unprocessed Events a terminal disposition, which records that the Execution ended before anything processed it.

**Cases.**

| Situation | Answer |
| --- | --- |
| An Outcome accepted before the cancellation is retried | A different case. The retry gets its stored answer and changes nothing ([accepting an Outcome](exchange.md#accepting-an-outcome), step 2) |

**Open choices.** None.

## Accepting completion

**When it applies.** An Outcome proposes `complete`. These are the completion checks within the content checks of [accepting an Outcome](exchange.md#accepting-an-outcome), step 3.

**What the Kernel checks, in order.** `complete` is a claim that nothing this Execution is responsible for is still outstanding. The Kernel checks the claim against its own records, not against the Runtime's memory.

1. **No new Effects.** An Outcome proposing completion proposes no new [Effect](../04-publishing-the-report.md).
2. **Every piece of required work has a known disposition.** Each required action and [child](../07-asking-others.md) this Execution owns has a known end state. Its relevant results are accounted for in Events that earlier accepted Outcomes acknowledged, or in this Outcome's batch. [Required work](children.md#terms) says which work counts.
   - Exception: responsibility for that work was explicitly transferred, or abandoned under policy.
   - Work approved but not yet dispatched is still pending.
   - Acknowledging an Event that reports an action's result as unknown is not [settlement](effects.md#settling-an-action-attempt). It cannot discharge the action.

An Outcome that fails either check is rejected in full ([when a proposal is rejected](exchange.md#when-a-proposal-is-rejected)).

**What it commits.**

- `COMPLETED`;
- the terminal result, with its output obligation ([accepting output](output.md#accepting-output));
- for a child, the routing of its result to its owner, or a durable routing obligation ([routing a child's result](children.md#routing-a-childs-result)).

The rules that follow from it:

- A Runtime that forgot a child it spawned cannot complete. Neither can one with an action whose result never came back. Each must first say what happens to that work.
- A child's failure can be accounted for without implying that the application succeeded. The Runtime decides what the failure means.
- An implementation may refuse arbitrary detachment. It may refuse until a durable recipient of that responsibility is defined: a named durable owner that accepts it.
- A deployment whose published settings support no Effects still enforces this check when it accepts an Outcome ([W12](../../plan/withdrawn.md#w12)).
- Delivering the result to someone outside may still be pending after completion ([rules for a channel adapter](output.md#rules-for-a-channel-adapter)).

**Cases.**

| Situation | Answer |
| --- | --- |
| Wednesday 09:00: A4 proposes completion with the page's address | The publication is settled, the *Sales figures* child completed, and the editor's request is closed. The Kernel accepts: week 37 is `COMPLETED` |
| Chapter 8's variation: the publication result is still unknown when A4 proposes completion | Rejected, unless responsibility for it was explicitly transferred to a named durable owner that accepted it, or abandoned under policy |
| An action was approved but not yet dispatched | Still pending, so it is not accounted for |
| The Outcome that proposes completion also withdraws an action that waits for a yes | Rejected. The action has no known disposition yet. The Runtime withdraws it first, and completes once the Event about it has arrived |

**Open choices.** None.

## Ending with work outstanding

**When it applies.** The Kernel accepts `fail`, or a cancellation, while external work is still unknown or required work is outstanding.

**What the Kernel checks.** Nothing beyond the ordinary checks for that Outcome or that cancellation. Failure and cancellation may go ahead while external work is still unknown.

**What it commits.** The terminal state. The Kernel keeps that work's evidence, and keeps its owner in the application for reconciliation or [supervision](children.md#ending-an-owner-while-a-child-is-live).

The rules that follow from it:

- Completion may not go ahead in the same situation, unless a named durable owner accepted responsibility for that work or policy explicitly abandoned it.
- After `fail`, an action that still waits for a person's yes stays open, unless the failing Outcome [withdrew](effects.md#withdrawing-an-action) it. A cancellation [closes it](#cancelling-an-execution).
- Late trusted evidence updates its original action record. It does not reopen the Execution or replace its terminal result ([settling an action attempt](effects.md#settling-an-action-attempt)).
- An owner that ends while a child is live follows [ending an owner while a child is live](children.md#ending-an-owner-while-a-child-is-live).

**Open choices.** None.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| Anything other than an accepted Kernel decision | Moves no Execution between states |
| A process dies | The Execution stays `RUNNING`; it may become recovery-held |
| The Runtime waits on its own call | The Execution stays `RUNNING` |
| Terminal state | Never reopens; running the work again creates a new Execution |
| Cancellation and an Outcome race | Whichever the Kernel accepts first wins outright |
| Cancellation accepted | `CANCELLED`, the fence at once, actions not yet admitted closed, a native interrupt requested, unprocessed Events given terminal dispositions |
| Cancellation meets a terminal Execution | Reports the result; changes nothing |
| A losing Outcome, or its exact retry | Rejected in full; the same recorded rejection |
| Execution deadline passed | The same cancellation path |
| The application asks for another Execution deadline | Accepted while the Execution has not ended and the new time lies in the future. Never on an agent's request |
| `complete` with a new Effect | Rejected |
| `complete` with required work not accounted for, transferred or abandoned | Rejected |
| An acknowledged unknown result | Does not discharge the action |
| `fail` or cancellation with work outstanding | Allowed; the evidence and the application owner stay |
| Late trusted evidence after the end | Updates the action record; the Execution stays ended |
