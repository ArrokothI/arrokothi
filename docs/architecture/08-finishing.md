# 8. Finishing

*Completion, failure and cancellation*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What must be true before the report is done, and what if it is stopped first?

**Where the report is.** Wednesday, 09:00. The publication is settled. In A4 the agent proposes completion, with the page's address as the result.

**Names it introduces.**

- **Completion**: accepted only when every piece of work the Execution started is accounted for. Each action is settled, each required child has ended, and each question is closed.
- **Transfer**: handing an unfinished duty to a named owner who accepts it, so that completion can go ahead.
- **Abandonment**: giving up an unfinished duty under policy, recorded as given up.
- **Cancellation**: stopping the work at the application's request. It stops new progress at once.
- **Execution deadline**: the limit, set at creation, on how long the whole Execution may live. Reaching it cancels the Execution.

**How they work together.**

1. The Kernel checks A4's Outcome against everything week 37 started: the publication is settled, the child has completed, and the editor's request is closed.
2. Everything is accounted for. Week 37 is `COMPLETED`, and its result is readable (chapter 6).
3. `COMPLETED`, `FAILED` and `CANCELLED` never reopen.

**What you can now predict.** The publication result is still unknown when the agent proposes completion. Week 37 cannot complete with that loose end. Its Outcome can transfer the duty to the team's operations queue, which accepts it, or abandon it under policy. Or the application cancels week 37 while A4 is being accepted: whichever decision the Kernel accepts first wins. Or Friday 18:00 passes: the deadline cancels week 37, exactly as the application could.

**Easy to confuse.** Cancelling stops the work. It does not undo what already happened in the world. Countering a publication is a new action (chapter 12).

**Exact rules.** `rules/lifecycle.md`, written with this chapter.

**Sources.** [Completion](core/lifecycle.md#completion-is-an-accounting-check), [cancellation order](core/lifecycle.md#cancellation-order), [terminal states](core/lifecycle.md#terminal-states-never-reopen), [outstanding work](core/lifecycle.md#failure-and-cancellation-may-leave-work-outstanding), [what a losing Outcome leaves behind](core/lifecycle.md#what-a-losing-outcome-leaves-behind), [three clocks](core/input-and-waits.md#three-clocks), [remaining responsibility](core/actions.md#withdrawal-and-remaining-responsibility).
