# 6. The team follows along

*Output, observers and retention*

From Monday to Wednesday, the team watches week 37's drafts on its dashboard. The dashboard shows each draft once the [Kernel](01-starting-a-report.md) has accepted it. This chapter answers how others read week 37's work without changing it.

## Five names describe what others can read

An **Emission** is output in an accepted [Outcome](02-who-writes-the-report.md) that those allowed to inspect the [Execution](01-starting-a-report.md) may read. A1's Outcome carried draft 1 as an Emission, next to the [progress](02-who-writes-the-report.md) that saved it. A2's and A3's Outcomes carried drafts 2 and 3 the same way. Week 37's result, the page's address, becomes readable in the same way when week 37 completes.

**Provisional output** is what a [Runtime](02-who-writes-the-report.md) shows while it works, before the Kernel has accepted its Outcome. While A3 is `RUNNING`, a dashboard may show the agent's text as the model writes it, labeled as not yet accepted. A dashboard must never mix that text into the accepted drafts. The text counts for nothing. If the Kernel accepts A3's Outcome, its Emission is what counts. If it never does, the text proves nothing at all.

An **output obligation** is the Kernel's promise to keep accepted output readable to those allowed to inspect the Execution. The deployment publishes how long it keeps output. The promise lasts that long, including after the Execution ends. Accepting A1's Outcome made this promise for draft 1. Nothing has to be pushed anywhere to keep it: keeping the output is the promise.

A **subscription** is an observer's standing request to read an Execution's output as the Kernel accepts it. The team dashboard holds a subscription to week 37. The dashboard keeps its own connection, and the Kernel answers its reads.

A **cursor** is a position in one Execution's output. The observer keeps it, so it can come back after a disconnect and pick up where it stopped. A cursor at the start replays everything the deployment still keeps.

## How the dashboard follows week 37

1. **Monday, 09:00.** The Kernel accepts A1's Outcome. In that decision, draft 1 becomes an Emission with its output obligation. Nothing is sent anywhere.
2. **The dashboard subscribes.** It asks for week 37's output from the start. The Kernel checks that the dashboard may inspect week 37, then returns draft 1. The dashboard's cursor now sits after draft 1.
3. **Tuesday.** The Kernel accepts A2's Outcome at 10:00 and A3's at 15:00. Each acceptance makes a new draft readable. The dashboard reads on from its cursor and shows draft 2, then draft 3.
4. **Wednesday morning.** Before the editor approves, the finance lead opens the dashboard for the first time. The Kernel checks that the finance lead may inspect week 37. The finance lead's view starts at the beginning and replays drafts 1, 2 and 3 in order, because the deployment still keeps all three.
5. **Wednesday, 09:00.** Week 37 completes ([chapter 8](08-finishing.md)). The Kernel records its result with an output obligation. The dashboard shows the page's address. Observers can still read any draft they missed.

### Reading changes nothing in week 37

On Tuesday at 10:00 the dashboard reads draft 2. Week 37's [mailbox](03-waiting-for-the-editor.md), [wait](03-waiting-for-the-editor.md) and progress stay exactly as they were. Observing sends no input and wakes nothing. To tell week 37 something, the dashboard would need permission to send week 37 input. That is a different power from reading it ([chapter 5](05-the-editor-approves.md)).

### A cursor is a position, not a permission

Suppose the dashboard loses its connection on Monday night and comes back on Tuesday. It presents its cursor. The Kernel checks again that the dashboard may inspect week 37. Then it returns the kept output from that position, in order. Holding a cursor proves nothing, so a reader whose access was removed cannot keep reading by keeping an old cursor.

After a reconnect, the dashboard may receive draft 1 a second time. Each Emission keeps one identity, so the dashboard can recognize the repeat and drop it. The order is week 37's own: the Kernel promises no order between week 37's output and another Execution's.

### Accepted output is never dropped

The output obligation is part of acceptance. If the Kernel could not keep an Outcome's output, it would refuse or hold that Outcome rather than accept it. It never accepts an Outcome and then drops its output.

## What you can now predict

**The team also wants the report emailed.** Reading output sends nothing, so no subscription will ever send an email. An email is an action on the outside world. To send it, the agent proposes an [Effect](04-publishing-the-report.md), and [admission](04-publishing-the-report.md) checks it exactly as it checked the publication. `weekly-reports` does not include email, so week 37's [authority](01-starting-a-report.md) would have to include it first. Week 37 then cannot complete until the email is accounted for ([chapter 8](08-finishing.md)).

**The finance lead looks much later.** Change a different fact: the finance lead first opens the dashboard months after week 37 completed. By then the deployment may no longer keep week 37's drafts. A replay from the start then answers that the output has expired. It never returns an empty list, which would look as if week 37 had produced nothing. If output is deleted earlier, for example for privacy, the answer says that too.

## Easy to confuse

- **Streamed text and an accepted draft.** While A3 is `RUNNING`, the model's text can look exactly like draft 3. Only draft 3 in A3's accepted Outcome is part of the record. The streamed text cannot show that the editor approved, or that anything was published.
- **Progress and an Emission.** Draft 1 is in both revision 1 and an Emission. Progress is saved state for the agent's next [Activation](02-who-writes-the-report.md). The Emission is output for readers. The two can hold the same text and still do different jobs.

You can now say when each draft became readable, who could read it, and why reading it changed nothing in week 37.

**Exact rules:** [output and observers](rules/output.md).
