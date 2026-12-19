# 7. Asking others

*Children, messages and questions to people*

Tuesday, 10:00. In A2 the agent has applied the editor's correction and written draft 2 ([chapter 3](03-waiting-for-the-editor.md)). It still needs week 37's final figures, which the finance team's *Sales figures* blueprint produces. This chapter answers how week 37 gets help from another [Execution](01-starting-a-report.md) or from a person, and how the answer comes back.

## Five names for asking others

A **child** is an Execution started by another Execution through an [Effect](04-publishing-the-report.md). It is an ordinary Execution, with its own ID, [mailbox](03-waiting-for-the-editor.md), [authority](01-starting-a-report.md) and states. Week 37 will start one child: a *Sales figures* Execution for week 37.

The Execution that started a child is its **owner**. The owner stays answerable for the child's result, unless it hands that duty to another owner that agrees to take it ([chapter 8](08-finishing.md)). Week 37 cannot complete until its child's result is accounted for. Owning a child does not let week 37 look inside it, at its mailbox for example. Week 37 can read the child's output only if it is allowed to, like any observer ([chapter 6](06-the-team-follows-along.md)).

A **human input request** is a question to a person, opened by an Effect. It fixes the form of the answer, who may answer, an optional expiry, and the one Execution whose mailbox receives the answer. A1's request for the editor's review of draft 1 was one.

A **message** is input that one Execution sends to another Execution that already exists. Sending it is an Effect. The send succeeds once the message is an [Event](03-waiting-for-the-editor.md) in the other Execution's mailbox. That says nothing about whether anything there read it.

A **reply** is the answer to a message that asked a question. The Kernel keeps a record of each question a message asks, so it can match a reply to it. A reply must name the open question and come from the Execution that was asked. The Kernel refuses any other reply.

## How the child's result comes back

1. **The request.** A2's [Outcome](02-who-writes-the-report.md) proposes an Effect: start a *Sales figures* Execution with the input "week 37". The Effect asks for only the authority the child needs to produce the figures. The same Outcome declares a [wait](03-waiting-for-the-editor.md) for the child's result, with no deadline.
2. **Admission.** The [Kernel](01-starting-a-report.md) accepts A2's Outcome. [Admission](04-publishing-the-report.md) checks the Effect: `weekly-reports` includes starting a *Sales figures* child, and the authority it names for the child. The Kernel creates the child and records week 37 as its owner.
3. **The child works on its own.** It has its own [Activations](02-who-writes-the-report.md), [Runtime](02-who-writes-the-report.md) and record. Meanwhile week 37 is `WAITING`, and nothing runs for it.
4. **The result.** Tuesday, 15:00. The child completes. The Kernel routes its result to week 37's mailbox as an Event. The Event matches A2's wait, so week 37 becomes `READY`. A3 carries the final figures.

The result reaches week 37 even if a crash interrupts the delivery. When the child completes, the Kernel records the duty to deliver its result together with the completion, and delivers it from that record. Delivering it again never runs the child again.

## The editor's review was a question too

Looking back, A1's request to the editor worked the same way.

1. **Monday, 09:00.** A1's Outcome proposed an Effect that opened a human input request: review draft 1. The request fixed the form of the answer and named the editor as the one who may answer. It named week 37 as the Execution the answer resumes. The same Outcome declared the wait for the answer.
2. **One request opens.** Admission passed, and exactly one request opened. The report application showed it to the editor. Showing it again, after a restart, shows the same request; it never creates a second one.
3. **Tuesday, 10:00.** The editor answered with a correction. The Kernel checked that the answer came from the editor and fit the form. It closed the request and recorded the answer as an Event ([chapter 3](03-waiting-for-the-editor.md)). A new answer to the same request would be refused, because the request is closed.

The request and the wait have separate time limits. Suppose Wednesday 12:00 had passed with no answer. The [timeout Event](03-waiting-for-the-editor.md) would end A1's wait, but the review request would stay open. It stays open until it is answered, reaches its own expiry, or week 37 ends ([chapter 8](08-finishing.md)).

## What you can now predict

**The child fails.** Change one fact: the *Sales figures* child fails. Week 37 does not fail with it. The Kernel routes the failure to week 37 as an Event, which matches A2's wait. The agent decides what to do next. It might start another *Sales figures* child, which would be a new Execution, or ask the editor, or propose `fail`. Once an accepted Outcome has handled that Event, the failed child counts as accounted for.

**A number from someone else's work.** Change a different fact: the agent needs a number from the finance team's quarter-close Execution, which week 37 does not own. It sends that Execution a message asking for the number. The send is an Effect, so admission checks it. `weekly-reports` would have to include sending to that Execution.

The message becomes an Event in the quarter-close mailbox. It ends a wait there only if that wait names such a message. Otherwise it stays in the mailbox until an accepted Outcome there handles it, or that Execution ends. When the quarter-close Execution replies, the Kernel matches the reply to week 37's open question. The reply arrives in week 37's mailbox as an Event, and week 37's wait names it. The question stays open until the Kernel accepts a reply, the question expires, or someone gives it up under policy, as [chapter 8](08-finishing.md) explains. While it is open, week 37 cannot complete.

## Easy to confuse

- **A child's authority and its owner's.** Week 37 may publish to the internal site. The *Sales figures* child gets only the authority A2's Effect named for it. Admission allows that Effect only if week 37's own authority includes all of it and current [policy](05-the-editor-approves.md) allows it now. Being started by week 37 passes on none of week 37's authority by itself.
- **Owning and waiting.** Week 37 owns its child and also waits for it, but the two are separate. An owner may go on with other work while its child works, and it still owes the child's result before it completes. In the second prediction, week 37 waits for the quarter-close reply without owning that Execution.
- **Delivered and read.** A message counts as sent once it is in the other Execution's mailbox. That proves nothing about whether the other Execution read it, or will ever reply.

You can now follow week 37's questions to the *Sales figures* child and to the editor, and say how each answer came back as an Event.

**Exact rules:** [children and messages](rules/children.md); questions to people are in [input and waits](rules/waits.md).
