# 11. A machine restarts

*Saved state and recovery*

Tuesday, 15:00. [Activation](02-who-writes-the-report.md) A3 has just brought the agent week 37's final figures. One fact changes: halfway through draft 3, before A3's Outcome reaches the Kernel, the machine running the agent restarts. This chapter answers what survives a crash, and when the [Runtime](02-who-writes-the-report.md)'s own work may continue.

## Six names for what survives and what continues

The **Execution History** is the [Kernel](01-starting-a-report.md)'s ordered record of its own decisions about one [Execution](01-starting-a-report.md). Week 37's History holds every decision in the table that ends [chapter 3](03-waiting-for-the-editor.md), up to A3, recorded at 15:00. It is the Kernel's side of the story only. The agent's model calls are not in it, because the Kernel never saw them.

A **scheduler lease** is a short claim that lets one worker at a time advance an Execution. The scheduler, the part of the deployment that hands Executions to workers, grants it. A deployment may lease each Execution, or a whole group at once. In this deployment, the worker running the agent holds week 37's lease while week 37 is `RUNNING` in A3. A lease lapses quickly once its holder stops renewing it. It bounds a claim, not a process: a lapsed lease fits a dead worker and a slow one alike. While week 37 is `WAITING`, no worker needs a lease on it.

A **checkpoint** is a saved state of the Runtime's own work, kept in the Runtime's own store, outside the Kernel. It never changes once saved, and it holds everything needed to go on, such as a tool call still waiting for its result. Resuming from it also needs compatible code and the resources it names. [Progress](02-who-writes-the-report.md) can carry a reference to a checkpoint instead of the state itself. Week 37's progress holds the agent's saved conversation itself, so it names no checkpoint. A saved conversation alone is not a checkpoint: it does not hold where the agent's framework was in its own steps.

A **locator** is a reference that only finds some of the Runtime's own work, such as a session or a job that may still be running. Unlike a checkpoint, what it points to can change without the Kernel accepting anything. Suppose the agent ran as a job at a hosted service, and progress held only the job's ID. That ID would be a locator: it finds the job, which may have moved on since.

**Recovery** is what the Kernel does with an Execution whose worker has gone quiet. First it reads back everything it accepted. Then it decides whether the Runtime's own work may continue, and how: resume that work, run the Activation again, or hold the Execution. The first half is mechanical. The second depends on what the [Driver](02-who-writes-the-report.md) can show, because the Kernel cannot see inside the Runtime.

**Re-execution** is running an Activation again from its accepted progress, instead of resuming the Runtime's own work. Re-executing A3 means the agent starts A3 over, from revision 2, with A3's [batch](03-waiting-for-the-editor.md). Anything A3 did before the crash may happen a second time.

## What the restart takes, and what recovery decides

1. **Everything accepted survives.** Every decision the Kernel accepted is in durable storage, so it survives the restart. The Kernel still holds revision 2, week 37's [mailbox](03-waiting-for-the-editor.md), and A3 with its batch. It also still holds the hash of A3's [attempt token](10-two-workers-one-question.md). Week 37 is still `RUNNING` in A3, because a crash is not an accepted decision.
2. **The agent's unsaved work is lost.** The half-written draft 3 is gone, with everything else the agent held only on that machine. Work already sent outside is not undone: a model call the agent made may still be running at the provider, and is billed anyway. Nothing the Kernel accepted is lost.
3. **The lease lapses.** That proves only that time passed. A dead worker and a slow one look the same to a clock. The lapse lets recovery look at A3. It decides nothing by itself.
4. **Recovery reads the record.** The Kernel recorded A3 before sending it ([chapter 2](02-who-writes-the-report.md)). So the History says exactly which question has no answer: A3, from revision 2, with the final figures. The record says which question to send again. It cannot say whether sending it again is safe.
5. **Recovery checks that week 37 can continue at all.** Matching versions are needed, but they are not enough. A Driver that follows week 37's [Runtime contract](02-who-writes-the-report.md) version must be available, with the code for *Weekly report* v3. Week 37's [authority](01-starting-a-report.md) must still hold. The Kernel must still be allowed to show A3's batch, the final figures, to the worker that would take it. The resources the work needs must still exist.
6. **The Driver's contract decides how.** For the exact point where the work stopped, the Driver declares which ways of going on are safe. The Kernel uses only a way that contract allows:

   | Way | When the contract allows it | What happens |
   | --- | --- | --- |
   | Reattach | The agent's work on A3 is still running somewhere and can be found through a locator. The Driver declares that nothing else uses it, or how to reconcile what it did | The same Runtime attempt goes on |
   | Resume from a checkpoint | Revision 2 names a checkpoint, and the code and resources it needs are there | The agent goes on from that saved state, under a [takeover](10-two-workers-one-question.md) |
   | Re-execute | Running A3 again from revision 2 is proven safe | A3 runs again, under a takeover |
   | Hold | None of these | Week 37 stays `RUNNING` in A3, with a reason that those allowed to inspect week 37 can read |

7. **Week 37 is re-executed.** The agent ran only on the restarted machine, so the Driver can show that no agent is still working on A3, and there is nothing to reattach to. Revision 2 names no checkpoint. Suppose the Driver declares that A3, up to its [Outcome](02-who-writes-the-report.md), reaches nothing outside the agent except model calls. That fits week 37: the publish tool becomes an [Effect](04-publishing-the-report.md) in the Outcome, and never runs inside the agent. The team has also accepted paying for those calls twice. So re-executing A3 is safe. The cost is that A3's model calls are made, and billed, again.
8. **A new [Runtime attempt](10-two-workers-one-question.md) answers A3.** The Kernel accepts a takeover of A3, with a new attempt token. A worker on another machine receives A3 unchanged. The agent starts from revision 2 with the final figures, writes draft 3 again and proposes the publication. From here, week 37 goes on as in [chapter 4](04-publishing-the-report.md).

## What you can now predict

**Only the Kernel restarts.** Change one fact: the agent's machine keeps running, and only the Kernel's process restarts. Every decision was already in durable storage, including the hash of A3's token. On startup, the Kernel does not send A3 to another worker just because A3 has no answer yet. The agent finishes draft 3. Once the Kernel is back, the Driver submits A3's Outcome with its token. The token is still current, so the Kernel accepts the Outcome. The Runtime attempt never changed. Even if the lease lapsed meanwhile, only a takeover could have replaced the token.

**No Driver for week 37's version.** Change a different fact: the restart comes just as the team retires the last Driver for week 37's old Runtime contract version ([chapter 2](02-who-writes-the-report.md)). Neither resuming nor re-executing is possible, and the Kernel never continues week 37 under a Driver for another version. Nor does it start the agent from empty progress and call that resuming. The deployment's published choice applies: hold week 37 with a reason, migrate its progress to the new version explicitly, or fail it.

## Easy to confuse

- **Progress and a checkpoint.** Revision 2 is progress: the Kernel accepted it, stores it and hands it back unchanged. A checkpoint lives in the Runtime's own store, and progress at most holds a reference to it. The Kernel keeps progress; the Runtime keeps its checkpoints.
- **A lapsed lease and a takeover.** At step 3, A3's lease lapsed, and its first token still worked. Only the takeover in step 8 replaced it. A lease is about which worker may advance week 37 now; the token decides whose answer counts.
- **A checkpoint and a locator.** A checkpoint never changes, so the Driver can go back to exactly that point. A locator finds work that may have moved on, so the Driver can only ask what that work has done since.

You can now say what a restart can and cannot take from week 37, and what must be shown before its work goes on.

**Exact rules:** [recovery](rules/recovery.md).
