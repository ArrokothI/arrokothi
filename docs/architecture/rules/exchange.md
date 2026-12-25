# Rules: one exchange

This page states the exact decisions behind [chapter 2, Who writes the report](../02-who-writes-the-report.md), and [chapter 10, Two workers, one question](../10-two-workers-one-question.md): sending an Activation and accepting an Outcome. It closes with the rules for what the Kernel, the Runtime and the Driver each own, for the Runtime contract, for Activation IDs and the attempt token, and for telling a retry, a takeover and a new exchange apart.

## Terms

| Term | Meaning |
| --- | --- |
| Activation | One fixed exchange in which the [Kernel](../01-starting-a-report.md) asks a [Runtime](../02-who-writes-the-report.md) to advance an [Execution](../01-starting-a-report.md) ([chapter 2](../02-who-writes-the-report.md)). |
| Pinned | Fixed to one exact accepted revision. |
| Dispatch intent | The accepted record that fixes an exchange: its input, its reserved batch and its current attempt. |
| Outcome | The Runtime's proposal that ends an Activation ([chapter 2](../02-who-writes-the-report.md)). |
| Next step | The part of an Outcome that says how to go on: `continue`, `await`, `complete` or `fail`. |
| Withdrawal | The part of an Outcome that takes back an action the Execution proposed earlier ([withdrawing an action](effects.md#withdrawing-an-action)). |
| Runtime attempt | The currently authorized effort to answer one unresolved Activation ([chapter 10](../10-two-workers-one-question.md)). |
| Attempt token | An unguessable secret the Kernel issues to one Runtime attempt ([chapter 10](../10-two-workers-one-question.md)). |
| Coordinates | The Activation ID and the base progress revision. An Outcome carries them to say which exchange it answers. |
| Delivery retry | Sending the same dispatch again, because the first send may not have arrived. |
| Takeover | An accepted decision that replaces the current Runtime attempt at the same Activation ([chapter 10](../10-two-workers-one-question.md)). |
| Mediated action | An action that goes through the Kernel's [admission and settlement](../04-publishing-the-report.md). |

*Delivery* is an ordinary word for transport. Say what was delivered, and to whom. Bytes that arrive somewhere are never a decision of the Kernel. [What else is sent or delivered](#what-else-is-sent-or-delivered) lists the other cases.

## Sending an Activation

**When it applies.** An Execution is [`READY`](../03-waiting-for-the-editor.md), and whatever runs the Kernel Worker decides to dispatch it ([who decides when to dispatch](#who-decides-when-to-dispatch)).

**What the Kernel checks, in order.**

1. **The Execution is `READY`.** So no Activation is unresolved. One Execution has at most one current Activation whose Outcome may be accepted.
2. **Select the batch** ([selecting the batch](waits.md#selecting-the-batch)).
3. **Record first, send second.** The Kernel commits the facts below, and then hands the Activation to the [Driver](../02-who-writes-the-report.md).

**What it commits.** As one decision:

- the dispatch intent, under a new [Activation ID](#rules-for-activation-ids), with the reservation of the exact batch;
- the accepted progress, and its base revision, the revision this exchange starts from;
- the pinned Runtime contract version, which also fixes how progress is stored, and the pinned Definition version;
- the current Runtime attempt, with only the hash of its [attempt token](#rules-for-the-attempt-token);
- the state [`RUNNING`](../03-waiting-for-the-editor.md).

The rules that follow from it:

- Everything that fixes the question is recorded before anything is sent. So a restart finds a pinned exchange it can deliver again unchanged, even if the notification about it was lost.
- The intent settles which question to send again. It does not settle whether sending again is safe. A lost hand-off can hide native work that started. [Reconstructing what a crash interrupted](recovery.md#reconstructing-what-a-crash-interrupted) and the Driver's contract own that question.
- An Activation carries no list of what the Runtime may read or write ([W16](../../plan/withdrawn.md#w16)). Whoever holds the data checks each read and each write when it happens ([reading and sending](runtime-patterns.md#reading-and-sending)). The Kernel itself checks what it hands over: the accepted progress and the batch.
- An Activation is fixed when it is created. New input requires a new Activation, after this one is resolved.
- An Activation is a question, not a physical send. Its identity survives a resend, and even a takeover.
- The Kernel hands the Activation over and stops waiting. The work it asks for has no time limit in this protocol. The [Execution deadline](waits.md#execution-deadline) is a separate clock.
- "At most one current Activation" limits who may commit. It does not limit how much work is running: a disconnected old attempt may still be computing, and a native job may still be running.
- An Activation is not a conversation turn, a model call or a native run.
- Concurrency between Executions comes from the protocol, not from the operating system. A Runtime in a tight loop that never gives up control can still starve everything that shares its process.

### What each message carries

The data, as a concept rather than a frozen wire schema:

```text
Activation: execution_id, activation_id, base_progress_revision,
            runtime_contract_version, definition_version,
            accepted_progress, events[], optional limits
Outcome:    execution_id, activation_id, base_progress_revision,
            progress, emissions[], effects[], withdrawals[], next
next:       continue | await(wait) | complete(result) | fail(error)
handed:     the attempt token, beside the Activation, not inside it
presented:  the attempt token, beside the Outcome, not inside it
```

The batch is finite, and every value stays within its [size limit](values.md#accepting-a-value).

### Who decides when to dispatch

- The Kernel decides which Executions are `READY` and which timers are due. It has no scheduler of its own.
- Whatever runs the Kernel Worker decides when to dispatch a `READY` Execution, and when to fire the timers the Kernel reports due. Examples are the host process and an imported durable-execution engine.
- One case needs no timer: a wait whose deadline is already due when its Outcome is accepted, with no queued Event that qualifies, expires inside that acceptance ([registering a wait](waits.md#registering-a-wait)).
- For a live wait's deadline and an [Execution deadline](../08-finishing.md), these rules do not say what triggers expiry. [The three clocks](waits.md#rules-for-the-three-clocks) state what each expiry means.

**Cases.**

| Situation | Answer |
| --- | --- |
| New input arrives after the Activation was recorded | It stays in the mailbox. It never replaces or joins the pinned batch |
| Current policy forbids showing the Runtime the pinned progress or Events again | The Kernel holds or refuses the exchange, or explicitly abandons it. It never leaves part of them out and calls the result an identical repeat |

**Open choices.** What triggers the expiry of a timer. When a `READY` Execution is dispatched.

## Accepting an Outcome

**When it applies.** An Outcome arrives, with the attempt token beside it.

**What the Kernel checks, in order.**

1. **Authenticate.** The Kernel authenticates the caller, and scopes its access to the Execution, before it inspects or discloses any content. Every submission needs this. For a new proposal it is not enough (step 3).
2. **Look for an accepted duplicate.**
   - An exact duplicate of an accepted Outcome returns the answer stored when it was accepted, under [the rule every repeated request follows](requests.md#answering-a-repeated-request). It repeats no mutation or publication, and needs no attempt token.
   - Different content under the accepted identity is a conflict.
   - Only a well-formed [Activation ID](#rules-for-activation-ids) addresses an accepted Outcome. A missing, malformed or unobservable one matches none, and the proposal continues as new.
   - This lookup comes before all other validation, also after a later policy change or a cancellation.
3. **Validate a new proposal,** the whole of it, in this order:
   - *The exchange:* the cancellation fence or a terminal state, the current Activation, and the base progress revision. [Cancelling an Execution](lifecycle.md#cancelling-an-execution) owns the fence.
   - *The attempt:* the current attempt token.
   - *The content:* every [value](values.md#accepting-a-value), unique proposal and emission keys, a supported next step, the [wait](waits.md#registering-a-wait), the names of the actions it [withdraws](effects.md#withdrawing-an-action), and what a `complete` must account for ([accepting completion](lifecycle.md#accepting-completion)). A reference to an Effect in the same Outcome is bound by its proposal key.
4. **Commit atomically,** in one step, the facts below. The validation and the commit are ordered against cancellation: a check made before a cancellation cannot authorize a commit after it.
5. **Return the stored answer.** Dispatchers and output readers act on accepted records.

**What it commits.** Together:

- the acknowledgment of the entire batch;
- the progress, under a new accepted revision;
- the [Emissions](../06-the-team-follows-along.md), with their output obligations;
- all [Effect](../04-publishing-the-report.md) intents;
- its withdrawals, each with the answer to which came first, the withdrawal or an admission;
- the next state, with any wait, deadline or [readiness](waits.md#terms). For `await`, [registering a wait](waits.md#registering-a-wait) gives the exact order.

The rules that follow from it:

- Nothing in an Outcome is true because the Runtime said it. It becomes accepted state only here.
- One Activation is answered by at most one accepted Outcome. Dispatch acknowledgments, heartbeats, cancellation signals, and diagnostic or streaming output also travel between Kernel and Runtime. They are operational traffic, and none of them can write progress.
- The order has reasons. An unauthenticated caller learns nothing. A repeated Outcome gets the same answer as the first time, even if policy has changed. A proposal for an exchange that is no longer current is refused as stale, not for its token. Nobody ever sees acknowledged Events without the progress that accounted for them, or progress without the intents it proposed.

### The four next steps

| Next step | What it says |
| --- | --- |
| `continue` | There is more to do and nothing to wait for. The Execution is eligible for another Activation right away |
| `await` | The Runtime needs no further Activation until something arrives that the Kernel can observe. The Outcome carries the [wait](../03-waiting-for-the-editor.md) that says what |
| `complete` | The work is finished, with a result. The Kernel [checks this claim](lifecycle.md#accepting-completion) |
| `fail` | The work ended without a result. Like `complete`, it ends this logical lifetime. By itself it says nothing about work still running elsewhere |

### All of it or none of it

- The parts of an Outcome describe one decision the Runtime made. An accepted Outcome advances every one of those facts. A rejected Outcome advances none of them.
- Rejection is not an undo. While computing, the Runtime may already have called a model, written a file or moved a native session forward. The Kernel decides what counts as accepted. It cannot reverse what has already happened.

### Which refusal a proposal gets

- Only Kernel state and well-formed coordinates decide an exchange refusal. Each coordinate is checked on its own. When no exchange is unresolved, or a well-formed coordinate does not match the unresolved exchange, the whole proposal is refused as stale. That holds whatever token or content it carries, and even when the other coordinate is missing or malformed.
- A missing, malformed or unobservable coordinate never makes a proposal stale. It is a content refusal, reached only after the token check succeeds.
- The Kernel keeps the hashes of an unresolved exchange's replaced tokens. A proposal for the current exchange with a replaced token comes from a replaced attempt, and is refused as stale. A proposal with no valid token for this exchange, current or replaced, is refused for its token.
- The Kernel may work out what is wrong with the content early. That never moves a content refusal ahead of the token check. On a refusal reached before the token check succeeds, those diagnostics do not decide anything, and are neither returned nor kept.

### When a proposal is rejected

- An error in the envelope or in a reference rejects the whole proposal. Nothing changes: no acknowledgment, progress, Emission, Effect intent, withdrawal, wait, deadline, readiness or next state.
- The Kernel records the reason. It never silently drops the proposal, and never retries it endlessly.
- Exception: an invalid response from the current Runtime that cannot be classified ends or holds the exchange, under a protocol-failure or recovery decision that can be inspected.
- [An Outcome that lost to a cancellation](lifecycle.md#answering-an-outcome-that-lost-to-a-cancellation) has its own rule for what an exact retry returns. It is not a retry of an accepted Outcome.

### Accepted intents are separate records

- Operation-specific validation, or a denial at [admission](effects.md#admitting-an-action-attempt), can later settle one accepted intent without discarding the others.
- A dispatcher acts only on intents that an accepted Outcome committed, never on a proposal or a refused Outcome. It records each action attempt separately from the intent it serves.
- A [deployment](../17-where-it-runs.md) whose published settings support no Effects refuses an Outcome that contains one, as a whole. It creates no Effect ID, no denied action, and no admission or settlement record for it.

**Cases.** Because the question stays the same across a retry or a takeover, a late Outcome is checked against what was pinned:

| A late Outcome that | Is |
| --- | --- |
| Comes from the current attempt, when no answer has been accepted yet | Still acceptable |
| Repeats an answer already accepted | A harmless duplicate, whatever its token |
| Differs from an accepted answer, or comes from a replaced attempt | Refused in full, even if its content is correct |

**Open choices.** None.

## Rules for the Kernel, the Runtime and the Driver

### The Kernel

- The Kernel accepts and records three kinds of thing for each Execution: changes to its state, inputs addressed to it, and requests for actions that go through the Kernel. It works the same way whichever model provider or framework the Runtime uses.
- It owns:
  - the Execution's lifecycle;
  - authority checks on every path that goes through it: creating an Execution, sending it input, inspecting or cancelling it, and the actions it requests;
  - the rules for which Execution is ready to run next, while the machinery that runs work on time can be imported;
  - communication between Executions;
  - recovery of what it has accepted.
- It does not own the algorithm that does the work. It accepts and records. It does not compute, and it does not supervise.
- A Runtime's report is a claim until the Kernel accepts it. Every later question is answered from the accepted record, not from anyone's memory and not from a live connection: what to send next, what work is still owed, what to rebuild after a crash.
- The Kernel is a set of responsibilities, not a process or a service. Any process that carries them out plays the role of a [Kernel Worker](../17-where-it-runs.md). It can play that role beside the Driver and the Runtime, or on another machine.
- The Kernel checks only what goes through it. A Runtime that already has file or network access can act without asking, and no Kernel decision reaches that. Stopping it takes one of two things: route the action through the Kernel, or take the access away, which is the deployment's work. Logging is neither. [Exposure and mediation](authority.md#rules-on-exposure-mediation-and-native-action) owns these ideas.

### The Runtime

- The Runtime owns the meaning of its saved state, its [progress](../02-who-writes-the-report.md). It can put in it whatever its code needs: a small structured value, the name of a state it saved elsewhere, or the name of a job that is still running.
- The Kernel stores progress and hands it back unchanged. It never interprets it ([keeping progress](recovery.md#keeping-progress)). So it cannot tell whether a saved value can still be resumed. The Driver answers that.
- [Agent and workflow](../14-inside-a-runtime.md) are patterns for building a Runtime. No such label appears in the Kernel's model.
- A Runtime is not a language runtime such as a Python interpreter. It is not the process it runs in, which plays the role of an [Execution Host](hosts.md#rules-for-process-roles); one machine can run several. It is not the helpers it runs inside itself, its [local workers](runtime-patterns.md#rules-for-local-work), which are neither child Executions nor Kernel Workers.

### The Driver

- A Driver adapts one kind of Runtime to the Kernel's protocol. It also declares which guarantees it can keep about resuming the Runtime's work and about the Runtime's actions.
- The declaration is part of what a Driver is. The Kernel relies on it in [recovery](recovery.md#deciding-permission-before-replacing-work). After a crash, it asks the Driver [three questions](recovery.md#rules-for-a-drivers-recovery-contract), and the answers decide whether the work is reattached to, re-executed or held. Declaring honestly includes declaring that a guarantee is not there. The [support record](drivers.md#rules-for-the-support-record) lists the questions a Driver answers.
- A Driver is not a second scheduler, a required service or a necessary process boundary. It can be a function in the same process, a client for a subprocess, or an adapter for a remote job. Kernel → Driver → Runtime need not be two physical hops.
- Any number of Executions can share one Driver. Creation fixes versions, and none of them names a Driver. So the Driver behind an Execution can be replaced, even in the middle of a long-lived Execution. The replacement must follow the same Runtime contract version, and [recovery](recovery.md#deciding-permission-before-replacing-work) still decides whether the work may continue.
- An Execution or an Activation need not match one native run, session or job. A Driver may map one Activation onto several native calls, or several Activations onto one long-lived session. Its support record says how the identities line up.
- The Kernel does not protect its process against Driver code running in the same process. Physical containment is a deployment guarantee.

### The two directions of translation

- **Outbound.** The Kernel hands the Driver an Activation. The Driver forwards its exact input to the Runtime by whatever route reaches it, such as starting a local function or submitting a remote job.
  - The hand-off returns once the work is handed over, not when it is done. The Kernel does not read, inspect or wait on what it returns. The Driver logs it like any other operational event.
  - The Driver decides nothing here. The Activation already fixes which program runs and what state the work resumes from.
- **Inbound.** When the Runtime produces a result, the Driver turns it into an Outcome. Nobody fixes in advance when that happens, and no part of the outbound call is held open for it.
  - The Driver submits the Outcome with the attempt token it received with the Activation.
  - Until the Kernel answers, the Driver keeps that Outcome and submits it again, unchanged. No answer can mean that the Kernel never received it, or that it accepted it and the answer was lost. The same resubmission is right for both.
  - The pauses between submissions grow, up to a limit, so that a Kernel that has just restarted is not flooded by every Driver at once. How long they are is the Driver's choice.
  - The Kernel's decision ends the resubmissions, a refusal included. Silence does not, nor does an error from something in between, such as a proxy. Neither is a refusal.
  - A Driver that keeps the Outcome only in memory loses it with its process. [Recovery](recovery.md#deciding-permission-before-replacing-work) then decides how the work continues.

### What else is sent or delivered

| Operation | What it does | Owner |
| --- | --- | --- |
| Activation delivery to the Driver | May be a function call inside one process | [Sending an Activation](#sending-an-activation) |
| Driver submission to the native Runtime | May cross a network to a job API | [The two directions of translation](#the-two-directions-of-translation) |
| Action dispatch | Sends a mediated action toward an outside service | [Admitting an action attempt](effects.md#admitting-an-action-attempt) |
| Destination-mailbox acceptance | Makes sending a message successful | [Sending a message](children.md#sending-a-message) |
| External output delivery | Gets accepted output to somebody outside the protocol | [Rules for a channel adapter](output.md#rules-for-a-channel-adapter) |

## Rules for the Runtime contract

- A [Runtime contract](../02-who-writes-the-report.md) is a separate, versioned agreement. It says how an Activation becomes a call to the Runtime, and how the Runtime's result becomes an Outcome, including the progress inside it. The Kernel holds only its pinned version.
- That pin decides whether a Driver can read an Execution's exchange. A label such as "agent" or "workflow" never does.
- A new [Definition](../01-starting-a-report.md) version is a different program. A new Runtime contract version is the same program, translated differently. Each has its own pin.
- Matching pins are necessary for an Execution to continue, and not sufficient. Continuing also needs current ownership of the work, its resources, current authority, and a Driver guarantee for the exact point the work stopped at ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)).
- The Runtime contract also fixes the format progress is stored in. The Kernel never decodes progress, so a change of format is a new contract version.
- Old progress can decode perfectly and still mean something different under a new contract. An Execution in that state is held, not resumed.

## Rules for Activation IDs

- An Activation ID names one fixed exchange for as long as that exchange is unresolved: its pinned progress revision, its fixed batch and the rest of its input.
- The Kernel creates a new ID only for a new exchange, after the previous one is resolved. Sending bytes again never creates one.
- How an ID is represented, and what counts as well formed, is an implementation choice. Whatever the choice, every ID the Kernel can create comes back unchanged through every place that takes one: submitting an Outcome, looking up an accepted one, and controls on the exchange.
- An ID built from parts that are each valid never leaves an exchange that cannot be answered.
- A well-formed ID neither proves that an exchange exists nor authorizes answering it.

## Rules for the attempt token

Two identities answer two questions about an arriving answer. The Activation ID says which question it answers. The Runtime attempt says whose effort produced it. They are separate because one question can outlive more than one effort to answer it.

- The dispatch intent fixes the current attempt with its token. Only an accepted takeover replaces them. Nothing else does.
- The Driver receives the token beside the Activation, and presents it beside that attempt's Outcome. The Kernel accepts a new Outcome only with the current token.
- The token fences the whole acceptance, not progress alone. A replaced attempt that arrives late is refused every part of what it proposed: the acknowledgment of its batch, its progress, its Emissions, its Effect intents, its withdrawals, its wait and deadline, the readiness they imply, and its next state. Letting any of these through would blend two attempts into one accepted record.
- A replaced attempt and a repeating one are different cases. When an accepted Outcome is submitted again, it gets the stored answer, not a second application, and needs no token, because it accepts nothing.

What the token is not:

- **Not authentication.** It says which attempt may commit. Trusted ingress has already settled who is calling. A new Outcome needs both: an authenticated caller who may see the Execution, and the current token. The [separate power](authority.md#establishing-who-is-asking) that control commands such as takeover require does not replace the token either. [Inspection is not control](evidence.md#answering-an-inspection).
- **Not a sign of life.** A host that still answers has not thereby kept the right to commit. An expired [scheduler lease](waits.md#scheduler-lease) has not thereby taken it away. Between a lapsed lease and an accepted takeover, the original attempt's Outcome can still be accepted.
- **Not a lock on anything physical.** It locks no native session, no file system and no other Execution's shared state. A fenced attempt may keep running native code for hours. It cannot make the Kernel believe any of it. [Shared mutation](hosts.md#rules-for-shared-mutation) is its own problem.

Keeping it secret, and keeping it working:

- Inspection never exposes the token. Anyone who may inspect the Execution can read the current Activation ID, and nothing they can read reproduces the token.
- The Kernel stores only a hash of the token. So a Kernel restart changes nothing: the same attempt's token stays valid, and a replaced one stays dead ([W10](../../plan/withdrawn.md#w10)).
- A resend of the same attempt carries the same token, even when the first send never reached the Driver. So where a send can get lost, such as between two processes, the Kernel must be able to produce the token again while its database holds only the hash. One way: derive the token from the attempt's identity with a key the Kernel keeps outside its database, in the deployment's secret store. A restart reads the same key back. Replacing the key while attempts are open requires keeping the old one until they end. A copy of the database alone must never reproduce a token.
- Where the Driver runs inside the Kernel Worker's own process, no send can get lost, and nothing is resent. A restart ends the Runtime attempt with the process, so the work can only go on as a new attempt with a new token. There the token can simply be random, and the Kernel needs no such key.
- How the token is generated, encoded, carried and hashed is an implementation choice. These rules fix no wire format, remote credential or policy language.

A Runtime attempt is not a model call, a conversation turn or a native run; the Driver declares how they line up. It is not an *action attempt* either, which is one call of a trusted adapter to an outside service ([admitting an action attempt](effects.md#admitting-an-action-attempt)). Each kind is guarded against stale efforts separately, and they fail for unrelated reasons.

## Rules for a retry, a takeover and a new exchange

A Runtime can be asked to work on the same thing again in three ways:

| Operation | Activation ID | Attempt token | Pinned input |
|---|---|---|---|
| Delivery retry | Same | Same | Same |
| Authorized takeover | Same | Replaced | Same |
| New exchange, after the previous one is resolved | New | New | Newly selected |

- **A delivery retry** continues the same attempt. Nothing about who is working was decided again, so an answer produced by the first send is still valid. The ID and the token together show the Driver that a delivery is a repeat. The ID alone does not, because a takeover keeps it.
- **A takeover** happens when [recovery](recovery.md#deciding-permission-before-replacing-work) decided that the original attempt may no longer commit. The question stays live, and only the right to answer it moves. A replaced attempt may still hold live native work. So a takeover needs a guarantee from the Driver that native continuation is exclusive, or otherwise safe to replace. Where that cannot be established, the takeover is refused or held.
- **A new exchange** replaces the question. Nothing computed against the old question applies.

An implementation that merges any two of the three cannot say what a reconnecting host's Outcome means. Merging the first two removes the fence that stops a disconnected attempt from overwriting its replacement's work. Merging either with the third lets new input slip into an exchange whose answer was computed from other input.

Permission to send again is not permission to repeat native work. [Recovery](recovery.md#deciding-permission-before-replacing-work) establishes that for the exact phase, before a takeover or a re-execution.

## Rules for decisions the Kernel commits atomically

An Outcome is one of several decisions in which the Kernel commits a group of facts together.

| Decision | Facts committed together | Detailed owner |
|---|---|---|
| Create, or accept input | Request identity, fingerprint and stored answer; content and input; applicable readiness | [Creating an Execution](requests.md#creating-an-execution) and [sending input](requests.md#sending-input-to-an-execution) |
| Dispatch intent | Pinned exchange, batch reservation, current attempt and the hash of its token | [Sending an Activation](#sending-an-activation) |
| Outcome | Acknowledgment, progress, output, intents, withdrawals and next state | [Accepting an Outcome](#accepting-an-outcome) and [registering a wait](waits.md#registering-a-wait) |
| Action admission | Current policy and consent decision, and attempt intent | [Authority](authority.md) |
| Action settlement | Evidence, action observation, Event and applicable readiness | [Settling an action attempt](effects.md#settling-an-action-attempt) |
| Child or message operation | Creation or routing responsibility, correlation, applicable budget | [Children and messages](children.md) |

- A transaction, a journal or a mature durable store may implement these decisions. Check first [what that store re-runs on its own](hosts.md#rules-for-an-engine-that-repeats-steps).
- Derived queues are allowed. No second source of accepted truth is required.
- Atomicity across shards is not implied. Neither are exactly-once external effects.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| Before anything is sent | The whole question is recorded: progress, batch, versions, attempt |
| New input during an Activation | Waits for the next one |
| A send that may not have arrived | The same Activation and the same token may be sent again. Whether that is safe is the Driver's contract to say |
| An exact repeat of an accepted Outcome | The stored answer. No token needed |
| Other content for an Activation already answered | A conflict |
| An Outcome for an exchange that is over | Refused as stale, whatever its token |
| An Outcome after an accepted cancellation | Refused in full. An exact retry gets the same recorded refusal |
| An Outcome with a replaced token | Refused as stale, every part of it |
| An Outcome with no valid token | Refused for its token. Its content is not discussed |
| A malformed wait, key, value or reference | The whole Outcome is refused, and nothing changes |
| An accepted Outcome | Everything in it commits together |
| An Outcome that withdraws an action already admitted | Accepted. The withdrawal changes nothing, and the action's result still comes |
| The Kernel does not answer the Driver | The Driver submits the same Outcome again until it does |
| A lapsed lease without a takeover | The original attempt's Outcome can still be accepted |
| A copied Activation ID without the token | No right to answer |
| A new Runtime contract version | The same program, translated differently. Old progress is not assumed to fit |
