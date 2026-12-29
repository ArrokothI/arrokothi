# Rules: saved state and recovery

This page states the exact decisions behind [chapter 11, A machine restarts](../11-a-machine-restarts.md): keeping progress, recording the Execution History, deciding permission before replacing work, reconstructing what a crash interrupted, checking compatibility, migrating progress and restarting from input. It closes with the rules for others than the Kernel: a Driver's recovery contract, state that a Runtime saves outside its progress, and scheduler leases.

A Runtime is a black box to the Kernel. How it saves, packs and restores its state is its own business. So this page has rules of three kinds:

| Whose part | What it covers | When it goes wrong |
| --- | --- | --- |
| The [Kernel](../01-starting-a-report.md)'s | Its own records. Progress comes back unchanged, one attempt's answer counts, and work is run again only where the Driver has said that it may be | A defect in the Kernel |
| The [Driver](../02-who-writes-the-report.md)'s and the Runtime's | The answers to [three questions](#rules-for-a-drivers-recovery-contract) about work that stopped. The Kernel cannot check them. It acts on them | A *no* is always safe: at worst, the work is held. A wrong *yes* can continue the work from a wrong state, or do something outside twice. The Kernel's records stay correct |
| The deployment's | Noticing work that nobody is doing, and publishing its limits | Work stands still for longer than it has to |

## Terms

| Term | Meaning |
| --- | --- |
| Progress | The Runtime's own continuation, which the Kernel accepts in an [Outcome](../02-who-writes-the-report.md) and hands back unchanged ([chapter 2](../02-who-writes-the-report.md)). |
| Recovery | Reconstructing accepted state, and then, if the Driver's answers allow it, continuing the same logical work ([chapter 11](../11-a-machine-restarts.md)). |
| Recovery contract | A Driver's answers to the Kernel's [three questions](#rules-for-a-drivers-recovery-contract) about work that stopped. |
| Reattachment | Taking up native work again that is still going on, as the same Runtime attempt ([chapter 11](../11-a-machine-restarts.md)). |
| Re-execution | Performing the same exchange again: the same Activation, with the same pinned progress and batch ([chapter 11](../11-a-machine-restarts.md)). |
| Takeover | Replacing a [Runtime attempt](../10-two-workers-one-question.md) with a new one at the same Activation, with a new [attempt token](exchange.md#rules-for-the-attempt-token) ([chapter 10](../10-two-workers-one-question.md)). |
| Recovery-held | The condition of an Execution whose unresolved Activation goes no further for now, because no way of continuing can be shown safe or the re-execution limit is reached. |
| Scheduler lease | A worker's exclusive, time-limited claim on advancing an Execution ([chapter 11](../11-a-machine-restarts.md)). [The scheduler lease](waits.md#scheduler-lease) states what its expiry proves. |
| Restart-from-input | Starting a new, explicitly authorized Execution, linked by causation to the original. It does not continue the original. |
| Execution History | The Kernel's record of its own decisions and observations for one Execution ([chapter 11](../11-a-machine-restarts.md)). |
| Migration | An explicit change to stored progress, so that a different version of the code can use it. |

## Keeping progress

**When it applies.** The Kernel accepts progress in an Outcome, and hands it back in a later Activation.

**What the Kernel checks.** The steps of [accepting an Outcome](exchange.md#accepting-an-outcome) and of [sending an Activation](exchange.md#sending-an-activation). The Kernel never reads the progress itself.

**What it commits.** With the accepted Outcome:

- the progress, unchanged, under a new accepted progress revision ([kinds of revision](requests.md#kinds-of-revision));
- the link between that accepted progress and its retention ([retaining records](evidence.md#retaining-records)).

The rules that follow from it:

- The meaning of progress belongs to the Runtime. The Kernel owns which progress revision is accepted.
- The Kernel needs only two facts about progress: which revision is accepted now, and which revision the exchange behind a proposal started from. The accepted and base progress revisions carry exactly those, and nothing about the content.
- The Runtime gets back precisely the progress it last had accepted.
- It never gets a merged, repaired or reinterpreted version. It never gets whatever it may have written somewhere since.
- Progress does not have to contain the work. It must carry enough to continue. It can hold the whole state, or name something that is kept elsewhere, in any form. The Kernel cannot tell which, and does not ask.
- Every stored form of progress is pinned to what can interpret it: the Definition and Runtime contract versions that creation fixed, before the first progress existed ([creating an Execution](requests.md#creating-an-execution)). The Runtime contract version also fixes the format progress is stored in ([W14](../../plan/withdrawn.md#w14)).
- A change to either version can make stored progress unusable. It can also leave progress that still decodes cleanly while meaning something new ([the Runtime contract](exchange.md#rules-for-the-runtime-contract)). So compatibility is checked before restored progress runs ([checking compatibility](#checking-compatibility)).

**Cases.**

| The progress | What comes back after a crash |
| --- | --- |
| Holds the whole state, such as the agent's saved conversation | All of it |
| Names a state that the Runtime saved in a store of its own | The name. Whether the state is still there, and still the same, is the Runtime's part ([rules for state saved outside progress](#rules-for-state-saved-outside-progress)) |
| Names a job that is still running somewhere | The name. The job may have moved on since, so the name can help to find it, and is no way back to the point the Kernel accepted |

**Open choices.** None.

## Recording the Execution History

**When it applies.** The Kernel makes a decision or an observation about an Execution.

**What the Kernel checks.** Nothing beyond the decision being recorded.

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
- A Runtime that recovers by re-running history re-runs a history of its own ([rules for state saved outside progress](#rules-for-state-saved-outside-progress)). That one is not the Execution History.
- Native traces, such as the Runtime's logs or a provider's record of a run, can be linked from the History, so that an investigator can follow the story across the Kernel's edge.
- A linked trace does not become part of the accepted record. It is the Runtime's account, not the Kernel's decision.
- [Recording evidence](evidence.md#recording-evidence) states the causal links kept with each decision. [Good practice for drawing a claim from a record](evidence.md#good-practice-for-drawing-a-claim-from-a-record) says what each kind of record establishes.

**Cases.**

| Situation | Answer |
| --- | --- |
| The agent's model calls during A3 | Not in the History. They happened inside the Runtime |
| An Outcome the Kernel rejected | In the History, as a rejected Outcome. None of its content became accepted state |

**Open choices.** None.

## Deciding permission before replacing work

**When it applies.** Recovery considers how the work behind an unresolved Activation may continue, for example after a host died or a scheduler lease lapsed.

**What the Kernel checks, in order.**

1. **Reconstruct the accepted records,** including [readiness](waits.md#terms) and unresolved obligations.
   - This job is mechanical. Every accepted decision is in durable storage ([W12](../../plan/withdrawn.md#w12)).
   - [Reconstructing what a crash interrupted](#reconstructing-what-a-crash-interrupted) states what each interrupted pair of facts leaves.
2. **Check what the Kernel can check itself,** all of these:
   - compatible Runtime contract and Definition versions, and a Driver for them ([checking compatibility](#checking-compatibility));
   - the principal binding;
   - current authority and disclosure permission. If current policy forbids showing the pinned input again, the exchange is held, refused or explicitly abandoned ([sending an Activation](exchange.md#sending-an-activation)).
3. **Ask the Driver** the [three questions](#rules-for-a-drivers-recovery-contract), in this order:

   | Question | On *yes* | On anything else |
   | --- | --- | --- |
   | 1. Is this work still going on, and has the Driver taken it up again? | **Reattachment.** The Runtime attempt and its token stay the same | The next question |
   | 2. Can it start again from the accepted progress? | The next question | The Execution is recovery-held |
   | 3. May it be done a second time? | **Re-execution:** the same Activation, with the same pinned input, from the accepted progress. If the Activation has reached the deployment's limit on re-executions, the Execution is recovery-held instead | The Execution is recovery-held |

   - "Cannot tell", no answer, and an answer the Kernel does not understand are not a *yes*.
   - The Kernel never answers for the Driver, and a lapsed lease answers none of the questions.
   - The deployment publishes how many times one Activation may be re-executed. The Kernel counts takeovers, because it cannot see whether a replacement ever started. At that limit, the Execution is recovery-held with that reason. Otherwise, an Activation that crashes its own worker would be run, and paid for, after every restart.
4. **Only then, authorize the replacement.** For a re-execution, the takeover replaces the old Runtime attempt's token, so that attempt can no longer commit ([retry, takeover and the next exchange](exchange.md#rules-for-a-retry-a-takeover-and-a-new-exchange)). The Kernel refuses what the old attempt still sends it. It cannot stop what that attempt does elsewhere. The Driver's *yes* to the third question covers that.

**What it commits.** The recovery decision, in the Execution History: the permitted way to continue, with the takeover where the work is replaced; or a hold, with its reason and permitted next steps.

The rules that follow from it:

- Recovery is two jobs, in a fixed order: reconstructing, then continuing.
- Continuing is not mechanical. The Kernel does not own the native work and cannot look at it. So it asks.
- Other mechanisms supply their accepted facts to recovery. They do not invent independent retry policies.
- A lapsed [scheduler lease](waits.md#scheduler-lease) proves only that time passed. A native job may outlive its host.
- At startup, `RUNNING` Executions are never all rerun automatically. Each goes through these steps.
- An unavailable store is never failed over to an empty in-memory Kernel. In-memory storage exists only for tests, and promises nothing ([W12](../../plan/withdrawn.md#w12)).
- Re-execution needs its precondition because the exchange may already have reached the world, and the repeat reaches it again. Repeated model calls are billed again. A repeated native send is sent again.
- A Driver's answer can permit continuing. The lapse of a lease cannot.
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
| The Kernel's process and the worker restart together, or are one process | The same steps apply. The accepted records are there, and the unsaved native work may be lost. The new process may itself host the replacement Runtime attempt. That a new process has started does not prove that the old one has ended, so the Driver's answers still decide |
| A scheduler lease lapses | Recovery inspection and reassignment become eligible. Nothing is replaced until these steps establish permission |
| The Driver's third answer is *yes*: the work reaches nothing outside the Runtime except model calls and new draft objects in the Runtime's own store, which nothing reads unless an accepted Outcome names them, and the application has accepted the cost of repeating those | Re-execution. A replacement Runtime attempt gets the same Activation, the same pinned progress and the same batch. An Outcome from the old Runtime attempt is refused if it ever submits one, unless it exactly repeats an answer already accepted ([accepting an Outcome](exchange.md#accepting-an-outcome)) |
| The Runtime could also have sent an email by itself | Nobody can prove that the dead host did not already send it. So the Driver's third answer is *no*, and the Execution is recovery-held, with its reason visible |
| The Runtime's saved state was deleted, or the code here can no longer read it | The Driver's second answer is *no*. If the work is not still going on somewhere, the Execution is recovery-held. It never goes on from an empty state |
| A Driver answers *no* to all three questions | Allowed. Its Executions run as usual, and each one whose work is interrupted is held |

**Open choices.** None.

## Reconstructing what a crash interrupted

**When it applies.** A crash lands between two facts that belong together but could not be written together.

**What the Kernel checks, in order.**

1. **What it committed first.** Whatever the Kernel committed first is what it finds.
2. **What that fact alone requires,** as the table states. Some rows name an exact reconstruction. Others end at unknown, and that difference is real.

| Interrupted between | Required reconstruction or decision |
| --- | --- |
| Accepting input and notifying the scheduler | Recover the input and its readiness together |
| The [dispatch intent](exchange.md#sending-an-activation) and sending | Keep the Activation and its batch unchanged. [Deciding permission](#deciding-permission-before-replacing-work) settles whether to send again |
| The Driver submitting a native job and saving its handle | The Driver looks the job up by the name it recorded before submitting. If it cannot, it cannot tell whether the job exists, and says so |
| The Runtime saving a state of its own and the Kernel accepting the Outcome that names it | Accepted progress stays unchanged. The saved state may be left over, and [the Runtime removes it](#rules-for-state-saved-outside-progress) |
| The Runtime finishing and the Kernel accepting its Outcome | Nothing was accepted, so the Activation is still unanswered. The Driver [submits the same Outcome again](exchange.md#the-two-directions-of-translation) if it still has it. Otherwise [deciding permission](#deciding-permission-before-replacing-work) applies |
| Accepting an Outcome and returning its answer | Return the stored answer while it is kept ([W11](../../plan/withdrawn.md#w11)). Do not repeat accepted intents |
| Admitting an action and its send or result | Reconcile a possible execution under the action rules ([reconciling an unknown result](effects.md#reconciling-an-unknown-result)) |
| Committing a settlement and notifying the wake | Recover the Event and its readiness |
| A child creation intent and fulfilling the child and its link | Fulfill the one child identity, its correlation and its budget debit, idempotently ([creating a child](children.md#creating-a-child)) |
| A terminal result and the acknowledgment of its routing to another Execution | Route it again under the recorded obligation, with the same identity ([routing a child's result](children.md#routing-a-childs-result)) |
| Sending accepted output to a person or an outside service, and learning the result | An action like any other: reconcile first, and send again only where [retrying an action](effects.md#retrying-an-action) allows it ([rules for a channel adapter](output.md#rules-for-a-channel-adapter)) |
| Closing a parent and its supervision follow-up | Recover the exact child, the policy, the accountable owner and the control or routing obligation, without reactivating the terminal parent ([ending an owner while a child is live](children.md#ending-an-owner-while-a-child-is-live)) |
| A takeover and the old host's return | Refuse everything the old Runtime attempt sends the Kernel. There was a takeover only because the Driver answered that the old run does no harm elsewhere |
| Resuming and finding code, saved state or a resource missing | Hold, explicitly migrate, or fail. Never present empty state as restored |

**What it commits.** What the decision that owns each row commits. A crash window adds no fact of its own.

What happens inside the Runtime or at a native service, the Kernel learns only from the [Driver's answers](#rules-for-a-drivers-recovery-contract).

**Cases.** A restart changes nothing the Kernel has accepted. So what happens next depends on what the record shows, not on which process went down. A worker's *claim* here is its [scheduler lease](waits.md#scheduler-lease), or whatever the deployment uses in its place. Every point at which a crash can fall during one Activation leaves one of these records:

| The record shows | The crash fell | What happens next |
| --- | --- | --- |
| `READY`, with no open Activation | Before the Kernel recorded the Activation | The Execution is still ready. The host [decides when to dispatch](exchange.md#who-decides-when-to-dispatch), and the batch is fixed then |
| `RUNNING`, the Activation unanswered, a worker still claiming it | While a worker had the Activation, and only the Kernel went down | The Kernel leaves the Activation alone. The Runtime works on, and the Driver submits the Outcome until the Kernel decides |
| `RUNNING`, the Activation unanswered, no worker claiming it | After the Activation was recorded, before any worker took it. Or the worker went down before its Outcome was accepted. Or the Kernel was down for longer than the worker's claim lasted | Recovery becomes eligible, and [deciding permission](#deciding-permission-before-replacing-work) says how the work may go on. Sending the same attempt again is allowed only where the Driver has declared that safe |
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

**What the Kernel checks.** Each binding below can survive a restart intact and still be wrong. Each has its own check.

| Binding | Required check | Who can check it |
| --- | --- | --- |
| Protocol and transport meaning | Its required fields and equality are supported. Unknown required meaning is refused | The Kernel |
| Definition and Runtime | The exact code and configuration are available | The Kernel, by their versions |
| Progress | Its format, which the Runtime contract version fixes ([W14](../../plan/withdrawn.md#w14)), and any migration are compatible with the actual native version | The Kernel compares the versions. Whether the progress can still be read and used, the Driver answers |
| Operation | Its schema, the meaning of its input and output, and its account and resource meaning are unchanged | The Kernel compares the versions. That one version keeps one meaning is [its developer's part](effects.md#declaring-an-operation) |
| Policy | The original provenance is kept. Current disclosure and [admission](authority.md#ordering-a-revocation-against-admission) are checked again | The Kernel |
| Resource | Its intended owner and backing state survive, or the loss is explicit | The Driver answers for what its work needs |
| Output or Event consumer | A supported schema and a retained cursor window, or an explicit gap or refusal | The Kernel |

**What it commits.** Nothing by itself. A failed check gets the answer its row states. Missing code, missing saved state or a missing resource leads to a hold, an explicit migration or a failure.

The rules that follow from it:

- Matching versions is necessary for continuing, not sufficient ([the Runtime contract](exchange.md#rules-for-the-runtime-contract)).
- An approval is meaningful only under the operation version it was given for ([migrating progress](#migrating-progress)).
- The evidence that pending actions, callbacks and routes need is retained for their supported recovery period ([retaining records](evidence.md#retaining-records)). Deleting it follows [deleting retained data](evidence.md#deleting-retained-data).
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
3. **Validated before use.** The code that will read the migrated progress validates it before it is used. The Kernel cannot read it, so it accepts only that this was done.

**What it commits.** A new migrated progress revision, with its provenance. The original accepted records and their stored answers are preserved.

The rules that follow from it:

- Rollback or refusal is tested without dispatching actions during the migration.
- An old approved request needs the old compatible code, or a new approval. A migration cannot reinterpret its arguments ([binding exact consent](authority.md#binding-exact-consent)).
- Credentials are rebound through current secret services. They are never stored in progress, or in saved state that it names.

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

## Rules for a Driver's recovery contract

These are rules for a Driver. After a crash, the Kernel asks it three questions about the work on one Activation, and nothing about how the work is done or saved. [The Driver](exchange.md#the-driver) states the basics: a Driver declares its guarantees, including the ones it does not have.

| Question | What a *yes* promises | When it can be answered |
| --- | --- | --- |
| **1. Is this work still going on, and have you taken it up again?** | The Driver has found exactly this work, running or finished, and the work still has what it needs. Nobody else controls it, or the Driver can reconcile what others did. Its result will come as the answer of the same Runtime attempt | A *yes* only when the Kernel asks, because somebody has to look |
| **2. Can it start again from the accepted progress?** | The code here understands that progress. Everything it relies on is still there, and gives back exactly the state the Kernel accepted, never a later one. The resources the work needs are available | A *yes* only when the Kernel asks |
| **3. May it be done a second time?** | What a second run repeats does no harm, even if the first one is still going on somewhere. The application has accepted the cost | In advance. After a crash, there is often no way to find out what the lost run had already done |

- A Driver is free to answer *no*. That costs convenience, not correctness: the work is held, and a person decides.
- The answers can differ between the points at which work can stop, such as before and after a native job was submitted. The [support record](drivers.md#rules-for-the-support-record) names each point.
- A question to which a Driver can never say *yes* is answered *no* in advance, in the support record.
- So what a Driver cannot do is known before an Execution starts. The deployment shows it to whoever sets the Driver up, with what follows from it, such as that interrupted work is held and waits for a person.
- The Kernel cannot tell a wrong *yes* from a right one. [Tests that stop the process](drivers.md#rules-for-evidence-before-support) at each of those points can. ArrokothI's own Drivers answer the same questions and need the same tests.
- Work that can go on only in the process where it ran gets a *no* to the first question once that process is gone.
- The cost of repeated model calls, and what the framework's own tools may do, belong in the declaration.
- Before it submits a native job, the Driver records the job's exact configuration and a stable name for it. A list written only after the submission leaves a gap in which a job exists that nobody can name. Where the service can recognize a repeated request, or look one up, the Driver uses that.
- "Latest run" and the nearest timestamp cannot establish the right job, or exclusive control of it.

**Open choices.** How the questions are asked, such as calls to the Driver or entries in its support record.

## Rules for state saved outside progress

These are rules for a Runtime whose progress names something it keeps elsewhere. A Runtime whose whole state fits in its progress needs none of them. The Kernel cannot check them. They say what it takes for its Driver to answer *yes* to the second [question](#rules-for-a-drivers-recovery-contract). A Runtime that does not keep them is still allowed. Its Driver then answers *no*.

- **Any form will do.** It can be a folder, an archive, a database or a service's own history. The Runtime may compress it, move it, or change how it is stored. What counts is that restoring it gives back the same state.
- **The same state, for as long as the Kernel keeps that progress.** A store that keeps only the newest state cannot do this. A second run would then start from a state that has already seen part of its input, and get that input again.
- **Save first, then propose.** The two stores share no transaction. So the state is saved before the Outcome that names it is submitted.
- **Delete late.** A saved state is kept while an Outcome that names it may still be accepted, and while the Kernel keeps progress that names it. Elapsed time alone does not show that an Outcome is no longer on its way.
- **Newer code still reads older state.** So saved state says which format it was written in. Where the code can no longer read that format, that is a new [Runtime contract](exchange.md#rules-for-the-runtime-contract) version, or a [migration](#migrating-progress).
- **It is complete.** A saved conversation holds the conversation, and a copy of a folder holds files. Neither holds a tool call still waiting for its result, an open form or the engine's position in its own control flow. If the work relies on those, the saved state contains them.
- **Two runs never go on in one session that both can change.** That the state can be copied does not by itself make repeated tool calls safe.
- A Runtime may rebuild its state by re-running a history of its own with compatible code. A *yes* then also promises that this repeats no outside action the history does not show.
- Something that goes on changing by itself, such as a running job, a sandbox or a working folder, can be named too. The name helps the Driver to find it again, for the first question. It is no state to start again from.

**Open choices.** How a Runtime learns which progress the Kernel still keeps. The published [retention period](evidence.md#retaining-records) is the least it can rely on.

## Rules for scheduler leases

These are rules for a deployment, not a decision the Kernel makes. [The scheduler lease](waits.md#scheduler-lease) states what a lease's expiry proves, and [the three clocks](waits.md#rules-for-the-three-clocks) keep a Driver's heartbeat and a provider's call timeout apart from it.

- A `WAITING` Execution need not keep a dedicated worker, or a continuously renewed lease of its own. Whether its Runtime has stopped is a separate question ([what a wait means and holds](waits.md#rules-for-what-waiting-means)).
- The Kernel persists the wait, its deadline and the obligation to wake it. Work is claimed when a transition needs processing.
- Whatever runs the Kernel Worker may lease a shard or a queue instead.
- Lease granularity and renewal are deployment choices.
- Where a worker renews a lease for an Activation, it does so until the Kernel has decided on its Outcome, not only until the Runtime finishes. Otherwise recovery would start for work that is already done.
- Once an Activation is resolved, the lease for it is over, whether or not the worker has heard. It never holds up the next Activation, and a late release never ends a newer lease.
- The attempt token and native exclusion stay distinct correctness obligations, whatever the lease design ([W10](../../plan/withdrawn.md#w10)).

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| Progress accepted | Kept unchanged under a new accepted progress revision; handed back exactly; never read by the Kernel |
| How a Runtime saves its state | Its own business. The Kernel asks only what the Driver can promise |
| A decision or observation | Recorded in the Execution History, the Kernel's side only |
| A native trace linked from the History | Not part of the accepted record |
| Progress names state that the Runtime keeps elsewhere | The Kernel keeps the name. The Runtime keeps the state, unchanged in meaning, for as long as the Kernel keeps that progress |
| A lapsed lease or a silent host | Proves only that time passed; recovery becomes eligible |
| `RUNNING` Executions found at startup | Never all rerun automatically |
| An Outcome that got no answer | The Driver submits it again, unchanged, until the Kernel answers |
| The store is unavailable | Never failed over to an empty in-memory Kernel |
| Recovery | Reconstruct the accepted records; check versions, principal and permission; ask the Driver the three questions; only then reattach, authorize a takeover or hold |
| Re-execution | Only where the Driver has declared that a second run is safe, and only up to the deployment's limit; from the accepted progress |
| A Driver answers *no*, cannot tell or does not answer | Whether the work is still going on: the Kernel asks the other two questions. To either of those: recovery-held |
| No way of continuing can be shown safe, or the re-execution limit is reached | Recovery-held: still `RUNNING`, with a visible reason and permitted next steps |
| A crash between two facts | What was committed first is found; each pair has its own reconstruction, and some end at unknown |
| Code, saved state or a resource missing at resume | Hold, explicit migration or failure; never empty state presented as restored |
| Reconstructed state about to be used | Each binding checked: protocol, code, progress format, operation, policy, resource, consumer |
| Migration | Explicit, versioned, fenced from active writers, validated before use; originals kept |
| An old approval after migration | Old compatible code, or a new approval |
| Restart-from-input or a fork | A new Execution with causation; no copied grants, consent, reply permissions or idempotency keys; the original never reopens |
