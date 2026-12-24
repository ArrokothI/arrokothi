# Glossary

Every name the book teaches, in one line, with the chapter that teaches it. The chapter and the [rules](README.md#looking-things-up) say more, and they win if a line here seems to say something else. Words that only one rules page needs are in that page's own table of terms.

| Name | In one line | Taught in |
| --- | --- | --- |
| A2A | A protocol through which one agent asks another for work | [16](16-adapting-a-framework.md) |
| Abandonment | Giving up an unfinished duty by an explicit policy decision | [8](08-finishing.md) |
| Action attempt | One physical try at an action: one call to the outside service | [4](04-publishing-the-report.md) |
| Activation | The Kernel's question to a Runtime: continue this Execution from this saved progress, with these new inputs | [2](02-who-writes-the-report.md) |
| Admission | The Kernel's decision that one action attempt may go ahead now, recorded before it is sent | [4](04-publishing-the-report.md) |
| Agent | A Runtime in which a model decides, during the work, what to do next and when it is done | [14](14-inside-a-runtime.md) |
| Asserted fact | Something an application decided is true and answers for | [15](15-what-the-model-sees.md) |
| Attempt token | An unguessable secret the Kernel issues to one Runtime attempt | [10](10-two-workers-one-question.md) |
| Authority | The upper limit on what an Execution may do through the Kernel | [1](01-starting-a-report.md), [5](05-the-editor-approves.md) |
| Batch | The fixed set of Events one Activation carries | [3](03-waiting-for-the-editor.md) |
| Blueprint | One program, packaged with the limits on what it may do | [18](18-building-a-blueprint.md) |
| Blueprint draft | The one copy of a blueprint that can change | [18](18-building-a-blueprint.md) |
| Blueprint version | A version of a blueprint that never changes once published | [Opening](README.md) |
| Cancellation | The Kernel's decision to end an Execution as `CANCELLED` | [8](08-finishing.md) |
| Card | The limits of a blueprint version in plain words | [18](18-building-a-blueprint.md) |
| Checkpoint | A reference to a fixed state of the Runtime's own work | [11](11-a-machine-restarts.md) |
| Child | An Execution started by another Execution, its owner, through an Effect | [7](07-asking-others.md) |
| Cleanup debt | What still has to be cleaned up after an Execution has ended | [17](17-where-it-runs.md) |
| Compensation | A new action that counters one that already happened | [12](12-the-service-may-have-published.md) |
| Context | Everything a Runtime shows a model for one call | [15](15-what-the-model-sees.md) |
| Cursor | A position in one Execution's output | [6](06-the-team-follows-along.md) |
| Definition | The exact program an Execution runs, fixed when it is created | [Opening](README.md), [1](01-starting-a-report.md) |
| Deploy | To give a version to a deployment, so that new work can start with it | [19](19-using-and-improving-it.md) |
| Disclosure | What has actually been sent to someone | [15](15-what-the-model-sees.md) |
| Driver | A small adapter that translates between the Kernel and one kind of Runtime | [2](02-who-writes-the-report.md), [16](16-adapting-a-framework.md) |
| Effect | A proposal, inside an Outcome, for one action the Kernel carries out for the Execution | [4](04-publishing-the-report.md) |
| Emission | Output in an accepted Outcome, kept for others to read | [6](06-the-team-follows-along.md) |
| Event | An input the Kernel has accepted for one Execution | [3](03-waiting-for-the-editor.md) |
| Exact consent | A person's yes to one exact request, and to nothing else | [5](05-the-editor-approves.md) |
| Execution | One piece of work that the application can address by its own ID | [Opening](README.md), [1](01-starting-a-report.md) |
| Execution deadline | The limit on how long the whole Execution may live. Only the application can change it | [8](08-finishing.md) |
| Execution History | The Kernel's ordered record of its own decisions about one Execution | [11](11-a-machine-restarts.md) |
| Execution Host | A process that runs Runtime code | [17](17-where-it-runs.md) |
| Hard stop | A second spending limit for the day, which open conversations cannot pass either | [19](19-using-and-improving-it.md) |
| Human input request | A question to a person, opened by an Effect | [7](07-asking-others.md) |
| Inferred claim | Something a program concluded from other material | [15](15-what-the-model-sees.md) |
| Inspection | Reading an Execution's accepted record | [13](13-what-the-record-proves.md) |
| Kernel | The part of ArrokothI that keeps each Execution's record and decides what has happened to it | [1](01-starting-a-report.md) |
| Kernel Worker | A process that makes the Kernel's decisions | [17](17-where-it-runs.md) |
| Local branch | A line of work that goes on beside others inside one Runtime | [14](14-inside-a-runtime.md) |
| Local worker | Work a Runtime hands off and still answers for itself | [14](14-inside-a-runtime.md) |
| Locator | A reference that finds the Runtime's own work, but does not fix its state | [11](11-a-machine-restarts.md) |
| Logical action | The one action the Kernel created when it accepted an Effect. Its arguments never change | [12](12-the-service-may-have-published.md) |
| Mailbox | The Events the Kernel has accepted for an Execution | [3](03-waiting-for-the-editor.md) |
| MCP | A protocol through which a server offers tools to agents | [16](16-adapting-a-framework.md) |
| Message | Input that one Execution sends to another that already exists | [7](07-asking-others.md) |
| Native feature | Something a framework already does by itself | [16](16-adapting-a-framework.md) |
| Operation | A named, versioned action, declared before any Execution uses it | [4](04-publishing-the-report.md) |
| Outcome | The Runtime's proposed answer to one Activation, accepted whole or not at all | [2](02-who-writes-the-report.md) |
| Output obligation | The Kernel's promise to keep accepted output readable to those allowed to read it | [6](06-the-team-follows-along.md) |
| Owner | The Execution that started a child | [7](07-asking-others.md) |
| Pin | What keeps a record from being deleted while something still needs it | [13](13-what-the-record-proves.md) |
| Principal | An authenticated identity that asks the Kernel for things | [5](05-the-editor-approves.md) |
| Progress | What the Runtime saves in an accepted Outcome, so that the work can go on from there | [2](02-who-writes-the-report.md) |
| Provisional output | What a Runtime shows while it works, before the Kernel has accepted its Outcome | [6](06-the-team-follows-along.md) |
| Publishable key | The key in a website's widget, which is safe to show because it can do so little | [19](19-using-and-improving-it.md) |
| Reconciliation | Finding out what an action attempt did, without sending it again | [12](12-the-service-may-have-published.md) |
| Recovery | How the Kernel takes up an Execution whose worker went quiet: reattach, re-execute or hold | [11](11-a-machine-restarts.md) |
| Reply | The answer to a message that asked a question | [7](07-asking-others.md) |
| Request key | A name the caller chooses for one request, so that a repeat is recognized | [9](09-the-reply-is-lost.md) |
| Retention | How long the deployment keeps each kind of record | [13](13-what-the-record-proves.md) |
| Runtime | The code that does an Execution's work | [2](02-who-writes-the-report.md) |
| Runtime attempt | One effort to answer an Activation | [10](10-two-workers-one-question.md) |
| Runtime contract | The agreement a Driver follows when it translates | [2](02-who-writes-the-report.md) |
| Safe retry | A further action attempt after one whose result is unknown, where repeating is known to be safe | [12](12-the-service-may-have-published.md) |
| Scenario | A saved conversation, with the result it should reach | [18](18-building-a-blueprint.md) |
| Scheduler lease | A worker's claim on an Activation, which lapses if the worker goes quiet | [11](11-a-machine-restarts.md) |
| Settlement | The Kernel's record of what an action attempt did, or that nobody can tell | [4](04-publishing-the-report.md) |
| Skill | A package of instructions, reference files and scripts, made in one place to be used in another | [14](14-inside-a-runtime.md) |
| State | Where an Execution stands: `READY`, `RUNNING`, `WAITING`, `COMPLETED`, `FAILED` or `CANCELLED` | [3](03-waiting-for-the-editor.md) |
| Subscription | An observer's standing request to read an Execution's output as the Kernel accepts it | [6](06-the-team-follows-along.md) |
| Support record | A Driver author's published statement of which guarantees the Driver keeps, and what shows it | [16](16-adapting-a-framework.md) |
| Takeover | The Kernel's decision to replace a Runtime attempt with a new one at the same Activation | [10](10-two-workers-one-question.md) |
| Timeout Event | The Event the Kernel creates when a wait's deadline has passed and nothing ended the wait first | [3](03-waiting-for-the-editor.md) |
| Tombstone | What is kept of a deleted request: enough to recognize a repeat, not enough to restore the content | [13](13-what-the-record-proves.md) |
| Transfer | Handing an unfinished duty to a named, lasting owner that agrees to answer for it | [8](08-finishing.md) |
| Trusted adapter | The deployment's code that holds the keys for an outside service and makes the calls the Kernel admitted | [4](04-publishing-the-report.md) |
| View | The information this work may read now, for the people and services it acts for | [15](15-what-the-model-sees.md) |
| Visitor token | What a visitor's browser gets, which reaches that one conversation and no other | [19](19-using-and-improving-it.md) |
| Wait | The part of an Outcome that says what may let the Execution continue, with an optional deadline | [3](03-waiting-for-the-editor.md) |
| Widget | A ready-made chat window for a website | [19](19-using-and-improving-it.md) |
| Withdrawal | A decision that stops every further action attempt at one logical action | [12](12-the-service-may-have-published.md) |
| Workflow | A Runtime that follows steps written before the work starts | [14](14-inside-a-runtime.md) |
| Working note | Something the agent wrote down for itself | [15](15-what-the-model-sees.md) |
