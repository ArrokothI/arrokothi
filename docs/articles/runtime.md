# Runtime: deciding how work is done

An [Execution Runtime](../architecture/core/execution.md#execution-runtime) is the code or service doing an [Execution](../architecture/core/execution.md#execution)'s work. It can be a function, an [Agent](../architecture/core/runtime-patterns.md#agent), a [Workflow](../architecture/core/runtime-patterns.md#workflow) or a native framework. It owns the control flow: what to compute next, which internal state to keep and how to interpret observations.

## Keep useful native behavior

[Agent](../architecture/core/runtime-patterns.md#agent) and [Workflow](../architecture/core/runtime-patterns.md#workflow) — a model directing its own control flow, or a control flow fixed in advance — are patterns for structuring a Runtime, not [Kernel](../architecture/core/execution.md#kernel) types: the Kernel sees only an Execution, whichever pattern built it. Both can call functions or models, split into [local branches](../architecture/core/runtime-patterns.md#stage-and-local-branch), and incorporate human input. A whole CrewAI or Dify application can remain one Runtime with its own graph, memory and human-feedback handling.

The same boundary holds at a finer grain, between a Runtime's own steps. Suppose the weekly report's Runtime fetches figures in one step and summarizes them in the next. Passing the figures from the first step to the second stays a plain function call or graph edge. It does not need to become a Kernel-mediated action, or a write to shared memory just to transport the value. The same holds for a model call inside the summarizing step: it could in principle be modeled as a mediated Effect, but nothing about Kernel correctness requires that. It stays internal Runtime work unless the Kernel actually needs to observe or coordinate it.

## Continuation across Activations

The Runtime receives fixed input through the [Driver](../architecture/core/execution.md#execution-driver) and returns a proposal for what the Kernel should accept. Its [progress](../architecture/core/state-and-recovery.md#progress) tells the Runtime how to continue later. For simple code this might be `{phase: "await-editor", draftRef}`. For a native engine it might instead be a [checkpoint](../architecture/core/state-and-recovery.md#checkpoint-and-locator) or a [locator](../architecture/core/state-and-recovery.md#checkpoint-and-locator) for an existing native job. Those forms carry different recovery guarantees. A checkpoint identifies one specific resumable state. A locator, such as a bare session identifier, only points at a native session that can keep changing on its own, independently of anything the Kernel has accepted — if that session is lost, the identifier alone gives the Kernel nothing to resume from.

The Runtime must account for every [Event](../architecture/core/input-and-waits.md#event) in an accepted batch: acceptance acknowledges the whole reserved batch, not only the Events the Runtime happened to use. Acknowledgment is accounting, not compliance — whether the Runtime did what an Event asked is a question the Kernel does not answer at all, and [batch, reservation and acknowledgment](../architecture/core/input-and-waits.md#batch-reservation-and-acknowledgment) says why it cannot and which two dispositions an Event can end up with.

For a Runtime author that leaves one obligation. A decision to defer an Event, or to refuse what it asked for, belongs in the Runtime's own progress, because nothing else records it: the Kernel does not read the Runtime's response, or a model's textual explanation, to infer what was decided.

## Internal work and mediated work

Model calls, native retries, compaction and local async functions stay inside the Runtime. To request a Kernel-mediated action, the Runtime submits an [Outcome](../architecture/core/exchange.md#outcome) containing the [Effect](../architecture/core/actions.md#effect) and its progress, then consumes the result Event in a later [Activation](../architecture/core/exchange.md#activation). The Runtime has no separate mediated-action API to call directly: an Effect inside a submitted Outcome is the only way to request one.

That boundary matters most for frameworks that pause mid-step. Some native frameworks pause by suspending their work and holding the paused state in memory until a tool result comes back; nothing about the pause itself is written anywhere that outlives the process. A Driver can wire that pause to a Kernel Effect, and under a [persistent operating profile](../architecture/core/hosts-and-resources.md#operating-profile-and-durability) the Kernel's own record of the Execution and the Effect survives a crash. The paused state does not. It was neither a checkpoint nor a locator for anything that outlives the process — it was memory, and it went with the process. [Driver integration](../architecture/core/drivers-and-protocols.md) says what a Driver must show before treating such a pause as recoverable, rather than as something that only works while one process stays up.

## State and quality remain Runtime concerns

[Context](../architecture/core/context-and-memory.md#context) — what a Runtime selects for one computation — and the memory it keeps between computations are neither [Execution History](../architecture/core/state-and-recovery.md#execution-history) nor automatic permission. For example, a note saying "the user usually approves publication" can inform a proposal; it cannot approve the current publication request.

ArrokothI also offers optional reference facilities — components a Runtime may adopt rather than build — described in [local composition](../architecture/core/runtime-patterns.md), [state and memory](../architecture/core/context-and-memory.md), and [context construction](../architecture/core/context-and-memory.md). Runtimes built on other frameworks keep their native equivalents. Test reasoning, graph behavior and context quality with the Kernel held fixed; the Kernel's protocol tests use deterministic fakes.

Next in the reading order: [Driver](driver.md), the adapter between the two.
