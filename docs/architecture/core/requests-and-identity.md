# Requests, identity and receipts


Every question on this page has the same grammar: *is this one the same as that one?* A request arrives twice: is the second arrival a retry of the first, or a second intention that happens to carry identical content? A host goes quiet, a replacement is authorized, and then the original host returns with work in hand: is its answer a valid reply to the open question, or a ghost from an effort that may no longer commit? Two producers each send input keyed `correction-1`: are those the same input twice, or two inputs that share a label?

None of these can be settled by comparing content, because content is the one thing all the confused cases share. Each question needs two things before it can be answered: a **scope** that says what range the comparison runs over, and an **equality rule** that says what counts as the same inside that range. The identities on this page supply those, one question at a time. Reusing one of them to answer another's question is how work gets duplicated, or lost.

The names are conceptual. They fix what must be distinguishable and on what basis — never how an API spells a field, how a wire format encodes it, or how storage lays it out. This page defines the terms; [creation](#) and [the execution cycle](exchange.md) apply them. It assumes the [core vocabulary](execution.md), and the weekly report introduced there runs through every section, so the cast never changes.

## A first example

An application asks for the weekly report. Its create request carries a key the application chose itself, `report-17`. The response never comes back — a connection dropped somewhere between the two of them. The application does the obvious thing and sends the same request again under the same key. Exactly one Execution exists at the end of it: the second call is answered with the first call's decision. The key is what makes "again" mean *the same request*, and the caller chooses it rather than deriving it from the content, because the same content could equally have been a second report somebody genuinely wanted.

The [Kernel](execution.md#kernel) now prepares the report's first exchange. It pins the accepted [progress](state-and-recovery.md#progress) the work starts from, fixes the [batch](input-and-waits.md#batch-reservation-and-acknowledgment) of [Events](input-and-waits.md#event) this exchange will carry, records all of that as an accepted decision, and only then hands the [Activation](exchange.md#activation) to the [Driver](execution.md#execution-driver). Two identities are now in play. The Activation ID names the question being asked. The writer epoch — 1 here — names which working effort is allowed to answer it.

The host preparing the report goes quiet. Its [scheduler lease](input-and-waits.md#three-clocks) expires, which proves that time passed and nothing else: the host may be dead, or merely slow and still writing. [Recovery](state-and-recovery.md#decide-permission-before-replacing-work) establishes that the native work can safely be taken over, and a replacement attempt is authorized. The question does not change — same Activation ID, same pinned progress, same batch. What changes is the epoch, which advances to 2.

Then the original host comes back, holding a perfectly good draft, and submits its [Outcome](exchange.md#outcome). The Kernel rejects it in full. Not because the draft is bad, and not because the Activation ID is wrong — that ID still names exactly the exchange that is open. It is rejected because the epoch it carries is no longer the one permitted to commit.

The alternative arrangement deserves a moment, because it sounds tidier and is not. Had the takeover minted a *new* Activation ID, that same late answer would have been refused for naming a question that no longer existed — a false account of what happened. The question was live the whole time. Only the right to answer it had moved.

Attempt 2 finishes the draft. The Kernel accepts its Outcome, installs the draft's progress as the report's first accepted version — progress revision 1 — and returns a receipt. The receipt is evidence of one decision: this proposal was accepted, at this boundary. It is evidence of nothing the proposal merely asked for.

Had the Outcome requested publication of the report, that request would now exist as an accepted obligation; whether anything was ever published is a different question, answered by different evidence. And if attempt 2 never hears the answer and submits the same Outcome again, that receipt is what comes back: the decision has been made, and making it twice is not on offer.

Five kinds of identity appeared in that story:

- **Requests from a caller** — the [request key and the Input ID](#request-key-and-input-id) built from it, and the creation key that works before an Execution exists.
- **Efforts at one exchange** — the [Runtime attempt](exchange.md#runtime-attempt) that performs an Activation, and the [writer epoch](exchange.md#writer-epoch) that decides which attempt may commit.
- **Sends** — [dispatch and delivery](exchange.md#dispatch-and-delivery), and why "delivery" must always name what travelled and to whom.
- **Accepted states** — the several kinds of [revision](#revision), which share no counter.
- **What an accepted answer covers** — [acceptance, boundary and receipt](#acceptance-boundary-and-receipt).

The sections below take them in that order, after one short note on the three words all five of them are built from.

## Keys, IDs and scope

Three words here are easy to use loosely, and none of them tolerates it. A **key** is the submitter's own text — `report-17` above, or a Runtime's local proposal key for an [Effect](actions.md#effect). An **ID** names a complete identity, built so that two different things cannot collide under it. A key is usually one ingredient of an ID, never an ID by itself.

The difference is meaning, not shape: an Input ID has three components, an Execution ID may be one opaque string, and neither fact changes what it identifies. So packing a composite ID into a single string for a storage index does not turn it back into the caller's text — call that packed string a **lookup key**, and qualify every other use of *key* the way "proposal key" does.

**Scope** means nothing until a rule and a context are named with it. Request identity scopes an equality rule to the components that distinguish one request from another; [authority](authority.md#principal-and-authority) scopes permission to a domain the caller may reach; a receipt scopes evidence to one acceptance boundary. Those are three unrelated uses of one English word, not three views of a shared "scope" object — no such object exists. And across all three, holding an identity grants no access to what it names.

## Request key and Input ID

A **request key** is text the caller chooses and reuses when it retries one intended request. `report-17` is one. It exists so that a caller who never heard an answer can ask again without risking a second report, and so that a caller who genuinely wants a second report can say so — by choosing a different one.

A request key is deliberately **not** a content hash. This is the property most likely to be optimized away by someone who notices that hashing the payload would need no cooperation from the caller. Two intentional requests may carry byte-identical content: the same report ordered twice, the same payment made twice on purpose. Content equality cannot distinguish those from a retry, because the distinction lives in the caller's intent, and only the caller can express it. Deriving identity from content would erase exactly the intention the system most needs to preserve.

Content equality is still used, but for the opposite job. Once a request key names *which* request to compare against, the recorded content is compared with the new arrival's: the same key with the same content is answered from the decision already recorded, and the same key with different content is a conflict that creates nothing. The two checks have separate work — the key selects the request, and the comparison verifies the caller repeated it faithfully. [Canonical form](values.md#canonical-form) owns what "the same content" means, independently of how any transport happened to spell it.

A request key alone cannot identify an input, though, because text means nothing without a scope. Two unrelated producers may both send input keyed `correction-1`, and one producer may send that key to two different Executions. So an input is identified not by its key but by an **Input ID** built around it — the same move [actions](actions.md#effect) makes when a Runtime's proposal key becomes an Effect ID.

An Input ID is a triple, and each part earns its place by ruling out a collision the other two cannot:

| Component | What it distinguishes |
|---|---|
| Authenticated producer namespace | Which producer's request keys these are |
| Destination [Execution](execution.md#execution) ID | Which logical lifetime receives the input |
| Producer request key | Which intended input that producer is submitting |

Spelled out: `(editor-A, report-E, correction-1)` and `(editor-B, report-E, correction-1)` are different inputs, because two producers may each key something `correction-1` without either shadowing the other. `(editor-A, report-F, correction-1)` is a third input, because one producer addressing two Executions means two different things by one request key.

Only repeating all three components asks about the same input again — and only then does content decide whether the repetition is a faithful retry or a conflict. Two of the three are the caller's to choose: the destination it addresses and the text it picks. The namespace is not.

The namespace comes from trusted principal context established at ingress — never from a field inside the payload. A `user_id` written into a message body is content, and content [is not authority](authority.md#content-is-not-authority): a producer that could name its own namespace could address, replay, or deliberately conflict with another producer's inputs simply by writing that producer's name into a message. The namespace separates producers globally. The destination and request key then decide sameness within one producer's traffic, so an Input ID never deduplicates across producers.

Creation needs the same idea one step earlier, before any Execution exists to be addressed. The caller supplies a **creation key** — request-key text again — and the request is identified by a **Creation request ID** built around it.

The awkward part is the middle component. An Input ID leans on the destination Execution to tell two uses of one key apart, and creation has no destination to lean on. The in-process binding puts the [authority](authority.md#principal-and-authority) the new Execution will be created under in its place: the one the caller selected and must be entitled to use, never its whole list of permissions. One creation key used under two authorities then names two different create requests, exactly as one producer's `correction-1` sent to two Executions named two different inputs.

Read that as one binding's answer, not the rule. The architecture fixes only this much: a Creation request ID combines the caller's context with the creation key, and covers the complete creation content — so a retry repeating the identity with equal content is answered from the decision already recorded, while changed content is a conflict rather than a quiet update. Whether the caller's context arrives as one component or two, and what those parts are called, is for an implementation to settle; [the request identity API](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#request-identity-api) records the answer it chose. No new durable object and no wire format follow from any of it. <!-- OPEN(implementation): how a Creation request ID carries the caller's context — as one component or two, and under what names. The architecture fixes only that the ID combines caller context with the creation key and covers the complete creation content; the spelling is settled by each implementation for itself. The in-process binding uses producer namespace plus the selected creation authority scope, recorded in BASELINE #request-identity-api; that spelling fixes no universal wire representation and introduces no "creation request scope" object. An implementation that settles a spelling: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a spelling architecturally deletes it. open-choices.md §4 -->

Creation and later input are separate identity domains, even though a Creation request ID and an Input ID can be built around the same request-key text. A producer may use its creation key again later as the request key on ordinary input. [Later input has a destination](#later-input-has-a-destination) explains the mechanism behind that.

One identity used throughout this page is defined elsewhere. The Execution ID — one logical lifetime, never reissued even after deletion — is defined with [Execution](execution.md#execution), and its never-reused rule is what lets every identifier here assume that a destination names at most one piece of work, ever.

## Revision

A **revision** identifies one version of a named value or contract. The discipline that makes revisions usable is a naming rule: always say *which value's* revision is meant, because there is no global "the revision" of an Execution, and nothing anywhere counts versions on its behalf.

Two of them concern progress alone, and separating those two is what lets the Kernel check an answer it cannot read. Some exchanges later, the report's **accepted progress revision** stands at 4. The next Activation copies 4 as its **base progress revision**, recording the version this exchange starts from — and if the attempt is replaced, the replacement still starts from 4, because takeover changed who may answer, not the answer already accepted. A later accepted Outcome installs replacement progress under a new accepted progress revision.

The two carry the same value much of the time and still do different jobs. The accepted revision names the Kernel's current record. The base revision ties one exchange, and the answer proposed for it, to the state that exchange began from. Comparing those two bindings tells the Kernel whether a proposal was built on what is still current — without the Kernel ever needing to know whether the progress means "draft complete" or "waiting for the editor." That meaning stays with the Runtime.

Seven kinds appear across these pages. They stay separate because their creators, their change points, and the questions they settle are all different.

| Revision | Who creates or changes it | The question it settles |
|---|---|---|
| Accepted progress revision | The Kernel, whenever it accepts replacement progress | Is this proposal built on the progress currently accepted, or on a superseded one? |
| Base progress revision | The Activation, copying the accepted version this exchange starts from | Which starting point was this answer computed against? |
| Definition and Runtime contract revision | The publisher of the code, or of the integration | Which program is this, and how is this exchange read? |
| Progress codec version | The Runtime or Driver publisher | Can this stored continuation still be decoded by compatible code? |
| Operation and schema revision | The operation's owner | Which contract were these arguments validated and approved under? |
| Resource and state revision | The resource service, when its value changes | Is the value still the one this decision assumed? |
| Action evidence revision | The trusted settlement or reconciliation path | What is known now, without rewriting what was known before? |

Reading two kinds together is where the naming discipline pays. "Progress revision 4, writer epoch 2" says that the attempt authorized under epoch 2 is working from accepted progress 4. It does not say that four attempts preceded this one, or that anything else in the Execution sits at version 4. The two labels count different things in different domains, and the only relationship between them is that both were pinned by the same exchange.

None of these needs to be an integer, and no two share a counter or advance together. Several of them can survive a restart and still be wrong, and [compatibility and migration](state-and-recovery.md#compatibility-and-migration) owns the check each of those needs before reconstructed state may be used.

## Acceptance, boundary and receipt

**Acceptance** is an authoritative decision to record a request or a fact under the relevant contract. It is the moment something stops being a claim and becomes part of what the Kernel will answer questions from.

Several nearby events look like acceptance and are not: a network packet arriving, a payload passing validation, an external action being admitted. A packet describes a transport, and validation describes content; neither is a decision and neither records anything. [Admission](actions.md#admission-and-physical-action-attempt) is a decision, and it does record one — that this attempt was authorized — but an authorized attempt is not an accepted Outcome and is no evidence that anything out in the world happened. None of the three can stand in for the acceptance it sits next to, and treating one as the other is how a system comes to report work that nothing ever recorded.

An **atomic acceptance boundary** names a set of facts that must commit together or not at all. *Boundary* here is a consistency requirement rather than machinery: it is the all-or-nothing rule itself, and one process may hold several of them. Where a machine, a transport, an API, a process, an owner or an interface is what is meant, these pages use that word instead of *boundary*. [The atomic decisions table](exchange.md#atomic-decisions-across-the-system) lists which facts belong together at each boundary.

A **receipt** is retained evidence that one specific request was accepted at one named boundary, at a stated revision or position. It can be handed back to a caller, but it is not inherently a message from the Kernel to a Runtime. What it proves is its named decision — and, by construction, nothing adjacent to that decision.

Six boundaries issue receipts, because the six decisions are made at different moments and under different contracts, and a caller needs to ask about each one without borrowing evidence from another:

| Boundary | The one question its receipt answers |
|---|---|
| Creation or input ingress | Was this create or input request accepted? |
| Activation dispatch intent | Was this exact dispatch recorded before sending? |
| Outcome acceptance | Was this Runtime proposal accepted? |
| Effect admission | Was this physical attempt authorized and recorded? |
| Effect settlement | Was this evidence accepted? |
| Child or message operation | Was this specific child-creation or routing operation accepted? |

There is accordingly no single receipt per Execution, and inventing one is not a harmless abbreviation. The overreach the separation blocks is everyday: an Outcome-acceptance receipt proves that a proposal *containing* a publication request was accepted, and proves nothing whatever about whether anything was published. That question belongs to [admission](actions.md#admission-and-physical-action-attempt) and [settlement](actions.md#settlement-and-reconciliation), which issue their own receipts for it. A Kernel-minted [timeout Event](input-and-waits.md#timeout-event) is accepted too, but that acceptance is bookkeeping inside the Kernel's own machinery and introduces no seventh receipt for callers to ask about.

A receipt also names a position, and that word claims less than it looks. An **acceptance position** orders accepted facts within the record that owns them — enough to resume a read, or to say which of two decisions from the same authority came first. It is not a clock: no ordering is promised across two accepting domains, or across two Executions.

Knowing which receipt to ask for is not the same as being allowed to see it. Lookup authenticates the caller and bounds what that caller may see *before* revealing anything — the content first of all, but the very existence of the record too. A refusal must not distinguish "no such record" from "a record exists and it is not yours": not by its message, not by its shape, not by how long it takes to come back. A lookup that betrays the difference is an oracle — anyone holding a guessable identifier can enumerate another principal's work without ever being authorized to read any of it.

Permission is not the only limit; time is the other. While the record of an acceptance is retained, an exact duplicate of that request is answered from it — the same receipt, not a second decision. Once retention lapses the guarantee ends, but expiry does not turn an old request into a new intention, so an expired key cannot quietly commission a second real report. What happens instead is a published choice: require fresh intentional input, or refuse outright. [Retention and deletion](observing.md#retention-and-deletion) owns that contract, including what a deployment retains and for how long.

What a receipt concretely is stays open. Whether it is an opaque token or a structured tuple, how it is serialized, and how a request key is hashed for lookup are implementation choices. What these pages fix is narrower and more durable: which decision a receipt names, and what it is — and is not — evidence of. <!-- OPEN(implementation): receipt serialization and token representation, and how a request key is hashed for lookup. The architecture fixes only which decision a receipt names and what it is evidence of; the representations are settled by each implementation for itself. The in-process binding's choice, recorded in BASELINE #request-identity-api: a receipt is a structured record of its boundary, an opaque token and the owning Execution's acceptance position, and lookup keys length-prefix each identity part rather than hashing it; that binding has no receipt serialization yet, and its choice fixes no universal representation. An implementation that settles any of them: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix a representation architecturally deletes it. open-choices.md §4; WS §2 -->

Next in the reading order: [operations](hosts-and-resources.md) — where code runs, what it may touch, the three clocks, and how Executions talk to each other.

## Creating an Execution and retrying the request

Every Execution starts with the application asking for it. So does most trouble, because the application asks across a connection that can drop the answer. The question here is simple. A caller sent a request and heard nothing back. Did it work? And is it safe to ask again? This page explains how ArrokothI makes "ask again" safe. It covers the request that creates an Execution and every later piece of input sent to it.

**Status:** Required Kernel contract. Introduced by K1.1. This is target specification, not shipped behavior.

### Reading a mechanism page

The concept pages named things one at a time. From here on the named things act together. A mechanism page follows one interaction from start to finish: who acts, what gets decided, what is recorded together, and what the caller can rely on afterwards. [The mechanisms introduction](../README.md) explains how these pages lean on the concept vocabulary.

This page is the first of those interactions. It needs the core vocabulary ([Execution](execution.md#execution), [Event](input-and-waits.md#event), [mailbox](input-and-waits.md#mailbox)), the request identities from [identity](#request-key-and-input-id), and the idea of [canonical equality](values.md#canonical-form). Nothing else is assumed.

### A first example

The report application is the service that produces the weekly report. It creates Executions in the authority scope `weekly-reports`, which its authenticated identity is allowed to use. On Monday morning it asks the Kernel to create one, with the creation key `report-17` and the initial input "report for week 37".

1. The Kernel accepts the request. Execution E now exists and is `READY`. Its mailbox holds one Event, the initial input. The Kernel sends back a creation receipt, but the connection drops before the reply arrives.
2. The report application sees a timeout. It cannot tell whether anything happened, so it sends the identical request again, under the same key.
3. The Kernel recognizes the request. It creates nothing. It answers with E and the original creation receipt, as if the first reply had never been lost.
4. That afternoon the editor sends a correction to E under the request key `correction-1`. The Kernel accepts it as a second Event in E's mailbox and returns an ingress receipt.

At the end there is one Execution holding two Events, however many times either request was sent. The rest of the page explains why each step behaves the way it does, and where each guarantee stops.

### One atomic creation

Creation answers two questions, in a fixed order: who is asking, and what exactly is being created.

**Who is asking** is settled before anything else. The Kernel authenticates the caller at a trusted ingress path and checks that the caller may create Executions in the authority scope the request names. Nothing inside the request can stand in for that check. An Execution ID the caller happens to know does not count. Neither does a `user_id` field in the input, or an identity a model wrote into its output. If the caller is not entitled to that scope, the request is refused and nothing is created.

**What is being created** is six facts, and one optional seventh, accepted as one decision:

- the new Execution's ID;
- the [Definition](execution.md#definition) revision, which fixes which program runs;
- the [Runtime contract](execution.md#runtime-contract) revision, which fixes how the Driver reads each exchange;
- the [progress codec](values.md#codec) version, which fixes the format the Execution's progress will be stored and read back in;
- the authority context, which bounds what this Execution may do through [mediated](authority.md#exposure-and-mediation) actions;
- the initial input, which becomes the Execution's first Event;
- optionally, the [Execution deadline](input-and-waits.md#three-clocks), which bounds how long the logical Execution may live.

The [Definition entry](execution.md#definition) in the core vocabulary explains why these belong in one decision rather than several: an Execution must never exist without an accepted answer to who may act for it and which code reads its progress. The codec is among them although no progress exists yet. Every Activation pins the codec its progress is read with, the codec is a [separate pin](execution.md#runtime-contract) from the Runtime contract, and nothing accepted before the first dispatch could supply it without guessing. The Execution deadline, when the request sets one, is creation content like the others: nothing accepted later can add, remove or change it, and a retry that does is a different request. This page adds a view of where each fact goes next, because every mechanism after this one reads from this decision.

| Accepted at creation | Read later by |
|---|---|
| Execution ID | Every later request that names this Execution: input, inspection, cancellation |
| Definition and Runtime contract revisions, progress codec version | [Dispatch](exchange.md#before-sending), which pins them into every Activation, and [recovery](state-and-recovery.md#compatibility-and-migration), which checks them before restored progress runs |
| Authority context | [Authority](authority.md), whenever this Execution asks for a mediated action |
| Initial input | [Batch selection](input-and-waits.md#selecting-the-batch), because it sits in the mailbox as the first candidate for the first Activation |
| Execution deadline, when set | The Execution's deadline timer, whose accepted expiry runs the same [cancellation](lifecycle.md#cancellation-order) as an explicit request |

The initial input is not sent separately after the Execution exists. It is accepted inside the creation decision itself, and the Event it becomes keeps that origin: its provenance is creation, and the receipt that covers it is the creation receipt. An Execution therefore never exists, even briefly, with an empty mailbox and nothing to do.

The accepted Execution is `READY`. There is no `CREATED` state for anyone to observe, because nothing between "no Execution" and "complete Execution" was ever committed. `READY` means the Execution is eligible for its first Activation. It does not mean an Activation has been sent, and scheduling capacity may delay one. Sending it is the [execution cycle's](exchange.md) job, on the next page.

### The lost-response cases

Go back to step 2 of the example. The report application saw a timeout, and a timeout can mean three different things:

- the request never reached the Kernel;
- the Kernel accepted it, and the reply was lost on the way back;
- the reply arrived, and the application sent the request again anyway, perhaps because an application worker restarted before recording it.

From the caller's side the three look the same. Only the Kernel can tell whether the first request was accepted, and it can do so only if the second request carries something that says "this is the first request again". That something is the creation key.

The caller chooses the key, and the choice carries meaning. Reusing `report-17` says "same request as before". A fresh key says "this is new", even when the content is identical, as it would be if the editor genuinely wanted two copies of the week 37 report. The Kernel cannot derive this from content, because identical content is exactly what a retry and a second deliberate request have in common. [Request key and Input ID](#request-key-and-input-id) develops that argument.

The key is also only text. The Kernel compares requests by the complete [Creation request ID](#request-key-and-input-id), which combines the key with the caller's context. In the in-process binding that context is the producer's authenticated namespace plus the selected authority scope. Step 2 is therefore identified as roughly (report application, `weekly-reports`, `report-17`). How another implementation spells the caller's context is its own choice. The identity page records where the in-process binding writes its answer down.

With the identity found, the Kernel compares content. "The same content" means equal [canonical form](values.md#canonical-form), independent of transport spelling: a gateway that reformats the JSON, reorders its keys or writes the number `37` as `37.0` has not changed the request. Its adapter produces canonical bytes before the [core](values.md#canonical-bytes-core) validates them. The possible outcomes:

| The Kernel finds | Content | Answer |
|---|---|---|
| No record under this Creation request ID | — | Create now: this is the first time the request is accepted |
| An accepted creation under it | Equal | Return that Execution and its original creation receipt; create nothing |
| An accepted creation under it | Different | Refuse as a conflict; create nothing and change nothing already accepted |

The first two rows cover all three timeout cases at once. If the request never arrived, the retry is simply the first acceptance. If the reply was lost, or arrived and was ignored, the retry is answered from the decision already made. The caller does not need to know which case it was in, which is the point: a caller facing uncertainty has one safe action, and the action is to repeat itself exactly.

The third row protects that safety. Suppose the retry said "week 38" instead of "week 37". Treating it as an update would be convenient and wrong. The retry path exists to repeat a decision, and letting it carry a change would give every caller a way to alter an existing Execution's input without anyone deciding to do so. The Kernel therefore refuses the mismatched request. The original Execution is untouched. A caller that really wants a week 38 report sends a new request under a new key.

The key does not reach beyond its caller's context. The Agent team runs its own service, authenticated under its own producer namespace. If that service also creates a report with the key `report-17`, the result is a second, unrelated Execution. Neither request can find, replay or conflict with the other, because the two Creation request IDs differ in the part the caller does not control. In the in-process binding the same holds for one producer using one key in two authority scopes it is entitled to.

One limit is worth fixing firmly in mind. Everything above guarantees one logical creation: one Execution, one creation decision. It guarantees nothing about native work. Whether a native job is ever submitted twice is decided later, by [dispatch](exchange.md) and by the [Driver](execution.md#execution-driver), and creation does not touch it.

### Later input has a destination

Once E exists, the editor's correction has somewhere to go. Input sent to an existing Execution uses the same retry idea as creation, with one change: the identity now names the destination Execution, which creation could not name because nothing existed yet.

Input is identified by its [Input ID](#request-key-and-input-id): the producer's authenticated namespace, the destination Execution, and the producer's request key. In step 4 that is (editor, E, `correction-1`). The destination is what makes the key's scope obvious here. The editor's `correction-1` sent to E and the same key sent to another report are two different inputs, because they name two different destinations.

Accepting one input records four things together:

- its immutable content;
- its trusted provenance, meaning the ingress path it arrived through, which later decides its [source category](input-and-waits.md#event);
- its mailbox entry, as a new Event in E's accepted order;
- any [readiness](input-and-waits.md#readiness) the arrival creates, which happens when the Event ends a live [wait](input-and-waits.md#ending-a-wait) and retires it in the same decision.

These facts go into one decision for the same reason creation's six do. Picture them split. The Event would be in the mailbox while the readiness that should follow it was lost, and a waiting Execution would sit next to the very input it was waiting for with nothing left to wake it. Recorded together, a restart finds both or neither. (Whether the records survive a restart at all depends on the deployment's [operating profile](hosts-and-resources.md#operating-profile-and-durability).)

Retries follow the creation rule. The same Input ID with equal content is answered from the record: the same Event, the same ingress receipt and the Event's current disposition. The same Input ID with different content is refused as a conflict and changes nothing already accepted.

#### When a key is used twice

One case looks like a collision and is not. The report application created E with the key `report-17`. Later it sends E ordinary input and happens to reuse the text `report-17` as that input's request key.

Creation and later input are separate [identity domains](#request-key-and-input-id), so this is simply new input. It gets its own Event and its own ingress receipt, even if its content matches the initial input word for word. Each domain answers its own retries: repeating the input returns the ingress receipt, and repeating the creation request still returns the creation decision. Neither is mistaken for the other.

The alternative would have a strange cost. If the initial Event occupied the Input ID (report application, E, `report-17`), the producer could never use that text as an ordinary request key. Its first honest use would be answered with a creation receipt for input it never sent through ingress, or refused as a conflict with it.

### When the destination cannot take the input

An input can be well formed and still have nowhere to go. Three situations refuse it at the door rather than accepting it and letting it disappear later.

**The caller may not reach the destination.** Sending input is a [separate power](authority.md#establish-identity-at-trusted-ingress) from creating or inspecting, and the caller needs it for this Execution. A caller with no view of E learns nothing from the refusal. The answer is the same as it would be if E did not exist, in wording, shape and timing. [Receipt lookup](#acceptance-boundary-and-receipt) is held to the same standard.

**The Execution has ended.** A terminal Execution accepts no new ordinary input. A correction sent after the report completed is refused. It does not wait in the mailbox for a lifetime that will never read it. Two neighboring cases take other paths:

- Input the Execution accepted before it ended, and never processed, is not refused retroactively. It receives a [terminal disposition](input-and-waits.md#batch-reservation-and-acknowledgment) under [lifecycle](lifecycle.md) that records that nobody will process it.
- Authenticated evidence about an action the Execution started, such as the publication service reporting on `publish_report` after the report was cancelled, is not ordinary input. It updates that action's record under [actions](actions.md), and the Execution stays ended.

**The mailbox is full.** A mailbox has a declared capacity. Input beyond it is refused at ingress, before anything about it is accepted, so a full mailbox never turns into accepted input that silently goes missing.

A retry of input the Execution already accepted is not new input, so the second and third checks do not apply to it. It is answered from its record, like every exact duplicate, even after the Execution has ended or its mailbox has filled, for as long as that record is retained. The first check still comes before the record is consulted: a caller who can no longer reach E is refused exactly as above, because the record is part of what that caller may not see.

### Remembering has a period

Both retry rules rest on the Kernel still holding the earlier decision. Records cost storage, and a deployment need not keep them forever. What happens to a creation key after its record expires?

It must never quietly become a new request. Picture the production deployment, where the Kernel Workers keep accepted state in Postgres. A retry of `report-17` arrives long after that key's record has lapsed. If the Kernel simply created a fresh Execution, a retry would produce the second weekly report that keys exist to prevent, and nobody would have decided to produce it. So [retention and deletion](observing.md#retention-and-deletion) requires a stated behavior instead: demand fresh, intentional input, or refuse outright.

Which of those a deployment does, and after how long, is a published part of its [operating profile](hosts-and-resources.md#operating-profile-and-durability). A caller can then know how long "ask again" stays safe, rather than discovering it. The same period bounds receipt lookup: a receipt can be returned only while its record is retained.

### Children use the same idea

An Execution can create another Execution as its [child](children-and-messages.md#child-and-ownership). It does so by proposing an [Effect](actions.md#effect) in its Outcome, not by calling the creation path described above. The retry principle carries over unchanged: one stable request identity names one child, however many times the request is repeated. The parent side adds two things that must travel with that identity: the parent's [correlation](children-and-messages.md#message-request-and-correlation) to the child, and its budget reservation. [Child creation](children-and-messages.md#children) owns those rules. The reason to mention children here is to rule out a misreading: a lost reply on the parent side creates a second child no more than a lost reply to the report application creates a second report.

### The contract at a glance

For a reader who comes back to look something up:

| Situation | The Kernel's answer |
|---|---|
| Caller not authenticated, or not entitled to the selected authority scope, even on a retry | Refuse; create nothing |
| New Creation request ID, valid content | Accept one decision binding the Execution ID, the Definition and Runtime contract revisions, the progress codec version, the authority context, the initial input and any Execution deadline; the Execution is `READY` |
| Same Creation request ID, equal content | Return the same Execution and the original creation receipt |
| Same Creation request ID, different content (an Execution deadline added, removed or changed included) | Refuse as a conflict; change nothing already accepted |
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

Next in the reading order: [the execution cycle](exchange.md) — what the Kernel records before it sends the first Activation, and what it does when the Runtime answers.
