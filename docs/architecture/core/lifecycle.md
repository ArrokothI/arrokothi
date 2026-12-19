# Lifecycle, cancellation and completion

*Read first:* the [overview article](../../articles/overview.md), [Executions and who does the work](execution.md), [One exchange](exchange.md) and [Input, waits and time](input-and-waits.md).

This page owns the states of one [Execution](execution.md#execution) and the transitions between them. It also owns two rules about how an Execution ends. Cancellation is ordered against the Runtime's answers, so exactly one of the two wins. Completion is checked against the Kernel's records, so an Execution cannot complete while work it is responsible for is still outstanding.

## A first example

Take the weekly report from [Executions and who does the work](execution.md#a-first-example). The application creates the report's Execution with a first input. The Runtime drafts the report and waits for the editor. The editor's correction arrives, and the Runtime finishes the report.

Here is the same story as the Kernel records it, with the state each decision leaves the Execution in:

```text
Kernel accepts the creation, with the first input                 → READY
Kernel records the dispatch intent for Activation A1              → RUNNING
Kernel accepts A1's Outcome: progress saved, await the editor     → WAITING
Kernel accepts the editor's correction, an Event the wait matches  → READY
Kernel records the dispatch intent for Activation A2              → RUNNING
Kernel accepts A2's Outcome: complete, with the finished report   → COMPLETED
```

Every line is a decision the Kernel accepted. Two lines record a *dispatch intent*: the Kernel's record, made before sending, of exactly which Activation it is about to send. An Activation is the Kernel's question to the Runtime, and an Outcome is the Runtime's proposed answer. The editor's correction is an Event, an accepted input addressed to this Execution, and it matches what the wait declared it was waiting for.

Nothing the Runtime did moved the report from one state to the next until the Kernel accepted it. Before accepting `complete`, the Kernel also checked that nothing the report is responsible for was still outstanding. Here nothing was: the report requested no actions and created no other Executions.

Now suppose the application cancels the report while A2 is `RUNNING`, just as the Runtime submits its `complete` Outcome. The Kernel accepts one of the two decisions first, and that one wins outright. If it accepted the cancellation first, the report ends `CANCELLED`, and the `complete` Outcome is rejected in full. If it accepted the Outcome first, the report is `COMPLETED`, and the cancellation reports that result.

## Six states, moved only by accepted decisions

An Execution is always in one of six **lifecycle states**. Three of them are live, and three are terminal.

| State | What it means |
| --- | --- |
| `READY` | The Execution is due for its next Activation, which has not been dispatched yet. |
| `RUNNING` | An [Activation](exchange.md#activation) is unresolved: the Kernel has recorded its dispatch intent and has accepted no Outcome for it yet. |
| `WAITING` | An accepted Outcome declared a [wait](input-and-waits.md#wait-subscription-and-generation) for something the Kernel can observe, and the wait has not ended. |
| `COMPLETED` | The Execution ended with a result, after the Kernel accepted `complete`. |
| `FAILED` | The Execution ended without a result, after the Kernel accepted `fail`. |
| `CANCELLED` | The Execution ended because the Kernel accepted a cancellation. |

A **terminal state** is one of the last three: `COMPLETED`, `FAILED` or `CANCELLED`.

Every transition between states is caused by one accepted Kernel decision. That decision is a creation, a dispatch, an Outcome acceptance, a wake or expiry, or a cancellation control. Nothing a Runtime does on its own moves an Execution between states. A Runtime can only propose. The transition happens when the Kernel accepts the proposal.

| From | Accepted decision | To |
| --- | --- | --- |
| (no Execution yet) | One atomic creation, with the initial input | `READY` |
| `READY` | The dispatch intent for the next Activation | `RUNNING` |
| `RUNNING` | An Outcome proposing `continue` | `READY` |
| `RUNNING` | An Outcome proposing `await` | `WAITING`, or `READY` if the wait ends at once |
| `RUNNING` | An Outcome proposing `complete` | `COMPLETED` |
| `RUNNING` | An Outcome proposing `fail` | `FAILED` |
| `WAITING` | An eligible Event, or expiry of the current wait's deadline | `READY` |
| Any nonterminal state | A cancellation control | `CANCELLED` |

An *eligible* Event is one that matches what the wait declared it can be woken by. The *current* wait's deadline is the deadline of the wait registration that is live now, not of an earlier one.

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

### What RUNNING and WAITING do not say

`RUNNING` means an Activation is unresolved. It does not mean a process is healthy. A process that dies is not an accepted decision, so the Execution stays `RUNNING`. Work lost that way can remain visibly [recovery-held](state-and-recovery.md#recovery-and-re-execution): still `RUNNING`, held with a reason that those allowed to inspect the Execution can read, because no way of continuing it can be shown to be safe.

`WAITING` exists only for an accepted dependency the Runtime declared on something the Kernel can observe. A Runtime that is waiting on its own model call has declared nothing to the Kernel, so its Execution stays `RUNNING`.

An accepted `await` does not always lead to `WAITING`. [Registering a wait](input-and-waits.md#registering-a-wait) decides whether the `await` instead leads straight to `READY`, for example when what the wait needs is already in the mailbox.

### Terminal states never reopen

A terminal state never reopens. Running the same work again on purpose creates a new Execution, with a new identity. It does not move the old one out of its terminal state. [Recovery and re-execution](state-and-recovery.md#recovery-and-re-execution) describes how such a new Execution points back at the old one.

## Cancellation order

**Cancellation** is a Kernel control operation that ends an Execution as `CANCELLED`. It is independent of the Execution's [mailbox](input-and-waits.md#mailbox), where accepted inputs wait for the Runtime. A cancellation is not an input queued for the Runtime to read.

### Cancelling fences new progress at once

Accepting a cancellation request immediately fences new progress and new [action admission](actions.md#admission-and-physical-action-attempt). A *fence* is a recorded line after which the Kernel refuses a kind of change. From that moment, the Kernel accepts no new progress. It also admits no action, which means it authorizes no new attempt to carry one out.

Stopping the native work may happen later. The Kernel requests a native interrupt, the Runtime framework's own way of stopping. It does not wait for the Runtime to cooperate.

Expiry of an [Execution deadline](input-and-waits.md#three-clocks) uses this same control path. That deadline is the limit, set at creation, on how long the whole Execution may live.

### Whichever is accepted first wins

Cancellation can race an Outcome that is already in flight. The race needs one referee that leaves no ambiguity. So the Kernel orders the acceptance of the cancellation against [Outcome acceptance](exchange.md#outcome-acceptance).

It does not use submission time, or the moment the work physically stops. Submission time is not something the Kernel can trust, or even observe consistently. A physical stop may never come.

Whichever decision the Kernel accepts first wins outright. The two never partly overlap.

- If the Outcome wins, its complete atomic result stands. A later cancellation acts on the state that result left, if that state is nonterminal. If the result is terminal, the cancellation reports it.
- If cancellation wins, every new losing Outcome is rejected in full, whatever its next step: `continue`, `await`, `complete` or `fail`. No part of it is accepted.

[What a losing Outcome leaves behind](#what-a-losing-outcome-leaves-behind), in the exact rules, says what the Kernel records for the loser, how a retry of it is answered, and what happens to the Events it carried.

## Completion is an accounting check

`complete` is not a declaration of success that the Kernel takes on trust. It is a claim that nothing this Execution is responsible for is still outstanding. The Kernel checks that claim against its own records before accepting it.

So a Runtime that has forgotten a child it spawned cannot complete. Neither can one with an action whose result never came back. Each must first say what happens to that work.

### What a complete Outcome must account for

An Outcome proposing completion must meet two rules.

1. It proposes no new [Effects](actions.md#effect). An Effect is a request for an action that goes through the Kernel: the Kernel decides whether it may happen and records what came of it, and a trusted adapter performs it.
2. The required actions and [children](children-and-messages.md#child-and-ownership) this Execution owns have known dispositions: each one's end state is known. A child is an Execution created by another Execution, which owns it. [Child and ownership](children-and-messages.md#child-and-ownership) says which work counts as required. Their relevant results are accounted for in Events that earlier accepted Outcomes acknowledged, or in this Outcome's batch.

Exception to rule 2: responsibility for that work was explicitly transferred, or abandoned under policy.

Two situations look like accounting and are not.

- Work that was approved but not yet dispatched is still pending.
- An Event can report that an action's result is unknown. Acknowledging that Event is not [settlement](actions.md#settlement-and-reconciliation), the acceptance of authenticated evidence about what an action attempt did. It cannot discharge the action.

Three further points apply to the check.

- A child failure can be accounted for without implying that the application succeeded. The Runtime decides what that failure means.
- *Detachment* is the explicit transfer that the exception to rule 2 allows: it hands responsibility to another owner. An implementation may refuse arbitrary detachment. It may refuse until a durable recipient of that responsibility is defined, meaning a named durable owner that accepts it.
- A deployment whose [operating profile](hosts-and-resources.md#operating-profile-and-durability) supports no Effects still enforces the check when it accepts an Outcome.

### Failure and cancellation may leave work outstanding

Failure and cancellation may go ahead while external work is still unknown. Completion may not, unless a named durable owner has accepted responsibility for that work or policy has explicitly abandoned it. The Kernel keeps that work's evidence. It also keeps the work's owner in the application for reconciliation or supervision. *Reconciliation* queries or inspects existing external work, through a trusted path, to find out what actually happened. [*Supervision*](children-and-messages.md#finite-expansion-and-supervision) is the declared policy for a child that fails, and for a live child whose parent ends.

Late trusted [settlements](actions.md#settlement-and-reconciliation) update their original action records. They do not reopen the Execution. They do not replace its terminal result.

Physical termination, child cancellation, compensation and cleanup each follow separately declared policies. Compensation is a new authorized action meant to counter an earlier one. Logical cancellation, the `CANCELLED` state the Kernel records, cannot promise that all of them succeeded.

A parent can reach a terminal state while a child is still live. The parent's terminal transition preserves the owner responsible for the live child, and any follow-up obligation that supervision defines. It does not depend on a final callback from the parent's Runtime. Closing the parent's wait, or abandoning its interest in a reply, cannot erase the child's independent lifetime. Nor can it erase the reconciliation responsibility that remains with the application.

### What completion records

Completion records the terminal result together with its [output obligation](observing.md#emission-result-and-output-obligation). That obligation makes the result available for authorized reading and replay, for as long as retention allows.

An Execution may be a child whose result must be [routed to its parent](children-and-messages.md#children). That required routing commits with the completion, or as a durable routing intent: a [routing obligation](observing.md#observation-cursor-and-routing), the recorded duty to deliver the result later. It is not another Effect the Runtime proposes at completion.

External delivery, getting the result to someone outside, may still be pending after completion. If business success requires delivery, the Runtime must request that delivery as an action, and account for it, before completing.

## What this page does not cover

- How an Execution is created, and what creation fixes: [one atomic creation](requests-and-identity.md#one-atomic-creation).
- The order of checks when the Kernel accepts an Outcome: [Outcome acceptance](exchange.md#outcome-acceptance).
- Waits, wakes, deadlines and how the next batch is chosen: [Input, waits and time](input-and-waits.md).
- Recovery-held Executions, and starting work again as a new Execution: [Saved state and recovery](state-and-recovery.md#recovery-and-re-execution).
- Admission, settlement and unknown actions: [Actions on the outside world](actions.md).
- Children, ownership, detachment and supervision: [Children and messages](children-and-messages.md).
- Output obligations and external delivery: [Output, observation and evidence](observing.md).

## What to remember

- An Execution is in one of six states: `READY`, `RUNNING`, `WAITING`, and the terminal `COMPLETED`, `FAILED` and `CANCELLED`. Only an accepted Kernel decision moves it; a Runtime only proposes.
- `RUNNING` means an Activation is unresolved, not that a process is healthy. `WAITING` means an accepted, Runtime-declared wait on something the Kernel can observe.
- A terminal state never reopens. Doing the work again creates a new Execution with a new identity.
- Cancellation and an in-flight Outcome are ordered by which one the Kernel accepted first. If cancellation wins, the Outcome is rejected in full, and its exact retry gets the same rejection. If the Outcome wins, cancellation then acts on the state it produced, or reports the result if that state is final.
- `complete` is a claim the Kernel checks: no new Effects, and all required work accounted for. Acknowledging an unknown result does not account for it.

## Exact rules

This part gives what a cancellation leaves behind for a losing Outcome: its record, the answer to its retries, its batch, and any operational marker. A first reader can skip it.

### What a losing Outcome leaves behind

The Kernel records the losing proposal. The record holds:

- the proposal's scoped coordinates: its Execution, its Activation, its [writer epoch](exchange.md#writer-epoch) (the marker of which attempt may commit) and its base progress revision;
- its [canonical content](values.md#canonical-form), the one fixed byte form used to compare values exactly;
- the classification `cancellation/terminal-conflict`;
- the reason "cancellation accepted before Outcome acceptance".

An exact, authenticated retry of the losing Outcome returns that same recorded rejection. This holds even after the cancellation's later steps, such as the native interrupt, are done. The retry never manufactures an acceptance [receipt](requests-and-identity.md#acceptance-boundary-and-receipt), the evidence that a request was accepted.

[Retention](state-and-recovery.md#retention-pin-and-tombstone) is the declared period or condition for which a record stays available, such as "while an accepted reference still needs it". Retention expiry never removes the terminal fence.

An Outcome accepted *before* cancellation is a different case. A retry of it still returns its original acceptance receipt, and it changes nothing.

The losing Outcome's reserved [batch](input-and-waits.md#batch-reservation-and-acknowledgment), the fixed set of Events its Activation carried, stays unacknowledged. The cancellation control path gives every unprocessed Event an explicit terminal disposition. That disposition records that the Execution ended before anything processed the Event.

An implementation may keep an operational marker: bookkeeping of its own that shows the cancellation as pending or applied. Such a marker cannot delay the fence. It cannot install the losing Outcome's progress. It does not add a lifecycle state.
