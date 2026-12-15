# Drivers and external protocols

## Adapting a native Runtime faithfully

The [Driver](execution.md#execution-driver) translates selected contracts while the native system keeps its algorithms and state. This page owns integration support claims; [recovery](state-and-recovery.md) owns the common continuation protocol.

**Status:** Per-Driver obligation, not Kernel semantics. Introduced by R1; supported versions frozen at S1. K1.4's legacy bridge uses only the managed-native-job shape below and earns no support record here. This is target specification, not shipped behavior.

In-process adapters obey the Kernel's [delivery reporting boundary](exchange.md#delivery-reporting-boundary): translate native asynchronous success/failure into the supplied operational reporting capability, present the attempt's [submission authority](exchange.md#submission-authority) with each Outcome, and own all internal Promise handling. This K1 boundary is separate from the R1 native-fidelity support claims below.

An in-process adapter whose native Runtime keeps its own session store acknowledges a reserved Event when its Outcome accounts for it, in one of three ways: forwarded into the native mailbox; discarded by a terminal decision and reported as discarded; or reported as unknown when forwarding failed before the native side answered, because the native delivery may or may not have committed. Acknowledgment does not mean that native processing happened, and an unknown Event is never forwarded a second time. What the native side did with an Event, delivered, rejected, discarded or unknown, is Runtime output carried as an Emission, not a Kernel receipt.

A Driver is where an honest answer costs the most, because every dimension below has a comfortable wrong answer available. The page is built to make the honest one sayable: choose the shallowest integration that does the job, then record what that integration actually preserves — dimension by dimension, with **unsupported** as a legitimate entry — and only then claim support, on evidence rather than on inspection of upstream code. The failure this guards against is a Driver that looks complete because it compiles against every interface while quietly preserving none of them.

### Select the smallest useful integration

| Integration shape | Kernel can manage | Native system retains |
|---|---|---|
| Service operation | Exact surrounding action | Internal run, tools, context and recovery |
| Managed native job | Enclosing Execution and input/result | Session, graph, algorithm and checkpoint meaning |
| Selected mediated tools | Above plus proven action paths | All residual paths and native continuation |
| Reference ArrokothI Runtime | Same protocol, optional helper libraries | Agent/Workflow algorithms and local state |

These shapes are not a trust ranking. They differ in how much of the native system the Kernel is asked to understand, and less is usually better: an integration that only needs to start a job and read its result has far fewer ways to be subtly wrong than one that intercepts every tool call. An isolated external job may be better contained than reference code with ambient credentials. Report mediation, recovery, containment and fidelity independently. Preserve a useful current step adapter without pretending it proves whole-native-runtime fidelity.

### Support record

Each supported Driver/[profile](hosts-and-resources.md#operating-profile-and-durability) records versions, declarations and evidence for:

| Dimension | Required answers |
|---|---|
| Identity/[principals](authority.md#principal-and-authority) | Execution/Activation/native run/session mapping; account and session-sharing owner |
| Input | Exact native input/config, stable submit key, duplicate and lost-response handling |
| [Progress](state-and-recovery.md#progress) | Inline/checkpoint/job form, [codec](values.md#codec)/code versions, resources, retention and missing-state behavior |
| Recovery | Phase-specific reattach/replay/same-process/refusal; stale native writer exclusion and repeat costs |
| Actions | Direct, indirect, fallback/delegated paths, actual credential holders, proven mediated subset |
| Pause/input | Native pause identity, one form/resume owner, expiry and duplicate reply handling |
| Output | Completion meaning, typed/invalid result, provisional output and delivery owner |
| Cancellation | Signal/interrupt/kill support, host loss, late results and remaining native work |
| Native supervision | Child/parent-close behavior, retries and limits; which descendants remain native; who retains responsibility after native parent closure |
| Resources | Acquire/release/destroy, restoration, lost binding and cross-owner cleanup |
| Fidelity/upgrade | Native features preserved, quality/cost/latency comparison and one upstream upgrade |

Unsupported is a legitimate value, and the table is only useful because of it. A record that answers every row affirmatively is either an unusually complete Driver or an untested one, and a reader cannot tell which unless the honest gaps are written down. These are tested claims, not a universal capability registry. Preflight refuses requested [durability](hosts-and-resources.md#operating-profile-and-durability) or [mediation](authority.md#exposure-and-mediation) without proof. Start with one useful Driver; a second independent Runtime must justify a portable extension.

### Mediated tool sequence

This is the sequence that lets a native engine call a tool the Kernel governs, without the engine being rewritten. The native side chooses the tool and the arguments; the Kernel decides whether that exact call may happen; the result comes back to the native continuation that is waiting for it. Each arrow is a place where fidelity can be lost, which is why the rules after it are about what may still run at each step.

```text
native selects tool and final semantic arguments
→ resolve stable target and yield continuation + Outcome Effect
→ Kernel accepts intent, then admits the exact action
→ trusted adapter establishes result
→ later Activation forwards the correlated Event to native continuation
```

Argument-mutating middleware finishes before [consent](authority.md#exact-action-consent)/[admission](actions.md#admission-and-sending). Result presentation hooks can shape text but not trusted evidence: a hook may turn a failure into a gentler sentence for the model, and the recorded result is still a failure. Inspect nested/fallback tools, caches, delegation and terminal/code paths; a hook that fires after execution cannot prevent it.

A live coroutine callback bridge is valid only for same-process continuation unless the native provider offers durable suspension or safe replay. Never serialize a Promise, blindly replay a billable/toolful prefix or add a second unversioned [Effect](actions.md#effect) RPC during an unaccepted [Activation](exchange.md#activation). If yielding damages fidelity, keep tools native and govern an outer artifact/action handoff, or refuse the stronger claim. A future streaming action protocol needs its own explicit atomicity/fencing design.

### Native human work and output

Native engines rarely distinguish "finished" from "stopped and waiting for a person" as sharply as the Kernel does. Translating those states by their meaning rather than their label is most of this section.

Preserve native pause/form routing with one resume owner. Kernel [waiting](input-and-waits.md) requires a durable correlation/subscription or queryable job contract; native polling can remain inside `RUNNING`. A native “run succeeded” with deferred human work is not necessarily Kernel completion: an engine can report success together with a form still waiting for a person, which is a pause, not a result. Forward authenticated bound replies; feedback is consent only when it satisfies the exact action contract.

[Cancellation](lifecycle.md#cancellation-order) signaling is separate from immutable Activation input. A late correct native result may remain diagnostic after cancellation without becoming accepted progress. Native model budgets require Runtime/provider enforcement; estimates stay estimates.

Map cancellation by effect, not by API name. A native cancellation request may only schedule cooperative handling; native termination may close a logical run while its external activity still executes. Neither acknowledgment proves that a process stopped. Likewise, native run retries or continue-as-new chains need an explicit identity mapping: a native session/workflow identifier may span several runs, whereas a terminal ArrokothI Execution never reopens. Declare automatic native retries before wrapping a toolful job, and preserve unknown-action evidence across native replacements.

### Evidence before support

Everything above describes what a Driver should preserve. This section is about proving it does, and the standard is deliberately uncomfortable: the comparison runs the same real task twice, once without the Kernel in the path.

Compare native-only and thin-Driver versions of the same useful public task. Begin with fake models/services for identity, pauses, typed values, cancellation and unknown work. Then compare verified live outcomes, preserved features, cost/latency and an upstream upgrade. Pin versions, input/config and margins; disclose normalization that removes a native advantage. Never infer production safety from inspected upstream code.

R1 begins after K1, uses K2 for mediation and constrains K3 before persistence freezes. If an outer job suffices, remove deep interception. If direct native use is simpler for the entire process, removing ArrokothI is a valid product decision — and a comparison that cannot reach that conclusion was not a real comparison. The [prior-art index](../../maintenance/sources.md#native-design-evidence) retains concrete inspected examples.

## Mapping external protocols and services

Protocol adapters sit at application, [Driver](execution.md#execution-driver) or [operation](actions.md#operation) interfaces. They do not become additional Kernel lifecycle writers. This page defines mapping obligations, not a blanket MCP/A2A standards-support claim. Which adapters exist in code today is a status question the [implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md) answers, not this page.

**Status:** Adapter obligation, demand-gated. No broad protocol parity before S1 states the tested subset. This is target specification, not shipped behavior.

An external protocol arrives with its own vocabulary, and the temptation is to adopt it wholesale because the words line up. They rarely mean the same thing: a remote "task" may be an action, a job or a whole Execution depending on what it actually owns. The page works outward from that problem — what may be imported and exported at all, whether values survive the round trip intact, what each external surface can legitimately map to, and how a remote system is allowed to wake an Execution. Nothing here is parity with any protocol; it is what an adapter must preserve to claim it mapped one faithfully.

### Import and export

Import authenticates endpoint/account, obtains metadata within allowed discovery, validates it and maps stable identities. Remote descriptions/schemas are untrusted: they are authored by the other side, so a tool description is a claim about what a tool does, not a reason to let it do that. Discovery cannot grant [authority](authority.md#principal-and-authority), copy credentials into Runtime state or authorize arbitrary server-selected destinations.

Export explicitly selects public operations/resources/service contracts. Authenticate create/input/inspect/cancel/subscription and map caller policy to bounded Execution authority. Do not reflectively export arbitrary [Effects](actions.md#effect), private [History](state-and-recovery.md#execution-history), tools, peer topology or memory. Handles and trace IDs are not bearer permissions.

Reuse shared descriptors only where actual adapters need identical semantics. Operation identity/schema/certainty is required now for mediated actions; a universal hierarchy of Operations, Resources, Services, Skills and Templates is not. SDK helpers may hide Effect boilerplate while keeping ordinary parsing/transforms local.

### Value and schema fidelity

Two schemas that name the same fields can still disagree about which values they accept, and the disagreement surfaces as one side refusing what the other sent. This section is about keeping a mapping honest about what it actually preserves.

Declare schema dialect, supported keywords, [value limits](values.md#fixed-semantic-limits) and normalization. Prefer a mature validator, or a small independently written interpreter for exactly the declared keywords; either way, disable mutation/default/coercion unless part of the pre-consent contract. Support declared scalar/array/null outputs rather than forcing objects or model prose. Preserve rich blocks through references or explicitly refuse them.

A lossless mapping preserves value meaning and equivalent accepted input sets. A narrower model-facing schema is a documented restriction, not a replacement for actual action validation. Unknown-property defaults can change acceptance even when property types match: two schemas can declare the same fields and still disagree about whether `{"name": "a", "extra": 1}` is valid, so one side accepts what the other refuses. Unknown keywords need explicit supported/ignored/refused policy; security constraints cannot be ignored. New operation versions cannot reinterpret [approval](authority.md#exact-action-consent).

HTTP success is transport evidence, not semantic completion: a 200 says the request reached a server and got an answer, not that the thing the request asked for happened. A malformed response after possible execution stays uncertain, unless the adapter can separate “it ran” from “the result is invalid” — in which case record both. Native status words must be translated by meaning.

### Mapping worksheet

The middle column is deliberately plural. Each external surface has more than one honest local meaning, and choosing between them is the adapter's design decision — an MCP Tool can be a native tool the Kernel never sees or a mediated operation it governs, and those are different products. The right-hand column is what the choice must preserve either way.

Verify these possibilities against each adapter's pinned protocol version:

| External surface | Possible local meaning | Preserve |
|---|---|---|
| MCP Tool | Native tool or mediated operation | Stable identity, schema, exact arguments, owner/certainty |
| MCP Resource | Native/application resource or mediated read | Access owner, version and retention |
| MCP Prompt | Parameterized context template | Untrusted provenance and parameters; no grant |
| MCP Task / external job | Action handle or managed native job | Submit identity, endpoint/account, [recovery](state-and-recovery.md)/cancel/state mapping |
| MCP elicitation | Native/application input or correlated [request](input-and-waits.md#human-input-requests) | One resume owner, schema, expiry, authenticated respondent |
| A2A service / Agent Card | Selected opaque service | Endpoint/auth and supported interactions, not internals |
| A2A Task / Message / Artifact | Task, turn or deliverable | Lifetime/session distinction, typed result/pause/unknown, access |
| HTTP/queue/webhook | Transport | Authentication, identity scope, retries, acceptance and ordering |
| UI/telemetry protocol | Projection | Origin, version/cursor, accepted versus provisional status |

A remote export job can remain one Effect with a handle; a whole native agent job can be an Execution. An external session groups interactions without deciding Kernel lifetime. Prefer native protocol SDKs and do not rename internal messages as remote tasks merely for uniformity.

### Authentication and notifications

Remote systems want to tell an Execution that something happened. That is useful and is also the most direct route into a mailbox from outside, so the question of which notifications become Events, and on whose authority, is answered here rather than left to the transport.

Remote login, semantic input and exact action approval are different prerequisites. Reauthorize the resumed account/resource; login to another account changes the binding. Notifications can refresh metadata/UI without entering an Execution [mailbox](input-and-waits.md#mailbox). Create [Events](input-and-waits.md#event) only under authorized semantic subscriptions. Authenticate callback origin and original endpoint/account/task; payload cannot choose a different settlement target.

Promised durable wake needs retained [routing](observing.md#observation-cursor-and-routing)/subscription obligations and supported query reconciliation for dropped notifications. Polling/backoff is adapter policy. Missing/expired handles or lost connection do not prove external failure; distinguish unsupported resume, unknown work, incomplete results and explicit cancellation.

Instruction-only [Skill](runtime-patterns.md#skill-and-package) export can preserve instructions; composition export may need a service or a declared lossy mapping. Before support, test round-trip actual values, unsupported schemas, non-object output, duplicate/out-of-order/wrong-owner callbacks, late replies, replay gaps, task versus final result and upgrades. Broader MCP/A2A parity is demand-gated, not a K1–K5 prerequisite. S1 states the tested subset.
