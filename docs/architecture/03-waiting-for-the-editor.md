# 3. Waiting for the editor

*Input, waits and states*

Monday, 09:00. The [Kernel](01-starting-a-report.md) has just accepted A1's [Outcome](02-who-writes-the-report.md), the report agent's proposed answer. That Outcome saved draft 1 as [progress](02-who-writes-the-report.md) revision 1, and asked the editor to review it. Its next step said: wait for the editor's answer, until Wednesday 12:00. No [Runtime](02-who-writes-the-report.md), the code that does the work, is running now. This chapter answers how week 37 continues on Tuesday, with nothing running in between.

## Input arrives as Events and waits in a mailbox

An **Event** is an input the Kernel has accepted for one [Execution](01-starting-a-report.md). The editor's answer will be an Event. So was week 37's initial input, and so will be the *Sales figures* result on Tuesday afternoon. *Accepted* means the Kernel has authenticated the path the input arrived by, checked the input and recorded it. Something the Kernel refuses never becomes an Event.

An Execution's **mailbox** is where its accepted Events wait until an [Activation](02-who-writes-the-report.md), the Kernel's question to the Runtime, carries them. The Kernel keeps a separate record, for each Event, of whether it has been handled. So an Event that arrives early is kept until it is handled. Nothing is marked handled just because something newer was.

A **batch** is the fixed set of Events one Activation carries. The Kernel fixes the batch when it records the Activation, before sending it. A1's batch held one Event: the initial input. When the Kernel accepts an Activation's Outcome, it marks the whole batch as handled in the same decision. That includes every Event in the batch, even one the agent chose to ignore. Fixing a batch marks nothing as handled. Only an accepted Outcome does.

*Handled* means only that the agent's accepted answer took the Event into account. Whether the agent did what the Event asked is the agent's business, and the Kernel never judges it.

## A wait says what may wake the report

A **wait** is the part of an Outcome that says what may let the Execution continue, with an optional deadline. It names things the Kernel itself can observe. A1's wait names two: the editor's answer to the review, and any correction the editor sends through the report application. Its deadline is Wednesday 12:00. The first of these to arrive ends the whole wait.

A **timeout Event** is the Event the Kernel creates itself when a wait's deadline passes. It says only that the time passed. It does not say that the editor refused, or that anything failed.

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

The last three states end the Execution, and they never reopen. Running the same work again creates a new Execution, with a new ID.

## Nothing runs while the report waits

When the Kernel accepted A1's Outcome, week 37 became `WAITING`. The Kernel will send no Activation until something the wait names arrives, or Wednesday 12:00 passes. It keeps the wait in its record, with no worker standing over it and none of its own resources held open. The agent's next Activation will start from the saved progress, revision 1. Anything the agent's own framework keeps open meanwhile is a matter for the agent and its deployment.

## How the editor's answer wakes the report

1. Tuesday, 10:00. The editor answers the review with a correction: the north region's sales total is wrong. The Kernel accepts the answer as an Event in week 37's mailbox.
2. The answer is one of the things A1's wait named. In the same decision that accepts it, the Kernel ends the wait, and week 37 becomes `READY`.
3. The Kernel fixes A2's batch, which holds the correction. It records A2, starting from progress revision 1. Week 37 becomes `RUNNING`, and the Kernel sends A2.
4. The agent reads the correction and writes draft 2. Its Outcome proposes draft 2 as progress, and asks for a *Sales figures* Execution to produce week 37's final figures. It also proposes a wait for that result, with no deadline. [Chapter 7](07-asking-others.md) follows that request.
5. The Kernel accepts A2's Outcome. In that one decision, it saves draft 2 as revision 2, marks the correction as handled, and records the new wait. Week 37 is `WAITING` again.

Step 2 is one decision for a reason. Suppose accepting the Event and ending the wait were separate. A crash between them could leave the answer in the mailbox while week 37 slept beside it. Recorded together, a restart finds both or neither, provided the Kernel's storage survives the restart.

A batch that follows a wait always carries what ended the wait: the matching Event, or the timeout Event. Besides that, it carries only Events the wait named. Suppose an unrelated note had been sitting in the mailbox since Monday. A2 would carry the correction and leave the note for a later batch. The agent is never woken for one thing and handed another.

If the Kernel never accepts A2's Outcome, the correction stays unhandled in the mailbox. It is not lost.

## What you can now predict

**The editor answers early.** Change one fact: the editor does not wait to be asked. While A1 is still running, the editor sends the correction through the report application. The Kernel accepts it as an Event in week 37's mailbox. A1 does not change, because its batch was fixed before A1 was sent.

When the Kernel accepts A1's Outcome, it first marks A1's own batch as handled. Then it checks the mailbox against the new wait. The correction is still unhandled, and the wait names it. So the wait ends in the same decision that created it. Week 37 goes straight from `RUNNING` to `READY`, without ever being `WAITING`. A2 carries the correction.

**The editor never answers.** Change a different fact: the editor never replies. On Wednesday at 12:00, the Kernel creates a timeout Event for A1's wait. In the same decision, it ends the wait, and week 37 becomes `READY`. The next Activation's batch carries the timeout Event. It tells the agent that Wednesday 12:00 passed, and nothing more. The editor may simply have been away. The agent decides what to do next, such as asking again or proposing `fail`.

## Easy to confuse

- **Wednesday 12:00 and Friday 18:00.** Wednesday 12:00 limits one wait. When it passes, the Kernel creates a timeout Event, and the agent continues. Friday 18:00 is the deadline the [create request](01-starting-a-report.md) set for all of week 37. When it passes, the Kernel cancels week 37, with no timeout Event and no further Activation. [Chapter 8](08-finishing.md) covers that. A third limit is how long one worker may hold week 37 while running it. That limit is short, and lapses quickly when the worker goes quiet. [Chapter 11](11-a-machine-restarts.md) covers that one.
- **`RUNNING` and a live process.** `RUNNING` means only that an Activation is recorded and unanswered. If the agent's machine dies during A2, week 37 stays `RUNNING`, because a crash is not an accepted decision. An agent waiting on its own model call has declared nothing to the Kernel either, so week 37 stays `RUNNING`. Only an accepted wait makes an Execution `WAITING`.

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

The team publishes *Weekly report* v4 at 11:00 on Tuesday. That leaves week 37's record untouched, so it has no row. You can now say what the Kernel has recorded for week 37 at any moment up to Tuesday afternoon. Each state has an accepted decision behind it. [Chapter 4](04-publishing-the-report.md) picks up A3.

**Exact rules:** [input and waits](rules/waits.md).
