# 1. Starting a report

*Executions, Definitions and authority*

Monday, 09:00. The report application asks ArrokothI for week 37's report. Nothing has run yet, and nobody has written a word. This chapter follows that one request, and answers the first question every application has: what can it do with one piece of work?

## Four names describe the request

The **Kernel** is the part of ArrokothI that keeps each Execution's record and decides what has happened to it. The report application talks only to the Kernel. The Kernel never runs the report's program itself. [Chapter 2](02-who-writes-the-report.md) introduces the code that does.

The [opening](README.md) called each weekly report an **Execution**. More exactly, an Execution is one piece of work that the application can address on its own, by an ID the Kernel never reuses. Week 37's report is one Execution. Week 38's report will be another.

An Execution's **Definition** is the exact program it runs. Week 37's Definition is *Weekly report* v3, a published blueprint version. The Kernel records which version it is, without reading what the program does.

An Execution's **authority** is the upper limit on what it may do through the Kernel. Week 37 asks for the authority named `weekly-reports`. It covers reading the sales data, starting another Execution to produce the final figures, asking the editor, and publishing to the company's internal site.

Two more words stay plain. The *input* is what the application gives the work. The *result* is what the work hands back when it completes. Week 37's input is "week 37", with the week's preliminary sales figures. Its result, on Wednesday, will be the address of the published report.

## One request creates the Execution

The application sends a single create request, and the Kernel handles it in three steps.

1. **The request.** It names the Definition, *Weekly report* v3. It carries the input. It asks for the authority `weekly-reports`. It sets a deadline of Friday 18:00. It also carries `week-37`, a name the application chose for this request.
2. **The check.** The Kernel identifies the caller from the authenticated connection, never from a name written inside the request. It checks that the report application may give new work the authority `weekly-reports`. If the application may not, the Kernel refuses the request and creates nothing.
3. **The decision.** The Kernel creates week 37 in one decision. That decision fixes the Execution's ID, its Definition, its authority, its input and its deadline. It also fixes how the work's saved state will be read, which [chapter 2](02-who-writes-the-report.md) explains. The Kernel then answers with week 37's ID.

Week 37 now exists, ready for its first piece of work. Nothing has run yet.

Creating everything in one decision means week 37 never exists half-made. There is no moment when it has an ID but no authority, or a Definition but no input. Either the whole Execution exists, or none of it does. Because the input arrives inside the same decision, week 37 never exists with nothing to do.

The name `week-37` protects the application against a lost reply. Suppose the Kernel's answer in step 3 never arrives. The application sends the same request again, under the same name. The Kernel recognizes the repeat and answers with week 37, instead of creating a second report. That works while the Kernel still keeps the record of Monday's request, and while the application may still create such work. [Chapter 9](09-the-reply-is-lost.md) explains how, and what happens after the record is gone.

The deadline limits how long week 37 may live. It is part of the creation decision, so nothing accepted later can move or remove it. Once Friday 18:00 has passed, the Kernel cancels week 37 if it has not ended by then. [Chapter 8](08-finishing.md) explains what that involves.

## After creation, the ID is all the application needs

From now on the application refers to week 37 by its ID. With it, the application can make three more requests:

- send week 37 more input;
- inspect week 37: its state, what it has produced so far, and its result once it ends;
- cancel week 37.

With creation, these four requests are everything an application can do with one Execution. The application never needs to know who is doing the work, or where. The Kernel answers every request from its record.

Knowing the ID grants nothing by itself. The Kernel checks each request against who is asking. Only those allowed to inspect week 37 can read it. Sending it input needs a permission of its own. [Chapter 5](05-the-editor-approves.md) covers who may do what.

The Kernel never reuses an ID, because answers can arrive long after the work they belong to has ended. A person may reply next week. A service may answer an hour late. If the Kernel gave week 37's ID to new work, such a late answer could land in work that has nothing to do with it. No ID is ever reused, even after an Execution's record is deleted. So a late answer can never reach other work.

## Why does week 37 name a version?

Week 37 names *Weekly report* v3 exactly, not "the latest *Weekly report*". A name points at whatever it means when someone looks it up. Week 37 lives from Monday to Wednesday, and the latest version changes on Tuesday. Because creation fixed v3, every later step of week 37 runs v3.

Authority is fixed the same way. The Kernel records `weekly-reports` with week 37 in the creation decision. From then on, everything week 37 asks the Kernel to do is checked against that limit. Staying within the limit is not enough on its own: each action is also checked at the moment it happens, as [chapter 5](05-the-editor-approves.md) shows.

## What you can now predict

Next Monday the application creates week 38's report. Week 38 is a different Execution. It has its own ID, its own Definition, its own authority and its own record. Cancelling week 37 would leave week 38 untouched. A late answer addressed to week 37 can never reach week 38.

Now change a different fact. Suppose the report application were not allowed to give new work the authority `weekly-reports`. The Kernel would refuse the create request in step 2. No Execution would exist: no ID, no record, nothing to cancel.

## Easy to confuse

- **The Execution and the process doing the work.** Suppose the machine running week 37's agent restarts on Tuesday. Week 37 is still the same Execution, with the same ID. Processes come and go while the work stays one Execution. [Chapter 11](11-a-machine-restarts.md) shows what else survives the restart.
- **The authority asked for and the caller's own permissions.** The report application may be allowed to do much more than prepare reports. Week 37 gets only `weekly-reports`, the authority its request named. A create request never hands the new work the caller's whole list of permissions.

You can now say what an application can do with one Execution, and which facts the Kernel fixes when it creates one.

**Exact rules:** [creating work and sending input](rules/requests.md).
