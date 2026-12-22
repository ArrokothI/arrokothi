# 10. Two workers, one question

*Attempts, attempt tokens and takeover*

Tuesday, 10:00. [Activation](02-who-writes-the-report.md) A2, carrying the editor's correction, has gone through the [Driver](02-who-writes-the-report.md) to a worker. A worker here is a process that runs the report agent. One fact changes: the worker goes silent. This chapter answers whose answer counts when two arrive for the same Activation.

## Three names for who may answer

A **Runtime attempt** is one effort to answer an Activation. The first worker's work on A2 is A2's first Runtime attempt. One Activation can outlive several Runtime attempts: the question stays fixed while the effort to answer it changes hands.

An **attempt token** is an unguessable secret the [Kernel](01-starting-a-report.md) issues to one Runtime attempt. The Kernel hands A2's token to the Driver beside A2. The Driver presents it beside A2's [Outcome](02-who-writes-the-report.md). The Kernel accepts a new Outcome only with the current token. This is how it knows that an Outcome comes from whoever it currently allows to answer ([chapter 2](02-who-writes-the-report.md)).

The token adds a check and replaces none. The Kernel still identifies the submitter from the authenticated connection. Anyone allowed to inspect week 37 can read A2's ID, but nothing they can see reproduces the token.

The Kernel never stores the token itself, so even a copy of its database cannot answer for A2. In week 37's deployment, the Kernel computes each token from the Runtime attempt's ID and a secret key kept apart from its database. To give the same token again, it computes it again.

A **takeover** is the Kernel's decision to replace a Runtime attempt with a new one at the same Activation. The new Runtime attempt gets a new token. The old token stops working once the Kernel accepts the takeover. A takeover of A2 keeps A2 itself: its ID, its [batch](03-waiting-for-the-editor.md) and the [progress](02-who-writes-the-report.md) it starts from. Nothing but a takeover replaces a token.

## Whose answer counts after a takeover

1. **Tuesday, 10:00.** In the decision that records A2, the Kernel also fixes A2's first Runtime attempt, and with it the token. Week 37 is `RUNNING` in A2. The Driver passes A2 to the first worker.
2. **Silence.** No Outcome arrives. Perhaps the first send never reached the worker, so the Kernel sends A2 again through the Driver. This is the same Runtime attempt, with the same token. A second send delivers A2 again; it never permits doing A2's work twice. Week 37's Driver recognizes the repeat, because A2 comes with a token it has already passed on. If a worker already has A2, nothing starts again. Either way, the answer from this Runtime attempt counts.
3. **Still silence.** Silence proves nothing. The worker may have crashed, or it may be slow, or cut off from the network and still working. So the Kernel never decides on its own that the worker is dead. Before a takeover, it must establish that replacing the first worker's effort is safe. [Chapter 11](11-a-machine-restarts.md) explains how. Here, suppose it has.
4. **Takeover.** The Kernel accepts a takeover of A2. In that one decision, it replaces the first Runtime attempt, so a new token comes with the new one. The first token stops working. The new token shows the Driver that this is not another repeat. So it passes A2, unchanged, to a second worker, with the new token.
5. **The second worker answers.** The agent reads the correction and writes draft 2. The Driver presents the new token beside the Outcome. The Kernel accepts it: draft 2 as revision 2, the request for a *Sales figures* [child](07-asking-others.md), and the [wait](03-waiting-for-the-editor.md) for its result. Week 37 is `WAITING`.
6. **The first worker comes back.** Its network returns. Its agent finishes a draft 2 of its own, and its Driver submits that Outcome with the first token. The Kernel refuses all of it. A2 already has an accepted answer. This Outcome also comes from a replaced Runtime attempt.

### A replaced Runtime attempt's Outcome is refused in full

The first worker's Outcome also asked for a *Sales figures* child. Suppose the Kernel accepted that part. Week 37 would then own two children for one question. Suppose instead it accepted the first worker's draft beside the second worker's child request. The record would then join two efforts that never saw each other's work.

So the Kernel refuses every part of it: the progress, the [Effects](04-publishing-the-report.md), the wait, and the marking of the correction as [handled](03-waiting-for-the-editor.md). That holds even if the refused draft is a perfectly good draft 2.

### The token tells apart two answers to one question

The token matters most between steps 4 and 5. Suppose the first worker had answered then. Its Outcome would name A2 and start from revision 1, exactly like the second worker's. Nothing in an Outcome itself says which Runtime attempt produced it. The token does. The Kernel records which Runtime attempts it replaced, so it recognizes the first token as a replaced one. It refuses that Outcome as stale, because it comes from a replaced Runtime attempt.

The token does not stop the first worker. That worker can keep running, and keep making model calls, for hours. It cannot make the Kernel accept any of it. Keeping the old work from doing harm is a separate guarantee, which step 3 had to establish.

## What you can now predict

**The first worker answers before any takeover.** Change one fact: the first worker answers after a long silence, before the Kernel has decided on any takeover. Week 37 is still `RUNNING` in A2, and the first Runtime attempt is still the current one. Its token is the current token, so the Kernel accepts the Outcome if it passes the usual checks. No second Runtime attempt starts. The silence and the second send changed nothing about who may answer.

**The second worker repeats itself.** Change a different fact: after step 5, the second worker's Driver loses the Kernel's answer and submits the same Outcome again. It is an exact repeat of an accepted answer. A2's ID works like a request key ([chapter 9](09-the-reply-is-lost.md)), so the repeat gets the stored answer. Nothing is accepted twice. While the Kernel keeps A2's accepted answer, an exact repeat gets it, whichever Runtime attempt it comes from. Any different answer is refused.

## Easy to confuse

- **Sending again, taking over and asking the next question.** From outside, all three look like the Kernel sending a worker work again. They differ in what they keep:

  | | Activation | Attempt token | What it carries |
  | --- | --- | --- | --- |
  | Sending A2 again | A2 | The same | The correction, from revision 1 |
  | Taking over A2 | A2 | A new one | The correction, from revision 1 |
  | Asking the next question | A3 | A new one | Newly chosen: the final figures, from revision 2 |

- **A Runtime attempt and an action attempt.** The takeover replaced A2's Runtime attempt, an effort to answer the Kernel. Wednesday's call to the publication service was an [action attempt](04-publishing-the-report.md), an effort to change something outside. The attempt token guards only Runtime attempts; [admission](04-publishing-the-report.md) checks each action attempt.

You can now say, for any Outcome that answers A2, whether its Runtime attempt may still answer, and why.

**Exact rules:** [one exchange](rules/exchange.md).
