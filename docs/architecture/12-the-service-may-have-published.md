# 12. The service may have published

*Unknown results, reconciliation and safe retry*

Wednesday, 09:00. The editor has approved draft 3, and [admission](04-publishing-the-report.md) has passed ([chapter 5](05-the-editor-approves.md)). One fact changes: the trusted adapter's call to the publication service times out. This chapter answers what happens after an [action attempt](04-publishing-the-report.md)'s result is unknown.

## Five names for what comes after "unknown"

A **logical action** is the one action an [Effect](04-publishing-the-report.md) asked for, across every action attempt at it. The [Kernel](01-starting-a-report.md) creates it when it accepts the Effect, and its arguments never change. A3's Effect created one logical action: publish draft 3 to the internal site under `publish_report` version 2. Another action attempt at it keeps the same arguments. Different arguments make a different logical action.

**Reconciliation** is finding out what an action attempt did, by asking the service or reading its records through a trusted path that is allowed to read them. Permission to publish does not include permission to read the service's records. The Kernel adds what it finds to the action attempt's record, beside the earlier [settlement](04-publishing-the-report.md). After Wednesday's timeout, reconciliation asks the publication service whether it published anything for that action attempt.

A **safe retry** is a further action attempt after one whose result is unknown, allowed only on one of two grounds. Either the service itself promises to act only once on a repeated request, and that promise covers this request and has not run out. Or there is reliable proof that the earlier action attempt did not run. For example, suppose the publication service promised to treat requests carrying the same idempotency key of its own, sent within a day, as one. A retry with the first action attempt's idempotency key, within that day, would then be safe.

A **withdrawal** stops every further action attempt at one logical action. The application applies it to that named action. The editor taking back a yes ([chapter 5](05-the-editor-approves.md)) is one way to cause one. A withdrawal changes what week 37 does next. It cannot change what an earlier action attempt already did.

**Compensation** is a new action that counters one that already happened, such as a retraction notice. It undoes nothing: a retraction notice is a second publication, not the removal of the first. It goes through admission like any other action, and it can fail like one. The application decides whether to compensate, or lets the agent propose it under the application's policy. The Kernel never proposes compensation on its own.

## How the Kernel finds out

1. **Unknown.** The Kernel settles the action attempt as unknown, and A4 carries that to the agent ([chapter 4](04-publishing-the-report.md)). The agent cannot complete while the publication is unknown ([chapter 8](08-finishing.md)). Suppose it proposes a [wait](03-waiting-for-the-editor.md) for news of the publication. Week 37 is `WAITING`.
2. **The Kernel asks.** Reconciliation asks the publication service about Wednesday's action attempt, through a trusted path such as the trusted adapter. Asking never means publishing again to see what happens.
3. **The answer decides what comes next.**
   - *The page exists.* The Kernel adds new evidence to the action attempt's record: published, at the page's address. It also records an [Event](03-waiting-for-the-editor.md) for week 37 saying so. The unknown that A4 carried stays in the record, unedited. The Event ends the agent's wait. A5 carries it to the agent. The publication now has a known result, so A5 can propose `complete` with the page's address.
   - *The service shows reliably that the action attempt never ran.* A safe retry is then possible: a second action attempt at the same logical action. Admission checks it first, including the editor's yes.
   - *Nobody can tell.* There may be no reliable way to ask. Then the result stays unknown, and the Kernel reports it to the application. Week 37 cannot complete until the result is known, or until the duty is [transferred](08-finishing.md) or [abandoned](08-finishing.md).

### Only evidence changes "unknown"

Only trusted evidence about this action attempt can turn unknown into published or failed. A search that misses the page is not such evidence. Suppose someone searches the internal site at 09:05 and finds nothing. The page may simply not be listed yet, so the empty search proves nothing.

### A retry needs the service's promise, or proof

The timed-out action attempt may have published the page. A blind second action attempt could then publish it again. No record in the Kernel could undo the second page. A record in the Kernel's own database does not prevent this. It can stop this Kernel from sending twice by mistake. It cannot stop the service from acting on two requests that both arrived. Only the service's own promise, or proof that the first action attempt did not run, makes a second one safe.

Every action attempt goes through admission again, with consent that is valid at that moment. A retry keeps the logical action, so the editor's yes covers it while that yes is still valid ([chapter 5](05-the-editor-approves.md)).

### Stopping and countering are different

Suppose that after the timeout, the team decides week 37 should not be published at all. The application withdraws the publication. From then on, admission refuses every further action attempt at it. The withdrawal leaves the first action attempt's result unknown. Week 37 still answers for it.

Now suppose reconciliation then finds that the page went live at 09:00. The withdrawal came after admission, so it could not stop that send ([chapter 5](05-the-editor-approves.md)). Countering the page takes compensation. The agent could propose a retraction notice through `publish_report`. That is a new logical action, with its own admission. [Policy](05-the-editor-approves.md) requires the editor's yes for it too.

## What you can now predict

**The editor's yes has expired.** Change one fact: by the time a safe retry becomes possible, the editor's yes has expired. Say the yes lasted until Wednesday 12:00, and the service's proof that nothing ran arrives on Thursday. The retry would be an action attempt at the same logical action. Admission checks consent before every action attempt. The Wednesday yes no longer covers this one, so admission does not pass. A later yes for the same action would only return the first decision ([chapter 5](05-the-editor-approves.md)). So no further action attempt is made. Publishing now takes a new proposal, with a yes of its own.

## Easy to confuse

- **A retry and a second proposal.** In A4, unsure, the agent proposes publishing draft 3 again. That is a new Effect. Unless the application gave both proposals the same idempotency key for that purpose, it is a new logical action. It needs its own admission and a yes of its own. Equal content alone never makes the Kernel treat it as a repeat. If the first action attempt did publish, this one could publish the report twice. A retry keeps the logical action; a new Effect starts another.
- **Withdrawal and compensation.** After the timeout, a withdrawal stops any retry. It cannot remove a page that already went live; only a new action can counter that. Withdrawal acts on the action's future; compensation acts on what the action already did.

You can now follow an unknown publication to its answer, and say when a second action attempt is allowed.

**Exact rules:** [acting on the outside world](rules/effects.md).
