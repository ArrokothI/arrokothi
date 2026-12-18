# 3. Waiting for the editor

*Input, waits and states*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How does the work continue tomorrow, with nothing running in between?

**Where the report is.** A1's Outcome asked the editor to review draft 1, and said: wait for the answer, until Wednesday 12:00. The Kernel accepted it. No Runtime is running.

**Names it introduces.**

- **Event**: an input the Kernel has accepted for one Execution, such as the initial input, the editor's answer, a child's result or a timeout.
- **Mailbox**: where an Execution's accepted Events wait until an Activation carries them.
- **Batch**: the fixed set of Events one Activation carries. When the Kernel accepts that Activation's Outcome, it marks the whole batch as handled in the same decision.
- **Wait**: the part of an Outcome that says what may let the Execution continue, with an optional deadline.
- **Timeout Event**: the Event the Kernel creates when a wait's deadline passes. It says only that the time passed.
- **States**: `READY`, `RUNNING`, `WAITING`, `COMPLETED`, `FAILED` and `CANCELLED`. Only accepted decisions move an Execution from one to another.

**How they work together.**

1. Tuesday, 10:00. The editor answers through the application. The Kernel accepts the answer as an Event in week 37's mailbox.
2. The Event matches the wait. The wait ends, and week 37 is `READY`.
3. The Kernel fixes A2's batch, which holds the correction, and sends A2 with progress revision 1.
4. The agent writes draft 2. When the Kernel accepts A2's Outcome, it marks the correction as handled in the same decision.
5. A table closes the chapter: week 37's states from Monday to Tuesday, each with the decision that caused it.

**What you can now predict.** The editor answers while A1 is still running. The answer waits in the mailbox. When the Kernel accepts A1's wait, it finds the answer already there, and week 37 goes straight to `READY`. Or the editor never answers: on Wednesday at 12:00 the Kernel creates a timeout Event, and the next Activation tells the agent that the time passed.

**Easy to confuse.** A wait's deadline is one of three clocks. The other two are the Execution deadline (chapter 8) and the scheduler lease (chapter 11). The rules page compares all three.

**Writer's notes.** Say only that the agent asked the editor. Chapter 7 names the mechanism, a human input request.

**Exact rules.** `rules/waits.md`, written with this chapter.

**Sources.** [Event](core/input-and-waits.md#event), [mailbox](core/input-and-waits.md#mailbox), [batch](core/input-and-waits.md#batch-reservation-and-acknowledgment), [readiness](core/input-and-waits.md#readiness), [wait](core/input-and-waits.md#wait-subscription-and-generation), [ending a wait](core/input-and-waits.md#ending-a-wait), [timeout Event](core/input-and-waits.md#timeout-event), [the batch after a wait](core/input-and-waits.md#the-batch-after-a-wait), [six states](core/lifecycle.md#six-states-moved-only-by-accepted-decisions).
