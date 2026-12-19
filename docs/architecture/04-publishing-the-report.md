# 4. Publishing the report

*Effects: proposed, admitted, attempted, settled*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How does the report reach a service outside ArrokothI?

**Where the report is.** Tuesday, 15:00. The final figures have arrived (chapter 7 tells how). In A3 the agent writes draft 3 and calls its publish tool.

**Names it introduces.**

- **Operation**: a named, versioned action the Kernel knows how to carry through. Here it is `publish_report`.
- **Effect**: a request, inside an Outcome, for the Kernel to carry out an operation.
- **Admission**: the Kernel's check, before each attempt, that the action is allowed now.
- **Attempt**: one physical try at the action. The Kernel records it before anything is sent.
- **Settlement**: the Kernel's record of what is known about an attempt. "Unknown" is an honest settlement.
- **Mediation**: an action that goes through admission and settlement, sent by a trusted adapter rather than by the Runtime itself. The adapter holds the publication service's key; the report agent never has it.

**How they work together.**

1. The Driver pauses the agent at its tool call. It turns the call into an Effect in A3's Outcome, with a wait for the result. The blueprint fixed where the report is published, the internal site; the agent chose only the draft.
2. The Kernel accepts the Outcome. There is now a duty to try the publication, and no evidence yet that it happened.
3. Admission checks the action (chapter 5 opens this check). The Kernel records the attempt. Then a trusted adapter calls the publication service.
4. The service returns the page's address. The Kernel settles the attempt as published and records the result as an Event.
5. The next Activation gives the result to the paused agent, which continues from its tool call.

**What you can now predict.** The service never answers. The Kernel settles the attempt as unknown, and the report says so rather than guessing. Chapter 12 follows what happens next.

**Easy to confuse.** A Runtime that held the service's key could call the service directly, and the Kernel would promise nothing about a call it never saw. That is why a factory-built agent holds no keys: the only way it can publish is to propose an Effect.

**Writer's notes.** The report agent holds no key for any outside service, the model provider's included; trusted adapters hold them ([catalog rule 7](factory/catalog.md#rules)). A fixed argument is set by the blueprint, and the Kernel refuses an Effect that changes it ([roadmap](../plan/roadmap.md#what-version-1-promises)).

**Exact rules.** `rules/effects.md`, written with this chapter.

**Sources.** [Operation](core/actions.md#operation), [Effect](core/actions.md#effect), [admission and attempt](core/actions.md#admission-and-physical-action-attempt), [settlement](core/actions.md#settlement-and-reconciliation), [admission and sending](core/actions.md#admission-and-sending), [exposure and mediation](core/authority.md#exposure-and-mediation), [how a tool call becomes an Effect](../articles/overview.md#how-a-tool-call-becomes-an-effect).
