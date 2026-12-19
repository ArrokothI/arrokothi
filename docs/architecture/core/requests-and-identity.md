# Requests, identity and receipts

> **Replaced.** Chapters [1](../01-starting-a-report.md), [2](../02-who-writes-the-report.md) and [3](../03-waiting-for-the-editor.md) and the rules pages for [requests](../rules/requests.md), [the exchange](../rules/exchange.md) and [waits](../rules/waits.md) now hold this material. This page stays only until the pages that link to it are rewritten. Where the two disagree, the new pages win.

*Read first:* the [overview article](../../articles/overview.md), then [Executions and who does the work](execution.md).

Every question on this page has the same shape: *is this one the same as that one?* This page defines the identities that answer that question, the revisions that name versions of a value, and the receipts that prove a decision was made. It also states how an Execution is created and how later input reaches it, because those are the first places where a repeated request must be recognized. An identity used for the wrong question duplicates work or loses it.

The names on this page are conceptual. They fix what must be told apart, and on what basis. They never fix how an API spells a field, how a wire format encodes it, or how storage lays it out.

## A first example

The report application is the service that produces the weekly report. On Monday morning it asks the Kernel to create an Execution for this week's report. The request names the authority scope `weekly-reports`. That is the authority the new Execution will be created under: the bound on what it may do through the Kernel. The application's authenticated identity is allowed to use that scope. The request's initial input is "report for week 37". It also carries a key the application chose itself: `report-17`.

1. The Kernel accepts the request. Execution E now exists and is `READY`: it may be sent its first Activation. Its mailbox, where accepted inputs wait, holds one Event, the initial input. The Kernel sends back a creation receipt, the record that proves the creation was accepted. The connection drops before that reply arrives.
2. The application sees a timeout. It cannot tell whether anything happened. So it sends the identical request again, under the same key.
3. The Kernel recognizes the request. It creates nothing. It answers with E and the original creation receipt, as if the first reply had never been lost.
4. That afternoon the editor sends a correction to E under the request key `correction-1`. The Kernel accepts it as a second Event in E's mailbox. It returns an ingress receipt: the receipt for input accepted through ingress, the Kernel's authenticated entry path.

At the end there is one Execution holding two Events, however many times either request was sent. The key is what makes "again" mean *the same request*. The caller chooses the key rather than deriving it from the content. The same content could equally have been a second report somebody genuinely wanted.

Then the report's work begins. The [Kernel](execution.md#kernel) sends the Runtime its first question, an [Activation](exchange.md#activation). The Runtime's proposed answer is an [Outcome](exchange.md#outcome). Suppose the host working on it goes quiet, and recovery authorizes a replacement attempt. When the original host comes back with an answer, the Kernel rejects it, because the right to commit has moved to a new [writer epoch](exchange.md#writer-epoch); [Retry versus takeover](exchange.md#retry-versus-takeover) tells that story.

When the Kernel accepts the replacement attempt's Outcome, it installs the draft as the report's first accepted [progress](state-and-recovery.md#progress), the Runtime's saved state, which the Kernel stores without reading. That is progress revision 1. The Kernel also returns a receipt: evidence that this one proposal was accepted, at this boundary.

### Content cannot answer these questions

The example asked questions of one shape. Was the second create request a retry of the first, or a second intention with identical content? Was the returning host's answer a valid reply to the open question, or a leftover from an effort that may no longer commit? A later section asks a third: if two producers each send input keyed `correction-1`, is that the same input twice, or two inputs that share a label?

None of these can be settled by comparing content, because content is the one thing all the confused cases share. Each question needs two things first. One is a scope: the range the comparison runs over. The other is an equality rule: what counts as the same inside that range. The identities on this page supply both, one question at a time. Reusing one of them to answer another's question is how work gets duplicated, or lost.

Five kinds of identity appeared in the example:

- **Requests from a caller**: the [request key and the Input ID](#request-key-and-input-id) built from it, and the creation key that works before an Execution exists.
- **Efforts at one exchange**: the [Runtime attempt](exchange.md#runtime-attempt) that performs an Activation, and the [writer epoch](exchange.md#writer-epoch) that decides which attempt may commit.
- **Sends**: [dispatch and delivery](exchange.md#dispatch-and-delivery), the Kernel's sending of an Activation, and why "delivery" must always name what travelled and to whom.
- **Accepted states**: the several kinds of [revision](#revision), which share no counter.
- **What an accepted answer covers**: [acceptance, boundary and receipt](#acceptance-boundary-and-receipt).

This page defines the first, fourth and fifth. [One exchange](exchange.md) defines the second and third. First comes a short note on three words all five are built from.

## Keys, IDs and scope

Three words here are easy to use loosely, and none of them tolerates it.

A **key** is the submitter's own text. `report-17` is one. A Runtime's proposal key is another: its stable local name for an [Effect](actions.md#effect), a requested action, that it proposes.

An **ID** names a complete identity, built so that two different things cannot collide under it. A key is usually one ingredient of an ID. It is never an ID by itself.

The difference between them is meaning, not shape. An Input ID has three components, and an Execution ID may be one opaque string. Neither fact changes what it identifies. A storage index may pack a composite ID into a single string. That string is still an ID: it names the complete identity, not the caller's text. Call that packed string a **lookup key**. Qualify every other use of *key* the way "proposal key" does.

### Scope needs a rule and a context

*Scope* means nothing until a rule and a context are named with it. These pages use it three ways:

| Use | What is scoped |
| --- | --- |
| Request identity | An equality rule, scoped to the components that tell one request from another |
| [Authority](authority.md#principal-and-authority) | Permission, scoped to a domain the caller may reach |
| A receipt | Evidence, scoped to one acceptance boundary |

These are three unrelated uses of one English word. They are not three views of a shared "scope" object; no such object exists. Across all three, holding an identity grants no access to what it names.

### Two authority words

Two similar names for authority appear on these pages. They are related, and they are not interchangeable.

- The **authority scope** is the authority a create request selects, such as `weekly-reports`. The caller must be entitled to use it, and the Kernel checks that before creating anything. It is never the caller's whole list of permissions.
- The **authority binding** is what the Execution holds from then on. [Creation](#one-atomic-creation) records it as one of the facts it accepts, under the scope the caller selected. It links the Execution to the principals it acts for, and bounds what may be done on their behalf. [Authority and consent](authority.md#principal-and-authority) owns it.

So the authority scope is checked against the caller, and the authority binding is recorded for the Execution.

## Request key and Input ID

A **request key** is text the caller chooses, and reuses when it retries one intended request. `report-17` is one. It exists for two reasons. A caller who never heard an answer can ask again without risking a second report. A caller who genuinely wants a second report can say so, by choosing a different key.

A request key is deliberately **not** a content hash. Someone may notice that hashing the payload would need no cooperation from the caller, so this is the property most likely to be optimized away. But two intentional requests may carry byte-identical content: the same report ordered twice, or the same payment made twice on purpose. Content equality cannot tell those apart from a retry. The difference lives in the caller's intent, and only the caller can express it. Deriving identity from content would erase exactly the intention the system most needs to keep.

Content equality is still used, but for the opposite job. Once a request key names *which* request to compare against, the Kernel compares the recorded content with the new arrival's:

| Same request key, and the content is | The Kernel |
| --- | --- |
| The same | Answers from the decision already recorded |
| Different | Refuses as a conflict, and creates nothing |

The two checks have separate work. The key selects the request. The content comparison verifies that the caller repeated it faithfully. [Canonical form](values.md#canonical-form) owns what "the same content" means: equal canonical form, one fixed byte sequence per value, independent of how any transport happened to spell it.

### A key needs a scope

A request key alone cannot identify an input, because text means nothing without a scope. Two unrelated producers, the callers that submit input, may both send input keyed `correction-1`. One producer may send that key to two different Executions. So an input is identified not by its key but by an **Input ID** built around it. [Actions](actions.md#effect) make the same move: acceptance binds a Runtime's proposal key to an Effect ID, the immutable logical identity of that request within the Execution.

An Input ID has three components. Each one rules out a collision the other two cannot:

| Component | What it distinguishes |
|---|---|
| Authenticated producer namespace | Which producer's request keys these are |
| Destination [Execution](execution.md#execution) ID | Which logical lifetime receives the input |
| Producer request key | Which intended input that producer is submitting |

Spelled out:

- `(editor-A, report-E, correction-1)` and `(editor-B, report-E, correction-1)` are different inputs. Two producers may each key something `correction-1`, and neither shadows the other.
- `(editor-A, report-F, correction-1)` is a third input. One producer addressing two Executions means two different things by one request key.

Only repeating all three components asks about the same input again. Only then does content decide whether the repetition is a faithful retry or a conflict. Two of the three components are the caller's to choose: the destination it addresses and the text it picks. The namespace is not.

### The namespace comes from trusted ingress

The namespace comes from trusted principal context established at ingress, never from a field inside the payload. Trusted ingress is the authenticated entry path where the Kernel establishes who is calling. A [principal](authority.md#principal-and-authority) is the authenticated application identity behind the call, such as a user or a service.

A `user_id` written into a message body is content, and [content is not authority](authority.md#content-is-not-authority). Suppose a producer could name its own namespace. It could then address, replay, or deliberately conflict with another producer's inputs, simply by writing that producer's name into a message.

The namespace separates producers globally. The destination and the request key then decide sameness within one producer's traffic. So an Input ID never deduplicates across producers.

### Creation has no destination yet

Creation needs the same idea one step earlier, before any Execution exists to be addressed. The caller supplies a **creation key**, which is request-key text again. The request is identified by a **Creation request ID** built around that key.

The awkward part is the middle component. An Input ID leans on the destination Execution to tell two uses of one key apart, and creation has no destination to lean on. One way to fill that place, and the one this page's examples use, is the [authority scope](#two-authority-words) the caller selected for the new Execution. One creation key used under two authorities then names two different create requests. In the same way, one producer's `correction-1` sent to two Executions named two different inputs.

That is one possible answer, used in this page's examples, not the rule. The architecture fixes only this much:

- A Creation request ID combines the caller's context with the creation key.
- It covers the complete creation content.
- So a retry that repeats the identity with equal content is answered from the decision already recorded.
- A retry that repeats the identity with changed content is a conflict, not a quiet update.

Whether the caller's context arrives as one component or two, and what those parts are called, is for an implementation to settle. None of this introduces a new durable object, such as a stored "creation request scope", and none of it fixes a wire format. <!-- OPEN(implementation): how a Creation request ID carries the caller's context — as one component or two, and under what names. The architecture fixes only that the ID combines caller context with the creation key and covers the complete creation content; the spelling is settled by each implementation for itself. The in-process binding uses producer namespace plus the selected creation authority scope, recorded in BASELINE #request-identity-api; that spelling fixes no universal wire representation and introduces no "creation request scope" object. An implementation that settles a spelling: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a spelling architecturally deletes it. open-choices.md §4 -->

Creation and later input are separate identity domains. That holds even though a Creation request ID and an Input ID can be built around the same request-key text. A producer may later use its creation key again as the request key on ordinary input. [When a key is used twice](#when-a-key-is-used-twice), in the exact rules, explains how.

### The Execution ID is defined elsewhere

One identity used throughout this page is defined on another page. The Execution ID names one logical lifetime and is never reissued, even after deletion; [Execution](execution.md#execution) defines it. Because it is never reused, every identifier on this page can assume that a destination names at most one piece of work, ever.

In short: the caller's key says which request it means, a namespace the caller cannot forge keeps two callers' keys apart, and content decides only whether a repetition is faithful.

## Revision

A **revision** identifies one version of a named value or contract. Revisions are usable only under one naming rule: always say *which value's* revision is meant. There is no global "the revision" of an Execution, and nothing anywhere counts versions on its behalf.

### Two revisions of progress

Two revisions concern progress alone. Keeping them apart is what lets the Kernel check an answer it cannot read.

The **accepted progress revision** names the Kernel's current record of progress. Some exchanges after the example, the report's accepted progress revision stands at 4.

The **base progress revision** is the version an exchange starts from. The next Activation copies 4 as its base progress revision. If the attempt is replaced, the replacement still starts from 4. A takeover changes who may answer, not the answer already accepted. A later accepted Outcome installs replacement progress under a new accepted progress revision.

The two often carry the same value, and still do different jobs. The accepted revision names the Kernel's current record. The base revision ties one exchange, and the answer proposed for it, to the state that exchange began from. Comparing the two tells the Kernel whether a proposal was built on what is still current. The Kernel never needs to know whether the progress means "draft complete" or "waiting for the editor". That meaning stays with the Runtime.

### Seven kinds, no shared counter

Seven kinds of revision appear across these pages. They stay separate because their creators, the moments they change, and the questions they settle all differ.

Three of them rest on ideas from later pages. An [operation](actions.md#operation) is a named, versioned, pre-declared contract for one kind of Kernel-mediated work, such as `publish_report`. A resource service is the service that holds a piece of application state, such as a stored document, and owns its revisions. [Reconciliation](actions.md#settlement-and-reconciliation) queries or inspects existing external work, through a trusted path, to find out what actually happened.

| Revision | Who creates or changes it | The question it settles | In the weekly report |
|---|---|---|---|
| Accepted progress revision | The Kernel, whenever it accepts replacement progress | Is this proposal built on the progress currently accepted, or on a superseded one? | The accepted draft is revision 1; some exchanges later, 4 |
| Base progress revision | The Activation, copying the accepted version this exchange starts from | Which starting point was this answer computed against? | The next Activation, and any replacement attempt at it, starts from 4 |
| Definition and Runtime contract revision | The publisher of the code, or of the integration | Which program is this, and how is this exchange read? | The exact report program E was created with, and how its Driver reads each exchange |
| Progress codec version | The Runtime or Driver publisher | Can this stored progress still be decoded by compatible code? | The format E's saved draft is stored in, fixed at creation |
| Operation and schema revision | The operation's owner | Which contract were these arguments validated and approved under? | The version of `publish_report` under which the editor approved publishing this draft |
| Resource and state revision | The resource service, when its value changes | Is the value still the one this decision assumed? | The version of the stored draft the approval named; an edit after approval makes it a different value |
| Action evidence revision | The trusted settlement or reconciliation path | What is known now, without rewriting what was known before? | Publication was unknown; reconciliation later finds it happened and adds a new evidence revision, leaving the unknown the Runtime already saw as it was |

The naming rule pays off when two kinds are read together. "Progress revision 4, writer epoch 2" says that the attempt authorized under epoch 2 is working from accepted progress 4. It does not say that four attempts came before this one. It does not say that anything else in the Execution sits at version 4. The two labels count different things in different domains. The only relationship between them is that the same exchange pinned both.

None of these needs to be an integer. No two share a counter, and no two advance together. Several of them can survive a restart intact and still no longer fit the code that now uses them. [Compatibility and migration](state-and-recovery.md#compatibility-and-migration) owns the check each of those needs before reconstructed state may be used.

## Acceptance, boundary and receipt

**Acceptance** is an authoritative decision to record a request or a fact under the relevant contract. It is the moment something stops being a claim and becomes part of what the Kernel will answer questions from.

Several nearby events look like acceptance and are not:

| Looks like acceptance | Why it is not |
| --- | --- |
| A network packet arriving | It describes a transport. It is not a decision, and it records nothing. |
| A payload passing validation | It describes content. It is not a decision, and it records nothing. |
| An external action being [admitted](actions.md#admission-and-physical-action-attempt) | Admission is a decision, and it records one: that this attempt was authorized. But an authorized attempt is not an accepted Outcome. It is no evidence that anything out in the world happened. |

None of the three can stand in for the acceptance it sits next to. Treating one as the other is how a system comes to report work that nothing ever recorded.

An **atomic acceptance boundary** names a set of facts that must commit together or not at all. *Boundary* here means a consistency requirement, not machinery and not a wall between components. It is the all-or-nothing rule itself, and one process may hold several of them. Where a machine, a transport, an API, a process, an owner or an interface is meant, these pages use that word instead of *boundary*. [The atomic decisions table](exchange.md#atomic-decisions-across-the-system) lists which facts belong together at each boundary.

A **receipt** is retained evidence that one specific request was accepted at one named boundary, at a stated revision or position. It can be handed back to a caller. It is not inherently a message from the Kernel to a Runtime. What it proves is its named decision, and by construction nothing next to that decision.

### Six boundaries, six receipts

Six boundaries issue receipts. Each decision is made at a different moment and under a different contract. A caller needs to ask about each one without borrowing evidence from another. The second row is the *dispatch intent*: the Kernel's record, made before sending, of exactly which Activation it is about to send.

| Boundary | The one question its receipt answers | In the weekly report |
|---|---|---|
| Creation or input ingress | Was this create or input request accepted? | The creation receipt for `report-17`; the ingress receipt for `correction-1` |
| Activation dispatch intent | Was this exact dispatch recorded before sending? | E's first Activation, recorded before the Driver receives it |
| Outcome acceptance | Was this Runtime proposal accepted? | The Outcome that installed the draft as progress revision 1 |
| Effect admission | Was this physical attempt authorized and recorded? | The Kernel authorizing one attempt to publish the report |
| Effect settlement | Was this evidence accepted? | The publication service's report of what happened, accepted as evidence |
| Child or message operation | Was this specific child-creation or routing operation accepted? | The report creating a child Execution to gather last quarter's figures |

So there is no single receipt per Execution, and inventing one is not a harmless shortcut. The mistake it invites is everyday. An Outcome-acceptance receipt proves that a proposal *containing* a publication request was accepted. It proves nothing at all about whether anything was published. That question belongs to [admission](actions.md#admission-and-physical-action-attempt) and [settlement](actions.md#settlement-and-reconciliation), which issue their own receipts for it.

A [timeout Event](input-and-waits.md#timeout-event), which the Kernel mints itself when a wait runs out of time, is accepted too. That acceptance is bookkeeping inside the Kernel's own machinery. It introduces no seventh receipt for callers to ask about.

### A position is not a clock

A receipt also names a position, and that word claims less than it seems to. An **acceptance position** orders accepted facts within the record that owns them. That is enough to resume a read. It is also enough to say which of two decisions from the same authority came first. It is not a clock. No ordering is promised across two accepting domains, meaning two records that each order their own accepted facts. None is promised across two Executions either.

### Who may look up a receipt

Knowing which receipt to ask for is not the same as being allowed to see it. Lookup authenticates the caller first. It then bounds what that caller may see, before revealing anything. That bound covers the content first of all, and the very existence of the record too.

A refusal must not distinguish "no such record" from "a record exists and it is not yours". It stays uniform in its message and in its shape. A lookup that betrays the difference is an oracle. Anyone holding a guessable identifier could use it to list another principal's work, without ever being authorized to read any of it.

### How long a receipt answers retries

Permission is not the only limit; time is the other. While the record of an acceptance is retained, an exact duplicate of that request is answered from it. The caller gets the same receipt, not a second decision. The same period bounds receipt lookup: a receipt can be returned only while its record is retained.

Records cost storage, and a deployment need not keep them forever. Once retention lapses, the guarantee ends. But expiry does not turn an old request into a new intention. Suppose a retry of `report-17` arrives long after that key's record has lapsed. If the Kernel simply created a fresh Execution, the retry would produce the second weekly report that keys exist to prevent, and nobody would have decided to produce it. What happens instead is a published choice: require fresh intentional input, or refuse outright. [Retention and deletion](observing.md#retention-and-deletion) owns that contract, including what a deployment retains and for how long.

Which of those a deployment does, and after how long, is a published part of its [operating profile](hosts-and-resources.md#operating-profile-and-durability), its published statement of what it promises. A caller can then know how long "ask again" stays safe, rather than discovering it. [Retention, pin and tombstone](state-and-recovery.md#retention-pin-and-tombstone) describes a *deduplication tombstone*: a small record kept after the payload is deleted, which can still recognize a very late exact duplicate.

### What a receipt is made of stays open

What a receipt concretely is stays open. Whether it is an opaque token or a structured tuple is an implementation choice. So is how it is serialized, and how a request key is hashed for lookup. What these pages fix is narrower and longer-lasting: which decision a receipt names, and what it is, and is not, evidence of. <!-- OPEN(implementation): receipt serialization and token representation, and how a request key is hashed for lookup. The architecture fixes only which decision a receipt names and what it is evidence of; the representations are settled by each implementation for itself. The in-process binding's choice, recorded in BASELINE #request-identity-api: a receipt is a structured record of its boundary, an opaque token and the owning Execution's acceptance position, and lookup keys length-prefix each identity part rather than hashing it; that binding has no receipt serialization yet, and its choice fixes no universal representation. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS §2 -->

In short: acceptance is a recorded decision, a receipt proves exactly one such decision, and only a caller allowed to see the record learns that it exists.

## Creating an Execution and retrying the request

Every Execution starts with a request to create it, usually from the application. (A parent Execution can also start a child through an accepted Effect; [children](children-and-messages.md) covers that.) Most trouble starts there too, because the application asks across a connection that can drop the answer. A caller sent a request and heard nothing back. Did it work? Is it safe to ask again? This section states how ArrokothI makes asking again safe. It covers the request that creates an Execution and every later piece of input sent to it. The numbered steps it refers to are the four steps of the [first example](#a-first-example).

### One atomic creation

Creation answers two questions, in a fixed order: who is asking, and what exactly is being created.

**Who is asking** is settled before anything else. The Kernel authenticates the caller at a trusted ingress path. It checks that the caller may create Executions in the authority scope the request names. Nothing inside the request can stand in for that check:

- not an Execution ID the caller happens to know;
- not a `user_id` field in the input;
- not an identity a model wrote into its output.

If the caller is not entitled to that scope, the Kernel refuses the request and creates nothing.

**What is being created** is six facts, and one optional seventh. The Kernel accepts them as one decision:

- the new Execution's ID;
- the [Definition](execution.md#definition) revision, which fixes which program runs;
- the [Runtime contract](execution.md#runtime-contract) revision, which fixes how the Driver reads each exchange;
- the [progress codec](values.md#codec) version, which fixes the format the Execution's progress will be stored and read back in;
- the authority binding, which bounds what this Execution may do through [mediated](authority.md#exposure-and-mediation) actions, the ones that go through the Kernel's admission and settlement;
- the initial input, which becomes the Execution's first Event;
- optionally, the [Execution deadline](input-and-waits.md#three-clocks), which bounds how long the logical Execution may live.

The [Definition entry](execution.md#definition) explains why these belong in one decision rather than several. An Execution must never exist without an accepted answer to who may act for it and which code reads its progress.

The codec is among them although no progress exists yet. Every Activation pins the codec its progress is read with, and the codec is a [separate pin](execution.md#runtime-contract) from the Runtime contract. If creation did not fix it, nothing else accepted before the first dispatch could supply it without guessing.

The Execution deadline, when the request sets one, is creation content like the others. Nothing accepted later can add, remove or change it. A retry that does so is a different request.

Every later step reads from this decision. This table shows where each fact goes next:

| Accepted at creation | Read later by |
|---|---|
| Execution ID | Every later request that names this Execution: input, inspection, cancellation |
| Definition and Runtime contract revisions, progress codec version | [Dispatch](exchange.md#before-sending), which pins them into every Activation, and [recovery](state-and-recovery.md#compatibility-and-migration), which checks them before restored progress runs |
| Authority binding | [Authority](authority.md), whenever this Execution asks for a mediated action |
| Initial input | [Batch selection](input-and-waits.md#selecting-the-batch), because it sits in the mailbox as the first candidate for the first Activation |
| Execution deadline, when set | The Execution's deadline timer, whose accepted expiry runs the same [cancellation](lifecycle.md#cancellation-order) as an explicit request |

The initial input is not sent separately after the Execution exists. It is accepted inside the creation decision itself. The Event it becomes keeps that origin: its provenance, the path it arrived through, is creation, and the receipt that covers it is the creation receipt. So an Execution never exists, even briefly, with an empty mailbox and nothing to do.

The accepted Execution is `READY`. There is no `CREATED` state for anyone to observe, because nothing between "no Execution" and "complete Execution" was ever committed. `READY` means the Execution is eligible for its first Activation. It does not mean an Activation has been sent, and scheduling capacity may delay one. Sending it is the job of [One exchange](exchange.md), the next page.

A retry of the creation request follows the rule in [Request key and Input ID](#request-key-and-input-id): equal content gets the recorded answer, and different content is a conflict. [The lost-response cases](#the-lost-response-cases), in the exact rules, work through each way the first reply can be lost.

One limit is worth fixing firmly in mind. Everything above guarantees one logical creation: one Execution, one creation decision. It guarantees nothing about native work. Whether a native job is ever submitted twice is decided later, by [dispatch](exchange.md) and by the [Driver](execution.md#driver). Creation does not touch it.

### Later input has a destination

Once E exists, the editor's correction has somewhere to go. Input sent to an existing Execution uses the same retry idea as creation, with one change. The identity now names the destination Execution, which creation could not name because nothing existed yet. Input is identified by its [Input ID](#a-key-needs-a-scope). In step 4 that is (editor, E, `correction-1`).

Accepting one input records four things together:

- its immutable content;
- its trusted provenance, meaning the ingress path it arrived through, which later decides its [source category](input-and-waits.md#event), such as application input;
- its mailbox entry, as a new Event in E's accepted order;
- any [readiness](input-and-waits.md#readiness) the arrival creates: the Kernel's record that E is due for another Activation. Readiness arises when the Event ends a live [wait](input-and-waits.md#ending-a-wait), and the same decision retires that wait.

These facts go into one decision for the same reason creation's facts do. Picture them split. The Event would be in the mailbox while the readiness that should follow it was lost. A waiting Execution would sit next to the very input it was waiting for, with nothing left to wake it. Recorded together, a restart finds both or neither. Whether the records survive a restart at all depends on the deployment's [operating profile](hosts-and-resources.md#operating-profile-and-durability).

Retries follow the creation rule:

- The same Input ID with equal content is answered from the record: the same Event, the same ingress receipt, and the Event's current [disposition](input-and-waits.md#mailbox), its record of what has happened to it so far.
- The same Input ID with different content is refused as a conflict, and changes nothing already accepted.

### When the destination cannot take the input

An input can be well formed and still have nowhere to go. In three situations the Kernel refuses it at the door, rather than accepting it and letting it disappear later.

**The caller may not reach the destination.** Sending input is a [separate power](authority.md#establish-identity-at-trusted-ingress) from creating or inspecting, and the caller needs it for this Execution. A caller with no view of E learns nothing from the refusal. The answer is the same as it would be if E did not exist, in wording and in shape. [Receipt lookup](#who-may-look-up-a-receipt) is held to the same standard.

**The Execution has ended.** A terminal Execution accepts no new ordinary input. A correction sent after the report completed is refused. It does not wait in the mailbox for a lifetime that will never read it.

**The mailbox is full.** A mailbox has a declared capacity. Input beyond it is refused at ingress, before anything about it is accepted. So a full mailbox never turns into accepted input that silently goes missing.

[What the input refusals do not cover](#what-the-input-refusals-do-not-cover), in the exact rules, gives the neighboring cases: input accepted before the end, evidence about actions, and retries of input already accepted.

### Children use the same idea

An Execution can create another Execution as its [child](children-and-messages.md#child-and-ownership). It does so by proposing an [Effect](actions.md#effect) in its Outcome, not by calling the creation path described above. The retry principle carries over unchanged: one stable request identity names one child, however many times the request is repeated.

The parent side adds two things that must travel with that identity. One is the parent's [correlation](children-and-messages.md#message-request-and-correlation) to the child: the identifier that links the child's outcome to the parent that owns it. The other is its budget reservation against the finite [spawn credits](children-and-messages.md#finite-expansion-and-supervision) that each accepted child creation consumes. [Child creation](children-and-messages.md#children) owns those rules.

Children are mentioned here to rule out a misreading. A lost reply on the parent side does not create a second child, just as a lost reply to the report application does not create a second report.

## What this page does not cover

- The Activation ID, the Runtime attempt, the writer epoch, and dispatch and delivery: [One exchange](exchange.md).
- Events, the mailbox, batches, readiness and waits: [Input, waits and time](input-and-waits.md).
- What makes two values the same content, exactly: [Values, codecs and canonicalization](values.md).
- Who may create, send, inspect or look up, and why content is not authority: [Authority and consent](authority.md).
- How long records and receipts are kept, and what happens when they are deleted: [retention and deletion](observing.md#retention-and-deletion).
- Child creation, correlation and budget: [Children and messages](children-and-messages.md#children).

## What to remember

- A retry is recognized by a key the caller chooses, never by hashing content. Content then decides only whether the retry is faithful: equal content gets the recorded answer, different content is a conflict.
- An input is identified by producer namespace, destination and request key. The namespace comes from trusted ingress, never from the payload. Creation uses the caller's context in place of the destination.
- Creation accepts the Execution ID, its Definition and Runtime contract revisions, its progress codec version, its authority, its initial input and any deadline in one decision. The new Execution is `READY`.
- Always say which value's revision is meant. Revisions share no counter.
- A receipt proves one decision at one boundary and nothing next to it. A refusal never reveals whether a hidden record exists, and an expired record never turns a retry into a new request.

## Exact rules

This part gives the precise answers behind the ideas above: each way a reply can be lost, a key used in both identity domains, the cases next to the input refusals, and a summary table. A first reader can skip it.

### The lost-response cases

Go back to step 2 of the example. The report application saw a timeout, and a timeout can mean three different things:

- the request never reached the Kernel;
- the Kernel accepted it, and the reply was lost on the way back;
- the reply arrived, and the application sent the request again anyway, perhaps because an application worker restarted before recording it.

From the caller's side the three look the same. Only the Kernel can tell whether the first request was accepted. It can do so only if the second request carries something that says "this is the first request again". That something is the creation key. Reusing `report-17` says "same request as before". A fresh key says "this is new", even when the content is identical, for the reason [Request key and Input ID](#request-key-and-input-id) gives.

The key is also only text. The Kernel compares requests by the complete [Creation request ID](#creation-has-no-destination-yet), which combines the key with the caller's context. In this page's examples, that context is the producer's authenticated namespace plus the selected authority scope. Step 2 is therefore identified as roughly (report application, `weekly-reports`, `report-17`). How another implementation spells the caller's context is its own choice.

With the identity found, the Kernel compares content in [canonical form](values.md#canonical-form). A gateway may reformat the JSON, reorder its keys or write the number `37` as `37.0`. It has not changed the request. The transport's adapter produces canonical bytes before the Kernel's [canonical-bytes core](values.md#canonical-bytes-core), which accepts only exact canonical bytes, validates them.

The possible answers:

| The Kernel finds | Content | Answer |
|---|---|---|
| No record under this Creation request ID | — | Create now: this is the first time the request is accepted |
| An accepted creation under it | Equal | Return that Execution and its original creation receipt; create nothing |
| An accepted creation under it | Different | Refuse as a conflict; create nothing and change nothing already accepted |

The first two rows cover all three timeout cases at once. If the request never arrived, the retry is simply the first acceptance. If the reply was lost, or arrived and was ignored, the retry is answered from the decision already made. The caller does not need to know which case it was in, and that is the point. A caller facing uncertainty has one safe action: repeat itself exactly.

The third row protects that safety. Suppose the retry said "week 38" instead of "week 37". Treating it as an update would be convenient and wrong. The retry path exists to repeat a decision. If it could carry a change, every caller would have a way to alter an existing Execution's input without anyone deciding to do so. So the Kernel refuses the mismatched request, and the original Execution is untouched. A caller that really wants a week 38 report sends a new request under a new key.

The key does not reach beyond its caller's context. Suppose another team runs its own service, authenticated under its own producer namespace, and that service also creates a report with the key `report-17`. The result is a second, unrelated Execution. Neither request can find, replay or conflict with the other. The two Creation request IDs differ in the part the caller does not control. In this page's examples the same holds for one producer using one key in two authority scopes it is entitled to.

### When a key is used twice

One case looks like a collision and is not. The report application created E with the key `report-17`. Later it sends E ordinary input, and happens to reuse the text `report-17` as that input's request key.

Creation and later input are separate [identity domains](#creation-has-no-destination-yet), so this is simply new input. It gets its own Event and its own ingress receipt, even if its content matches the initial input word for word. Each domain answers its own retries. Repeating the input returns the ingress receipt. Repeating the creation request still returns the creation decision. Neither is mistaken for the other.

The alternative would have a strange cost. Suppose the initial Event occupied the Input ID (report application, E, `report-17`). The producer could then never use that text as an ordinary request key. The first time the producer honestly sent input under that key, the Kernel would either answer with a creation receipt for input the producer never sent through ingress, or refuse it as a conflict with the initial input.

### What the input refusals do not cover

Two cases next to the ended-Execution refusal take other paths:

- Input the Execution accepted before it ended, and never processed, is not refused after the fact. Under [lifecycle](lifecycle.md) it receives a [terminal disposition](input-and-waits.md#batch-reservation-and-acknowledgment), which records that nobody will process it.
- Authenticated evidence about an action the Execution started is not ordinary input. An example is the publication service reporting on `publish_report` after the report was cancelled. That evidence updates the action's record under [actions](actions.md), and the Execution stays ended.

A retry of input the Execution already accepted is not new input, so the ended-Execution and full-mailbox checks do not apply to it. It is answered from its record, like every exact duplicate. That holds even after the Execution has ended or its mailbox has filled, for as long as the record is retained. The reachability check still comes before the record is consulted. A caller who can no longer reach E is refused exactly as for a nonexistent Execution, because the record is part of what that caller may not see.

### The contract at a glance

For a reader who comes back to look something up:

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
