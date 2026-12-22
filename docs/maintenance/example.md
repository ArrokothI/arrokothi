# The running example: week 37's report

The [architecture book](../architecture/README.md) follows one piece of work from request to result. This page records that story: who is in it, what happens when, and which fact each chapter changes. Every chapter's example must agree with this page. When a chapter needs a different history, it states the one fact it changes and leaves the rest as recorded here.

## Who is in the story

- **The reporting team** builds the *Weekly report* blueprint in the factory.
- **The report application** is the team's service. Every Monday at 09:00 it asks ArrokothI for that week's report. It is the caller in every request below.
- **The report agent** is the Runtime. A model decides what to do next: draft, ask, gather figures, publish. It is built with an existing agent framework, which a Driver adapts.
- **The editor** is a person. They correct the draft and approve what is published.
- **The finance team's *Sales figures* blueprint** produces a week's final figures. The report agent starts it as a child Execution.
- **The publication service** puts the report on the company's internal site. The operation that reaches it is `publish_report`.
- **The team dashboard** shows each draft once the Kernel has accepted it.

## Versions

| *Weekly report* version | Published | Runs |
| --- | --- | --- |
| v3 | Before week 36 | Weeks 36 and 37 |
| v4 | Tuesday of week 37, 11:00 | Weeks 38 to 41 |
| v5 | Tuesday of week 41 | Week 42 onward |

## What happens in week 37

| When | What happens | State afterward | Told in |
| --- | --- | --- | --- |
| Mon 09:00 | The application creates the Execution for week 37. It names *Weekly report* v3, the input "week 37" with preliminary figures, the authority `weekly-reports`, the request key `week-37` and an Execution deadline of Friday 18:00. | `READY` | 1 |
| Mon 09:00 | Activation A1 starts from no progress and carries the initial input. The agent writes draft 1. Its Outcome saves draft 1 as progress, which the Kernel numbers revision 1. The same Outcome shows draft 1 as an Emission and asks the editor to review it. It waits until Wednesday 12:00 for the editor's answer to the review, or for a correction the editor sends through the application, whichever comes first. | `WAITING` | 2, 3, 6, 7 |
| Tue 10:00 | The editor answers with a correction: the north region's sales total is wrong. The Kernel accepts the answer as an Event. It matches the wait. | `READY` | 3 |
| Tue 10:00 | Activation A2 carries the correction. The agent writes draft 2 (revision 2). Its Outcome starts a *Sales figures* child Execution for week 37's final figures and waits for the child's result. | `WAITING` | 3, 7 |
| Tue 11:00 | The team publishes and deploys *Weekly report* v4, whose chart shows returns beside sales. Week 37 keeps v3. | `WAITING` | Opening, 18 |
| Tue 15:00 | The child completes. The Kernel routes its result to week 37 as an Event. It matches the wait. | `READY` | 7 |
| Tue 15:00 | Activation A3 carries the final figures. The agent writes draft 3 (revision 3) and calls its publish tool. The Outcome proposes an Effect, `publish_report` with draft 3, and waits for the publication result. Policy requires the editor's exact consent before any attempt. | `WAITING` | 4, 5 |
| Wed 09:00 | The editor approves exactly draft 3, to the internal site, under `publish_report` version 2. Admission passes. The Kernel records the attempt, and a trusted adapter calls the publication service. The service returns the page's address. The Kernel settles the attempt as published and records the result as an Event. | `READY` | 4, 5 |
| Wed 09:00 | Activation A4 returns the result to the agent, which proposes completion with the page's address as the result. Every action is settled, the child has ended and the editor's request is closed. | `COMPLETED` | 8 |
| Mon of week 38 | The application creates week 38's Execution with v4. | | Opening, 19 |
| Weeks 38 to 41 | The editor keeps sending the same correction: put the largest region first. | | 19 |
| Tue of week 41 | The team publishes and deploys v5. Week 41 keeps v4. | | 19 |
| Mon of week 42 | The application creates week 42's Execution with v5. | | 19 |
| A month later | An auditor asks whether the editor approved exactly the text that was published. | | 13 |

## What each chapter changes

Chapters in Parts I and II tell the history above, revealing more of it as they go. A later chapter may say "A1's Outcome also carried…", but it never contradicts an earlier one. Parts III to V change one fact each:

| Chapter | The one fact it changes |
| --- | --- |
| 2 | On Tuesday the team upgrades the Driver. The new Driver saves the agent's conversation in a different shape. |
| 3 | The editor sends a correction through the application while A1 is still running. Or the editor never answers, and Wednesday 12:00 passes. Or the agent keeps working on the charts after A1's Outcome. |
| 5 | After the editor approves, the agent changes one figure in draft 3. |
| 6 | The team also wants the final report emailed. |
| 7 | The child fails. Or the agent needs a number from the finance team's quarter-close Execution, which it does not own. |
| 8 | The publication result is still unknown at completion. Or the application cancels week 37 while A4's completion is being accepted. Or Friday 18:00 passes. |
| 9 | Monday's reply to the create request is lost. |
| 10 | The worker running A2 goes silent after the Kernel sends it. |
| 11 | The machine running the agent restarts during A3. Or only the Kernel restarts, or both. |
| 12 | The adapter's call to the publication service times out. |
| 14 | The same Runtime is written as a workflow instead of an agent. Or a helper agent wants to publish. |
| 15 | While A3's model is choosing to publish, the team brings a new version of the publish tool into use. The old one adds the draft as a new page; the new one replaces the newest page on the site. Or two inferred claims about the editor disagree. |
| 16 | The Driver leaves the framework's automatic retry on, and the publication result is unknown. No idempotency key matches the two proposals. |
| 17 | The application runs on a developer's laptop as well as in production. Or many businesses share one deployment. Or the team builds on an engine that repeats steps by itself. |
| 18 | The assistant also proposes a tool that emails customers, and the card shows it before v4 is frozen. Or a team at another company copies *Weekly report* v4 from a gallery. |
| 19 | In week 38, the publication service never answers, and a team member who may settle the action finds the page at 09:02. Or v5 turns out worse, and the team deploys v4 again. A small business's intake agent shows how a website widget works. |

## Facts that stay fixed

- Revisions: A1 accepts revision 1, A2 revision 2, A3 revision 3. The Kernel assigns these numbers.
- Week 37 runs *Weekly report* v3 throughout. Week 38 runs v4. The team runs ArrokothI as a service, and the report application calls its API. Each report's own model calls may cost $5 at most. The Skill that guides its summaries holds only text. v4's card is the same as v3's. *Weekly report* names an exact version of *Sales figures*.
- Week 37's agent stops after each Outcome. That is how this agent is built, not something the Kernel requires.
- The authority `weekly-reports` covers reading the sales data, starting a *Sales figures* child, asking the editor and publishing to the internal site.
- The wait in A1 has a deadline. The waits in A2 and A3 do not.
- In A2, the agent rewrites the summaries of three regions side by side. A helper agent reads the west region's data (chapter 14).
- The report agent is built in the factory. It uses an existing agent framework, holds no keys, and acts outside only through its blueprint's tools.
- The agent does not count on the model provider to remember earlier calls (chapter 15).
- What repeats when an Activation is re-executed: model calls, reads, and new files in the agent's own folder, such as charts. Nothing uses those files until an accepted Outcome names them (chapters 11, 16, 17).
- *Sales figures* uses two tools from an MCP server. Week 37 itself uses none (chapter 16).
- In production, the agent runs in a container that can reach the Kernel, the model gateway and the data the team granted. It cannot reach a trusted adapter (chapter 17).
