# 13. What the record proves

*Evidence, inspection and retention*

A month after week 37 completed, an auditor asks a question: did the editor approve exactly the text that was published? Nobody who worked on week 37 needs to remember the answer. This chapter answers what the record can be trusted to show, and what it cannot.

## Five names for what the record can show

**Evidence** is a kept record that supports one specific claim, and nothing beyond it. The editor's recorded [exact consent](05-the-editor-approves.md) is evidence that the editor approved one exact request: `publish_report` version 2, with draft 3's exact text, to the internal site. It is no evidence that anything was published. Other records answer that.

**Inspection** is reading an [Execution](01-starting-a-report.md)'s accepted record, by a [principal](05-the-editor-approves.md) allowed to inspect it. The auditor is allowed to inspect week 37. The auditor may also read week 37's output, which is a separate permission ([chapter 1](01-starting-a-report.md)). Inspection shows only what the auditor may see. Within that, it shows week 37's states, its [Activations](02-who-writes-the-report.md) and their [Outcomes](02-who-writes-the-report.md). It also shows its [Events](03-waiting-for-the-editor.md) and what became of each. For each action, it shows the consent, the [action attempts](04-publishing-the-report.md) and their [settlements](04-publishing-the-report.md). It never shows an [attempt token](10-two-workers-one-question.md). Inspecting changes nothing in week 37, and it grants no other permission.

**Retention** is how long the deployment keeps each kind of record. The deployment publishes a separate period for each kind, such as stored answers ([chapter 9](09-the-reply-is-lost.md)), output ([chapter 6](06-the-team-follows-along.md)) and action records. A month after week 37, the deployment still keeps every record the auditor needs.

A **pin** is a hold that keeps a record from being deleted while something still needs it, within the deployment's published limits. Had week 37's publication stayed unknown ([chapter 12](12-the-service-may-have-published.md)), its evidence would be pinned while someone still answered for it. A pin lasts as long as that need, and no longer.

A **tombstone** is a small record that a deployment may choose to keep after a request's content is deleted: enough for the [Kernel](01-starting-a-report.md) to recognize a repeat, not enough to restore the content. Suppose the deployment deletes the content of Monday's create request and keeps a tombstone. A tombstone keeps the three things that name the request, and its fingerprint. So a very late exact repeat is still recognized as one ([chapter 9](09-the-reply-is-lost.md)). It cannot give back the preliminary figures. A fingerprint of a short or guessable value can often be reversed by trying candidates. So a tombstone does not make the content anonymous.

## How the auditor answers the question

1. **The auditor inspects week 37.** The Kernel checks that the auditor may inspect week 37. It then shows week 37's [Execution History](11-a-machine-restarts.md), within what the auditor may see.
2. **The record keeps the chain.** A3's [batch](03-waiting-for-the-editor.md) carried the final figures. A3's accepted Outcome saved draft 3 as revision 3 and proposed the publication. The editor's yes names that action's exact request. [Admission](04-publishing-the-report.md) recorded the decision that allowed it, together with the action attempt and its exact request. The settlement records the service's answer to that action attempt: published, at the page's address.
3. **Two records name the same request.** The yes and the action attempt each record the exact request: `publish_report` version 2, the internal site and draft 3's exact text. The auditor checks that they match. They do, because admission checks that the yes covers exactly that request before each action attempt.
4. **Together, they answer the auditor.** The editor approved exactly the request the adapter sent. The service reported that it published that request.
5. **The record claims nothing more.** The yes shows that the editor said yes to this exact request. It does not show that the editor read every line. The settlement shows what the service reported about this action attempt. It does not show what the page shows today. The History also cannot say why the agent chose its figures, because the Kernel never saw the agent's model calls.

### Each record proves one thing

| Record | Shows | Does not show |
| --- | --- | --- |
| A3's accepted Outcome | The Kernel accepted a proposal to publish draft 3 | That anything was published |
| The editor's yes | The editor approved this exact request | That the editor read every line |
| Admission and the action attempt | This action attempt was allowed, with this exact request | That the request reached the service |
| The settlement | What the service reported about this action attempt | What happened to the page afterward |
| The agent's own words, such as "published as approved" | What the agent claimed | Consent, a publication, or any decision the Kernel accepted |

Later evidence is added beside earlier evidence, never written over it. In [chapter 12](12-the-service-may-have-published.md)'s variation, the auditor would see both records. One is the unknown that A4 carried. The other is the later evidence that the page was published.

### A missing record never looks like nothing happened

A read of a record that is no longer kept answers that it is unavailable. It never answers with an empty list, which would read as "nothing happened". Often the answer also says whether the record expired or was deleted, and the Kernel keeps who authorized a deletion where it is allowed to. A reader who may not see the record learns nothing about whether it ever existed. [Chapter 6](06-the-team-follows-along.md) showed this for output; it holds for every kind of record.

## What you can now predict

**Some records have expired.** Change one fact: the deployment keeps output for two weeks, and action records, with the exact requests they carry, for a year. A month later, the auditor asks to read draft 3 as output. The answer is that week 37's output has expired. The yes, the admission, the action attempt and the settlement are still kept. They still show that the editor approved exactly the request that was sent, and what the service answered. No draft can be read as output any more, and the answer says so. Other copies, such as the progress revisions that saved the drafts, have retention periods of their own. Draft 3's exact text is also in the action records. So the auditor knows which questions the output no longer answers, and where else to look.

## Easy to confuse

- **A passing test and a guarantee.** Suppose the team tests *Weekly report* against a fake publication service. The test proposes publishing to a public website in place of the fixed site, checks that no page appeared, and passes. But the fake might have refused the request itself, after it got past admission, which should have refused it ([chapter 4](04-publishing-the-report.md)). A test shows a guarantee only when it checks the record of the part that keeps it: here, admission's refusal, with no action attempt.

You can now say what each of week 37's records proves, what it cannot, and what a missing record answers.

**Exact rules:** [evidence and retention](rules/evidence.md).
