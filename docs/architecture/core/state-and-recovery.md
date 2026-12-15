# Saved state and recovery


The pages before this one followed the weekly report through its exchanges: what the [Kernel](execution.md#kernel) accepts, what an action is, which identities make a retry recognizable, where code runs, and how a [Runtime](execution.md#execution-runtime) is built on the inside. This page asks the same report a different question: **what does it keep, and who stands behind each thing it keeps?**

A running Execution gathers information of many kinds. There is the point the Runtime had reached, and the record of what the Kernel decided. There are facts the application vouches for, conclusions a model drew from a document, and reminders the Runtime left for itself. There is a draft in a document store and a workspace full of downloaded figures. Once stored, these all look much the same — records with fields, objects with names — and it is tempting to call the lot "state" or "memory" and keep it all in one place. But they differ in the two ways that decide how each may be used: **who is answerable for the information**, and **what anyone may conclude from holding it**.

The terms below name those differences, and they are not all the same kind of term. The first and third groups name what the protocol carries or depends on, whoever wrote the Runtime. The middle group is optional: roles that ArrokothI's own reference facilities use for what a Runtime knows. A Runtime may adopt them or keep its framework's memory exactly as it is.

There are ten terms, in three groups, and each group answers one question:

- **How does the work continue?** — [progress](#progress), the [checkpoint and locator](#checkpoint-and-locator) that progress can carry, [recovery and re-execution](#recovery-and-re-execution), and the [Execution History](#execution-history) the Kernel keeps of its own decisions.
- **What does the work know, and who answers for it?** — [structured state](context-and-memory.md#structured-state), [Derived Semantic Memory](context-and-memory.md#derived-semantic-memory) and [Working Notes](context-and-memory.md#working-notes), in descending order of the weight each can bear. This group is optional.
- **What does the work hold outside the protocol?** — the [artifact reference](hosts-and-resources.md#artifact-reference), the [resource binding and attachment](hosts-and-resources.md#resource-binding-and-attachment), and the [retention, pins and tombstones](#retention-pin-and-tombstone) that stop either from vanishing while something still needs it.

This page says what each term means. Other pages specify how the terms behave together: [recovery](#) covers continuing after a crash; [state and memory](context-and-memory.md) covers assertions, claims, notes and artifacts; [resources](hosts-and-resources.md) covers bindings and cleanup; and [evidence](observing.md#retention-and-deletion) covers retention and deletion.

## A first example

Return to the weekly report in the production deployment from the [operational terms](hosts-and-resources.md#a-first-example). Kernel Workers there are backed by Postgres, and the deployment's [operating profile](hosts-and-resources.md#operating-profile-and-durability) promises that accepted state outlives the process that was advancing it. The Runtime is the Agent from [the roles page](runtime-patterns.md#a-first-example).

**Monday.** The Agent finishes a first draft and needs the editor before it can go further. Its [Outcome](exchange.md#outcome) proposes a wait. Alongside the wait, the Outcome carries the little the Agent will need to pick up again later:

```text
{ phase: "await-editor", draftRef }
```

That object is the report's **progress**. The Kernel accepts it together with the wait. From then on the Kernel holds it without reading it.

The draft itself is not in the progress. Its twelve pages sit in the application's document store, and `draftRef` is an **artifact reference** to them. The reference names which store, which document, which exact version — v3 — and a digest of v3's bytes. v3 was **pinned** before the reference was proposed, so the store will not delete it while accepted progress still needs it.

Several other kinds of information are in play around the report. Each is worth naming before anything goes wrong:

- **Figures.** The figures the Agent downloaded sit in a workspace the deployment set aside for this report, which is a **resource binding**. The host reached the workspace through an open client, an **attachment**, and closed that client when the exchange ended. The workspace stayed.
- **A reminder.** The Agent left itself a note: *Finance may revise the Q3 sheet on Thursday — recheck before sending.* That is a **Working Note**. This Agent keeps its notes in its host's memory. So far that has been enough, because the same host has run every exchange.
- **Two headcounts.** The HR system, which the application runs and stands behind, records a headcount of 208; that record is **structured state**. The Agent's retrieval also turned up a line extracted from last quarter's board minutes: *headcount 212*. That line is a claim in **Derived Semantic Memory**: something concluded from a document, which may be out of date.
- **The Kernel's own record.** The Kernel has a record of what it decided: the report was created with its input, an Activation was dispatched, an Outcome was accepted and a wait was registered. That record is the **Execution History**.

**Wednesday.** The editor replies — *tighten section 2* — and the reply is accepted as an [Event](input-and-waits.md#event). The Kernel dispatches a new [Activation](exchange.md#activation) carrying the reply. Halfway through the revision, the host running the Agent loses power. It had begun writing a v4 of the draft into the document store.

Go down the list again and ask what is still there.

- **The Kernel's records** are all present, because this deployment's store survived. That covers the accepted progress, still pointing at v3; the batch carrying the editor's reply; and the Activation that never got an answer. The Execution is still `RUNNING`, because an Activation is unresolved.
- **The draft.** v3 is intact and still pinned. The half-written v4 exists too, but no accepted record names it: v4 is an orphan in the store.
- **The workspace** is intact. Losing the attachment ended one host's access to the workspace, and nothing more.
- **The note** is gone with the host's memory. Nothing the Kernel accepted was lost, but whoever continues the work will not know to recheck Finance's sheet.
- **The two headcounts** are both unchanged. The crash has made neither of them more true or less true.

The Kernel now has to decide what happens to the unanswered Activation, and it does not simply start the work again. Rebuilding the accepted records was the easy half; those records are what survived. The other half is a question only the [Driver](execution.md#execution-driver) can answer: can the native work continue safely? For this Runtime, everything it needs to continue is in the accepted progress and the pinned batch, and there is no running job to reconnect to.

Suppose this Runtime's Driver declares that an exchange in this phase reaches nothing outside the Runtime except model calls and new draft objects in the store. Suppose also that the application has accepted the cost of repeating those. Then **replay** is safe. A replacement attempt is given the same exchange: the same Activation, the same pinned progress, the same batch. The dead host's attempt is [fenced](exchange.md#writer-epoch) off, so the Kernel will refuse anything it submits if it ever returns. The Driver's declaration made that decision possible; the lapse of a lease could not have.

Change one fact and the answer changes. Suppose the Agent could also send email natively in this phase. Then nobody could prove that the dead host had not already sent the report to the board. The Driver cannot establish that continuing is safe, so the Execution stays `RUNNING` but **recovery-held**, and the reason is visible to anyone who inspects it.

Now suppose another team runs a similar Agent inside a session hosted by its model provider, and that team's progress holds only the session's ID. When that team's host died, the provider kept the session running. By the time recovery looks, the session has taken four more steps that no Outcome proposed and the Kernel never accepted. The ID still finds the session, so it is a **locator**. It may be possible to reattach to the session and learn what it did. What cannot be done is to resume from the point the Kernel accepted, because nothing preserved that point. A **checkpoint** would have preserved it.

**Friday.** The report completes. From here on, what keeps any of its information available is **retention**: each kind of record is kept for its declared period, and none of them forever. Eventually the report's original input is deleted. After that, a **deduplication tombstone** can still bind the original create request's identity to its content, so that a very late exact duplicate is recognized as a duplicate and not taken for a new request.

Each term that story introduced has an entry below, and the rest of the page makes each one exact.

## How the work continues

An Execution continues across Activations, across hosts, and sometimes across crashes. Four terms describe what makes that possible. Progress is the continuation the Runtime saves. Checkpoints and locators are the two very different kinds of native reference that progress can hold. Recovery is what happens to all of it when a host is lost. The Execution History is the Kernel's own record of what it decided.

### Progress

**Progress** is Runtime-owned continuation information. The Runtime proposes it in an Outcome, the Kernel accepts it, and the Kernel hands it back unchanged in the next Activation. The meaning belongs to the Runtime. The Kernel owns which version is accepted, and binds that accepted version to its retention.

That split lets two parties coordinate around a value that only one of them understands. The Kernel never learns whether `{phase: "await-editor"}` means the draft is done. It needs to know only two things: which version is accepted now, and which version the exchange behind a proposal started from. The accepted and base progress [revisions](requests-and-identity.md#revision) carry exactly that, and nothing about the content. The Runtime, for its part, gets back precisely what it last had accepted. It never gets a merged, repaired or reinterpreted version, and it never gets whatever it may have written somewhere since.

Progress takes one of three forms, and the forms differ in what they promise after a crash:

1. **Inline structured continuation.** The continuation itself, such as `{phase: "await-editor", draftRef}`. Everything inside it comes back with the accepted record.
2. **An immutable checkpoint reference.** A pointer to saved native state from which the work can resume.
3. **A locator for a still-running native job.** A way to find work that is carrying on somewhere else.

The second and third forms are both small references into somebody else's store, and they are easy to mistake for each other; [the next section](#checkpoint-and-locator) is about that difference. What matters here is that a progress record keeps the three forms visibly distinct. Pack them into one opaque value and nobody can tell which promise a given continuation makes, and recovery is when that matters most. A Driver's [support record](drivers-and-protocols.md#support-record) declares which of these forms the Driver uses. Code whose whole continuation fits in the first form needs neither of the others.

Every persisted form of progress is pinned to what can interpret it: the [Definition](execution.md#definition) and [Runtime contract](execution.md#runtime-contract) revisions, and the version of the progress [codec](values.md#codec), the format in which the Runtime or Driver stores continuation and reads it back. All three are fixed at [creation](requests-and-identity.md#one-atomic-creation), before the first progress exists. Change any of those and stored progress can stop being usable. Worse, it can go on decoding cleanly while meaning something new, which is why [compatibility](#compatibility-and-migration) is checked before restored progress is run.

Progress does not have to contain the work. In the example it holds a phase and a pointer, and the twelve pages live in a document store. What progress must carry is enough to continue. Everything else can be named instead of held.

### Checkpoint and locator

A **checkpoint** identifies one specific resumable native state, together with the compatible code and the resources required to resume it. A **locator** only finds something: a mutable native session, or a job that already exists and may still be running.

One question separates them: *can the thing it points at change without the Kernel accepting anything?* A checkpoint cannot change, because staying fixed is the whole point of one. A locator can, and often does. So a session ID counts as a checkpoint only if the session's contents cannot advance independently of accepted progress. Many native sessions can advance on their own, and an ID for one of them is a locator, whatever the field that holds it is called.

After a crash the difference becomes concrete. A checkpoint lets the Driver resume from exactly the state the Kernel accepted. A locator lets the Driver ask where a session or job is now and what it has done since. That answer is useful for [reattachment](#recovery-and-re-execution), and it is no help at all for getting back to a particular earlier point.

The two parties split the work of making a checkpoint. The Runtime creates the native state, in a native store the Kernel does not own. The Kernel accepts only the reference to that state and never inspects what lies behind it. Acceptance pins the checkpoint; rejection pins nothing. The native store and the Kernel's store share no transaction, so a checkpoint has to exist before the Outcome that names it is proposed, and it must not be collected while acceptance is still pending or while an accepted reference still names it. [Checkpoint publication](#checkpoint-publication) states what every implementation must guarantee across that gap. How an implementation stores and pins its checkpoints is the implementation's own choice, and that page names one option without requiring it.

"Resumable" does not have to mean a serialized process image. A native engine may rebuild a resumable state from its own pinned durable history by rerunning compatible deterministic code, provided its recovery contract establishes that the rebuilt state is equivalent to the state named. That history belongs to the engine and is pinned by the Driver. It is not the Kernel's [Execution History](#execution-history), which records decisions, not steps.

The opposite mistake is treating a saved copy of the work as a way back into it. A saved conversation holds the conversation, and a filesystem snapshot holds files. Neither holds a tool call still waiting for its result, a model invocation in flight, or the position the engine had reached in its own control flow. A checkpoint that has to resume those things must actually contain them.

### Recovery and re-execution

**Recovery** reconstructs accepted state and then, if the supported native contract allows it, continues the same logical work. Those are two jobs, done in a fixed order.

- **Reconstructing** is mechanical. Whether there is anything to rebuild from depends only on whether the deployment's storage kept the Kernel's accepted records.
- **Continuing** is not mechanical. The Kernel does not own the native work and cannot look at it, so the Driver's contract for the exact native phase decides.

[Deciding permission before replacing work](#decide-permission-before-replacing-work) owns the procedure.

Continuing the same work can take several forms, each with its own precondition. The first is resuming from a checkpoint, which needs the checkpoint, compatible code and the resources the checkpoint requires. Two others have names of their own, and the table adds a third term that does not continue the work at all:

| Term | What it does | Only when |
|---|---|---|
| **Reattachment** | Reconnects to a native job that already exists | The job can still be found, typically through a locator, and the Driver declares exclusive ownership of it or how to reconcile what it did |
| **Replay** | Performs the same immutable exchange again: same Activation, same pinned input | The contract for that exact phase proves that repeating it is safe |
| **Restart-from-input** | Starts an explicitly authorized *new* Execution, linked by causation to the original | Someone with the authority to create that Execution decides to |

Replay needs its precondition because an exchange may already have reached the world, and the repeat reaches it again. In the report's example, repeated model calls are billed twice, and a repeated native email is sent twice.

Restart-from-input stands apart from the other two: it does not continue the original at all. **A terminal lifetime never reopens.** When a completed, failed or cancelled report needs doing again, the new work is a new Execution that points back at the old one. That separation keeps a finished lifetime from acquiring new actions after its result was recorded. What a restart may and may not carry over from the original is set out in [compatibility and migration](#compatibility-and-migration).

**Recovery-held** is what happens when no form of continuing can be shown to be safe. It is an inspectable operational condition: an Activation is still unresolved, and it cannot safely continue. The lifecycle state stays `RUNNING`.

- **Not `WAITING`:** `WAITING` means an accepted Outcome declared something the Execution needs, and nobody declared anything here.
- **Not failed:** the native work may still be alive, and may already have done something.

Holding with a visible reason is the honest report of that situation. [Inspection](observing.md#inspection-grows-with-the-supported-mechanism) shows the reason and the permitted next steps.

### Execution History

**Execution History** is the Kernel's evidence of its own decisions and observations:

- the input it accepted;
- the Activations it dispatched;
- the Outcomes it accepted or rejected, and the progress they installed;
- action evidence;
- routing, lifecycle changes and recovery decisions.

The History is the Kernel's side of the story and only that side. That rules out three things it is commonly expected to be.

- **Not an Agent transcript.** The Kernel never saw the report's model calls, prompts or tool loops, which all happened inside the Runtime.
- **Not a business database.** The headcount lives in the HR system. The History can show that an Outcome was accepted, but it holds none of the application's own records.
- **Not an automatic replay engine.** Some durable engines rebuild state by rerunning code against a recorded history of their steps. The Execution History records decisions, not the Runtime's steps, so rerunning arbitrary Runtime code against it reproduces nothing. A Runtime that recovers by replaying history does so against its own pinned history, under its Driver's contract.

Native traces, such as the Runtime's logs or a provider's record of a run, can be linked from the History so that an investigator can follow the story across the boundary. Linking a trace does not make it part of the accepted record: a trace is the Runtime's account, not the Kernel's decision. [What evidence proves](observing.md#what-evidence-proves) says what each kind of record establishes.

## Retention, pin and tombstone

**Retention** is the declared period or condition under which data stays available. A **pin** prevents deletion while an accepted or in-use reference still requires the data under its retention contract. A **deduplication tombstone** keeps the permitted binding between an identity and its content after the full payload has been deleted.

This is the retention sense of *pin*. Earlier pages also say that an Activation *pins* its progress and batch, or that creation *pins* a Definition revision, meaning it fixes one exact version so that everyone later resolves the same thing. The two senses meet but do not coincide: fixing a version says which data is meant, and a retention pin keeps that data from being deleted while something still needs it.

Each of the three is a promise with limits, and the limits are the point.

- **Retention is declared,** which means written down, not assumed. A supported profile [publishes](../../articles/deployment.md#what-a-supported-profile-publishes) its retention windows, and the report's accepted progress, its artifacts, its receipts and its traces can each have a different window.
- **A pin holds data because something still needs it,** and only within the supported contract. v3 stays pinned because accepted progress names it. The pin lasts as long as that need, not longer, and it is no promise to keep v3 forever.
- **A tombstone keeps enough to recognize, not enough to restore.** After the report's input is deleted, a tombstone can still bind the create request's identity to its content, so an exact duplicate can be told apart from a conflicting request. It cannot replay the request. It does not make the content anonymous either: a hash of a short or guessable value can often be reversed by trying the candidates.

So neither a pin nor a tombstone implies unlimited retention, replay, or anonymity of hashes. What happens when retention ends belongs to [evidence retention](observing.md#retention-and-deletion). That covers how deletion is reported, and why a record that no longer exists must say so, not answer as if nothing had happened. Cleanup of the resources themselves belongs to [resources](hosts-and-resources.md#capacity-cancellation-and-retention).

Next in the reading order: [values](values.md) — the exact rules for when two values are the same, and how large one may be.

## Recovering accepted state and native work

[Recovery](#recovery-and-re-execution) has two duties: reconstruct what the Kernel accepted, then establish whether native work can continue safely. This page owns that composition. Other mechanisms supply their accepted facts rather than inventing independent retry policies.

**Status:** Required Kernel contract plus a per-Driver obligation. Introduced by K3; R1 supplies the Driver evidence. This is target specification, not shipped behavior.

Recovery is two jobs that are tempting to treat as one. Reconstructing accepted Kernel state is mechanical: the records either survived or they did not. Deciding whether the native work behind those records can continue is not mechanical at all, because the Kernel does not own that work and cannot inspect it. The page is ordered so the second question is never skipped: a procedure that establishes permission first, a table of the exact moments a crash can land in, the checkpoint rules that make safe resumption possible at all, and the compatibility checks that decide whether restored state can still be run. The recurring answer is that when safety cannot be established, holding visibly is correct and guessing is not.

### Decide permission before replacing work

1. Reconstruct accepted Kernel records, including [readiness](input-and-waits.md#readiness) and unresolved obligations.
2. Establish current ownership, compatible Runtime/[Definition](execution.md#definition)/progress [codec](values.md#codec), resources, [principal](authority.md#principal-and-authority) binding and current authority/disclosure permission.
3. Apply the [Driver's](execution.md#execution-driver) contract for the exact native phase: reattach, resume [checkpoint](#checkpoint-and-locator), proven-safe replay, same-process continuation only, or hold/refuse.
4. Only after permission is established, authorize replacement and [fence](exchange.md#writer-epoch) the old attempt.

A [lease](input-and-waits.md#three-clocks) expiring proves neither process death nor action failure. A lease bounds a claim, not a process: it expires because time passed, which is equally consistent with a dead worker and a slow one still writing. A native job may outlive its host. Do not automatically rerun all `RUNNING` records at startup or fail over an unavailable store to an empty in-memory Kernel. The first persistent profile assumes storage survives process failure.

A dormant `WAITING` Execution need not retain a dedicated worker or a continuously renewed per-Execution lease. Persist the wait, deadline and wake obligation; claim work when a transition needs processing. A substrate may lease a shard or queue instead. Lease granularity and renewal are deployment choices, while accepted writer epochs and native exclusion remain distinct correctness obligations. Driver/provider heartbeat and call timeouts may add other clocks; they do not replace these Kernel meanings.

### Crash windows

Each row is a moment where two facts that belong together could not be written together. Read the pairs: whatever the Kernel committed first is what it will find, and the column on the right says what must be reconstructed or decided from that fact alone. Rows differ in how recoverable they are — some name an exact reconstruction, others end at "unknown", and that difference is the point rather than an inconsistency.

| Interrupted between | Required reconstruction or decision |
|---|---|
| Input commit and scheduler notification | Recover input and applicable readiness together |
| [Dispatch intent](exchange.md#dispatch-and-delivery) and sending | Keep immutable Activation/batch; Driver contract controls resending |
| Native submit success and saving its handle | Query by precommitted submit identity; otherwise unknown |
| Candidate checkpoint write and Outcome acceptance | Accepted progress stays unchanged; candidate may be orphaned |
| Outcome acceptance and receipt | Return original receipt; do not repeat accepted intents |
| Action admission and send/result | Reconcile possible execution under the [action contract](actions.md) |
| Settlement commit and wake notification | Recover Event and applicable readiness |
| Child intent and child/link fulfillment | Fulfill one identity/correlation/budget debit idempotently |
| Terminal result and route/delivery acknowledgment | Replay the recorded obligation with the same identity |
| Parent closure and supervision follow-up | Recover the exact child, policy, accountable owner and control/routing obligation without reactivating the terminal parent |
| Takeover and old host's return | Reject stale Kernel writes and exclude native mutation or refuse takeover |
| Resume and missing code/checkpoint/resource | Hold, explicitly migrate or fail; never present empty state as restored |

An adapter ledger written only after remote submission does not close the lost-handle window. Before submission pin exact configuration and a stable native request identity; use native submit/query idempotency if available. “Latest run” and nearest timestamp cannot establish the right job or exclusive ownership. The risk of repeat billing, and how native tools are handled, belong in the Driver's phase-specific recovery declaration.

### Checkpoint publication

A checkpoint is written by the Runtime into its own store, and accepted by the Kernel into a different one. Those two stores do not share a transaction, which is the source of every rule in this section: the object must exist before it is proposed, must survive until acceptance decides, and must not be collected while an accepted reference still names it.

Write an immutable candidate checkpoint before proposing its reference. Identify native codec/version, code/config, required resources and integrity where available. Kernel acceptance pins the candidate; rejection does not. [Pinning](#retention-pin-and-tombstone) must serialize against deletion or use an equivalent retention protocol. A TTL alone is insufficient: a delayed Outcome must not accept an already-collected object, and a timer cannot know that an Outcome is still in flight.

Garbage collection distinguishes candidate, accepted and in-use references. Upload tickets checked at acceptance plus a grace period are one implementation option, not a mandatory universal artifact service. Preserve the last accepted checkpoint while supported recovery can still require it.

Native state may advance before Kernel acceptance, because the native store and the Kernel's store do not share one transaction. Never resume two accepted/candidate revisions against one mutable session. Use native exclusive ownership, immutable branchable checkpoints with controlled actions, or refusal. Forkable state alone does not make repeated tool calls safe. A mutable session locator remains a locator; it must not be advertised as a snapshot.

Native snapshots retain all their engine's required state: graph position, output filter, pending forms, resources and executable associations when applicable. Restoring serialized configuration does not recreate a live resource client automatically.

A Runtime may reconstruct continuation through deterministic replay of its own durable history instead of loading a memory snapshot. Its Driver must pin the relevant history boundary and compatible code and prove that replay does not repeat unrecorded external actions. A transcript, filesystem snapshot or bare native workflow ID alone is insufficient. ArrokothI's Execution History does not become a replay log for arbitrary Runtime code by adopting such a Driver.

### Compatibility and migration

Reconstructing state is not the same as being able to use it. Progress is only meaningful to code that can decode it, an approval is only meaningful under the operation version it was given for, and a resource reference is only meaningful while its backing resource exists. Each row below names a binding that can survive a restart and still be wrong, together with the check that catches it.

| Binding | Required check |
|---|---|
| Protocol/transport semantics | Required fields/equality supported; refuse unknown required semantics |
| Definition and Runtime | Exact code/config available |
| Progress | Codec and migration compatible with actual native version |
| Operation | Schema, input/output meaning, account/resource semantics unchanged |
| Policy | Keep original provenance; recheck current disclosure/[admission](authority.md#order-revocation-against-admission) |
| Resource | Intended owner and backing state survive, or explicit loss |
| Output/Event consumer | Supported schema and retained cursor window, or explicit gap/refusal |

In the byte binding, availability lists use separate [canonical byte roots](values.md#canonical-bytes-core), each required to decode to a string list. Copying those lists does not authorize replacement or change membership checks.

Migrations are explicit, versioned and fenced from active writers. Preserve original accepted records/receipts; write a new migrated revision with provenance and validate before use. Test rollback/refusal without dispatching actions during migration. Quiesce incompatible writers before rollout. Old [approved](authority.md#exact-action-consent) requests require old compatible code or reapproval; migration cannot reinterpret their arguments. Rebind credentials through current secret services instead of storing them in checkpoints.

Restart-from-input and intentional forks create new authorized Executions and action identities, with causation and source-artifact access. They do not copy old grants, consent, open reply permissions or action idempotency keys. Terminal work never reopens: a restart-from-input is a new Execution that points at the old one, not the old one resumed, and the distinction is what keeps a completed lifetime from acquiring new actions. Revocation cannot make an old host forget disclosed content; if current policy forbids redisclosing pinned input, hold/refuse or explicitly abandon it before a new exchange.

[Cancellation](lifecycle.md#cancellation-order), physical stop and cleanup remain separate. Pending actions, callbacks, checkpoints and routes retain the evidence their supported recovery period needs. Deletion that breaks that guarantee records recovery as unavailable. [Resource cleanup](hosts-and-resources.md) and [retention](observing.md#retention-and-deletion) own those policies.

K3 compares a transactional candidate with a mature substrate using real process kills, including [what that substrate retries on its own](../../articles/deployment.md#check-what-a-durable-substrate-retries-on-its-own); K5 adds retention/rotation/upgrades; S1 pins supported versions. No universal exactly-once external action, automatic native migration or custom consensus layer follows.
