# Reference index

Start with [the overview](../articles/overview.md), then [Kernel](../articles/kernel.md), [Runtime](../articles/runtime.md), [Driver](../articles/driver.md) and [Deployment](../articles/deployment.md). This page is the **lookup table**, for someone who already knows the architecture and wants one term or one page. Layer 3 is precise target/reference material; the [roadmap mapping](../plan/roadmap.md) identifies implementation owners and gates.

## Where the reading order lives

If you are learning Layer 3 for the first time, read it through the reading paths, each owned by its directory's README, which also says what every page in it does and why it sits where it does:

- [`concepts/README.md`](README.md) — seven pages in dependency order, `core` first.
- [`mechanisms/README.md`](README.md) — sixteen pages in six groups, `creation` first.

Both orders track actual term dependency, not alphabetical or directory order, so opening the folders in a file browser will not give you either sequence. The "Find a mechanism" table below lists the mechanism pages in that same reading order, so it doubles as a lookup for anyone who already knows the architecture.

Not every mechanism has a matching concept page and vice versa: `context` is a mechanism with no `concepts/context.md`, because its vocabulary lives in `concepts/roles.md` instead. The reverse also happens. Matching basenames (`actions`, `state`) mean the subject was large enough to split; they are not a promise that every subject splits.

## How pages are named

Three conventions, so a path tells you what you are opening.

- **`concepts/` owns canonical vocabulary and its local invariants; `mechanisms/` owns how several concepts interact.** This is closer to the real split than "concepts define, mechanisms compose": `concepts/values.md` states the actual canonical-encoding algorithm, and `concepts/identity.md` states substantive epoch/duplicate/retention rules, not bare definitions. Where a subject splits across both directories — `actions` and `state` — the concept page is the sole definition of the terms and the mechanism page is the sole specification of how they interact. The shared name is deliberate; the directory says which half you are in.
- **Layer-2 files use the short names.** `runtime.md` and `driver.md` cover the *Execution Runtime* and *Execution Driver*, whose formal names and shorthands are fixed in [core vocabulary](core/execution.md#execution-runtime). Role vocabulary for Agents, Workflows and Stages is [`concepts/roles.md`](core/runtime-patterns.md), a different subject from the Layer-2 `runtime.md`.
- **Each mechanism page carries a Status line** naming whether it is a required Kernel contract, a per-Driver obligation or an optional Runtime design, and which development gate introduces it. It is the first thing after the title on most pages, and follows a short framing paragraph on `lifecycle.md`, `context.md` and `communication.md`. Concept pages carry no Status line: they define vocabulary, and a term is not a commitment to build anything. A concept page you reached directly still describes target specification, not shipped behavior — see [Target, not shipped](../articles/overview.md#target-not-shipped).

## Find a mechanism

| Question | Owning page |
|---|---|
| Did my create/input request commit? How do I retry? | [creation](core/requests-and-identity.md) |
| What is dispatched, retried, fenced and atomically accepted? | [execution-cycle](core/exchange.md) |
| Which Event wakes this wait and which batch follows? | [waits](core/input-and-waits.md) |
| What wins cancellation, and what permits completion? | [lifecycle](core/lifecycle.md) |
| Who can act, and what exactly did the human approve? | [authority](core/authority.md) |
| May an action have run? How do attempts and evidence evolve? | [actions](core/actions.md) |
| What can observers replay, and what requires explicit sending? | [output](core/observing.md) |
| Who owns children, messages and human replies? | [communication](core/children-and-messages.md) |
| What survives a crash and when may native work resume? | [recovery](core/state-and-recovery.md) |
| What must a native Driver preserve and prove? | [integration](core/drivers-and-protocols.md) |
| How do local branches, joins and Skills work? | [composition](core/runtime-patterns.md) |
| How do assertions, inferred claims, notes and artifacts interact? | [state](core/context-and-memory.md) |
| Which information/tools did a model actually see? | [context](core/context-and-memory.md) |
| How are external values, jobs and notifications mapped? | [external-protocols](core/drivers-and-protocols.md) |
| Who owns resource lifetime and physical enforcement? | [resources](core/hosts-and-resources.md) |
| What does inspection or a test actually prove? | [evidence](core/observing.md) |

## Canonical definitions

Each entry points to its sole definition section. Related words share a page so a reader can compare them without opening dozens of one-paragraph files. Linked local reminders elsewhere do not own another definition.

### Core coordination vocabulary

- [Kernel](core/execution.md#kernel)
- [Execution](core/execution.md#execution)
- [Execution Runtime](core/execution.md#execution-runtime)
- [Execution Driver](core/execution.md#execution-driver)
- [Definition](core/execution.md#definition)
- [Runtime contract](core/execution.md#runtime-contract)
- [Activation](core/exchange.md#activation)
- [Outcome](core/exchange.md#outcome)
- [Event](core/input-and-waits.md#event)
- [Mailbox](core/input-and-waits.md#mailbox)
- [Batch, reservation and acknowledgment](core/input-and-waits.md#batch-reservation-and-acknowledgment)
- [Wait, subscription and generation](core/input-and-waits.md#wait-subscription-and-generation)
- [Readiness](core/input-and-waits.md#readiness)
- [Timeout Event](core/input-and-waits.md#timeout-event)

### Actions, authority and observations

Read [core coordination vocabulary](#core-coordination-vocabulary) first: Effect, this section's first term, is defined in terms of Outcome, which that section owns.

- [Operation](core/actions.md#operation)
- [Effect](core/actions.md#effect)
- [Logical action and intent](core/actions.md#logical-action-and-intent)
- [Admission and physical action attempt](core/actions.md#admission-and-physical-action-attempt)
- [Settlement and reconciliation](core/actions.md#settlement-and-reconciliation)
- [Principal and authority](core/authority.md#principal-and-authority)
- [Exact consent](core/authority.md#exact-consent)
- [Exposure and mediation](core/authority.md#exposure-and-mediation)
- [Withdrawal and compensation](core/actions.md#withdrawal-and-compensation)
- [Emission, result and output obligation](core/observing.md#emission-result-and-output-obligation)

### Identity, attempts and accepted versions

- [Keys, IDs and scope: naming convention](core/requests-and-identity.md#keys-ids-and-scope)
- [Request key, creation key, Creation request ID and Input ID](core/requests-and-identity.md#request-key-and-input-id)
- [Activation ID and Runtime attempt](core/exchange.md#runtime-attempt)
- [Writer epoch](core/exchange.md#writer-epoch)
- [Dispatch and delivery](core/exchange.md#dispatch-and-delivery)
- [Revision](core/requests-and-identity.md#revision)
- [Acceptance, boundary and receipt](core/requests-and-identity.md#acceptance-boundary-and-receipt)

### Operational and communication terms

- [Kernel Worker](core/hosts-and-resources.md#kernel-worker)
- [Execution Host](core/hosts-and-resources.md#execution-host)
- [Trusted Execution](core/hosts-and-resources.md#trusted-execution)
- [Isolated Execution](core/hosts-and-resources.md#isolated-execution)
- [Operating profile and durability](core/hosts-and-resources.md#operating-profile-and-durability)
- [Three clocks: wait deadline, Execution deadline and scheduler lease](core/input-and-waits.md#three-clocks)
- [Child and ownership](core/children-and-messages.md#child-and-ownership)
- [Message, request and correlation](core/children-and-messages.md#message-request-and-correlation)
- [Observation, cursor and routing](core/observing.md#observation-cursor-and-routing)
- [Backpressure and cleanup debt](core/hosts-and-resources.md#backpressure-and-cleanup-debt)

### Runtime roles and context vocabulary

- [Agent](core/runtime-patterns.md#agent)
- [Workflow](core/runtime-patterns.md#workflow)
- [Stage and local branch](core/runtime-patterns.md#stage-and-local-branch)
- [Local worker](core/runtime-patterns.md#local-worker)
- [Context](core/context-and-memory.md#context)
- [Projection and invocation binding](core/context-and-memory.md#projection-and-invocation-binding)
- [Invocation snapshot and cache](core/context-and-memory.md#invocation-snapshot-and-cache)
- [View and disclosure](core/context-and-memory.md#view-and-disclosure)
- [Skill and package](core/runtime-patterns.md#skill-and-package)
- [Service and interaction template](core/runtime-patterns.md#service-and-interaction-template)

### Continuation, retained information and resources

- [Progress](core/state-and-recovery.md#progress)
- [Checkpoint and locator](core/state-and-recovery.md#checkpoint-and-locator)
- [Recovery and re-execution](core/state-and-recovery.md#recovery-and-re-execution)
- [Execution History](core/state-and-recovery.md#execution-history)
- [Structured state](core/context-and-memory.md#structured-state)
- [Derived Semantic Memory](core/context-and-memory.md#derived-semantic-memory)
- [Working Notes](core/context-and-memory.md#working-notes)
- [Artifact reference](core/hosts-and-resources.md#artifact-reference)
- [Resource binding and attachment](core/hosts-and-resources.md#resource-binding-and-attachment)
- [Retention, pin and tombstone](core/state-and-recovery.md#retention-pin-and-tombstone)

### Values, codecs and canonicalization

- [Codec](core/values.md#codec)
- [Boundary value and root](core/values.md#boundary-value-and-root)
- [Canonical-bytes core](core/values.md#canonical-bytes-core)
- [In-process value capture](core/values.md#in-process-value-capture)
- [Canonical form](core/values.md#canonical-form)
- [Fixed semantic limits](core/values.md#fixed-semantic-limits)
- [What these rules do not cover](core/values.md#what-these-rules-do-not-cover)

## Where the retired architecture went

The four retired architecture pages and their twelve detail-design pages are preserved in the
[historical archive](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/archive.md), under their original path
[`docs/legacy/architecture/`](https://github.com/ArrokothI/arrokothi/tree/9fd2faa71bc4e2b7b4798c53a0360b669c5d7b49/docs/legacy/architecture). This maps each retired topic to the page
that owns it now. The retired pages state rules that accepted decisions later changed, so read the
current owner, never the retired page, for what a rule is today.

| Former topic | Current home |
|---|---|
| Whole-system overview | [Layer 1](../articles/overview.md) |
| Kernel detailed page | [Kernel](../articles/kernel.md), [cycle](core/exchange.md), [waits](core/input-and-waits.md), [lifecycle](core/lifecycle.md), [authority](core/authority.md) |
| Execution detailed page | [Runtime](../articles/runtime.md), [Driver](../articles/driver.md), [integration](core/drivers-and-protocols.md), [recovery](core/state-and-recovery.md) |
| Deployment detailed page | [Deployment](../articles/deployment.md), [resources](core/hosts-and-resources.md), [external protocols](core/drivers-and-protocols.md) |
| Execution protocol | [Identity](core/requests-and-identity.md), [values](core/values.md), [creation](core/requests-and-identity.md), cycle/waits/lifecycle above |
| Authority and action lifecycle | [Action concepts](core/actions.md), [authority](core/authority.md), [actions](core/actions.md), [output](core/observing.md) |
| Children and communication | [Communication](core/children-and-messages.md) |
| Runtime composition | [Local composition](core/runtime-patterns.md) |
| Memory/state | [State concepts](core/state-and-recovery.md), [state mechanisms](core/context-and-memory.md) |
| Context/projections | [Roles and context concepts](core/runtime-patterns.md), [context construction](core/context-and-memory.md) |
| Recovery/compatibility and Driver fidelity | [Recovery](core/state-and-recovery.md), [integration](core/drivers-and-protocols.md) |
| Resource/isolation and evidence | [Operational terms](core/hosts-and-resources.md), [resources](core/hosts-and-resources.md), [evidence](core/observing.md) |

## Common search terms

| Search term | Use this owner |
|---|---|
| attempt envelope, exchange | [Activation/attempt/epoch](core/exchange.md#writer-epoch) |
| delivery, Execution dispatch | [Qualified dispatch and delivery](core/exchange.md#dispatch-and-delivery) |
| action dispatch, dispatch owner, dispatch epoch | [Action-dispatch ownership](core/actions.md#admission-and-physical-action-attempt) |
| submission authority, SubmissionGrant | [Submission authority](core/exchange.md#submission-authority); `SubmissionGrant` is the in-process representation, recorded in the [implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#outcome-acceptance-api) |
| delivery report, reporting capability, DeliverySettlement | [Delivery reporting boundary](core/exchange.md#delivery-reporting-boundary) |
| canonical, canonicalization, codec, equality | [Values](core/values.md) |
| output obligation, output subscription | [Output obligation](core/observing.md#emission-result-and-output-obligation), [replay](core/observing.md) |
| boundary, receipt, acceptance position | [Acceptance and receipt](core/requests-and-identity.md#acceptance-boundary-and-receipt) |
| worker, runtime, host | [Runtime](core/execution.md#execution-runtime), [local worker](core/runtime-patterns.md#local-worker), [host roles](core/hosts-and-resources.md) |
| Agent, Workflow, Stage, Skill, "runtime concepts", authoring | [Roles vocabulary](core/runtime-patterns.md) |
| native, ambient access | *Native* is glossed in [the overview](../articles/overview.md#four-pieces-to-remember); acting through powers a host already holds is [ambient native action](core/authority.md#exposure-and-mediation) |
| durable, durability, persistent | A durability claim names which facts survive which failures for how long: [operating profile and durability](core/hosts-and-resources.md#operating-profile-and-durability), which also explains *durable owner* and *durable request* |
| pin, pinned | Two senses: fixing one exact version ([revision](core/requests-and-identity.md#revision)) and keeping data from deletion ([retention pin](core/state-and-recovery.md#retention-pin-and-tombstone)) |
| durable substrate, Temporal, Restate | [What a substrate retries on its own](../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own) |
| Structured Memory | [Structured state](core/context-and-memory.md#structured-state) — the older name for the same role |
| detached spawn, detached child | In 0.8.x code and tests, a child spawned without the parent waiting for it. The target vocabulary calls that a [spawn](core/children-and-messages.md#child-and-ownership), which the parent still owns and must account for; *detachment* there means transferring that responsibility to a named owner. |
| Capability Catalog, Effective Authority, Active View, Model Invocation Projection, UseCapability, PendingOperation, AgentInformationContext | 0.8.x authority and action names, live in `packages/core` and its conformance tests. The closest current owners, which are not renames: [operation](core/actions.md#operation), [authority](core/authority.md#principal-and-authority), [exposure](core/authority.md#exposure-and-mediation), [projection and invocation binding](core/context-and-memory.md#projection-and-invocation-binding), [Effect](core/actions.md#effect), [logical action and intent](core/actions.md#logical-action-and-intent) and [context](core/context-and-memory.md#context). Check the [implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md) for what each 0.8.x name actually does. |
| ControllerResumption, interleave, Harness, closed Agent/Workflow union | Legacy implementation vocabulary, still live in 0.8.x code and `tests/conformance/`, with no page here that owns it. [Implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md) describes what exists; [structural evidence](core/observing.md#structural-evidence) explains why a name in the current tree is not evidence about the target. Controller-local resumption is replaced by the [Activation](core/exchange.md#activation)/[Outcome](core/exchange.md#outcome) exchange, not renamed into it. In the current code this machinery runs as the native Runtime of the SDK's legacy [Execution Driver](core/execution.md#execution-driver) (`packages/sdk/src/legacy-bridge/`), and [the conformance mapping](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/tests/conformance/legacy-mapping.json) records where each legacy conformance file's Kernel claims now live. |

The last four rows name things you will meet in running code or in `AGENTS.md`, not terms these
pages define. They are listed so the path from the code to the page that owns the concept now
exists at all; deleting a row does not retire the name.

Ordinary words such as process, queue, model, database and transport retain their normal engineering meanings unless qualified above. This index introduces no universal object hierarchy. [Sources and open choices](../maintenance/sources.md) records provenance, accepted decision coverage, usability findings and intentionally unselected implementation choices.
