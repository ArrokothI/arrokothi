# Rules: saved state and recovery

This page states the exact decisions behind [chapter 11, A machine restarts](../11-a-machine-restarts.md): keeping progress, recording the Execution History, accepting a checkpoint reference, deciding permission before replacing work, reconstructing what a crash interrupted, checking compatibility, migrating progress and restarting from input. It closes with the rules for scheduler leases, for publishing a checkpoint and for a Driver's recovery contract.

## Terms

| Term | Meaning |
| --- | --- |
| Progress | The Runtime's own continuation, which the [Kernel](../01-starting-a-report.md) accepts in an [Outcome](../02-who-writes-the-report.md) and hands back unchanged ([chapter 2](../02-who-writes-the-report.md)). |
| Checkpoint | A reference to one specific resumable native state, together with the compatible code and the resources required to resume it ([chapter 11](../11-a-machine-restarts.md)). What it names cannot change without the Kernel accepting anything. |
| Locator | A reference that only finds something: a mutable native session, or a job that already exists and may still be running ([chapter 11](../11-a-machine-restarts.md)). |
| Candidate checkpoint | A checkpoint written to its native store that no accepted progress names yet. |
| Phase contract | A [Driver](../02-who-writes-the-report.md)'s declaration, for one exact native phase, of how work stopped there may continue: reattach, re-execute, continue only in the same process, or hold or refuse. |
| Scheduler lease | A worker's exclusive, time-limited claim on advancing an Execution ([chapter 11](../11-a-machine-restarts.md)). [The scheduler lease](waits.md#scheduler-lease) states what its expiry proves. |
| Recovery | Reconstructing accepted state, and then, if the phase contract allows it, continuing the same logical work ([chapter 11](../11-a-machine-restarts.md)). |
| Reattachment | Reconnecting to a native job that already exists. |
| Re-execution | Performing the same exchange again: the same Activation, with the same pinned progress and batch, starting from the state that progress holds or names in a checkpoint ([chapter 11](../11-a-machine-restarts.md)). |
| Takeover | Replacing a [Runtime attempt](../10-two-workers-one-question.md) with a new one at the same Activation, with a new [attempt token](exchange.md#rules-for-the-attempt-token) ([chapter 10](../10-two-workers-one-question.md)). |
| Recovery-held | The condition of an Execution whose unresolved Activation goes no further for now, because no way of continuing can be shown safe or the re-execution limit is reached. |
| Restart-from-input | Starting a new, explicitly authorized Execution, linked by causation to the original. It does not continue the original. |
| Execution History | The Kernel's record of its own decisions and observations for one Execution ([chapter 11](../11-a-machine-restarts.md)). |
| Migration | An explicit change to stored progress, so that a different version of the code can use it. |

## Keeping progress

**When it applies.** The Kernel accepts progress in an Outcome, and hands it back in a later Activation.

**What the Kernel checks, in order.** The steps of [accepting an Outcome](exchange.md#accepting-an-outcome) and of [sending an Activation](exchange.md#sending-an-activation). The Kernel never reads the progress itself.

**What it commits.** With the accepted Outcome:

- the progress, unchanged, under a new accepted progress revision ([kinds of revision](requests.md#kinds-of-revision));
- the link between that accepted progress and its retention ([retaining records](evidence.md#retaining-records)).

The rules that follow from it:

- The meaning of progress belongs to the Runtime. The Kernel owns which progress revision is accepted.
- The Kernel needs only two facts about progress: which revision is accepted now, and which revision the exchange behind a proposal started from. The accepted and base progress revisions carry exactly those, and nothing about the content.
- The Runtime gets back precisely the progress it last had accepted.
- It never gets a merged, repaired or reinterpreted version. It never gets whatever it may have written somewhere since.
- Progress takes one of three forms, which differ in what they promise after a crash ([cases](#progress-cases)).
- A progress record keeps the three forms visibly distinct. Packed into one opaque value, nobody could tell which promise a given continuation makes.
- A Driver's [support record](../16-adapting-a-framework.md) declares which of the forms the Driver uses. Code whose whole continuation fits in the first form needs neither of the others.
- Every stored form of progress is pinned to what can interpret it: the Definition and Runtime contract versions that creation fixed, before the first progress existed ([creating an Execution](requests.md#creating-an-execution)). The Runtime contract version also fixes the format progress is stored in ([W14](../../plan/withdrawn.md#w14)).
- A change to either version can make stored progress unusable. It can also leave progress that still decodes cleanly while meaning something new ([the Runtime contract](exchange.md#rules-for-the-runtime-contract)). So compatibility is checked before restored progress runs ([checking compatibility](#checking-compatibility)).
- Progress does not have to contain the work. It must carry enough to continue. Everything else can be named, through a reference such as an [artifact reference](hosts.md#rules-for-artifact-references), instead of held.

<a id="progress-cases"></a>**Cases.**

| Form of progress | What it promises after a crash |
| --- | --- |
| Inline structured continuation, such as a phase and a reference to a draft | Everything inside it comes back with the accepted record |
| A reference to an immutable checkpoint | A pointer to saved native state from which the work can resume ([accepting a checkpoint reference](#accepting-a-checkpoint-reference)) |
| A locator for a native job that is still running | A way to find work carrying on somewhere else. It is no help for getting back to the point the Kernel accepted |

**Open choices.** None.

## Recording the Execution History

**When it applies.** The Kernel makes a decision or an observation about an Execution.

**What the Kernel checks, in order.** Nothing beyond the decision being recorded.

**What it commits.** In the History, with each decision:

- the input it accepted;
- the Activations it dispatched;
- the Outcomes it accepted or rejected, and the progress they installed;
- action evidence;
- routing, lifecycle changes and recovery decisions.

The rules that follow from it:

- The History is the Kernel's side of the story, and only that side.
- It is not an agent transcript. The Kernel never sees the Runtime's model calls, prompts or tool loops.
- It is not a business database. It can show that an Outcome was accepted. It holds none of the application's own records.
- It is not a log for re-running the Runtime. It records decisions, not the Runtime's steps, so rerunning arbitrary Runtime code against it reproduces nothing.
- A Runtime that recovers by re-running history re-runs its own pinned history, under its Driver's contract ([rules for publishing a checkpoint](#rules-for-publishing-a-checkpoint)).
- Native traces, such as the Runtime's logs or a provider's record of a run, can be linked from the History, so that an investigator can follow the story across the Kernel's edge.
- A linked trace does not become part of the accepted record. It is the Runtime's account, not the Kernel's decision.
- [Recording evidence](evidence.md#recording-evidence) states the causal links kept with each decision. [Rules for drawing a claim from a record](evidence.md#rules-for-drawing-a-claim-from-a-record) say what each kind of record establishes.

**Cases.**

| Situation | Answer |
| --- | --- |
| The agent's model calls during A3 | Not in the History. They happened inside the Runtime |
| An Outcome the Kernel rejected | In the History, as a rejected Outcome. None of its content became accepted state |

**Open choices.** None.

## Accepting a checkpoint reference

**When it applies.** An Outcome's progress names a checkpoint.

**What the Kernel checks, in order.** The steps of [accepting an Outcome](exchange.md#accepting-an-outcome). The Kernel accepts only the reference. It never inspects what lies behind it.

**What it commits.** On acceptance, the reference, as part of the accepted progress. Acceptance pins the checkpoint ([retaining records](evidence.md#retaining-records)). Rejection pins nothing.

The rules that follow from it:

- The Runtime creates the native state, in a native store the Kernel does not own.
- The native store and the Kernel's store share no transaction. So a checkpoint must exist before the Outcome that names it is proposed.
- It must not be collected while acceptance is still pending, or while an accepted reference still names it. An accepted reference lasts only as long as the progress that holds it is kept, so this rule ends when [retention](evidence.md#retaining-records) of that progress ends. A checkpoint that is still in use, or that supported recovery can still require, is kept all the same.
- [Rules for publishing a checkpoint](#rules-for-publishing-a-checkpoint) state what every implementation guarantees across that gap.
- A reference counts as a checkpoint only if what it points at cannot change without the Kernel accepting anything.
- So a session ID is a checkpoint only if the session's contents cannot advance independently of accepted progress. Otherwise it is a locator, whatever the field that holds it is called.
- After a crash, re-execution can start from exactly the state the Kernel accepted, because a checkpoint cannot change. Starting from a checkpoint is not a separate way to continue: the work done since that point is done again, so it needs the same proof ([deciding permission before replacing work](#deciding-permission-before-replacing-work)).
- A locator lets the Driver ask where a session or job is now, and what it has done since. That answer serves reattachment. It is no help for getting back to a particular earlier point.
- *Resumable* need not mean a serialized process image. A native engine may rebuild a resumable state from its own pinned durable history, by rerunning compatible deterministic code.
- It may do so only if its recovery contract establishes that the rebuilt state is equivalent to the state named.
- That history belongs to the engine, and the Driver pins it. It is not the Execution History, which records decisions, not steps.
- A saved copy of the work is not a way back into it. A saved conversation holds the conversation, and a filesystem snapshot holds files.
- Neither holds a tool call still waiting for its result, a model invocation in flight, or the engine's position in its own control flow. A checkpoint that has to resume those must contain them.

**Cases.**

| Situation | Answer |
| --- | --- |
| A crash between writing a candidate checkpoint and accepting the Outcome that names it | Accepted progress stays unchanged. The candidate may be orphaned ([reconstructing what a crash interrupted](#reconstructing-what-a-crash-interrupted)) |
| Progress P holds only the ID of a native session that can advance on its own, and the session kept running after its host died | The ID is a locator. Reattaching to the session, and learning what it did since, may be possible. Resuming from the point the Kernel accepted is not, because nothing preserved that point |

**Open choices.** How an implementation stores and pins its checkpoints is its own choice. Upload tickets checked at acceptance, plus a grace period, are one option. They are not a requirement, and no universal artifact service is required.

## Deciding permission before replacing work

**When it applies.** Recovery considers how the work behind an unresolved Activation may continue, for example after a host died or a scheduler lease lapsed.

**What the Kernel checks, in order.**

1. **Reconstruct the accepted records,** including [readiness](waits.md#terms) and unresolved obligations.
   - This job is mechanical. Every accepted decision is in durable storage ([W12](../../plan/withdrawn.md#w12)).
   - [Reconstructing what a crash interrupted](#reconstructing-what-a-crash-interrupted) states what each interrupted pair of facts leaves.
2. **Establish what continuing needs,** all of these:
   - current ownership of the native work;
   - compatible Runtime contract and Definition versions ([checking compatibility](#checking-compatibility));
   - the resources the work requires;
   - the principal binding;
   - current authority and disclosure permission. If current policy forbids showing the pinned input again, the exchange is held, refused or explicitly abandoned ([sending an Activation](exchange.md#sending-an-activation)).
3. **Apply the phase contract.** The Driver's contract for the exact native phase decides how the work may continue. The Kernel alone never decides it, and a lapsed lease never decides it.

   | Way to continue | What it does | Only when |
   | --- | --- | --- |
   | Reattachment | Reconnects to a native job that already exists | The job can still be found, typically through a locator, and the Driver declares exclusive ownership of it or how to reconcile what it did |
   | Re-execution | Performs the same exchange again: the same Activation, with the same pinned input, from the accepted progress. Where that progress names a checkpoint, the work starts from the checkpoint | The contract for that exact phase proves that repeating it is safe. Where the progress names a checkpoint, that checkpoint, compatible code and the resources it requires are available. The Activation has not reached the deployment's limit on re-executions |

   - The deployment publishes how many times one Activation may be re-executed. The Kernel counts takeovers, because it cannot see whether a replacement ever started. At that limit, the Execution is recovery-held with that reason. Otherwise, an Activation that crashes its own worker would be run, and paid for, after every restart.
   - A phase contract may instead allow continuation only in the same process.
   - Where no way of continuing can be shown safe, the phase contract holds or refuses. The Execution is then recovery-held.
4. **Only after permission is established, authorize the replacement.** The takeover replaces the old Runtime attempt's token, so that attempt can no longer commit ([retry, takeover and the next exchange](exchange.md#rules-for-a-retry-a-takeover-and-a-new-exchange)).
   - The old host's return is answered in [reconstructing what a crash interrupted](#reconstructing-what-a-crash-interrupted): its Kernel writes are rejected, and its native mutation is excluded or the takeover refused.

**What it commits.** The recovery decision, in the Execution History: the permitted way to continue, with the takeover where the work is replaced; or a hold, with its reason and permitted next steps.

The rules that follow from it:

- Recovery is two jobs, in a fixed order: reconstructing, then continuing.
- Continuing is not mechanical. The Kernel does not own the native work and cannot look at it.
- Other mechanisms supply their accepted facts to recovery. They do not invent independent retry policies.
- A lapsed [scheduler lease](waits.md#scheduler-lease) proves only that time passed. A native job may outlive its host.
- At startup, `RUNNING` Executions are never all rerun automatically. Each goes through these steps.
- An unavailable store is never failed over to an empty in-memory Kernel. In-memory storage exists only for tests, and promises nothing ([W12](../../plan/withdrawn.md#w12)).
- Re-execution needs its precondition because the exchange may already have reached the world, and the repeat reaches it again. Repeated model calls are billed again. A repeated native send is sent again.
- A Driver's declaration can make continuing safe. The lapse of a lease cannot.
- Recovery-held is an inspectable operational condition, not a lifecycle state. The Activation is still unresolved, and nothing continues it for now. The Execution stays `RUNNING`.
- A recovery-held Execution is not `WAITING`. `WAITING` means an accepted Outcome declared something the Execution needs, and nobody declared anything here.
- It is not failed either. The native work may still be alive, and may already have done something.
- Holding with a visible reason is the honest answer. [Answering an inspection](evidence.md#answering-an-inspection) shows the reason and the permitted next steps.
- None of this promises exactly-once external actions in general, automatic native migration or a custom consensus layer.

**Cases.**

| Situation | Answer |
| --- | --- |
| [Chapter 11](../11-a-machine-restarts.md): the machine running the worker restarts during A3 | Week 37 stays `RUNNING` in A3. Revision 2, the mailbox, and A3 with its batch are all in durable storage. The agent's unsaved work on A3 may be lost. These steps decide whether the work on A3 is reattached to, re-executed from revision 2, or held |
| Only the Kernel's process restarts, and the agent keeps working on A3 | The Runtime attempt and its token are unchanged. The Kernel can still recognize that token, so A3's Outcome with it can be accepted ([the attempt token](exchange.md#rules-for-the-attempt-token)). A3 is not sent to another worker only because it has no answer yet |
| The Kernel's process and the worker restart together, or are one process | The same steps apply. The accepted records are there, and the unsaved native work may be lost. The new process may itself host the replacement Runtime attempt. That a new process has started does not prove that the old one has ended, so the phase contract still decides |
| A scheduler lease lapses | Recovery inspection and reassignment become eligible. Nothing is replaced until these steps establish permission |
| The phase contract declares that an exchange in this phase reaches nothing outside the Runtime except model calls and new draft objects in the Runtime's own store, which nothing reads unless an accepted Outcome names them, and the application has accepted the cost of repeating those | Re-execution is safe. A replacement Runtime attempt gets the same Activation, the same pinned progress and the same batch. An Outcome from the old Runtime attempt is refused if it ever submits one, unless it exactly repeats an answer already accepted ([accepting an Outcome](exchange.md#accepting-an-outcome)) |
| The Runtime could also send email natively in this phase | Nobody can prove that the dead host did not already send it. The Driver cannot establish that continuing is safe, so the Execution is recovery-held, with its reason visible |

**Open choices.** None.

## Reconstructing what a crash interrupted

**When it applies.** A crash lands between two facts that belong together but could not be written together.

**What the Kernel checks, in order.**

1. **What it committed first.** Whatever the Kernel committed first is what it finds.
2. **What that fact alone requires,** as the table states. Some rows name an exact reconstruction. Others end at unknown, and that difference is real.

| Interrupted between | Required reconstruction or decision |
| --- | --- |
| Accepting input and notifying the scheduler | Recover the input and its readiness together |
| The [dispatch intent](exchange.md#sending-an-activation) and sending | Keep the Activation and its batch unchanged. The Driver's contract decides whether to send again |
| A native submit succeeding and saving its handle | Query by the submit identity committed before submission. Otherwise the result is unknown |
| Writing a candidate checkpoint and accepting the Outcome | Accepted progress stays unchanged. The candidate may be orphaned |
| The Runtime finishing and the Kernel accepting its Outcome | Nothing was accepted, so the Activation is still unanswered. The Driver [submits the same Outcome again](exchange.md#the-two-directions-of-translation) if it still has it. Otherwise [deciding permission](#deciding-permission-before-replacing-work) applies |
| Accepting an Outcome and returning its answer | Return the stored answer while it is kept ([W11](../../plan/withdrawn.md#w11)). Do not repeat accepted intents |
| Admitting an action and its send or result | Reconcile a possible execution under the action rules ([reconciling an unknown result](effects.md#reconciling-an-unknown-result)) |
| Committing a settlement and notifying the wake | Recover the Event and its readiness |
| A child creation intent and fulfilling the child and its link | Fulfill the one child identity, its correlation and its budget debit, idempotently ([creating a child](children.md#creating-a-child)) |
| A terminal result and the acknowledgment of its routing to another Execution | Route it again under the recorded obligation, with the same identity ([routing a child's result](children.md#routing-a-childs-result)) |
| Sending accepted output to a person or an outside service, and learning the result | An action like any other: reconcile first, and send again only where [retrying an action](effects.md#retrying-an-action) allows it ([rules for a channel adapter](output.md#rules-for-a-channel-adapter)) |
| Closing a parent and its supervision follow-up | Recover the exact child, the policy, the accountable owner and the control or routing obligation, without reactivating the terminal parent ([ending an owner while a child is live](children.md#ending-an-owner-while-a-child-is-live)) |
| A takeover and the old host's return | Reject the old Runtime attempt's Kernel writes. Exclude its native mutation, or refuse the takeover |
| Resuming and finding code, a checkpoint or a resource missing | Hold, explicitly migrate, or fail. Never present empty state as restored |

**What it commits.** What the decision that owns each row commits. A crash window adds no fact of its own.

[Rules for a Driver's recovery contract](#rules-for-a-drivers-recovery-contract) state what closes the window between a native submit and saving its handle.

**Cases.** A restart changes nothing the Kernel has accepted. So what happens next depends on what the record shows, not on which process went down. A worker's *claim* here is its [scheduler lease](waits.md#scheduler-lease), or whatever the deployment uses in its place. Every point at which a crash can fall during one Activation leaves one of these records:

| The record shows | The crash fell | What happens next |
| --- | --- | --- |
| `READY`, with no open Activation | Before the Kernel recorded the Activation | The Execution is still ready. The host [decides when to dispatch](exchange.md#who-decides-when-to-dispatch), and the batch is fixed then |
| `RUNNING`, the Activation unanswered, a worker still claiming it | While a worker had the Activation, and only the Kernel went down | The Kernel leaves the Activation alone. The Runtime works on, and the Driver submits the Outcome until the Kernel decides |
| `RUNNING`, the Activation unanswered, no worker claiming it | After the Activation was recorded, before any worker took it. Or the worker went down before its Outcome was accepted. Or the Kernel was down for longer than the worker's claim lasted | Recovery becomes eligible, and [deciding permission](#deciding-permission-before-replacing-work) says how the work may go on. Sending the same attempt again is allowed only where the Driver's contract makes that safe |
| The Activation answered by an accepted Outcome | After acceptance, whether or not the Driver heard the answer | The Kernel goes on from the accepted state and never runs that exchange again. An exact repeat gets the stored answer [while it is kept](requests.md#answering-a-repeated-request) |
| The Execution cancelled before any Outcome was accepted | At any point | The Outcome is refused, and an exact retry gets [the same refusal](lifecycle.md#answering-an-outcome-that-lost-to-a-cancellation) |

What becomes of a finished Outcome:

- Until the Kernel accepts it, an Outcome exists only as copies: the one the Driver keeps, and any submission already on its way. A crash loses the copies its own process held in memory. A Kernel that received an Outcome and did not accept it holds no accepted fact.
- So a dead worker does not prove a lost Outcome. A submission on its way can still arrive, the Kernel can finish its decision without the worker, and a Driver that stored its copy can submit it after a restart.
- When an Outcome and a takeover race, the one the Kernel accepts first counts. After the Outcome, there is nothing left to take over. After the takeover, the old attempt's Outcome is refused, unless it exactly repeats an answer already accepted. The work may be done twice, but at most one answer is accepted.

What a claim shows:

- Every deployment needs a way to notice an unanswered Activation that no worker claims. A lapsed lease shows one whose worker went quiet. It cannot show one that no worker ever took, because that one never had a lease.
- A claim that is kept up shows that a worker is alive, not that the Runtime is getting anywhere. Cancellation, including at the [Execution deadline](waits.md#execution-deadline), ends such an Execution. It does not stop the stuck process, which may run on. The Kernel accepts nothing more from it.

**Open choices.** None.

## Checking compatibility

**When it applies.** Recovery is about to use state it reconstructed ([deciding permission before replacing work](#deciding-permission-before-replacing-work), step 2). Reconstructed state is not the same as state that can be used.

**What the Kernel checks, in order.** Each binding below can survive a restart intact and still be wrong. Each has its own check.

| Binding | Required check |
| --- | --- |
| Protocol and transport meaning | Its required fields and equality are supported. Unknown required meaning is refused |
| Definition and Runtime | The exact code and configuration are available |
| Progress | Its format, which the Runtime contract version fixes ([W14](../../plan/withdrawn.md#w14)), and any migration are compatible with the actual native version |
| Operation | Its schema, the meaning of its input and output, and its account and resource meaning are unchanged |
| Policy | The original provenance is kept. Current disclosure and [admission](authority.md#ordering-a-revocation-against-admission) are checked again |
| Resource | Its intended owner and backing state survive, or the loss is explicit |
| Output or Event consumer | A supported schema and a retained cursor window, or an explicit gap or refusal |

**What it commits.** Nothing by itself. A failed check gets the answer its row states. Missing code, a missing checkpoint or a missing resource leads to a hold, an explicit migration or a failure.

The rules that follow from it:

- Matching versions is necessary for continuing, not sufficient ([the Runtime contract](exchange.md#rules-for-the-runtime-contract)).
- An approval is meaningful only under the operation version it was given for ([migrating progress](#migrating-progress)).
- The evidence that pending actions, callbacks, checkpoints and routes need is retained for their supported recovery period ([retaining records](evidence.md#retaining-records)). Deleting it follows [deleting retained data](evidence.md#deleting-retained-data).
- Cancellation, physical stop and cleanup remain separate ([cancelling an Execution](lifecycle.md#cancelling-an-execution)). [Capacity, cancellation and retention](hosts.md#rules-for-capacity-cancellation-and-cleanup) owns resource cleanup.

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 2's variation: the upgraded Driver follows a new Runtime contract version | Week 37's progress is read only under the version creation fixed. With no Driver for that version, week 37 does not continue |

**Open choices.** None.

## Migrating progress

**When it applies.** Stored progress must be made usable by a different version of the code.

**What the Kernel checks, in order.**

1. **Explicit and versioned.** A migration is explicit and versioned.
2. **Fenced from active writers.** The migration is fenced from active writers. Incompatible writers are quiesced before the rollout.
3. **Validated before use.** The migrated progress is validated before it is used.

**What it commits.** A new migrated progress revision, with its provenance. The original accepted records and their stored answers are preserved.

The rules that follow from it:

- Rollback or refusal is tested without dispatching actions during the migration.
- An old approved request needs the old compatible code, or a new approval. A migration cannot reinterpret its arguments ([binding exact consent](authority.md#binding-exact-consent)).
- Credentials are rebound through current secret services. They are never stored in checkpoints.

**Open choices.** None.

## Restarting from input

**When it applies.** The work is done again as a restart-from-input or an intentional fork.

**What the Kernel checks, in order.**

1. **Authority to create it.** Someone with the authority to create that Execution decides to ([creating an Execution](requests.md#creating-an-execution)).
2. **Disclosure now.** Revocation cannot make an old host forget content already disclosed to it. If current policy forbids disclosing the pinned input again, the work is held or refused, or explicitly abandoned, before a new exchange.

**What it commits.** A new Execution, with new action identities, causation to the original, and access to the original's source artifacts.

The rules that follow from it:

- A restart-from-input does not continue the original at all.
- A terminal Execution never reopens ([moving an Execution between states](lifecycle.md#moving-an-execution-between-states)). The restart is a new Execution that points at the old one, not the old one resumed.
- That keeps a finished lifetime from acquiring new actions after its result was recorded.
- The new Execution copies none of the original's grants, consent, open reply permissions or action idempotency keys.

**Cases.**

| Situation | Answer |
| --- | --- |
| A completed, failed or cancelled Execution E needs doing again | A new Execution, linked to E by causation. E stays terminal |
| A policy replaces a child | A new child Execution ([replacing a child](children.md#replacing-a-child)) |

**Open choices.** None.

## Rules for scheduler leases

These are rules for a deployment, not a decision the Kernel makes. [The scheduler lease](waits.md#scheduler-lease) states what a lease's expiry proves, and [the three clocks](waits.md#rules-for-the-three-clocks) keep a Driver's heartbeat and a provider's call timeout apart from it.

- A `WAITING` Execution need not keep a dedicated worker, or a continuously renewed lease of its own. Whether its Runtime has stopped is a separate question ([what a wait means and holds](waits.md#rules-for-what-waiting-means)).
- The Kernel persists the wait, its deadline and the obligation to wake it. Work is claimed when a transition needs processing.
- Whatever runs the Kernel Worker may lease a shard or a queue instead.
- Lease granularity and renewal are deployment choices.
- Where a worker renews a lease for an Activation, it does so until the Kernel has decided on its Outcome, not only until the Runtime finishes. Otherwise recovery would start for work that is already done.
- Once an Activation is resolved, the lease for it is over, whether or not the worker has heard. It never holds up the next Activation, and a late release never ends a newer lease.
- The attempt token and native exclusion stay distinct correctness obligations, whatever the lease design ([W10](../../plan/withdrawn.md#w10)).

## Rules for publishing a checkpoint

These are rules for the Runtime, its Driver and the native store that holds checkpoints. They hold across the gap between the native store and the Kernel's store, which share no transaction.

- Write an immutable candidate checkpoint before proposing its reference.
- Identify its native format and version, its code and configuration, the resources it requires and its integrity, where available.
- Pinning serializes against deletion, or uses an equivalent retention protocol.
- A time-to-live alone is not enough. A delayed Outcome must not accept an object already collected, and a timer cannot know that an Outcome is still in flight.
- Garbage collection tells candidate, accepted and in-use references apart.
- Preserve the last accepted checkpoint while supported recovery can still require it.
- Native state may advance before the Kernel accepts anything.
- Never resume work from two progress revisions, accepted or candidate, against one mutable session. Use native exclusive ownership, immutable checkpoints that can branch with controlled actions, or refusal.
- State that can be forked does not by itself make repeated tool calls safe.
- A locator for a mutable session stays a locator. It is never advertised as a snapshot.
- A native snapshot retains all the state its engine requires, where it applies: graph position, output filter, pending forms, resources and executable associations.
- Restoring serialized configuration does not recreate a live resource client ([rules for resources](hosts.md#rules-for-resources)).
- A Runtime may rebuild its continuation by deterministically re-running its own durable history, instead of loading a memory snapshot. Its Driver pins the relevant history boundary and compatible code.
- That Driver proves that re-running repeats no unrecorded external action.
- A transcript, a filesystem snapshot or a bare native workflow ID is not enough on its own.
- The Execution History does not become a log for re-running arbitrary Runtime code because a Driver re-runs history.

## Rules for a Driver's recovery contract

These are rules for a Driver. [The Driver](exchange.md#the-driver) states the basics: a Driver declares its guarantees, including the ones it does not have.

- The risk of repeat billing, and how native tools are handled, belong in the Driver's declaration for each phase.
- An adapter ledger written only after remote submission does not close the window between a native submit succeeding and saving its handle.
- Before submission, pin the exact configuration and a stable native request identity. Use native submit or query idempotency where it is available.
- "Latest run" and the nearest timestamp cannot establish the right job, or exclusive ownership of it.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| Progress accepted | Kept unchanged under a new accepted progress revision; handed back exactly; never read by the Kernel |
| Forms of progress | Inline continuation, checkpoint reference or locator, kept visibly distinct |
| A decision or observation | Recorded in the Execution History, the Kernel's side only |
| A native trace linked from the History | Not part of the accepted record |
| An Outcome names a checkpoint | Acceptance pins it; rejection pins nothing; the Kernel never looks behind the reference |
| A reference to something that can change without the Kernel accepting anything | A locator, whatever it is called |
| A lapsed lease or a silent host | Proves only that time passed; recovery becomes eligible |
| `RUNNING` Executions found at startup | Never all rerun automatically |
| An Outcome that got no answer | The Driver submits it again, unchanged, until the Kernel answers |
| The store is unavailable | Never failed over to an empty in-memory Kernel |
| Recovery | Reconstruct the accepted records; establish ownership, versions, resources, principal and permission; apply the phase contract; only then authorize a takeover |
| Re-execution | Only where the phase contract proves repeating safe, and only up to the deployment's limit; from the accepted progress, or from the checkpoint it names |
| No way of continuing can be shown safe, or the re-execution limit is reached | Recovery-held: still `RUNNING`, with a visible reason and permitted next steps |
| A crash between two facts | What was committed first is found; each pair has its own reconstruction, and some end at unknown |
| Code, a checkpoint or a resource missing at resume | Hold, explicit migration or failure; never empty state presented as restored |
| Reconstructed state about to be used | Each binding checked: protocol, code, progress format, operation, policy, resource, consumer |
| Migration | Explicit, versioned, fenced from active writers, validated before use; originals kept |
| An old approval after migration | Old compatible code, or a new approval |
| Restart-from-input or a fork | A new Execution with causation; no copied grants, consent, reply permissions or idempotency keys; the original never reopens |
