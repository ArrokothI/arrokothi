# Rules: output and observers

This page states the exact decisions behind [chapter 6, The team follows along](../06-the-team-follows-along.md): accepting output, answering a read of it, retaining it for a bounded period, and keeping observation apart from input. It closes with the rules for a bridge from output to input and for delivering output outside. What a record proves, inspection and deletion belong to [chapter 13](../13-what-the-record-proves.md); until its rules page exists, [inspecting accepted facts and proving claims](../core/observing.md#inspecting-accepted-facts-and-proving-claims) holds them.

## Terms

| Term | Meaning |
| --- | --- |
| Emission | Output in an accepted [Outcome](../02-who-writes-the-report.md) other than the Execution's result, such as a draft or a progress note ([chapter 6](../06-the-team-follows-along.md)). Any accepted Outcome can carry Emissions, a `complete` one included. |
| Terminal result | Output the Kernel accepts with completion ([chapter 8](../08-finishing.md)). |
| Provisional output | Diagnostic or streaming content that is not accepted, such as tokens from a Runtime attempt still running, or a model's reasoning trace ([chapter 6](../06-the-team-follows-along.md)). |
| Output obligation | The Kernel's duty to make accepted Emissions and results available for authorized observation and replay, for as long as retention promises ([chapter 6](../06-the-team-follows-along.md)). |
| Output observation | An authorized read of an Execution's accepted output. |
| Subscription | An observer's standing request to read an Execution's output ([chapter 6](../06-the-team-follows-along.md)). |
| Output cursor | An Execution and an output [view](../15-what-the-model-sees.md), with a position in it ([chapter 6](../06-the-team-follows-along.md)). |
| Routing obligation | An accepted duty to deliver a fact to a destination later, such as a child's result to its owner. It is a promise on the source side, not acceptance at the destination ([routing a child's result](children.md#routing-a-childs-result)). |
| Output-to-input bridge | Application code that reads one Execution's output and sends input to another Execution. |
| Channel adapter | The adapter that sends accepted output to a person or an outside service. |

## Accepting output

**When it applies.** The Kernel accepts an Outcome that carries Emissions, or a terminal result with `complete`.

**What the Kernel checks, in order.**

1. **The steps of [accepting an Outcome](exchange.md#accepting-an-outcome).**
2. **Room to keep the output, before the commit.** If capacity cannot retain the newly promised output, the Kernel rejects or holds the Outcome's acceptance before it commits. It never accepts and then drops. Accepting is the promise.

**What it commits.** In the Outcome's acceptance decision, each Emission and terminal result with its stable identity and its output obligation. From then on the output is observable.

The rules that follow from it:

- The retained output record itself fulfills the output obligation. Nothing has to be pushed anywhere, and no publisher queue is required.
- A lost notification or a duplicate Outcome cannot lose output or mint a second identity.
- Provisional output may be shown only if it is clearly labeled as not accepted.
- Streams from a failed or replaced Runtime attempt may be retracted or marked. They are never spliced into a transcript that looks accepted.
- Provisional output cannot certify consent, an action's success or a terminal result.
- Once a Runtime attempt is replaced, only accepted Emissions still count.

**Cases.**

| Situation | Answer |
| --- | --- |
| Monday 09:00: the Kernel accepts A1's Outcome | Draft 1 becomes readable as an Emission, with its output obligation |
| The agent streams text while it writes draft 2 | Provisional output. If A2's Outcome is never accepted, it counts for nothing |

**Open choices.** None.

## Answering a read of output

**When it applies.** An observer reads an Execution's output, reconnects, or resumes from a cursor.

**What the Kernel checks, in order.**

1. **Authorize the read now.** The Kernel authorizes the first read, every reconnect and every later disclosure, under the stated freshness contract.
   - A cursor is a position, never an authority. A reconnecting reader is authorized afresh, not on the strength of its cursor.
   - An old connection or cursor cannot keep access that was revoked.
2. **Check the view.** If the view changed so that the old position cannot be resumed safely, the Kernel explicitly rebinds the cursor or refuses. It never returns a quietly filtered stream that looks continuous.
3. **Check retention.** A position that has aged past the retention period gets an explicit gap or expired-cursor answer. It never gets an empty stream that looks successful ([retaining output](#retaining-output)).
4. **Return retained accepted output in order** from that position.

**What it commits.** Nothing. A read changes nothing in the Execution ([observation sends no input](#observation-sends-no-input)).

The rules that follow from it:

- Resuming promises order, not exactly one copy of each item. Delivery can repeat, and a consumer deduplicates by the output's own stable ID.
- Replay is bridged to live observation without skipping output accepted during the reconnect.
- Completion exposes the result and the final output position, so observers can drain unread Emissions.
- No order across Executions is promised.
- Stable output IDs and each Execution's replay positions survive a process restart ([W12](../../plan/withdrawn.md#w12)).
- Filtered views must not expose hidden content. Neither may a lookup of a stored answer ([answering a repeated request](requests.md#answering-a-repeated-request) bounds what a caller may learn).
- The Kernel stores output and answers authorized reads. The application's output layer owns connections, the interface, transport and where consumer cursors are stored.
- Bounded reads plus notifications suffice. No durable per-subscriber Kernel actor, mailbox or general publish-and-subscribe broker is required.

**Cases.**

| Situation | Answer |
| --- | --- |
| The team dashboard subscribes to week 37 | It shows draft 1, then drafts 2 and 3 as their Outcomes are accepted |
| On Wednesday, the finance lead's view starts from the beginning | It replays drafts 1, 2 and 3, while they are retained |
| A reader whose access was revoked reconnects with its old cursor | Refused. The cursor carries no authority |
| A reader resumes from a position the retention period has passed | An explicit expired-cursor or gap answer, never an empty success |

**Open choices.** None.

## Retaining output

**When it applies.** From the acceptance of each Emission or result until its published retention period ends.

**What the Kernel checks, in order.**

1. **The published limits.** The deployment publishes, as ordinary settings, the bytes, count and age limits for output, the replay and deduplication periods, and what deletion does ([W12](../../plan/withdrawn.md#w12)).
2. **The promised period.** The Kernel keeps output through the promised period, including after completion.
3. **The edges.** Expired replay returns an explicit gap or expired cursor. Privacy [deletion](../core/observing.md#retention-and-deletion) and access revocation may end availability, and must say so.

**What it commits.** Nothing new. Retention bounds what acceptance promised.

The rules that follow from it:

- A slow consumer gets a bounded buffer, or is disconnected with a resumable cursor or an explicit gap ([backpressure](../core/hosts-and-resources.md#backpressure-and-cleanup-debt)).
- A slow consumer cannot pin records indefinitely or block the Runtime's progress.
- Routing obligations and external-delivery obligations pin the data they need, separately.
- Capacity that cannot retain newly promised output refuses or holds the acceptance before commit ([accepting output](#accepting-output), step 2).

**Open choices.** None.

## Observation sends no input

**When it applies.** Anyone reads an Execution's output, including another Execution, such as a child's owner.

**What the Kernel checks, in order.** Nothing beyond [answering a read of output](#answering-a-read-of-output).

**What it commits.** Nothing. Reading a [child](../07-asking-others.md)'s output leaves the reader's mailbox, wait, progress and readiness exactly as they were.

The rules that follow from it:

- A reader learns something. It is not woken, and nothing is delivered to it.
- A Runtime that must react to what it read needs something addressed to it: an explicit [message](children.md#sending-a-message), or an output-to-input bridge.
- Permission to see an Execution's output is not permission to put anything into another Execution's mailbox. Reading is never quietly upgraded into sending.

**Cases.**

| Situation | Answer |
| --- | --- |
| An interface shows that child C reports "3 sources checked" | Its owner is not woken |
| Child C asks its owner "which region should I search?" | An explicit message, which may wake a matching wait of the owner |

**Open choices.** None.

## Rules for an output-to-input bridge

- A bridge holds both permissions: to read and disclose the source's output, and to send input to the destination. Without both, it may not exist.
- It binds the actual producer's provenance, and which source output caused each input it sends.
- It cannot impersonate the Execution whose output it reads, or manufacture settlement evidence.
- A durable bridge owns its cursor or routing checkpoint, a stable destination key, and its retention and deduplication limits.
- Automatic forwarding is optional. No implementation must provide it.

## Rules for a channel adapter

A channel adapter sends accepted output to a person or an outside service. That is ordinary mediated action work, with the uncertainty it carries ([acting on the outside world](effects.md)).

- If the adapter's sending is promised durable, its intent must have no gap with the output it undertakes to send.
- [Admission](effects.md#admitting-an-action-attempt) authorizes the destination and account.
- Prepared batching or rendering has an immutable payload identity.
- A retry cannot re-render into a changed message or choose a new recipient.
- Delivery can stay pending or unknown after `COMPLETED`.
- If business completion requires confirmation of delivery, the Runtime requests the delivery as an [Effect](../04-publishing-the-report.md), observes its result, and only then completes.
- A timeout cannot prove non-delivery. [Reconciling an unknown result](effects.md#reconciling-an-unknown-result) applies.

| Situation | Answer |
| --- | --- |
| Chapter 6's variation: the team also wants the final report emailed | Reading the report sends nothing. The email is an Effect, like publishing |

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| An Outcome with Emissions or a result is accepted | Each is committed with a stable identity and an output obligation, and becomes observable |
| Capacity cannot retain newly promised output | Acceptance is refused or held before commit; never accepted and dropped |
| Provisional output | May be shown, labeled as not accepted; certifies nothing; never spliced into accepted output |
| A first read, reconnect or later disclosure | Authorized afresh each time |
| A cursor from a reader whose access was revoked | Grants nothing |
| The view changed so the old position cannot resume safely | Explicit rebind or refusal |
| A position past retention | Explicit gap or expired cursor, never an empty success |
| A resumed read | Retained accepted output in order; repeats possible; deduplicate by output ID |
| Completion | Exposes the result and the final output position |
| Order across Executions | None promised |
| Privacy deletion or revocation | May end availability, and says so |
| Reading another Execution's output | Changes nothing in the reader; wakes nothing |
| Reacting to output | Needs an explicit message or a bridge holding both permissions |
| Output must reach a person or service | A channel adapter's mediated action; a timeout proves nothing |
