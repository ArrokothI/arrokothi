# 9. The reply is lost

*Request keys*

Monday, 09:00. The report application sends the create request for week 37's report ([chapter 1](01-starting-a-report.md)). One fact changes: the connection drops before the [Kernel](01-starting-a-report.md)'s answer reaches the application. This chapter answers the caller's question: did my request happen, and how do I ask again without doing it twice?

## A request key names one request

A **request key** is a name the caller chooses for one request that changes what the Kernel has recorded. Week 37's create request carries the request key `week-37`. Payment APIs call the same idea an *idempotency key*. A request is idempotent when sending it twice has the same effect as sending it once.

Three things together name a request: who sent it, what it is for, and its request key. In week 37's deployment, a create request is for the [authority](01-starting-a-report.md) the new work will have, here `weekly-reports`. For input, it is the [Execution](01-starting-a-report.md) the input is sent to. The Kernel takes who sent it from the authenticated connection, as it does for every request.

When the Kernel accepts a request, it keeps a record of it in the same decision. The record holds those three things, a fingerprint of the content, and the answer the Kernel gave. The fingerprint is a hash of the content in a standard form. Reformatting the same JSON on the way does not change it. The Kernel compares fingerprints to tell whether a repeat carries the same content.

Every request that changes what the Kernel has recorded carries a request key and follows this rule. That includes creating an Execution, sending it input, and a person's answer or approval passed on by the application.

## Asking again returns the first answer

1. **The first request.** The application sends the create request under `week-37`. The Kernel checks the caller and creates week 37. In the same decision, it keeps the request's record with its answer: week 37's ID. The connection drops, and the answer never arrives.
2. **A timeout says nothing.** From the application's side, three cases look the same. The request may never have reached the Kernel. The Kernel may have created week 37, with its answer lost on the way back. Or the answer may have arrived, and the application, restarting before it saved the ID, sent the request again anyway.
3. **The application repeats itself exactly.** It sends the same content under the same key. That is its one safe move.
4. **The Kernel checks the caller first.** As for any create request, the report application must still be allowed to give new work the [authority](01-starting-a-report.md) `weekly-reports`. If it no longer may, the Kernel refuses the repeat without looking anything up.
5. **Then the Kernel looks the request up.** It finds the record for `week-37` from the report application, and the fingerprints match. It creates nothing. It returns the stored answer: week 37's ID.

If the first request never arrived, step 5 finds no record. The repeat is then the first arrival. The Kernel creates week 37 now. Either way, exactly one week 37 exists. The application never needed to know which case it was in.

Returning a stored answer decides nothing again. By the time the repeat arrives, week 37 may already be `RUNNING` in A1. The answer is still the one the Kernel gave at 09:00. The repeat changes nothing in week 37.

### Input follows the same rule

The same loss can hit input. On Tuesday at 10:00, the report application passes on the editor's correction, the answer to the review, under a request key of its own. The Kernel accepts the correction as an [Event](03-waiting-for-the-editor.md) and closes the review request ([chapter 7](07-asking-others.md)). Suppose the Kernel's answer to the application is lost again. The application sends the correction again, under the same key.

By now the review request is closed. A new answer to it would be refused. But the Kernel looks the request up right after checking the caller, before anything else. The lookup finds Tuesday's record, with a matching fingerprint. So the application gets the stored answer. The correction is recorded once. Week 37 is not woken a second time.

The order is what makes this work. The first arrival closed the review request. If the Kernel checked whether the request was still open before the lookup, it would refuse an exact repeat. Every request that carries a key is looked up right after the caller is checked. So even after week 37 has completed, a repeat of Tuesday's correction gets its stored answer, while the Kernel keeps it.

## What you can now predict

**A key reused for new work.** Monday of week 38. Through a bug, the application sends week 38's create request under `week-37`. The caller and the key match Monday's record, but the fingerprint does not: the request names week 38's input and *Weekly report* v4. While the Kernel still keeps Monday's record, it refuses the request as a conflict. It changes nothing: week 37 stays as it was, and no week 38 report is created. The application must send week 38's request under its own key, such as `week-38`.

**A repeat after the record is gone.** The Kernel keeps each stored answer for a period the deployment publishes, so a caller knows how long asking again is safe. Suppose the application repeats Monday's request only after that period. Once the stored answer is no longer kept, a repeat is never quietly treated as new work. The deployment publishes what happens instead: the Kernel refuses the repeat outright, or requires a fresh, deliberate request. [Chapter 13](13-what-the-record-proves.md) shows the small record that lets a deployment recognize such a late repeat.

## Easy to confuse

- **The same content and the same request.** Suppose the team wants two reports with identical content, one for each of two audiences. The application sends the second under a new key, and gets a second, independent Execution. Content cannot say "this is the same request again"; only the key can. That is why the caller chooses each key, and never computes it from the content.
- **The same key from another caller.** Another team's service creates its own report under the key `week-37`. That is a different request, because a different caller sent it. Neither request can find, repeat or conflict with the other.

You can now say what a caller should do after a lost answer, and what the Kernel answers to each kind of repeat.

**Exact rules:** [requests and identity](rules/requests.md).
