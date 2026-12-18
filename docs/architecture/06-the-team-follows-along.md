# 6. The team follows along

*Output, observers and retention*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How do others read the report's progress without changing it?

**Where the report is.** The team dashboard shows each draft as the Kernel accepts it. The finance lead opens the dashboard for the first time on Wednesday.

**Names it introduces.**

- **Emission**: output in an accepted Outcome that observers may read. Drafts 1, 2 and 3 are emissions.
- **Provisional output**: what a Runtime streams before its Outcome is accepted. It counts for nothing if that Outcome is never accepted.
- **Subscription** and **cursor**: an observer's standing request to read an Execution's output, and its position in that output, so it can pick up where it stopped or replay from the start.
- **Output obligation**: the Kernel's promise to keep accepted output readable to those allowed to read it, for as long as retention says.

**How they work together.**

1. When the Kernel accepts A1's Outcome, draft 1 becomes readable.
2. The dashboard subscribes. It shows draft 1, then drafts 2 and 3 as their Outcomes are accepted.
3. The finance lead's view starts from the beginning and replays all three drafts, as long as they are still retained.
4. When week 37 completes, its result is readable the same way.

**What you can now predict.** The team also wants the final report emailed. Observing sends nothing. An email to the team is an action on the outside world, so it is an Effect, just like publishing (chapter 4).

**Easy to confuse.** Text streaming from a running agent can look exactly like an accepted draft. Only the accepted draft is part of the record.

**Exact rules.** `rules/output.md`, written with this chapter.

**Sources.** [Emission and output obligation](core/observing.md#emission-result-and-output-obligation), [observation and cursor](core/observing.md#observation-cursor-and-routing), [acceptance makes output observable](core/observing.md#acceptance-makes-output-observable), [subscriptions and replay](core/observing.md#authorized-subscriptions-and-replay), [bounded retention](core/observing.md#bounded-retention), [observation does not send input](core/observing.md#observation-does-not-send-input), [external delivery](core/observing.md#external-delivery).
