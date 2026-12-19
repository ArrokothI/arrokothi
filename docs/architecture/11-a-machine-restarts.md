# 11. A machine restarts

*Saved state and recovery*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What survives a crash, and when may the Runtime's own work resume?

**Where the report is.** One fact changes: on Tuesday at 15:05, during A3, the machine running the agent restarts.

**Names it introduces.**

- **Scheduler lease**: a short, exclusive claim a worker holds while it advances an Execution. It lapses quickly when the worker goes quiet.
- **Checkpoint** and **locator**: a saved copy of the Runtime's own state, kept outside the Kernel, and the pointer to it that progress carries.
- **Recovery**: deciding what happens to an Execution whose worker went quiet: resume, run again, or hold.
- **Re-execution**: running the Activation again from accepted progress, instead of resuming the Runtime's own work.
- **Execution History**: the Kernel's ordered record of every decision it accepted for one Execution.

**How they work together.**

1. Everything the Kernel accepted survives: progress revision 2, the mailbox, and A3 with its batch. The agent's unsaved work on A3 may be lost.
2. The lease lapses. Silence proves neither that the agent stopped nor that its last action failed.
3. If the Driver can show that resuming is safe, from a compatible checkpoint, A3 resumes under a takeover (chapter 10). If not, A3 runs again from revision 2. If neither is safe, the Kernel holds week 37 with a reason that those allowed to inspect it can read.

**What you can now predict.** Only the Kernel's process restarts, and the agent keeps working on A3. Every decision was already in the database, and the Kernel kept A3's attempt token as a hash. So when the agent submits A3's Outcome with its token, the Kernel accepts it: the attempt never changed.

**Easy to confuse.** Progress and a checkpoint are different things. The Kernel accepts and keeps progress. A checkpoint is the Runtime's own state, which the Kernel never reads.

**Exact rules.** `rules/recovery.md`, written with this chapter.

**Sources.** [Progress](core/state-and-recovery.md#progress), [checkpoint and locator](core/state-and-recovery.md#checkpoint-and-locator), [recovery and re-execution](core/state-and-recovery.md#recovery-and-re-execution), [Execution History](core/state-and-recovery.md#execution-history), [permission before replacing work](core/state-and-recovery.md#decide-permission-before-replacing-work), [crash windows](core/state-and-recovery.md#crash-windows), [checkpoint publication](core/state-and-recovery.md#checkpoint-publication), [compatibility and migration](core/state-and-recovery.md#compatibility-and-migration), [three clocks](core/input-and-waits.md#three-clocks), [the Driver article](../articles/driver.md#recovery-needs-more-than-a-job-id).
