# 11. A machine restarts

*Saved state and recovery*

Tuesday, 15:00. [Activation](02-who-writes-the-report.md) A3 has just brought the agent week 37's final figures, and the agent is halfway through draft 3. Two processes are at work: the [Kernel](01-starting-a-report.md), and the worker, the process that runs the report agent ([chapter 10](10-two-workers-one-question.md)). Either one can restart, or both together. This chapter answers what a restart takes away, and when the work on A3 may go on.

## What any restart leaves and takes

These rules hold whatever restarts:

- **Everything the Kernel accepted survives.** It is in durable storage, not in a process. For week 37 that includes revision 2, the [mailbox](03-waiting-for-the-editor.md), A3 with its [batch](03-waiting-for-the-editor.md), and A3's [Runtime attempt](10-two-workers-one-question.md). It also includes the **Execution History**: the Kernel's ordered record of its own decisions about one [Execution](01-starting-a-report.md). Week 37's History holds every decision in the table that ends [chapter 3](03-waiting-for-the-editor.md), up to A3.
- **Everything a process held only in memory is lost.**
- **What was already sent outside stays sent.** A model call the agent made is still billed, even if nobody is left to read its answer.
- **A restart decides nothing.** Week 37 stays `RUNNING` in A3, because the Kernel has accepted no [Outcome](02-who-writes-the-report.md) for A3.

## If the Kernel restarts

Suppose first that only the Kernel's process restarts, while the worker keeps running.

The Kernel starts again and reads its records. An unanswered A3 alone is no reason to give A3 to another worker: the first may still be writing. So the Kernel leaves A3 as it is. Suppose the restart is short, and nothing else happens to week 37 meanwhile. What comes next depends on when the agent finishes draft 3:

- **After the Kernel is back.** The [Driver](02-who-writes-the-report.md) submits A3's Outcome with its [attempt token](10-two-workers-one-question.md), and the Kernel accepts it.
- **While the Kernel is down.** The Driver submits the Outcome and gets no answer. It keeps the Outcome and submits it again, with growing pauses, until the Kernel answers. So the Driver needs no lease to notice that the Kernel is back. Once it is, the Kernel accepts the Outcome.
- **Just before the crash.** The Kernel may have accepted the Outcome and crashed before it could answer. The Driver cannot tell this from the second case, and does not need to. It submits the same Outcome again, and gets the stored answer ([chapter 10](10-two-workers-one-question.md)).

The restart changed nothing about the Runtime attempt, so the token still works. The secret key that the Kernel computes tokens with has not changed either: it is kept in the deployment's secret store, not in the Kernel's memory. Week 37 goes on as if nothing had happened.

## If the worker restarts

Now suppose the machine running the worker restarts instead. This is the harder case, because the agent's work on A3 was only in that worker's memory.

1. **The unsaved work is gone.** The half-written draft 3 is lost. Nothing the Kernel accepted is.
2. **Someone has to notice.** In week 37's deployment, the worker holds a **scheduler lease** from the moment it takes an Activation of week 37 until the Kernel has answered its Outcome. It is a short claim on week 37 that the worker keeps renewing, and it does two jobs. It keeps a second worker from taking up week 37 at the same time. And when its holder goes quiet, it lapses, so the deployment notices. An A3 that no worker ever took has no lease at all, and the deployment must notice that too. A lapse proves only that time passed: a slow worker looks exactly like a dead one. So a lapse decides nothing. It only lets recovery begin. While week 37 is `WAITING`, nobody holds a lease on it, because no Activation is open. So if an agent keeps working during a wait and its machine dies, no lease lapses to show it ([chapter 3](03-waiting-for-the-editor.md)).
3. **Recovery reads the record.** **Recovery** is how the Kernel takes up an Execution whose worker went quiet. It reads back what it accepted, then decides how the work may go on. The Kernel recorded A3 before sending it ([chapter 2](02-who-writes-the-report.md)), so it knows exactly which question is open: A3, from revision 2, with the final figures. What the record cannot show is what the worker did with A3 before the crash.
4. **Can week 37 go on at all?** A3 may now go to another machine, and permissions may have changed since A3 was first sent. So each part must still have what it needs. The Kernel checks this itself, except for the files: only the Driver can say whether they are still there. All of these must hold:

   | Who needs it | What must still hold | What would go wrong without it |
   | --- | --- | --- |
   | The agent | The deployment has *Weekly report* v3, the program week 37 was created to run | A different program would go on from a state it did not write |
   | The agent | Anything else its work relies on, such as files, is still there | The agent would go on with part of its work missing |
   | The Driver | The deployment has one that follows week 37's [Runtime contract](02-who-writes-the-report.md) version | Another Driver would read the saved conversation under the wrong rules |
   | The Kernel | Week 37's [authority](01-starting-a-report.md) still holds | Week 37 would go on without permission |
   | The Kernel | It may still show what A3 carries, such as the final figures, to the worker that will work on it | The worker would see figures it is not allowed to see |

5. **How may A3 go on?** The Kernel cannot see inside the worker. So it goes by what the Driver answers. Whether A3's work is still running, the Driver looks up. Whether doing it a second time is safe, the Driver's author declares in advance, for each point where work can stop. That leaves three ways on:

   | Way on | When the Driver's answers allow it | What the Kernel records |
   | --- | --- | --- |
   | **Reattach**: go back to A3's work where it is still running | A3's work is still running somewhere the Driver can find, such as a job at a hosted service, and the Driver can safely take it up again | The decision. The Runtime attempt and its token stay the same |
   | **Re-execute**: run A3 again from revision 2 | Doing A3's work a second time is safe | A [takeover](10-two-workers-one-question.md): a new Runtime attempt with a new token |
   | **Hold**: go no further for now | Neither of the others can be shown safe, or A3 has been run again as often as the deployment allows | The reason, for those allowed to inspect week 37. Week 37 stays `RUNNING` in A3 until someone acts, the silent worker answers after all, or week 37's deadline passes |

6. **Week 37 is re-executed.** The agent ran only on the restarted machine, so there is nothing to reattach to. That leaves one question: is doing A3's work a second time safe? Before the crash, the agent had made model calls and written half a draft. It had published nothing. The agent never publishes by itself. It asks for the publication as an [Effect](04-publishing-the-report.md) in its Outcome, and A3's Outcome never reached the Kernel. So a second run repeats only model calls and the agent's own private work. The Driver declares exactly that, and the team has accepted paying for those calls twice. So the Kernel re-executes A3.
7. **A new Runtime attempt answers A3.** The Kernel accepts a takeover of A3, with a new attempt token. A worker on another machine gets A3 unchanged. The agent starts from revision 2 with the final figures, writes draft 3 again and proposes the publication. From here, week 37 goes on as in [chapter 4](04-publishing-the-report.md).

## If both restart

The Kernel and the worker can also go down together. They may share a machine that restarts. Or they may be one process, as when a developer runs everything on a laptop.

This case needs no rules of its own. As in the first case, the Kernel starts again and reads its records. As in the second, the agent's unsaved work is gone and nobody renews the lease. Once the lease lapses, recovery follows the same steps, from step 3 on. When there is only one process, that process can take A3 again itself, as a new Runtime attempt.

So the Kernel does not need to know which restart happened. It finds A3 unanswered, and looks at the lease. While a living worker renews it, the Kernel leaves A3 alone. Once it has lapsed, recovery begins. Suppose the Kernel was down for so long that a living worker's lease lapsed too. Then the Driver can find the agent still at work in step 5, and the Kernel can reattach. If the agent's Outcome arrives first, it still counts: only a takeover stops its token. The Kernel never runs unanswered Activations again only because it has just started.

Sharing one process has a price: restarting the Kernel, even on purpose, also stops the agent. Whatever the agent has not finished by then is lost. In separate processes, the agent can work on while the Kernel restarts.

The [recovery rules](rules/recovery.md#reconstructing-what-a-crash-interrupted) list every point at which a crash can fall, and what happens after each.

## Where the agent's saved state lives

Re-executing A3 starts from revision 2. So revision 2 must still stand for exactly the state the Kernel accepted when A2 ended.

Week 37's [progress](02-who-writes-the-report.md) holds that state itself: the agent's saved conversation. A Runtime whose state is too large for that can keep it in a store of its own, and put only a reference to it in progress. That works only if the reference always leads back to the same state, however the Runtime stores it. A reference to such a fixed state is a **checkpoint**. The Kernel never looks at what a checkpoint names, so it cannot check any of this. The Runtime has to save that state before an Outcome names it, and to keep it for as long as the Kernel keeps that progress. The Driver answers for it.

A **locator** is a reference of a different kind. It finds work that may still be running, such as the ID of a job at a hosted service. What it finds can change at any moment, without the Kernel accepting anything. So a locator can never stand for revision 2. It serves only to reattach.

Both belong to the Runtime, and whether to use them is its own choice. An agent whose state fits in its progress, and whose work runs only on its own worker, needs neither. Week 37's agent uses neither.

## What you can now predict

**The agent sends email by itself.** Change one fact: *Weekly report*'s agent was built by hand, with a tool that sends email directly, without asking the Kernel. After the worker restarts, nothing shows whether A3 already sent one. So the Driver cannot declare that doing A3's work a second time is safe, and there is nothing to reattach to. Week 37 is held, with that reason, until someone decides what to do. Publishing raises no such doubt: the agent can only ask the Kernel for it.

**No Driver for week 37's version.** Change a different fact: while A3 is running, the team retires the last Driver for week 37's old Runtime contract version ([chapter 2](02-who-writes-the-report.md)). Then the worker restarts. Step 4 fails. The Kernel never runs week 37 under a Driver for another version, and never starts its agent from an empty state as if that were revision 2. The deployment has published which of these happens instead: week 37 is held until such a Driver is back, its progress is moved to a newer version as a separate step that is checked before use, or week 37 fails.

## Easy to confuse

- **Progress, a checkpoint and a locator.** The Kernel keeps progress and hands it back unchanged. A checkpoint and a locator belong to the Runtime. A checkpoint names a fixed state, so progress can hold one, and work can start again from it. A locator finds work that may have moved on, so it can only show where that work is now.
- **Reattaching and holding.** Under both, A3 keeps its Runtime attempt and its token. Reattached work goes on, and can answer A3. Under a hold, the Kernel starts nothing until someone acts.
- **A lapsed lease and a takeover.** At step 2, the lease lapsed, and A3's first token still worked. Only the takeover in step 7 replaced it. The lease is about which worker may take up week 37 now; the token decides whose answer counts.

You can now say what a restart takes from week 37, what it leaves, and what must be true before the work on A3 goes on.

**Exact rules:** [recovery](rules/recovery.md).
