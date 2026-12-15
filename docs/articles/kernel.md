# Kernel: deciding what counts as accepted work

The [Kernel](../architecture/core/execution.md#kernel) coordinates independently addressable [Executions](../architecture/core/execution.md#execution). It exists so an application can rely on Execution coordination — stable identity, accepted progress, interactions and recovery — without building that machinery itself.

## What it owns

For each Execution, the Kernel keeps its identity, current [lifecycle state](../architecture/core/lifecycle.md), accepted [progress](../architecture/core/state-and-recovery.md#progress), its [queued observations](../architecture/core/input-and-waits.md#mailbox), [mediated action](../architecture/core/authority.md#exposure-and-mediation) records and eventual result. Its accepted decisions and observations form the [Execution History](../architecture/core/state-and-recovery.md#execution-history).

It also records the [Definition](../architecture/core/execution.md#definition) that pins which code or configuration this Execution runs, and the [Runtime contract](../architecture/core/execution.md#runtime-contract) that separately pins how the [Driver](../architecture/core/execution.md#execution-driver) reads its [Activation](../architecture/core/exchange.md#activation), [Outcome](../architecture/core/exchange.md#outcome) and progress. Finally, it records the Execution's [authority](../architecture/core/authority.md#principal-and-authority) binding: the bound on what the Execution may access or do through mediated actions.

## What it does not own

The Kernel does not need a model transcript, Workflow graph or Agent/Workflow type tag to do this job. Those belong to the [Runtime](../architecture/core/execution.md#execution-runtime). The saved continuation can be opaque to the Kernel while its identity, compatibility and retention requirements remain explicit.

## What it exchanges

The application asks the Kernel to create an Execution, submit input to it, inspect it or cancel it. To advance an Execution, the Kernel sends an Activation — a fixed request built from pinned progress and a fixed [Event](../architecture/core/input-and-waits.md#event) batch — through a Driver to the Runtime. The Runtime does its work and returns an Outcome: proposed progress, any [Emissions](../architecture/core/observing.md#emission-result-and-output-obligation) or [Effects](../architecture/core/actions.md#effect), and one next step (`continue`, `await`, `complete` or `fail`). The Kernel checks that Outcome and accepts or rejects it as one decision; until it accepts, an Outcome is only a proposal.

If the accepted Outcome proposed `await`, the Execution now needs something before it can advance — application input, say, or the trusted result of a mediated action. Once that arrives and is accepted as an Event, a following Activation carries it back to the Runtime, so the Runtime can pick up where it left off.

For example: the application creates an Execution for "prepare the weekly report." The Kernel sends an Activation carrying that input. The Runtime drafts the report and returns an Outcome proposing progress and `await` for the editor's answer. The Kernel accepts it: the Execution enters `WAITING`. When the editor's answer later arrives as an accepted Event, the Kernel sends a new Activation carrying it. A real report might go through several such rounds — another draft, another wait, another correction — before anyone is satisfied. Eventually, the Runtime accounts for the answer and returns an Outcome proposing `complete`. Once the Kernel accepts that Outcome, the Execution is `COMPLETED`.

## Lifecycle is about coordination

| State | What the reader should infer |
|---|---|
| `READY` | Eligible for another Activation; scheduling capacity can still delay it |
| `RUNNING` | An Activation is unresolved, even if its host is lost |
| `WAITING` | An accepted Outcome asked for a Kernel-visible observation |
| `COMPLETED`, `FAILED`, `CANCELLED` | This logical lifetime has ended |

`WAITING` and `RUNNING` both describe the Kernel's own bookkeeping, not the Runtime's process. An Execution enters `WAITING` only when an accepted Outcome proposes `await` for something the Kernel can observe. It means the Kernel will not send another Activation until that observation arrives. The Runtime itself does not need to stay running in the meantime — much like a shop that takes your number and calls you when your order is ready, rather than keeping a clerk standing at the counter.

A Runtime awaiting an internal model API, by contrast, remains `RUNNING`: that model call is not a mediated action, so the Kernel was never asked to coordinate it and has no record of it at all. `RUNNING` can therefore mean two very different things — an Execution actively being worked on, or one stuck after a crash, waiting for a recovery decision (see [Recovering after a crash](#recovering-after-a-crash) below). Either way, **the Kernel does not relabel a stuck Execution as `WAITING`** (as if the Runtime had asked to pause) or as completed (as if the work had finished); it reports the actual, unresolved situation. The exact [lifecycle and cancellation rules](../architecture/core/lifecycle.md) own transitions.

## Why acceptance matters

An Outcome is a proposal until the Kernel accepts it. Acceptance installs progress, accounts for its input batch and records its output, [action intents](../architecture/core/actions.md#logical-action-and-intent) and next state together. A rejected proposal cannot partially advance any of those facts.

An Effect asks for a Kernel-mediated action, such as publishing a file or creating a child Execution. Accepting it records an action intent — an accepted obligation to perform the work later, not proof that it already has — which is distinct from admitting the concrete action and from observing its result. That separation lets the Kernel report "the request exists, but approval is pending" or "the service may have acted." It also makes lost acknowledgments recoverable without inventing another request.

Acceptance is also what makes recovery possible: because the Kernel commits progress, output and action intents as one atomic decision, an accepted state is always coherent rather than half-applied. Atomicity by itself stores nothing, so it is the deployment's storage that decides whether that state survives a crash — and where it does, recovery has a well-defined state to reconstruct, which is exactly what it does next.

## Recovering after a crash

In a deployment whose storage survives the crash, accepted work is not lost when a process dies. [Recovery](../architecture/core/state-and-recovery.md#recovery-and-re-execution) has two separate duties, done in order. First, reconstruct every accepted record for the affected Executions — identity, progress, queued Events, any unresolved Activation — exactly as it stood before the crash. Only then ask the Driver whether the Runtime's native computation can actually continue: reattach to a live job, resume from a checkpoint, safely replay the same exchange, or hold the Execution visibly rather than guess.

The Kernel never answers that second question on its own. A [scheduler lease](../architecture/core/input-and-waits.md#three-clocks) expiring — the time-limited claim a process holds while it advances an Execution — or a host going quiet proves neither that the Runtime died nor that its last action failed, so the Kernel does not invent an answer either way. When the Driver cannot establish that continuing is safe, the Execution stays `RUNNING` but [recovery-held](../architecture/core/state-and-recovery.md#recovery-and-re-execution), with its reason inspectable — such as "native job unreachable, replay not authorized" — rather than silently resumed or silently abandoned.

Recovery's [exact procedure](../architecture/core/state-and-recovery.md) covers what each kind of crash window requires and how a checkpoint gets published and garbage-collected. It also covers takeover — authorizing a replacement attempt — which needs two separate things: the Kernel rejects every later write from the stale attempt, and the Driver must either exclude that attempt's native work from the session or refuse the takeover. The first does not imply the second.

## Exact rules when needed

- [Creation retries](../architecture/core/requests-and-identity.md): one caller request, one Execution.
- [Execution cycle](../architecture/core/exchange.md): dispatch and Outcome acceptance.
- [Waits and batches](../architecture/core/input-and-waits.md): early results, selectors and deadlines.
- [Authority and consent](../architecture/core/authority.md), then [actions](../architecture/core/actions.md).
- [Children and messages](../architecture/core/children-and-messages.md): independent work and routing.
- [Output](../architecture/core/observing.md) and [inspection](../architecture/core/observing.md): what observers can learn.

The [roadmap mapping](../plan/roadmap.md) locates the implementation gates. The Kernel may build on a mature durable substrate — an existing engine for persistent storage, timers and dispatch; owning these semantics does not require a custom database, queue, scheduler or consensus layer. Check what such a substrate [re-runs on its own](deployment.md#check-what-a-durable-substrate-retries-on-its-own) before letting it drive a step that performs an external action.

Next in the reading order: [Runtime](runtime.md), the other side of the boundary.
