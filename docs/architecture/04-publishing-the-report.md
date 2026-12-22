# 4. Publishing the report

*Effects: proposed, admitted, attempted, settled*

Tuesday, 15:00. [Activation](02-who-writes-the-report.md) A3 has brought the agent week 37's final figures, as [chapter 7](07-asking-others.md) explains. The agent writes draft 3 and calls its publish tool. For the first time, week 37 must change something outside ArrokothI. This chapter answers how the report gets there, and what the [Kernel](01-starting-a-report.md) can promise about it.

## Six names follow one action

An **operation** is a named, versioned action, declared before any [Execution](01-starting-a-report.md) uses it. It says what arguments the action takes and what result it returns. Week 37 publishes through the operation `publish_report`. It takes a draft and the site to publish it on, and returns the published page's address. *Weekly report* v3 declares that it uses `publish_report` version 2, and fixes one of its arguments, as step 2 shows. The Kernel reads these declarations in the blueprint version. It still never reads the agent's program ([chapter 1](01-starting-a-report.md)).

The operation must exist first because three later decisions measure against it. The Kernel checks a request against it. A person approves a request under it. The Kernel reads the service's answer through it. If the [Runtime](02-who-writes-the-report.md) could invent what "publish" means in the same answer that asks for it, none of those decisions would have anything fixed to measure against.

An **Effect** is a proposal, inside an [Outcome](02-who-writes-the-report.md), for one action the Kernel carries out on the Execution's behalf. A3's Outcome proposes one Effect: `publish_report` version 2, with draft 3, to the internal site. A publishing Effect names an operation. [Chapter 7](07-asking-others.md) meets Effects that ask a person or start another Execution. Those name no operation.

An **action attempt** is one physical try at the action: one call to the outside service. The Kernel records each action attempt before anything is sent. [Chapter 10](10-two-workers-one-question.md) uses *attempt* for something else, so this book always says *action attempt* for this one.

**Admission** is the Kernel's check, before each action attempt, that the action may go ahead now. It checks that the request fits its operation, and then that the action is allowed at this moment. [Chapter 5](05-the-editor-approves.md) opens the second check.

**Settlement** is the Kernel's record of what is known about an action: what one action attempt did, or that admission refused the action before any action attempt. It may record, for example, that the page was published, that publishing definitely failed, or that nobody can tell. "Unknown" is an honest settlement.

**Mediation** is an action's path through admission and settlement, with the call made by a trusted adapter instead of by the Runtime. A trusted adapter is code in the deployment that holds a service's key and calls the service once the Kernel has admitted an action. Week 37's publication is mediated. The trusted adapter for the publication service holds that service's key. The report agent holds no key for any outside service, not even its model provider's. Its model calls are its own work inside an Activation, and the Kernel never sees them. They pass through a small gateway in the deployment, which holds the model provider's key and counts what the calls cost ([chapter 17](17-where-it-runs.md)).

## One publication, from tool call to result

1. **The tool call.** The agent calls its publish tool with draft 3. The [Driver](02-who-writes-the-report.md) does not run the tool. It pauses the agent at the call and saves the agent's state, including draft 3, as [progress](02-who-writes-the-report.md). It returns A3's Outcome with that progress, the Effect, and a [wait](03-waiting-for-the-editor.md) for the publication result.
2. **What the Effect holds.** The Effect asks for `publish_report` version 2 with two arguments. The agent chose one of them: draft 3. The blueprint fixed the other: the internal site. Admission refuses any action that changes an argument the blueprint fixed.
3. **Acceptance.** The Kernel accepts the whole Outcome. Draft 3 becomes revision 3, and week 37 becomes `WAITING`. The accepted Effect is now a duty to try the publication. It is not evidence that anything was published.
4. **Admission.** Admission checks that `publish_report` version 2 is an operation *Weekly report* v3 declares, that the arguments fit it, and that the site is the one the blueprint fixed. It then checks whether the action is allowed now. The team requires the editor's yes before any publication, so nothing goes out on Tuesday. Holding the action for that yes uses up no action attempt. [Chapter 5](05-the-editor-approves.md) follows the editor.
5. **The action attempt.** Wednesday, 09:00. The editor approves, and admission passes. The Kernel records the action attempt, with the exact request it will send. Only then does the trusted adapter call the publication service.
6. **Settlement.** The service returns the page's address to the adapter. The Kernel checks that this answer comes from the adapter, for this action attempt. In one decision, it settles the action attempt as published and records the result as an [Event](03-waiting-for-the-editor.md) in week 37's mailbox. The Event matches A3's wait, so week 37 becomes `READY`.
7. **The agent resumes.** Activation A4 carries the result. The Driver hands it to the agent at its tool call, and the agent goes on as if the tool had just returned the address. [Chapter 8](08-finishing.md) follows A4.

### Acceptance and admission are separate decisions

Accepting A3's Outcome recorded the publication as a duty, together with the progress that decided on it. Suppose the machine crashed right after that acceptance. The Kernel would still know that publishing was asked for, and admission could still run. It would not know whether publishing had happened, because nothing had been tried.

Admission asks a later question: may this action go ahead now? It is the check at the moment of acting that [chapter 1](01-starting-a-report.md) promised, and it runs again before each action attempt.

### The Kernel records the action attempt before sending

Suppose the adapter called the service first, and the machine crashed before the Kernel recorded anything. The page might be live, with no record of the call. Recorded first, the action attempt leaves evidence that something may be out in the world. A missing answer then means only that the Kernel did not hear back. It never proves that the service did nothing.

### Unknown is an answer

Settlement records what the Kernel knows, including that it does not know. An action attempt whose answer never came back may still have published the page. More time passing does not change that. Neither does the agent writing a confident summary of what it believes happened. That summary is text the Runtime produced, not evidence from the service. So the Kernel never records an unknown result as a failure. Treating it as one is how a report gets published twice.

## What you can now predict

**The service never answers.** Change one fact: the adapter's call to the publication service ends with no answer. The Kernel settles the action attempt as unknown, and the Event that A4 carries says so. It does not say the publication failed. Nothing sends the report a second time unless that is shown to be safe. [Chapter 12](12-the-service-may-have-published.md) shows how the Kernel finds out what happened, and when a second action attempt is allowed.

**The service refuses.** Change a different fact: the publication service answers that it will not publish the report. The Kernel settles the action attempt with that refusal, and A4 carries it to the agent. Week 37 does not fail because of it. The agent decides what to do next, such as telling the editor or proposing `fail`.

**The agent names another site.** Change a third fact: the agent's tool call names a public website instead of the internal site. The blueprint fixed the site, so admission refuses the action, and the Kernel settles it as refused. Nothing reaches any service. The refusal reaches the agent as an Event, as a refusal from the service would.

## Easy to confuse

- **An accepted Effect and a publication.** At 15:00 on Tuesday the Kernel accepted A3's Effect, and nothing had been published. Acceptance records a duty to try; settlement records what happened.
- **One Effect and its action attempts.** One Effect asks for one action. That action may take more than one action attempt, and admission checks each one. Week 37's publication took one action attempt.
- **Calling the service and proposing an Effect.** A Runtime holding the service's key could call the service directly. The Kernel would promise nothing about a call it never saw, and no later report of the call would make it mediated. The publication service needs a key, and the report agent holds none, so the only way it can publish is to propose an Effect.

You can now follow week 37's publication from the agent's tool call to the settled result, and say at each step what the Kernel has recorded.

**Exact rules:** [acting on the outside world](rules/effects.md).
