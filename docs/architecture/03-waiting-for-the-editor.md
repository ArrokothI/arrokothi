# 3. Waiting for the editor

*Input, waits and states*

Monday, 09:00. The [Kernel](01-starting-a-report.md) has just accepted A1's [Outcome](02-who-writes-the-report.md): draft 1 is [progress](02-who-writes-the-report.md) revision 1, the editor has been asked for a review, and the next step is to wait. This chapter answers what the Kernel keeps while week 37 waits, and how week 37 continues on Tuesday.

## Input arrives as Events and waits in a mailbox

An **Event** is an input the Kernel has accepted for one [Execution](01-starting-a-report.md). The editor's answer will be an Event. So was week 37's initial input. *Accepted* means the Kernel has authenticated the path the input arrived by, checked the input and recorded it. Something the Kernel refuses never becomes an Event.

An Execution's **mailbox** holds the Events the Kernel has accepted for it. Each [Activation](02-who-writes-the-report.md) carries some of them to the [Runtime](02-who-writes-the-report.md).

A **batch** is the fixed set of Events one Activation carries. The Kernel fixes the batch when it records the Activation, before sending it. A1's batch held one Event: the initial input.

When the Kernel accepts an Activation's Outcome, it marks every Event in that batch as *handled*, in the same decision. That includes an Event the agent chose to ignore. *Handled* means only that the agent's accepted answer took the Event into account. Whether the agent did what the Event asked is the agent's business, and the Kernel never judges it.

Fixing a batch marks nothing as handled; only an accepted Outcome does. The Kernel keeps this mark for each Event separately, so handling a newer Event never marks an older one. An Event that arrives early stays in the mailbox until an accepted Outcome handles it, or until the Execution ends.

## A wait says what may wake the report

A **wait** is the part of an Outcome that says what may let the Execution continue, with an optional deadline. It names things the Kernel itself can observe. A1's wait names the two ways the editor can reply: by answering the review request, or by sending a correction through the report application without being asked. Its deadline is Wednesday 12:00. Whichever the Kernel accepts first, a reply or the passed deadline, ends the whole wait.

A **timeout Event** is the Event the Kernel creates itself once a wait's deadline has passed and nothing ended the wait first. It says only that the time passed. It does not say that the editor refused, or that anything failed.

## Only accepted decisions move an Execution between states

An Execution is always in one of six **states**. Only a decision the Kernel accepts moves it from one state to another.

| State | What it means |
| --- | --- |
| `READY` | The Execution is due for its next Activation, which has not been sent yet. |
| `RUNNING` | The Kernel has recorded an Activation and has accepted no Outcome for it yet. |
| `WAITING` | An accepted Outcome declared a wait, and the wait has not ended. |
| `COMPLETED` | The Execution ended with a result. |
| `FAILED` | The Execution ended without a result. |
| `CANCELLED` | The Execution ended because the Kernel accepted a cancellation. |

The last three states end the Execution, and they never reopen. Doing the same work again creates a new Execution, with a new ID.

## `WAITING` describes the Kernel's record, not the agent

When the Kernel accepted A1's Outcome, week 37 became `WAITING`. The Kernel sends no Activation until the wait ends. It keeps the wait in its record, and no process of the Kernel's has to stay alive for it.

`WAITING` does not say whether the agent has stopped. The Kernel cannot see that, and does not need to. Week 37's agent stops after each Outcome. Another agent could keep working during the wait. Either way, the next Activation starts from the saved progress, revision 1. So the Kernel saves work done during a wait only when a later accepted Outcome carries it.

## How the editor's answer wakes the report

1. Tuesday, 10:00. The editor answers the review with a correction: the north region's sales total is wrong. The Kernel accepts the answer as an Event in week 37's mailbox.
2. The answer is one of the things A1's wait named. In the same decision that accepts it, the Kernel ends the wait, and week 37 becomes `READY`.
3. The Kernel fixes A2's batch, which holds the correction. It records A2, starting from progress revision 1. Week 37 becomes `RUNNING`, and the Kernel sends A2.
4. The agent reads the correction and writes draft 2. Its Outcome proposes draft 2 as progress, and asks for a *Sales figures* Execution to produce week 37's final figures. It also proposes a wait for that result, with no deadline. [Chapter 7](07-asking-others.md) follows that request.
5. The Kernel accepts A2's Outcome. In that one decision, it saves draft 2 as revision 2, marks the correction as handled, and records the new wait. Week 37 is `WAITING` again.

Step 2 is one decision for a reason. Suppose accepting the Event and ending the wait were separate. A crash between them could leave the answer in the mailbox while week 37 went on waiting for it. Recorded together, a restart finds both or neither.

A batch that follows a wait holds what ended the wait, the matching Event or the timeout Event, plus any other Events the wait named. Nothing else rides along. Suppose an unrelated note had been sitting in the mailbox since Monday. A2 would carry the correction and leave the note for a later batch. The agent is never woken for one thing and handed another.

If the Kernel never accepts A2's Outcome, the correction is never marked handled. It is not lost.

## What you can now predict

**The editor answers early.** Change one fact: the editor sends the correction before anyone asks for it. While A1 is still running, the editor sends the correction through the report application. The Kernel accepts it as an Event in week 37's mailbox. A1 does not change.

Accepting A1's Outcome is still one decision. In it, the Kernel marks A1's batch handled, records the new wait, and then checks the mailbox for anything the wait names. The correction is there, unhandled, so the wait ends in the same decision that created it. Week 37 goes straight from `RUNNING` to `READY`, without ever being `WAITING`. A2 carries the correction.

**The editor never answers.** Change a different fact: the editor never replies. Once Wednesday 12:00 has passed, the Kernel creates a timeout Event for A1's wait. In the same decision, it ends the wait, and week 37 becomes `READY`. The next Activation's batch carries the timeout Event. It tells the agent that Wednesday 12:00 passed, and nothing more. The editor may simply have been away. The agent decides what to do next, such as asking again or proposing `fail`.

**The agent keeps working while it waits.** Change a different fact: this agent does not stop after A1's Outcome. While the editor reads draft 1, it starts on the report's charts. Week 37 is `WAITING` all the same. On Tuesday, A2 brings the correction. If the charts are ready, the agent can use them, and A2's Outcome can save them with draft 2.

Now suppose the agent's machine dies on Monday night, and the charts were only in its memory. The Kernel does not notice, because no Activation is open. On Tuesday, A2 still starts from revision 1, and the agent has to make the charts again. So during a wait, an agent should do only work that it can afford to lose, or save that work itself.

## Easy to confuse

- **Wednesday 12:00 and Friday 18:00.** Wednesday 12:00 limits A1's wait only. If it passes while the wait is open, the Kernel ends the wait with a timeout Event, and the agent continues. In week 37 the editor answered on Tuesday, so by Wednesday noon that deadline does nothing. Friday 18:00 is the deadline the [create request](01-starting-a-report.md) set for all of week 37. Once it has passed, the Kernel cancels week 37 if it has not ended, with no timeout Event and no further Activation. [Chapter 8](08-finishing.md) covers that.
- **A state and a live process.** `RUNNING` means only that an Activation is recorded and unanswered. `WAITING` means only that an accepted wait has not ended. If the agent's machine dies during A2, week 37 stays `RUNNING`, because a crash is not an accepted decision. An agent waiting on its own model call has declared nothing to the Kernel either, so week 37 stays `RUNNING`. Only an accepted wait makes an Execution `WAITING`.

## What the Kernel has recorded by Tuesday 15:00

Each row is one decision the Kernel accepted, and the state it left week 37 in.

| When | Accepted decision | State afterward |
| --- | --- | --- |
| Mon 09:00 | The Kernel creates week 37, with its initial input as the first Event. | `READY` |
| Mon 09:00 | The Kernel records A1, carrying the initial input. | `RUNNING` |
| Mon 09:00 | The Kernel accepts A1's Outcome: draft 1 as revision 1, the request for the editor's review, and a wait until Wednesday 12:00. | `WAITING` |
| Tue 10:00 | The Kernel accepts the editor's answer as an Event. It matches the wait. | `READY` |
| Tue 10:00 | The Kernel records A2, carrying the correction. | `RUNNING` |
| Tue 10:00 | The Kernel accepts A2's Outcome: draft 2 as revision 2, the request for a *Sales figures* Execution, and a wait for its result. | `WAITING` |
| Tue 15:00 | The Kernel accepts the *Sales figures* result as an Event. It matches the wait. | `READY` |
| Tue 15:00 | The Kernel records A3, carrying the final figures. | `RUNNING` |

You can now say what the Kernel has recorded for week 37 at any moment up to Tuesday afternoon. Each state has an accepted decision behind it. [Chapter 4](04-publishing-the-report.md) picks up A3.

**Exact rules:** [input and waits](rules/waits.md).
