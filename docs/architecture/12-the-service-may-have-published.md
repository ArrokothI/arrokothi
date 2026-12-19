# 12. The service may have published

*Unknown results, reconciliation and safe retry*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What happens after an action's result is unknown?

**Where the report is.** One fact changes: on Wednesday at 09:00, the adapter's call to the publication service times out.

**Names it introduces.**

- **Logical action**: the one action an Effect asked for, across every action attempt at it. A retry is another action attempt at the same logical action.
- **Reconciliation**: finding out what an action attempt did, by asking the service or reading its evidence, and updating the settlement.
- **Safe retry**: a new action attempt after one whose result is unknown, allowed only when the service ignores repeats for this request within a known window, or when there is proof the first action attempt did not run. Admission checks it again, like every action attempt.
- **Withdrawal**: preventing any further action attempt at an action. Taking back consent (chapter 5) is one way to cause it.
- **Compensation**: a new action that counters one that happened, such as publishing a retraction. It is not an undo.

**How they work together.**

1. The Kernel settles the action attempt as unknown, and the result the agent receives says so.
2. Reconciliation asks the service whether a page exists for this action attempt.
3. If it does, the settlement becomes published. If the service proves it never received the request, a retry is allowed. Otherwise the result stays unknown, and someone must own it before week 37 can complete (chapter 8).

**What you can now predict.** The editor's approval has expired by the time a retry is allowed. The retry is the same logical action, but admission checks it against current consent, so it needs a new yes.

**Easy to confuse.** Unknown is not failed. Treating it as failed is how a report gets published twice.

**Exact rules.** `rules/effects.md`, written with chapter 4.

**Sources.** [Logical action](core/actions.md#logical-action-and-intent), [settlement and reconciliation](core/actions.md#settlement-and-reconciliation), [retrying an action](core/actions.md#retrying-an-action), [settlement and refinement](core/actions.md#settlement-and-refinement), [withdrawal and compensation](core/actions.md#withdrawal-and-compensation), [remaining responsibility](core/actions.md#withdrawal-and-remaining-responsibility).
