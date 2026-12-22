# 19. Using and improving it

*Deploying, watching and improving*

Monday of week 38, 09:00. Week 37 completed last Wednesday, on v3. The report application now asks for week 38's report, and this one will run v4. This last chapter answers how people reach a published blueprint, how the team looks after the work it does, and how the blueprint gets better.

## Three ways in

Publishing froze v4. It did not make anyone use it. To **deploy** a version is to give its file to a deployment and open a way in for requests. The team deployed v4 last Tuesday, right after publishing it. There are three ways in:

| Way in | Who sends the requests | How the Kernel learns who is asking | Where the agent runs |
| --- | --- | --- | --- |
| An API | An application's own code, such as the report application | A secret key that the application keeps on its server | In the deployment |
| A **widget**, a chat window on a web page | A visitor's browser | A key that anyone may see, described below | In the deployment |
| A library | An application, from inside its own process | The application's own code says so | In the application's process, with the application's database |

With a library, the application's process does both jobs from [chapter 17](17-where-it-runs.md): it is the [Kernel Worker](17-where-it-runs.md) and the [Execution Host](17-where-it-runs.md). The [Kernel](01-starting-a-report.md)'s rules are the same for all three.

The report application uses the API. Its request for week 38 looks like [chapter 1](01-starting-a-report.md)'s. It names *Weekly report* v4 and carries the request key `week-38`. The Kernel creates a new [Execution](01-starting-a-report.md), and v4 is its [Definition](01-starting-a-report.md) for good.

### A key that anyone may see

A small business has a blueprint of its own. Its agent takes a visitor's inquiry, shows a summary, and emails the summary to the business once the visitor confirms it. The business adds the agent to its website by pasting a short snippet into the page.

Whoever opens the page can read that snippet. So the widget cannot carry a secret. It carries a **publishable key**, which is safe to show because it can do so little. It starts conversations with one published blueprint, from the websites the business listed. It has a rate limit, and a limit on what it may spend each day. Each conversation has a spending limit of its own too.

Each conversation is an Execution. When the Kernel creates it, the visitor's browser gets a **visitor token**, which reaches that one conversation and no other. When the business deploys a newer version, the snippet stays as it is. New conversations start with the newer version, and open ones keep theirs.

Here is what someone could try, and what stops them:

| Someone tries to | What happens |
| --- | --- |
| Put the widget on another website | Requests from that website are refused |
| Send requests from a program that pretends to be the business's website | The website check cannot tell. The rate limit and the spending limits bound what the program can use up |
| Read another visitor's conversation | The Kernel answers as if that conversation did not exist |
| Talk the agent into emailing someone else | The blueprint fixed the recipient, so [admission](04-publishing-the-report.md) refuses any other |
| Have the agent's reply load a picture whose address carries the conversation to another website | The widget shows no pictures from elsewhere, and links only to websites the business allowed |

### When a spending limit is reached

A busy day can reach these limits even when nobody means harm. This is what happens at each:

- **The key's limit for the day.** New conversations are refused until the next day. Open ones go on, each within its own limit. Otherwise a stranger who floods the widget could cut off visitors in the middle of a conversation.
- **The hard stop.** Letting open conversations go on leaves a gap. A program could open a thousand of them while they still cost almost nothing, and then use them all. So the key has a second, higher limit for the day, twice the first unless the business changes it. When it is reached, the gateway refuses every model call made for that key until the next day.
- **A conversation's own limit.** The gateway refuses the agent's next model call. The agent cannot go on, so it proposes `fail`, and the conversation ends as [`FAILED`](03-waiting-for-the-editor.md). The record says why. After a hard stop, an open conversation ends the same way at its next model call.

Each time, the visitor sees a message the business wrote, such as a number to call.

## The team looks after week 38

The **operator inbox** is the team's daily view of its Executions. It is a [recipe](18-building-a-blueprint.md) like any other. Whatever a person does in it is a function call, and the Kernel checks that person's permission for each one.

| What the inbox shows | What a person with permission can do |
| --- | --- |
| Recent Executions and their states, with the reason for any that is [held](11-a-machine-restarts.md) | Open one and follow what it did, or cancel it |
| Actions waiting for a yes, each with its exact request | Approve or refuse |
| Actions whose result is unknown | Record what they found out |

On Tuesday, week 38's agent proposes its publication, and the action appears in the inbox. The team member who sees it there cannot approve it. Policy asks for the editor's yes, and the editor gives it in the report application, as in [chapter 5](05-the-editor-approves.md).

Now suppose the publication service never answers, and the Kernel has no reliable way to ask it ([chapter 12](12-the-service-may-have-published.md)). The inbox shows the publication as unknown. A team member who is allowed to read the service's own records looks there, and finds that the page went live at 09:02. They record that, with the page's address. The Kernel adds it to the record as new evidence, with their name, and keeps the earlier "unknown". Had they only failed to find the page, the result would have stayed unknown.

## From version 4 to version 5

Over the next weeks, the editor sends the same correction again and again: put the largest region first.

1. **The assistant proposes.** A team member asks the assistant how to improve the blueprint. With that person's permissions, it reads the recent Executions and finds the repeated correction. It proposes two calls. One changes the instructions, and the other saves one of those weeks as a new [scenario](18-building-a-blueprint.md).
2. **The scenarios check.** Before the change is kept, every saved scenario runs with it. A change that puts the regions in order and gets a total wrong would show up here. All of them pass, and the team accepts.
3. **Two Mondays.** On Tuesday of week 41, the team publishes and deploys v5. Week 41's report is still in progress. It keeps v4 to its end, as week 37 kept v3. On Monday of week 42, the application asks for the next report, and that one starts with v5.

```text
What the team builds                  What the application starts

Weekly report blueprint
    version 3 ─────────────────────► week 36 and 37 reports
    version 4 ─────────────────────► week 38 to 41 reports
    version 5 ─────────────────────► week 42 report
```

This is the picture from the [opening](README.md), a few weeks later.

## What you can now predict

**Version 5 turns out worse.** Change one fact: week 42's first draft is worse than any before it, though every scenario passed. The team deploys v4 again. It can, because a published version never changes and v4 is exactly what it was. Week 43 starts with v4. Week 42 keeps v5, because nothing can change an Execution's Definition. If the team does not want to wait for it, the application cancels week 42 and asks for a new report with v4. That is a new request, so it carries a new request key ([chapter 9](09-the-reply-is-lost.md)). The team also saves week 42 as a scenario, so the next version has to do better.

## Easy to confuse

- **Publishing and deploying a version.** Publishing v5 freezes it. Deploying v5 lets new work start with it. Neither one touches work already in progress.
- **The factory and the deployment.** The factory keeps the blueprints. The deployment keeps the keys, the conversations and the Kernel's records. They can be installed together or apart. When they are apart, week 38 goes on even while the factory is switched off, because a published version is a complete file.

You can now follow a report all the way round. It starts from a blueprint, it leaves a record of what it did, and that record helps the team make the next version. That is ArrokothI from end to end. The rules pages hold the exact decisions behind each chapter.

**Exact rules:** [the factory function catalog](factory/catalog.md), and [accepting a request through a website widget](rules/requests.md#accepting-a-request-through-a-website-widget).
