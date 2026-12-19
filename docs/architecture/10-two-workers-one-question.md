# 10. Two workers, one question

*Attempts, attempt tokens and takeover*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** When two answers arrive for the same Activation, whose counts?

**Where the report is.** One fact changes: on Tuesday, the worker running A2 goes silent after the Kernel sends A2 to it.

**Names it introduces.**

- **Runtime attempt**: one effort to answer an Activation.
- **Attempt token**: a secret the Kernel gives one attempt with its Activation. Only an Outcome carrying the current token can be accepted. Nobody who merely inspects the Execution can see it.
- **Takeover**: replacing an attempt with a new one at the same Activation, with a new token. The old token stops working.

**How they work together.**

1. The Kernel sends A2 again, because the first send may not have arrived. This is the same attempt with the same token, so an answer to either send still counts.
2. The worker stays silent. Recovery (chapter 11) decides that the first attempt may no longer commit, and authorizes a takeover: the same A2, a new token, a new attempt on another worker.
3. The new attempt's Outcome is accepted.
4. The first worker wakes up and submits its Outcome with the old token. The Kernel rejects all of it, even if its content is correct.

**What you can now predict.** The first worker's Outcome arrives before any takeover is decided. It comes from the current attempt, so the Kernel accepts it, and no second attempt starts.

**Easy to confuse.** Sending again, taking over and asking the next question look alike from outside. A table shows what each keeps: the Activation, the token, the input.

**Exact rules.** `rules/exchange.md`, written with chapter 2.

**Sources.** [Runtime attempt](core/exchange.md#runtime-attempt), [the attempt token](../plan/withdrawn.md#w10), which replaces the old pages' writer epoch and submission authority, [retry versus takeover](core/exchange.md#retry-versus-takeover), [dispatch and delivery](core/exchange.md#dispatch-and-delivery), [worked trace](core/exchange.md#worked-trace).
