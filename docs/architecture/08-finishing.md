# 8. Finishing

*Completion, failure and cancellation*

Wednesday, 09:00. [Activation](02-who-writes-the-report.md) A4 has brought the settled publication's result, the page's address, back to the agent ([chapter 4](04-publishing-the-report.md)). The agent proposes `complete`, with the address as week 37's result. This chapter answers what must be true before the [Kernel](01-starting-a-report.md) accepts that, and what happens if week 37 is stopped first.

## Five names for how work ends

**Completion** is the Kernel's acceptance of a `complete` [Outcome](02-who-writes-the-report.md). A `complete` Outcome claims that nothing the [Execution](01-starting-a-report.md) is answerable for is still outstanding. The Kernel checks that claim against its own records before accepting it:

- the Outcome proposes no new [Effects](04-publishing-the-report.md);
- every action the Execution asked for has a known result, and "unknown" does not count;
- every required [child](07-asking-others.md) has ended;
- every question it asked, of a person or another Execution, is closed.

Each of those results must be in an [Event](03-waiting-for-the-editor.md) that an accepted Outcome has handled, or in this Activation's [batch](03-waiting-for-the-editor.md). An action that was approved but not yet sent is still outstanding. Week 37 has one of each kind: the publication, the *Sales figures* child, and the editor's review request.

A loose end can also be accounted for in two other ways, which the next two names describe.

A **transfer** hands an unfinished duty to someone else who agrees to answer for it, such as an operations queue. A transferred duty no longer holds up completion. A transfer needs a named recipient that has agreed to take the duty. A deployment may also refuse transfers altogether.

An **abandonment** gives up an unfinished duty by an explicit policy decision. The Kernel records the duty as given up, and it keeps what is known about it. Ending an Execution never abandons anything by itself.

A **cancellation** is the Kernel's decision to end an Execution as `CANCELLED`. A [principal](05-the-editor-approves.md) allowed to cancel the Execution can ask for one. The report application may cancel week 37 ([chapter 1](01-starting-a-report.md)). The cancellation goes straight to the Kernel. It is never an Event in the mailbox for the agent to read.

The **Execution deadline** is the limit, fixed at creation, on how long the whole Execution may live. Week 37's is Friday 18:00. Once it has passed, the Kernel cancels the Execution if it has not ended, through the same path as a cancellation request.

## Week 37 completes

1. **The proposal.** A4's Outcome proposes `complete`, with the page's address as the result, and proposes no new Effects.
2. **The check.** The Kernel checks its own records for week 37. The publication is settled as published, and A4's batch carries its result. The *Sales figures* child has completed, and A3's accepted Outcome handled its result. The editor's review request closed on Tuesday. Nothing is outstanding.
3. **The decision.** The Kernel accepts the Outcome, and week 37 is `COMPLETED`. In the same decision, the Kernel records the result with its [output obligation](06-the-team-follows-along.md). Those allowed to inspect week 37 can now read the page's address.

The check uses the Kernel's records, not the agent's memory. Suppose the agent had lost track of its child. It could not complete by claiming success, because the Kernel's record still shows the child.

`COMPLETED` never reopens ([chapter 3](03-waiting-for-the-editor.md)). Evidence about an action that arrives after an Execution has ended updates that action's own record. It never reopens the Execution and never replaces its result.

## Stopping early

Once the Kernel accepts a cancellation, it accepts no new [progress](02-who-writes-the-report.md) from the Execution. From then on, [admission](04-publishing-the-report.md) refuses every new action attempt. The Kernel also asks the [Runtime](02-who-writes-the-report.md)'s framework to stop. The cancellation holds whether or not the framework cooperates.

Cancellation undoes nothing in the world. A page already published stays published. Ending an [owner](07-asking-others.md) does not, by itself, stop its children. What becomes of a child that has not ended follows the policy the application declared for it, and the application stays answerable for the child. Open questions to people are closed or given up under policy. A late answer does not reopen the Execution.

Failure and cancellation may end an Execution while work is still outstanding, such as a publication whose result is unknown. Completion may not. The Kernel keeps what is known about that work. The application stays answerable for finding out what happened.

A cancellation can arrive just as an Outcome does. The Kernel orders the two by which decision it accepts first, never by when either was sent. Whichever it accepts first wins outright, and the two never partly overlap.

## What you can now predict

**The publication is still unknown.** Change one fact: the publication's result is still unknown when the agent proposes completion. Handling the Event that said "unknown" does not account for the action, so the Kernel refuses A4's `complete` Outcome. Week 37 cannot complete until that duty is accounted for some other way. It can be transferred, for example to the team's operations queue, or abandoned under policy. Or its result can become known, as [chapter 12](12-the-service-may-have-published.md) explains. The agent may instead propose `fail`. Failure may go ahead with the publication still unknown. The Kernel keeps the action's record, and the application stays answerable for it.

**The application cancels during A4.** Change a different fact: the application cancels week 37 just as A4's `complete` Outcome arrives.

- If the Kernel accepts the cancellation first, week 37 ends `CANCELLED`. The Kernel rejects all of A4's Outcome, so week 37 has no result. The page stays published, and its settlement stays in the record.
- If the Kernel accepts A4's Outcome first, week 37 is `COMPLETED`. The cancellation then changes nothing, and its answer reports that week 37 has completed.

**Friday 18:00 passes.** In the real week 37, Friday 18:00 changes nothing, because week 37 completed on Wednesday. Change a third fact: the editor never approves, so week 37 is still `WAITING` for the publication result at Friday 18:00. Once the deadline has passed, the Kernel cancels week 37 exactly as a cancellation request would. It creates no [timeout Event](03-waiting-for-the-editor.md), and no Activation follows. The publication was never admitted, and after the cancellation it never can be. Nothing reached the publication service.

## Easy to confuse

- **Cancelling and undoing.** In the race above, the cancellation can win after the page went live. Week 37 ends `CANCELLED`, and the page stays published. Taking the page down would be a new action ([chapter 12](12-the-service-may-have-published.md)).
- **Ending and abandoning.** Suppose week 37 fails with the publication still unknown. The publication is not abandoned. The duty stays with the application until someone finds out what happened, or a policy decision explicitly gives it up.

You can now say what the Kernel checked before week 37 completed, and what each way of ending leaves for someone to answer for.

**Exact rules:** [finishing](rules/lifecycle.md).
