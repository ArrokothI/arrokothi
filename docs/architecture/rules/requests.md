# Rules: requests, receipts and identity

This page serves [chapter 1, Starting a report](../01-starting-a-report.md), and [chapter 9, The reply is lost](../09-the-reply-is-lost.md). The chapters explain the ideas; this page states each decision exactly.

## How identities are named

- The names on this page are conceptual. They fix what must be told apart, and on what basis.
- They never fix how an API spells a field, how a wire format encodes it, or how storage lays it out.
- A *key* is the submitter's own text, such as a [request key](../09-the-reply-is-lost.md).
- A Runtime's *proposal key* is also a key: its stable local name for an [Effect](../04-publishing-the-report.md) it proposes.
- An *ID* names a complete identity, built so that two different things cannot collide under it.
- A key is usually one ingredient of an ID. A key is never an ID by itself.
- Shape does not decide which is which. An Input ID has three components, and an Execution ID may be one opaque string.
- A storage index may pack a composite ID into one string. That string is still an ID, and is called a **lookup key**.
- Every other use of *key* is qualified, the way *proposal key* is.
- Holding an identity grants no access to what it names.

### Three different uses of *scope*

The word *scope* appears in three unrelated rules. Each use is given with what it decides:

| Use | What it decides | Week 37 example |
| --- | --- | --- |
| Request identity | Which parts of two requests are compared to decide whether they are the same request: the caller's authenticated identity and the key it chose | `week-37` from the report application |
| [Authority](../01-starting-a-report.md) | Which authority the caller asks the new work to hold, among those it may give | `weekly-reports` |
| A [receipt](../09-the-reply-is-lost.md) | Which one kind of accepted decision the receipt proves | The creation of week 37 |

They are not three views of one "scope" object. No such object exists.

### The Execution ID

- An [Execution](../01-starting-a-report.md)'s ID names one logical lifetime.
- The [Kernel](../01-starting-a-report.md) never reissues an Execution ID, even after the Execution is deleted.
- Some stores reuse row keys after a row is deleted. Such a store must not use its row keys as Execution IDs. It needs a separate ID that is never reused.
- So every identifier on this page can assume that a destination names at most one piece of work, ever.

### What one Execution covers

- The application can do four things to an Execution: create it, send it input, inspect it, and cancel it.
- The application chooses how big an Execution is. No rule here chooses for it.
- Some things look like Executions and are not:

| Not an Execution | Why not |
| --- | --- |
| A native session | It belongs to the Runtime, and it can start before the work or outlive it. |
| A process | Processes die and are replaced while the Execution continues. |
| A user or a tenant | These are [principals](../05-the-editor-approves.md): the identities work is done *on behalf of*. |

## Authority at creation

Two related authority words are not interchangeable.

- The **authority scope** is the authority a create request selects, such as `weekly-reports`.
  - The caller must be entitled to use it. The Kernel checks that before creating anything.
  - It is never the caller's whole list of permissions.
- The **authority binding** is what the Execution holds from creation on.
  - Creation records it as one of the facts it accepts, under the authority scope the caller selected.
  - It links the Execution to the principals it acts for, and bounds what may be done on their behalf.
  - [Principal and authority](../core/authority.md#principal-and-authority) owns its rules.
- The authority scope is checked against the caller. The authority binding is recorded for the Execution.
- An Execution is not a principal. What it holds is an authority binding.

## Request keys

- A request key is text the caller chooses for one intended request. The caller reuses it when it retries that request.
- A caller that wants a second request says so by choosing a different key.
- A request key is never derived from content, such as a hash of the payload. Two intentional requests may carry byte-identical content, and only the caller can say which one it means.
- The key selects which recorded request to compare against. The Kernel then compares the recorded content with the new arrival's:

| Same request key, and the content is | The Kernel |
| --- | --- |
| The same | Answers from the decision already recorded |
| Different | Refuses as a conflict, and creates nothing |

- "The same content" means equal [canonical form](../core/values.md#canonical-form): one fixed byte sequence per value, independent of how any transport spelled it.
- A gateway that reformats the JSON, reorders its keys or writes the number `37` as `37.0` has not changed the request.
- The transport's adapter produces canonical bytes. The Kernel's [canonical-bytes core](../core/values.md#canonical-bytes-core), which accepts only exact canonical bytes, then validates them.

## Input IDs

An input to an existing Execution is identified by its **Input ID**, never by its request key alone. An Input ID has three components. Each rules out a collision the other two cannot:

| Component | What it distinguishes |
|---|---|
| Authenticated producer namespace | Which producer's request keys these are |
| Destination Execution ID | Which logical lifetime receives the input |
| Producer request key | Which intended input that producer is submitting |

A *producer* is a caller that submits input.

- `(editor-A, report-E, correction-1)` and `(editor-B, report-E, correction-1)` are different inputs. Neither shadows the other.
- `(editor-A, report-F, correction-1)` is a third input. One producer addressing two Executions means two different things by one request key.
- Only a repeat of all three components asks about the same input again. Only then does content decide whether the repeat is a faithful retry or a conflict.
- The caller chooses the destination and the key text. The caller does not choose the namespace.

### Where the namespace comes from

- *Trusted ingress* is the authenticated entry path where the Kernel establishes who is calling.
- The namespace comes from trusted principal context established at trusted ingress. It never comes from a field inside the payload.
- A `user_id` written into a message body is content, and [content is not authority](../core/authority.md#content-is-not-authority).
- The namespace separates producers globally. The destination and the request key decide sameness within one producer's traffic.
- So an Input ID never deduplicates across producers.
- [Effect acceptance](../core/actions.md#effect) makes the same move: it binds a Runtime's proposal key to an Effect ID, the immutable logical identity of that request within the Execution.

## Creation request IDs

Creation has no destination Execution to lean on. The caller supplies a **creation key**, which is request-key text. The create request is identified by a **Creation request ID** built around that key.

The architecture fixes only this:

- A Creation request ID combines the caller's context with the creation key. So two callers using the same key never collide.
- It covers the complete creation content.
- A retry that repeats the identity with equal content is answered from the decision already recorded.
- A retry that repeats the identity with changed content is a conflict, not a quiet update.
- That includes different Definition content. It creates nothing, and it does not update the program.

How the caller's context is carried, as one component or two and under what names, is for each implementation to settle. None of this introduces a new durable object, such as a stored "creation request scope". None of it fixes a wire format.

This page's examples fill the caller's context with the producer's authenticated namespace plus the selected authority scope. So the create request for week 37 is roughly (report application, `weekly-reports`, `report-17`). One creation key used under two authority scopes then names two different create requests. That is one possible answer, not the rule. <!-- OPEN(implementation): how a Creation request ID carries the caller's context — as one component or two, and under what names. The architecture fixes only that the ID combines caller context with the creation key and covers the complete creation content; the spelling is settled by each implementation for itself. The in-process binding uses producer namespace plus the selected creation authority scope, recorded in BASELINE #request-identity-api; that spelling fixes no universal wire representation and introduces no "creation request scope" object. An implementation that settles a spelling: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a spelling architecturally deletes it. open-choices.md §4 -->

Creation and later input are separate identity domains. That holds even though a Creation request ID and an Input ID can be built around the same key text. [When a key is used twice](#when-a-key-is-used-twice) gives the rule.

## Creating an Execution

The Kernel decides a create request in this order.

1. **Settle who is asking.** The Kernel authenticates the caller at trusted ingress. It checks that the caller may create Executions in the authority scope the request names.
   - This check runs on every create request, including a retry.
   - Nothing inside the request stands in for it: not an Execution ID the caller happens to know, not a `user_id` field in the input, and not an identity a model wrote into its output.
   - If the caller is not entitled to that scope, the Kernel refuses the request and creates nothing.
2. **Look up the Creation request ID**, then compare content:

   | The Kernel finds | Content | Answer |
   |---|---|---|
   | No record under this Creation request ID | — | Create now: this is the first time the request is accepted |
   | An accepted creation under it | Equal | Return that Execution and its original creation receipt; create nothing |
   | An accepted creation under it | Different | Refuse as a conflict; create nothing and change nothing already accepted |

3. **Accept the creation** as one decision, as [what one creation accepts](#what-one-creation-accepts) lists.

A caller that saw a timeout cannot tell whether the request never arrived, the reply was lost, or the reply arrived and the caller sent again anyway. The first two rows of the table cover all three cases. The caller has one safe action: repeat the request exactly, under the same key. [How long a receipt answers](#how-long-a-receipt-answers) bounds how long that stays safe.

- A caller that wants a second Execution with identical content sends a new request under a new creation key.
- The same key text from another producer gives a different Creation request ID. Neither request can find, replay or conflict with the other.
- In this page's examples, the same holds for one producer using one key in two authority scopes it is entitled to.

### What one creation accepts

The Kernel accepts these facts as one decision:

- the new Execution's ID;
- the [Definition](../01-starting-a-report.md) revision, which fixes which program runs;
- the [Runtime contract](../02-who-writes-the-report.md) revision, which fixes how the [Driver](../02-who-writes-the-report.md) reads each exchange;
- the progress [codec](../core/values.md#codec) version, which fixes the format the Execution's progress will be stored and read back in;
- the authority binding, which bounds what this Execution may do through [mediated](../04-publishing-the-report.md) actions, the ones that go through the Kernel's admission and settlement;
- the initial input, which becomes the Execution's first [Event](../03-waiting-for-the-editor.md);
- optionally, the [Execution deadline](../08-finishing.md), which bounds how long the logical Execution may live.

The rules that follow from it:

- An Execution never exists without an accepted answer to who may act for it and which code reads its progress. That is why these facts commit together.
- Creation fixes the codec version although no progress exists yet. Every Activation pins the codec its progress is read with, and nothing else accepted before the first dispatch could supply it without guessing.
- The Kernel holds the pinned Definition revision and does not interpret it. The pin names one exact revision, not a name that resolves to whatever it points at later.
- Because creation fixes the Definition revision, a retried create request cannot quietly change it.
- The Execution deadline, when the request sets one, is creation content like the others. Nothing accepted later can add, remove or change it.
- A retry that adds, removes or changes the Execution deadline is a different request. Under the same Creation request ID it is refused as a conflict.
- The initial input is accepted inside the creation decision, not sent separately afterward. Its Event's provenance, the path it arrived through, is creation. The creation receipt covers it.
- So an Execution never exists, even briefly, with an empty [mailbox](../03-waiting-for-the-editor.md) and nothing to do.
- The accepted Execution is [`READY`](../03-waiting-for-the-editor.md). There is no `CREATED` state, because nothing between "no Execution" and "complete Execution" is ever committed.
- `READY` means eligible for the first [Activation](../02-who-writes-the-report.md). It does not mean an Activation has been sent. Scheduling capacity may delay one.
- Creation guarantees one logical creation: one Execution, one creation decision. It guarantees nothing about native work.
- Whether a native job is ever submitted twice is decided later, by [dispatch](exchange.md#sending-an-activation) and by the Driver.

### Where each created fact is read later

| Accepted at creation | Read later by |
|---|---|
| Execution ID | Every later request that names this Execution: input, inspection, cancellation |
| Definition and Runtime contract revisions, progress codec version | [Dispatch](exchange.md#before-sending), which pins them into every Activation, and [recovery](../core/state-and-recovery.md#compatibility-and-migration), which checks them before restored progress runs |
| Authority binding | [Authority](../core/authority.md), whenever this Execution asks for a mediated action |
| Initial input | [Batch selection](waits.md#selecting-the-batch), because it sits in the mailbox as the first candidate for the first Activation |
| Execution deadline, when set | The Execution's deadline timer, whose accepted expiry runs the same [cancellation](../core/lifecycle.md#cancellation-order) as an explicit request |

## Sending input to an Execution

Input sent to an existing Execution is identified by its Input ID. The Kernel decides it in this order.

1. **Check that the caller may reach the destination.** The namespace is established at trusted ingress. Sending input is a [separate power](../core/authority.md#establish-identity-at-trusted-ingress) from creating or inspecting, and the caller needs it for this Execution.
   - A caller without it learns nothing from the refusal. The refusal is the same as for an Execution that does not exist, in wording and in shape.
   - This holds on a retry too.
   - This check comes before the input's record is consulted, because the record is part of what that caller may not see.
2. **Answer an exact duplicate from its record.** The same Input ID with equal content gets the same Event, the same ingress receipt, and the Event's current [disposition](waits.md#the-mailbox), its record of what has happened to it so far.
   - A retry of input already accepted is not new input. The checks in step 3 do not apply to it.
   - It is answered from its record even after the Execution has ended or its mailbox has filled, for as long as the record is retained.
3. **Refuse new input that has nowhere to go.** The Kernel refuses it at the door rather than accepting it and letting it disappear later.
   - *The Execution has ended.* A terminal Execution accepts no new ordinary input. The input is refused, and it is not queued.
   - *The mailbox is full.* A mailbox has a declared capacity. Input beyond it is refused at ingress, before anything about it is accepted.
4. **Accept the input.** These facts commit together, as one decision:
   - its immutable content;
   - its trusted provenance, the ingress path it arrived through, which later decides its [source category](waits.md#which-arrivals-become-events);
   - its mailbox entry, as a new Event in the Execution's accepted order;
   - any *readiness* the arrival creates: the Kernel's record that the Execution is due for another Activation. Readiness arises when the Event ends a live [wait](../03-waiting-for-the-editor.md), and the same decision retires that wait.

The same Input ID with different content is refused as a conflict. It changes nothing already accepted.

Because the facts in step 4 commit together, a restart finds the Event and its readiness both or neither. Whether the records survive a restart at all depends on the deployment's [operating profile](../17-where-it-runs.md).

### Cases the input refusals do not cover

- Input the Execution accepted before it ended, and never processed, is not refused after the fact. Under [lifecycle](../core/lifecycle.md) it receives a [terminal disposition](waits.md#the-mailbox), which records that nobody will process it.
- Authenticated evidence about an action the Execution started is not ordinary input. It updates the action's record under [actions](../core/actions.md), and the Execution stays ended.

## When a key is used twice

A producer may reuse its creation key text as the request key of ordinary input to the Execution it created.

- That is new input, in a separate identity domain.
- It gets its own Event and its own ingress receipt, even if its content matches the initial input word for word.
- Each domain answers its own retries. Repeating the input returns the ingress receipt. Repeating the create request still returns the creation decision. Neither is mistaken for the other.
- The initial Event does not occupy the Input ID (producer, E, creation key). If it did, the producer's first honest input under that key would get a creation receipt for input it never sent through ingress, or a conflict with the initial input.

## Child creation requests

- An Execution creates a [child](../07-asking-others.md) by proposing an Effect in its [Outcome](../02-who-writes-the-report.md), not through the creation path above.
- One stable request identity names one child, however many times the request is repeated.
- A lost reply on the parent side does not create a second child.
- Two things travel with that identity. One is the parent's correlation to the child, the identifier that links the child's outcome to the parent that owns it. The other is its budget reservation against the finite spawn credits that each accepted child creation consumes.
- [Child creation](../core/children-and-messages.md#children) owns those rules.

## Revisions

- A **revision** identifies one version of a named value or contract.
- Always say which value's revision is meant.
- An Execution has no global "the revision". Nothing counts versions on its behalf.
- No revision needs to be an integer. No two kinds share a counter, and no two advance together.

### Two revisions of progress

- The **accepted progress revision** names the Kernel's current record of [progress](../02-who-writes-the-report.md).
- The Kernel assigns it whenever it accepts replacement progress. The Runtime does not.
- The **base progress revision** is the revision an exchange starts from. Each Activation copies the accepted progress revision as its base.
- A replacement attempt at the same Activation starts from the same base. A [takeover](../10-two-workers-one-question.md) changes who may answer, not the answer already accepted.
- A later accepted Outcome installs replacement progress under a new accepted progress revision.
- The two revisions often carry the same value. Comparing them tells the Kernel whether a proposal was built on what is still current.
- The Kernel never needs to know what the progress means. That meaning stays with the Runtime.

### Seven kinds of revision

An [operation](../04-publishing-the-report.md) is a named, versioned contract for one kind of Kernel-mediated work, such as `publish_report`. A *resource service* is the service that holds a piece of application state, such as a stored document, and owns its revisions. [Reconciliation](../12-the-service-may-have-published.md) finds out, through a trusted path, what existing external work actually did.

| Revision | Who creates or changes it | The question it settles | In the weekly report |
|---|---|---|---|
| Accepted progress revision | The Kernel, whenever it accepts replacement progress | Is this proposal built on the progress currently accepted, or on a superseded one? | The accepted draft is revision 1; some exchanges later, 4 |
| Base progress revision | The Activation, copying the accepted version this exchange starts from | Which starting point was this answer computed against? | The next Activation, and any replacement attempt at it, starts from 4 |
| Definition and Runtime contract revision | The publisher of the code, or of the integration | Which program is this, and how is this exchange read? | The exact report program week 37 was created with, and how its Driver reads each exchange |
| Progress codec version | The Runtime or Driver publisher | Can this stored progress still be decoded by compatible code? | The format week 37's saved draft is stored in, fixed at creation |
| Operation and schema revision | The operation's owner | Which contract were these arguments validated and approved under? | The version of `publish_report` under which the editor approved publishing this draft |
| Resource and state revision | The resource service, when its value changes | Is the value still the one this decision assumed? | The version of the stored draft the approval named; an edit after approval makes it a different value |
| Action evidence revision | The trusted settlement or reconciliation path | What is known now, without rewriting what was known before? | Publication was unknown; reconciliation later finds it happened and adds a new evidence revision, leaving the unknown the Runtime already saw as it was |

- "Progress revision 4, [writer epoch](../10-two-workers-one-question.md) 2" says only that the attempt authorized under epoch 2 works from accepted progress 4.
- It does not say that four attempts came before this one. It does not say that anything else in the Execution sits at version 4.
- Several kinds can survive a restart intact and still no longer fit the code that now uses them. [Compatibility and migration](../core/state-and-recovery.md#compatibility-and-migration) owns the check each needs before reconstructed state may be used.

## Acceptance and receipts

- **Acceptance** is an authoritative decision to record a request or a fact under the relevant contract. From then on, the Kernel answers questions from it.
- Three nearby events are not acceptance, and none of them stands in for the acceptance next to it:

| Looks like acceptance | Why it is not |
| --- | --- |
| A network packet arriving | It describes a transport. It is not a decision, and it records nothing. |
| A payload passing validation | It describes content. It is not a decision, and it records nothing. |
| An external action being [admitted](../04-publishing-the-report.md) | Admission is a decision, and it records one: that this attempt was authorized. But an authorized attempt is not an accepted Outcome. It is no evidence that anything out in the world happened. |

- An **atomic decision** is a set of facts the Kernel commits together or not at all. One process may make many kinds of atomic decision.
- [Atomic decisions](exchange.md#decisions-the-kernel-commits-atomically) lists which facts belong together in each kind.
- A **receipt** is retained evidence that one specific request was accepted in one named kind of decision, at a stated revision or position.
- A receipt can be handed back to a caller. It is not inherently a message from the Kernel to a [Runtime](../02-who-writes-the-report.md).
- A receipt proves its named decision. By construction, it proves nothing next to that decision.

### Six kinds of receipt

The *dispatch intent* is the Kernel's record, made before sending, of exactly which Activation it is about to send.

| Accepted decision | The one question its receipt answers | In the weekly report |
|---|---|---|
| Creation or input ingress | Was this create or input request accepted? | The creation receipt for `week-37`; the ingress receipt for the editor's correction |
| Activation dispatch intent | Was this exact dispatch recorded before sending? | A1, recorded before the Driver receives it |
| Outcome acceptance | Was this Runtime proposal accepted? | The Outcome that installed the draft as progress revision 1 |
| Effect admission | Was this physical attempt authorized and recorded? | The Kernel authorizing one attempt to publish the report |
| Effect settlement | Was this evidence accepted? | The publication service's report of what happened, accepted as evidence |
| Child or message operation | Was this specific child-creation or routing operation accepted? | Week 37 starting its *Sales figures* child Execution |

- A caller asks about each kind of decision without borrowing evidence from another.
- There is no single receipt per Execution.
- An Outcome-acceptance receipt proves that a proposal *containing* a publication request was accepted. It proves nothing about whether anything was published.
- [Admission](../core/actions.md#admission-and-physical-action-attempt) and [settlement](../core/actions.md#settlement-and-reconciliation) issue their own receipts for that question.
- A [timeout Event](../03-waiting-for-the-editor.md), which the Kernel mints itself, is accepted too. That acceptance is bookkeeping inside the Kernel. It is not a seventh kind of receipt for callers.

### Acceptance positions

- An **acceptance position** orders accepted facts within the record that owns them.
- It is enough to resume a read. It is also enough to say which of two decisions from the same authority came first.
- It is not a clock.
- No ordering is promised across two accepting domains, meaning two records that each order their own accepted facts.
- No ordering is promised across two Executions either.

### Looking up a receipt

1. The Kernel authenticates the caller.
2. It bounds what that caller may see, before revealing anything. The bound covers the content, and the very existence of the record too.

A refusal never distinguishes "no such record" from "a record exists and it is not yours". It stays uniform in its message and in its shape. Otherwise anyone holding a guessable identifier could list another principal's work.

### How long a receipt answers

- While the record of an acceptance is retained, an exact duplicate of that request is answered from it. The caller gets the same receipt, not a second decision.
- The same period bounds lookup. A receipt can be returned only while its record is retained.
- Once retention lapses, the guarantee ends.
- Expiry never turns an old request into a new intention. A retry after expiry never silently becomes a new request.
- What happens instead is a published choice: require fresh intentional input, or refuse outright.
- Which of those a deployment does, and after how long, is a published part of its operating profile. So a caller can know how long asking again stays safe.
- [Retention and deletion](../core/observing.md#retention-and-deletion) owns that contract, including what a deployment retains and for how long.
- A [deduplication tombstone](../core/state-and-recovery.md#retention-pin-and-tombstone) is a small record kept after the payload is deleted. It can still recognize a very late exact duplicate.

### What a receipt is made of

What a receipt concretely is stays open. Whether it is an opaque token or a structured tuple is an implementation choice. So is how it is serialized, and how a request key is hashed for lookup. These pages fix only which decision a receipt names, and what it is, and is not, evidence of. <!-- OPEN(implementation): receipt serialization and token representation, and how a request key is hashed for lookup. The architecture fixes only which decision a receipt names and what it is evidence of; the representations are settled by each implementation for itself. The in-process binding's choice, recorded in BASELINE #request-identity-api: a receipt is a structured record of its boundary, an opaque token and the owning Execution's acceptance position, and lookup keys length-prefix each identity part rather than hashing it; that binding has no receipt serialization yet, and its choice fixes no universal representation. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS §2 -->

## The contract at a glance

This table summarizes the sections above for lookup.

| Situation | The Kernel's answer |
|---|---|
| Caller not authenticated, or not entitled to the selected authority scope, even on a retry | Refuse; create nothing |
| New Creation request ID, valid content | Accept one decision binding the Execution ID, the Definition and Runtime contract revisions, the progress codec version, the authority binding, the initial input and any Execution deadline; the Execution is `READY` |
| Same Creation request ID, equal content | Return the same Execution and the original creation receipt |
| Same Creation request ID, different content (including an Execution deadline added, removed or changed) | Refuse as a conflict; change nothing already accepted |
| Same content, fresh creation key | A second, independent Execution |
| Same key text from another producer | A different Creation request ID; no interaction |
| New Input ID to a reachable, live Execution with room | Accept content, provenance, mailbox entry and any readiness together |
| Same Input ID, equal content | Return the recorded Event, ingress receipt and disposition, even if the Execution has since ended or filled its mailbox |
| Same Input ID, different content | Refuse as a conflict; change nothing already accepted |
| Creation key text reused as an input request key | New input, in a separate identity domain |
| Destination not visible to the caller, even on a retry | Refuse exactly as for a nonexistent Execution |
| New ordinary input to a terminal Execution | Refuse; it is not queued |
| Mailbox at declared capacity | Refuse at ingress |
| Retry after the retained record expired | The operating profile's published behavior; never a silent new request |
