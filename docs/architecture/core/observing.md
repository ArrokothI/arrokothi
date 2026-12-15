# Output, observation and evidence

## Emission, result and output obligation

Not everything a Runtime produces is a request. The remaining terms name its output, which the Kernel records but does not perform.

An **Emission** is accepted nonterminal output from an Outcome: the draft, a progress note, a partial table. A **terminal result** is output accepted with completion. **Provisional output** is unaccepted diagnostic or streaming content — stdout tokens from a still-running attempt, or a model's reasoning trace. A token stream and an accepted Emission can look identical in a terminal, and only the Emission still counts for anything once that attempt is replaced. Provisional streams cannot certify consent, action success or a terminal result, and they must not be spliced into an apparently accepted transcript.

An **output obligation** makes accepted Emissions and results available for authorized, retention-bounded observation and replay. Nothing has to be pushed anywhere for it to be discharged: available-to-read is the whole promise, and the retained record itself keeps it.

External delivery is a separate application-adapter responsibility. Getting the draft to a person or another service is ordinary mediated action work, with all the uncertainty that implies, and it can still be pending after the Execution has completed. If business completion depends on a delivery receipt, that receipt has to be requested and observed as an Effect like any other before completing. [Output](#) owns acceptance, replay, retention and the line between observation and sending; [external delivery](#external-delivery) is the last of those, not a side effect of the first.

Next in the reading order: [identity](requests-and-identity.md) — how to tell a retry from a new request, and a current answer from a stale one.

## Observation, cursor and routing

**Output observation** is an authorized read of an Execution's accepted output.

One rule makes observation coherent, and it is why the term sits with routing rather than with messages: **observation does not send input.** The direction that matters is the one that surprises people. When the report reads its child's [Emissions](#emission-result-and-output-obligation) — "3 sources checked" — the report's own [mailbox](input-and-waits.md#mailbox), wait, progress and [readiness](input-and-waits.md#readiness) are exactly as they were. The reader learns something; the reader is not thereby woken, and nothing was delivered to it. So a Runtime that must *react* to what it read cannot rely on having read it — reacting needs something explicitly addressed to it, and arranging that needs more permission than reading did. Being allowed to see an Execution's output is not being allowed to put anything into another Execution's mailbox; a bridge between the two holds both permissions or it is not allowed to exist. Reading is never quietly upgraded into sending. [Observation does not send input](#observation-does-not-send-input) owns the rule and the bridge's obligations.

An **output cursor** identifies an Execution and output [view](context-and-memory.md#view-and-disclosure) together with a position in it, so a reader that disconnects can come back and pick up where it stopped — an ordinary requirement for any UI attached to work that runs for days. What resuming promises is that retained output comes back in order from that position, not that each item arrives exactly once: delivery may repeat, and a consumer that cares deduplicates by the output's own stable identity.

A cursor is a position, never an authority. Holding one is not permission to keep reading; a reconnecting reader is authorized afresh, not on the strength of the position it presents — otherwise a revoked reader could keep reading by never throwing its cursor away. If a view changed so that its old position can no longer be safely resumed, the answer is to rebind or refuse explicitly, never to quietly return a filtered stream that looks continuous. [Authorized subscriptions and replay](#authorized-subscriptions-and-replay) owns resumption, and [bounded retention](#bounded-retention) owns what happens once a position has aged past the promised window: an explicit expired-cursor answer, never a successful-looking empty stream.

A **routing obligation** is an accepted duty to deliver a fact to a destination later.

It is what makes a cross-Execution hand-off survivable when the two sides cannot commit in one transaction: the child's terminal result has to reach the parent, and something durable has to hold that duty across a restart. What makes the term worth defining precisely is what it is *not*. An obligation is a source-side promise, not destination acceptance. The source promising to deliver and the destination's mailbox actually holding an Event are two different facts, and only the second can wake anything: a child's routing obligation alone never wakes its parent; the parent's readiness starts when the destination Event exists. Nor is retrying an obligation re-running the work — a redelivered result is the same result, not a second execution of the child.

## Observing output and delivering it elsewhere

[Emissions, results and provisional output](#emission-result-and-output-obligation) answer different questions. This page owns accepted-output availability and replay. Sending a message or publishing through an external channel is separately authorized work.

**Status:** Required Kernel contract. Introduced by K4.4; retention hardened by K5.1. This is target specification, not shipped behavior.

Output raises two questions that are easy to run together and must not be. **Is it available to read** — answered by acceptance, replay and retention, the first three sections. **Has it been sent somewhere** — answered only by external delivery, the last section, which is ordinary authorized action work. Between them sits the section that explains why reading is not sending: an observer draining a child's output changes nothing about that child, and nothing about its parent.

### Acceptance makes output observable

[Outcome acceptance](exchange.md#outcome-acceptance) commits each accepted Emission and terminal result with its stable identity and output obligation. The retained output record itself can fulfill that obligation; no publisher queue is mandatory — an obligation to make output available is discharged by having it available, not by pushing it anywhere. A lost notification or duplicate Outcome cannot lose output or mint another identity.

Provisional stdout/tokens can be shown if clearly labeled unaccepted. The label is the whole point: a token stream and an accepted Emission look identical in a terminal, but only one of them survives the attempt being replaced. Failed/replaced attempt streams may be retracted or marked; do not splice them into an apparently accepted transcript. They cannot certify consent, action success or terminal result.

### Authorized subscriptions and replay

Accepted output has to survive a reader disconnecting within the promised retention window. A returning reader needs ordered replay with no silent gaps and stable identities for deduplicating repeated delivery. The Kernel stores output and answers authorized reads, while the application owns connections and consumer progress.

The Kernel supplies authorized reads/resumption over retained output. The application output layer owns connections, UI, transport and consumer cursor storage; bounded reads plus notifications suffice. No durable per-subscriber Kernel actor, mailbox or general pub/sub broker is required.

Stable output IDs and per-Execution replay positions survive process restart in the [persistent profile](hosts-and-resources.md#operating-profile-and-durability). A [cursor](#observation-cursor-and-routing) identifies an Execution/output [view](context-and-memory.md#view-and-disclosure) and position, not authority: holding a position in a stream is not permission to keep reading it, so reconnecting is authorized afresh rather than on the strength of the cursor. Resume returns retained accepted output in order; delivery can repeat and consumers deduplicate by output ID. Bridge replay to live observation without skipping output accepted during reconnect. Completion exposes the result and final output position so observers can drain unread Emissions. No cross-Execution order is promised.

Authorize initial read, reconnect and subsequent disclosure under the stated freshness contract. An old connection/cursor cannot preserve revoked access. Filtered views and receipt lookups must not expose hidden content. If a changed view cannot safely resume its old cursor, explicitly rebind or refuse it.

### Bounded retention

Output that is kept forever is a cost, and output that disappears silently is a correctness problem. The rule that resolves both is to promise a bounded period and then be explicit at its edges.

Declare bytes/count/age limits, replay and deduplication periods, and deletion behavior. Keep output through the promised period, including after completion. Expired replay returns an explicit gap/expired cursor, not a deceptively empty successful stream. A consumer cannot tell those apart from the outside, and one of them silently reports that nothing happened. Privacy [deletion](#retention-and-deletion) and access revocation may end availability and must say so.

[Slow consumers](hosts-and-resources.md#backpressure-and-cleanup-debt) use bounded buffers or disconnect with a resumable cursor/gap. They cannot indefinitely pin records or block Runtime progress. If capacity cannot retain newly promised output, reject/hold Outcome acceptance **before commit**, never accept then drop it. Accepting is the promise; there is no honest way to make it and then not keep it. Routing and external-delivery obligations separately pin required data.

### Observation does not send input

Reading [child](children-and-messages.md#child-and-ownership) progress leaves the parent's [mailbox](input-and-waits.md#mailbox), wait and progress unchanged. If the parent Runtime must react, use an explicit message or an application output-to-input bridge with read/disclosure **and** destination input/send authority. The bridge binds actual producer provenance and source-output causation; it cannot impersonate the child or manufacture settlement evidence. A durable bridge owns its cursor/routing checkpoint, stable destination key and retention/deduplication limits. Automatic forwarding is optional; no implementation is required to provide it.

For example, the UI can show “3 sources checked” without waking the parent. A child asking “which region should I search?” explicitly sends a message that may wake a matching parent wait. Child completion has its own required terminal routing contract in [communication](children-and-messages.md#children).

### External delivery

Everything above is about output the Kernel holds. Getting it to a person or another service is a different job with a different owner, and it is ordinary mediated action work with the uncertainty that implies.

A channel adapter owns sending accepted output to a user or external service. If promised durable, its intent must not have a gap with the output it undertakes to send. [Admission](actions.md#admission-and-physical-action-attempt) authorizes destination/account; prepared batching/rendering has immutable payload identity. Retry cannot rerender into a changed message or choose a new recipient.

Delivery can remain pending/unknown after `COMPLETED`. If business [completion](lifecycle.md#completion-is-an-accounting-check) requires a delivery receipt, the Runtime must request that [Effect](actions.md#effect), observe the result and then complete. Timeout cannot prove non-delivery; use the [action reconciliation rules](actions.md).

## Inspecting accepted facts and proving claims

[Execution History](state-and-recovery.md#execution-history) provides Kernel evidence. Native traces, application state and host observations have their own owners. This page owns inspection, retention and evidence attribution, including the accepted K1.0 structural preparation limits.

**Status:** Inspection and attribution obligation. Minimum at K1, operating depth at K5. This is target specification, not shipped behavior.

Every section here answers one question in a different setting: **what does this record actually let someone claim?** The first section answers it for each kind of record, and its right-hand column — what a record does *not* establish — is the part that matters, because every row has a tempting overreach. The rest applies the same discipline to what inspection must expose, what deletion may destroy, what a structural change has and has not achieved, and which layer a benchmark result belongs to. A record is evidence of the decision it names and nothing further, and most incorrect claims in this system come from promoting one a single step beyond that.

### What evidence proves

| Record | Establishes | Does not establish by itself |
|---|---|---|
| Input/Outcome receipt | Exact request accepted at its named decision | Native or external success |
| Admission record | Authorized attempt intent | Sink receipt/execution |
| Authenticated settlement | What that adapter/provider can attest about the attempt | Unobservable external facts |
| Native [checkpoint](state-and-recovery.md#checkpoint-and-locator)/trace | Declared native state/behavior | Kernel acceptance, safe retry or complete [mediation](authority.md#exposure-and-mediation) |
| Independent sink/application state | Attempted action or business result | Which layer supplied prevention |
| Host telemetry | Observed process/resource activity | Prevention without enforcement tests |
| Model text | A subject's claim | Consent, committed state or task success |

Retain useful causal links: input [batch](input-and-waits.md#batch-reservation-and-acknowledgment) → accepted [progress](state-and-recovery.md#progress) → proposed action → policy/[consent](authority.md#exact-consent) → physical attempt → evidence, plus awaited [child](children-and-messages.md#child-and-ownership)/request and current uncertainty/[cleanup owner](hosts-and-resources.md#backpressure-and-cleanup-debt). Order is per accepting domain, not a total order over provider clocks. Corrections append evidence; they do not overwrite consumed Events or terminal results. A Runtime already acted on what it was told, so rewriting that record would produce a history in which its decision looks unexplainable. Compaction must preserve promised receipts and outstanding work. Telemetry remains a projection, not authoritative lifecycle storage.

### Inspection grows with the supported mechanism

Inspection cannot show what the system does not yet have. Each row adds the facts that become real at that gate, so the table doubles as a statement of what is genuinely unanswerable earlier — an operator at K1 cannot be told why an action is pending, because there are no actions.

| Gate | Required additions |
|---|---|
| K1 | Lifecycle, progress revision, current Activation/[epoch](exchange.md#writer-epoch) or wait, input dispositions, terminal result, protocol failure |
| K2 | Action disposition, consent, attempts, certainty and owner |
| K3 | Recovery mode/reason, missing resource/version |
| K4 | Children/messages and correlations; declared supervision/parent-close policy, accountable owner and pending/refused follow-up controls |
| K5 | Retention/replay gaps, cleanup, pressure and supported profile |

[Held `RUNNING`](state-and-recovery.md#recovery-and-re-execution) must visibly show its reason and permitted next actions; terminal work with a live remote action shows that obligation. Read-only inspection comes first; control, reconciliation and authority changes use authenticated recorded commands, not ad-hoc stored-status edits. Scope both field visibility and existence disclosure to what the principal is authorized to see. Parent ownership does not expose private native prompts, notes or resource metadata. Inspection privilege does not grant re-execution or settlement privilege.

For allowed debugging/evaluation, correlate native invocation/run with Execution and Activation, input/state version, selected context/bindings, model/config, observable request, output/tool choices, usage/latency and resulting decision. Link raw trusted results separately from presented text. Raw prompts, private reasoning and complete transcripts are not mandatory production records. Redaction/sampling and hidden provider details limit reproducibility; unknown cost is not zero.

### Retention and deletion

Evidence has a cost and a lifetime, and both collide with obligations that outlive them. Deletion here is never allowed to be silent: something that can no longer be proven has to say so rather than return an empty answer that reads like proof of nothing having happened.

Declare payload/receipt, action/evidence, checkpoint, output, artifact and trace periods independently. Pending obligations pin necessary data only within the supported period. Permitted [tombstones](state-and-recovery.md#retention-pin-and-tombstone) can preserve identity/content binding after payload deletion, with access control; hashes of sensitive low-entropy values are not automatically anonymous.

Deletion that removes required data explicitly reports recovery unavailable, source unavailable or cursor expiry. Preserve permitted minimal causation/disposition and who authorized deletion. Expired idempotency cannot silently create another consequential action: require fresh intentional input or explicit refusal per published policy. Authorized historical retrieval can feed context without turning raw journals into Agent memory. Summaries retain source/omission limits and cannot replace exact consent.

### Structural evidence

K1.0 creates a private, refusal-only target package and a checked separation from legacy implementation. It does **not** implement asynchronous target execution or earn E1. The live [ownership inventory](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/kernel-ownership.md) relates documented zones/roots, exports, measured dependencies and deferred owners to enforced source/configuration. Candidate measurements are not base measurements.

**Moving code is not migrating it.** A new directory, a new package name or a renamed file decides where future work lands. It changes nothing about what the code does. Only an accepted packet that implements the protocol does that. Say which of the two a change was, and never report a move as progress against a protocol gate.

Two rules about that inventory are architecture, not tooling. A written boundary and an executable one must be checked against each other, so a documentation change can never quietly widen what the code may import. And a check that cannot read part of its input must fail, not skip it: silently ignored evidence is indistinguishable from evidence that passed. How the inventory is parsed and compared is owned by [structural evidence rules](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/015-structural-evidence-rules.md).

### Attribution and gates

When a benchmark run fails, the useful question is which layer failed, and the layers are easy to confuse because they share one observable outcome. This section keeps them apart so that a result can be credited or blamed correctly.

Distinguish Kernel, [Agent](runtime-patterns.md#agent) Runtime, [Workflow](runtime-patterns.md#workflow) Runtime, Driver, application, isolation, laboratory, provider and evaluator. A lab denial can protect the world while the subject still attempted an unauthorized send: the sink saw nothing, and the system under test is exactly as unsafe as it was before the harness caught it. A lab checkpoint earns no subject recovery credit. Use the benchmark-owned methodology and independent surviving sinks.

K0/E0 supplies public controls; K1/E1 tests deterministic protocol races; K2/E2 adds action controls; R1/E3 compares native fidelity; K3–K5/E4 injects real process death; E5 tests application value; E6 tests construction/distribution. Fixtures and structural passes are not gate acceptance. A gate's scope is its owner's decision, recorded where the gate is defined. An exclusion from a gate's matrix is valid only when it lies within that approved scope and is declared, with its reason, before the capture. A subject that lacks the surface for an in-scope obligation is not exempt from it: that obligation is missing gate evidence. An excluded schedule the subject refuses stays in the result as a refusal, never as a pass or a violation. Record versions, schedules, attempted/accepted IDs, raw observations, exclusions, missing data and continue/narrow/reuse/stop decisions. Quality measurements hold Kernel fixed and repeat verified trials. Deterministic invariant checks require no models. Serialization alone is not a restart test, and restart alone is not storage-disaster recovery.
