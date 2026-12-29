# Rules: requests and identity

This page states the exact decisions behind [chapter 1, Starting a report](../01-starting-a-report.md), [chapter 9, The reply is lost](../09-the-reply-is-lost.md) and the website widget of [chapter 19, Using and improving it](../19-using-and-improving-it.md): creating an Execution, answering a repeated request, sending input, and accepting a request through a widget. It closes with the rules for spending caps.

## Terms

The names on this page fix what must be told apart, and on what basis. They never fix how an API spells a field, how a wire format encodes it, or how storage lays it out. Holding an identity grants no access to what it names.

| Term | Meaning |
| --- | --- |
| Trusted ingress | The authenticated entry path where the [Kernel](../01-starting-a-report.md) establishes who is calling. |
| Request identity | Who sent a request, what it targets, and its [request key](../09-the-reply-is-lost.md). A request key alone never identifies a request ([kinds of key](#kinds-of-key)). |
| Fingerprint | A hash of a request's content, taken over its [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) canonical bytes. |
| Stored answer | The answer the Kernel gave a request when it accepted it, including any revision or position that answer names. The Kernel keeps it with the request identity and the fingerprint. |
| Authority scope | The authority a create request selects, such as `weekly-reports`. It is never the caller's whole list of permissions. |
| Authority binding | What an [Execution](../01-starting-a-report.md) holds from creation on. It links the Execution to the [principals](../05-the-editor-approves.md) it acts for, and bounds what may be done on their behalf. [Principal and authority](authority.md#terms) owns its rules. |
| Atomic decision | A set of facts the Kernel commits together or not at all. [Atomic decisions](exchange.md#rules-for-decisions-the-kernel-commits-atomically) lists each kind. |
| Acceptance position | The order of accepted facts within the record that owns them. It is enough to resume a read, and to say which of two decisions from the same authority came first. It is not a clock. |
| Disposition | An [Event](../03-waiting-for-the-editor.md)'s own record of what has happened to it so far ([the mailbox](waits.md#rules-for-the-mailbox)). |
| Readiness | The Kernel's record that an Execution is due for another Activation ([readiness](waits.md#terms)). |
| Visitor token | The token returned when a create request arrives through a [publishable key](../19-using-and-improving-it.md). It reaches only the Execution that request created, and works only with that key. |
| Spending cap | A limit on what model calls may spend. Each Execution has one, and each publishable key has one for each day. |
| Hard stop | A second limit on what one publishable key's Executions may spend in a day, never lower than the key's spending cap. |
| Charge | The most a model call can cost, counted against a limit before the call is sent. |

### Kinds of key

A key names something only together with what it belongs to. Each kind of key has its own rule for that, and none of them stands in for another.

| Key | Who chooses it | What it names | Unique within |
| --- | --- | --- | --- |
| Request key | The caller | One request that the caller sends to the Kernel | The caller and the target |
| Proposal key | The Runtime | One [Effect](effects.md#terms) in an Outcome | The Activation |
| Emission key | The Runtime | One [Emission](../06-the-team-follows-along.md) in an Outcome | The Activation |
| Idempotency key | The application, or the outside service's own rules | One action that must not happen twice | What its rule names: the application's in [accepting an Effect](effects.md#accepting-an-effect), the service's in [retrying an action](effects.md#retrying-an-action) |

A [publishable key](../19-using-and-improving-it.md) and a model provider's key are something else. They say who may come in, and name no request.

### Kinds of revision

A **revision** identifies one version of a named value or contract.

- Always say which value's revision is meant. An Execution has no global "the revision", and nothing counts versions on its behalf.
- No revision needs to be an integer. No two kinds share a counter, and no two advance together.

An [operation](../04-publishing-the-report.md) is a named, versioned, pre-declared contract for one kind of Kernel-mediated work, such as `publish_report`. A *resource service* is the service that holds a piece of application state, such as a stored document, and owns its revisions. [Reconciliation](../12-the-service-may-have-published.md) finds out, through a trusted path, what existing external work actually did.

| Revision | Who creates or changes it | The question it settles | In the weekly report |
|---|---|---|---|
| Accepted progress revision | The Kernel, whenever it accepts replacement progress | Is this proposal built on the progress currently accepted, or on a superseded one? | A1's Outcome installs draft 1 as revision 1; A3's installs draft 3 as revision 3 |
| Base progress revision | The Activation, copying the accepted version this exchange starts from | Which starting point was this answer computed against? | A4, and any replacement attempt at it, starts from revision 3 |
| Definition and Runtime contract version | The publisher of the code, or of the integration | Which program is this, and how is this exchange read, including the format its progress is stored in? | The exact report program week 37 was created with, and how its Driver reads each exchange and the saved draft |
| Operation and schema version | The operation's owner | Which contract were these arguments validated and approved under? | The version of `publish_report` under which the editor approved publishing this draft |
| Resource and state revision | The resource service, when its value changes | Is the value still the one this decision assumed? | The version of the stored draft the approval named; an edit after approval makes it a different value |
| Action evidence revision | The trusted settlement or reconciliation path | What is known now, without rewriting what was known before? | The service's response that the report was published, accepted as evidence. In [chapter 12](../12-the-service-may-have-published.md)'s variation the call times out: the evidence is first unknown, and reconciliation later adds a new evidence revision saying it happened, leaving the unknown the Runtime already saw as it was |

The two revisions of [progress](../02-who-writes-the-report.md):

- The Kernel assigns the accepted progress revision whenever it accepts replacement progress. The Runtime does not.
- Each Activation copies the accepted progress revision as its base.
- A replacement attempt at the same Activation starts from the same base. A [takeover](../10-two-workers-one-question.md) changes who may answer, not the answer already accepted.
- A later accepted Outcome installs replacement progress under a new accepted progress revision.
- The two revisions often carry the same value. Comparing them tells the Kernel whether a proposal was built on what is still current.
- The Kernel never needs to know what the progress means. That meaning stays with the Runtime.
- A4 starts from progress revision 3. That says only which accepted progress A4 works from. It does not say that three attempts came before A4's attempt. It does not say that anything else in week 37 sits at version 3: week 37 also runs *Weekly report* v3, and the two numbers are unrelated.
- Several kinds of revision can survive a restart intact and still no longer fit the code that now uses them. [Compatibility and migration](recovery.md#checking-compatibility) owns the check each needs before reconstructed state may be used.

## Creating an Execution

**When it applies.** A caller asks the Kernel to create an Execution. An Execution that creates a child does not use this path ([cases](#creation-cases)).

**What the Kernel checks, in order.**

1. **Settle who is asking.** The Kernel authenticates the caller at trusted ingress. It checks that the caller may create Executions in the authority scope the request names.
   - This check runs on every create request, a retry included, before the lookup in step 2.
   - Nothing inside the request stands in for it: not an Execution ID the caller happens to know, not a `user_id` field in the input, and not an identity a model wrote into its output.
   - If the caller is not entitled to that scope, the Kernel refuses the request and creates nothing.
2. **Answer a repeat.** The Kernel looks up the request identity, as [answering a repeated request](#answering-a-repeated-request) states, and compares fingerprints:

   | The Kernel finds | Answer |
   |---|---|
   | No record of this request identity | Go on to step 3: this is the first time the request is accepted |
   | A stored answer with the same fingerprint | Return the stored answer, which names the Execution already created; create nothing |
   | A stored answer with a different fingerprint | Refuse as a conflict; create nothing and change nothing already accepted. That includes different Definition content: the program is not updated |
   | A record whose stored answer is no longer kept | Never a silent new creation: the deployment's published behavior applies |
   | Only a tombstone, whose fingerprint matches | A late exact repeat, recognized as one; never a new creation |

3. **Accept the creation** as one atomic decision, with the facts below.

**What it commits.** The Kernel accepts these facts as one decision:

- the new Execution's ID, which the Kernel never reissues, even after the Execution is deleted;
- the [Definition](../01-starting-a-report.md) version, which fixes which program runs;
- the [Runtime contract](../02-who-writes-the-report.md) version, which fixes how the [Driver](../02-who-writes-the-report.md) reads each exchange, including the format the Execution's progress is stored and read back in;
- the authority binding, recorded under the authority scope the caller selected, which bounds what this Execution may do through [mediated](../04-publishing-the-report.md) actions, the ones that go through the Kernel's admission and settlement;
- the initial input, which becomes the Execution's first Event;
- optionally, the [Execution deadline](../08-finishing.md), which bounds how long the logical Execution may live;
- whether the Execution is a [preview](effects.md#simulating-an-action-in-a-preview), and whether that preview sends for real. Neither changes later;
- the request identity, its fingerprint and the stored answer.

The rules that follow from it:

- These facts commit together because the Kernel could not run an Execution that lacks one of them:
  - Without the authority binding, nobody could say on whose behalf the Execution acts, or what it may do, when it proposes its first action.
  - Without the Definition version, nobody could say which program to run.
  - Without the Runtime contract version, nobody could say how to read the progress that program saves.

  So there is no moment, not even after a crash, at which an Execution exists and one of these is still missing.
- Creation fixes the Runtime contract version although no progress exists yet. Every Activation pins the version its progress is read with, and nothing else accepted before the first dispatch could supply it without guessing. A change of progress format is a new Runtime contract version.
- The Kernel holds the pinned Definition version and does not interpret it. The pin names one exact version, not a name that resolves to whatever it points at later.
- For a [blueprint](../18-building-a-blueprint.md), the Definition version is a **blueprint version**: a published version, or the frozen copy of a blueprint draft that a preview runs. Both never change, and both fix the operations, their versions, the fixed arguments, the [limits on how often](effects.md#terms) and the Execution's [spending cap](#rules-for-spending-caps). So every rule about a blueprint version covers both. Only a published version can be deployed, or used by another blueprint. The copy of a draft runs only in previews.
- Because creation fixes the Definition version, a retried create request cannot quietly change it.
- The Execution deadline, when the request sets one, is creation content like the others. The application can [change it later](lifecycle.md#changing-an-execution-deadline), with a request of its own.
- A repeated create request that adds, removes or changes the Execution deadline is a different request. Under the same request identity it is refused as a conflict.
- The initial input is accepted inside the creation decision, not sent separately afterward. Its Event's provenance, the path it arrived through, is creation. The stored answer covers it.
- So an Execution never exists, even briefly, with an empty [mailbox](../03-waiting-for-the-editor.md) and nothing to do.
- The accepted Execution is [`READY`](../03-waiting-for-the-editor.md). There is no `CREATED` state, because nothing between "no Execution" and "complete Execution" is ever committed.
- `READY` means eligible for the first [Activation](../02-who-writes-the-report.md). It does not mean an Activation has been sent. Scheduling capacity may delay one.
- Creation guarantees one logical creation: one Execution, one creation decision. It guarantees nothing about native work.
- Creating an Execution starts no native job. The Kernel hands work to the Driver only later, at [dispatch](exchange.md#sending-an-activation). A native job can be started twice only from there on: the first hand-off starts the job, its answer is lost, and the Kernel hands the work over again. Whether that second hand-off is safe depends on what the Driver guarantees ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)).
- A store that reuses row keys after a row is deleted must not use its row keys as Execution IDs. It needs a separate ID that is never reused. So every identifier on this page can assume that a destination names at most one piece of work, ever.
- The authority scope is checked against the caller. The authority binding is recorded for the Execution. An Execution is not a principal; what it holds is an authority binding.

Where each created fact is read later:

| Accepted at creation | Read later by |
|---|---|
| Execution ID | Every later request that names this Execution. Besides creating it, the application can do three things to an Execution: send it input, inspect it and cancel it |
| Definition and Runtime contract versions | [Dispatch](exchange.md#sending-an-activation), which pins them into every Activation, and [recovery](recovery.md#checking-compatibility), which checks them before restored progress runs |
| Authority binding | [Authority](authority.md), whenever this Execution asks for a mediated action |
| Initial input | [Batch selection](waits.md#selecting-the-batch), because it sits in the mailbox as the first candidate for the first Activation |
| Execution deadline, when set | The Execution's deadline timer, whose accepted expiry runs the same [cancellation](lifecycle.md#cancelling-an-execution) as an explicit request |
| Request identity, fingerprint and stored answer | A repeat of the create request, while the stored answer is kept |

<a id="creation-cases"></a>**Cases.**

| Situation | Answer |
| --- | --- |
| The caller wants a second Execution with identical content | It sends a new request under a new request key, and gets a second, independent Execution |
| Another caller sends the same request key text | A different request identity. Neither request can find, replay or conflict with the other |
| One caller uses one request key in two authority scopes it is entitled to | In this page's examples, two different create requests ([open choices](#creation-open-choices)) |
| The application decides how much work one Execution covers | The application chooses. No rule here chooses for it |
| A native session starts before the work, or outlives it | It is not the Execution. It belongs to the Runtime |
| The process doing the work dies and is replaced | The Execution continues. A process is not an Execution |
| The work is done on behalf of a user or a tenant | The user or tenant is a principal, an identity work is done on behalf of. It is not the Execution |
| An Execution creates a [child](../07-asking-others.md) | Not through this path: it proposes an Effect in its [Outcome](../02-who-writes-the-report.md). One stable request identity names one child, however many times the request is repeated, so a lost reply on the parent side does not create a second child. Two things travel with that identity: the parent's correlation to the child, which links the child's outcome to the parent that owns it, and its budget reservation against the finite spawn credits that each accepted child creation consumes. [Child creation](children.md#creating-a-child) owns those rules |

<a id="creation-open-choices"></a>**Open choices.** A create request has no Execution to target yet. Its request identity combines the caller's context with the request key, so two callers using the same key never collide, and its fingerprint covers the complete creation content. How the caller's context is carried, as one component or two and under what names, is for each implementation to settle. None of this introduces a new durable object, such as a stored "creation request scope". None of it fixes a wire format.

This page's examples fill the caller's context with the caller's authenticated identity plus the selected authority scope. So the create request for week 37 is roughly (report application, `weekly-reports`, `week-37`). One request key used under two authority scopes then names two different create requests. That is one possible answer, not the rule.

## Answering a repeated request

**When it applies.** Every request that changes what the Kernel has recorded carries a request key and follows this rule, such as a create request or input to an Execution. A blueprint draft is not in the Kernel's record. The [catalog](catalog.md#rules) says which of the factory's functions carry a request key, and what protects the others.

**What the Kernel checks, in order.**

1. **Establish the caller.** The Kernel takes who sent the request from trusted ingress. It never takes it from a field inside the payload. A `user_id` written into a message body is content, and [content is not authority](authority.md#rules-on-content-that-looks-like-authority).
   - The caller chooses the target and the key text. The caller does not choose who it is.
   - So a request identity never matches across callers.
2. **Bound what the caller may learn.** Before it consults any record, the Kernel bounds what this caller may see. The bound covers the record's content, and its very existence too.
   - A caller with no view of the target gets the same answer as for a target that does not exist, in wording and in shape. That holds on a retry too.
   - A caller that can see the target but may not send to it is refused. These rules do not fix the form of that refusal.
   - A lookup never reveals another caller's record. Otherwise anyone holding a guessable identifier could list another principal's work.
   - A create request has no target yet. [Creating an Execution](#creating-an-execution) re-checks the caller's entitlement instead, on every request, a retry included.
3. **Look up the request identity and compare fingerprints.**

   | The Kernel finds | Answer |
   |---|---|
   | No record of this request identity | A first arrival. The decision it asks for goes ahead |
   | The same request identity with the same fingerprint | The stored answer, with nothing decided again |
   | The same request identity with a different fingerprint | Refuse as a conflict. Nothing already accepted changes |
   | The same request identity, but the stored answer is no longer kept | Never silently treated as new. The deployment's published behavior applies: it requires fresh intentional input, or it refuses outright |
   | Only a [tombstone](../13-what-the-record-proves.md) is left, because the content was deleted, and the fingerprint matches | A late exact repeat, recognized as one, never treated as new |

**What it commits.** Returning a stored answer or refusing commits nothing. A first arrival commits its request identity, its fingerprint and the answer the Kernel gave, including any revision or position that answer names. They commit in the same atomic decision as the facts the request is accepted for.

- The Kernel keeps the stored answer for a period the deployment publishes, so a caller can know how long asking again stays safe.
- The same period bounds lookup. A stored answer can be returned only while it is kept.
- Every procedure that takes a request key looks the request up right after it has checked the caller, and before it checks any current state, such as whether a mailbox has room or a question is still open. The first arrival may itself have changed that state, so checking it first would refuse an exact repeat that should get its stored answer.
- A deployment that receives too many requests may turn one away at the entry, before any of these steps. That is not an answer to the request, and nothing is recorded. The caller can repeat it later under the same key, exactly as after a timeout.
- A tombstone is a small record that a deployment may keep after the content is deleted ([keeping a tombstone](evidence.md#keeping-a-tombstone)). It keeps the fingerprint, so it can still recognize a very late exact repeat.
- [Retention and deletion](evidence.md#retaining-records) owns that contract, including what a deployment retains and for how long.

**Cases.**

| Situation | Answer |
| --- | --- |
| The caller saw a timeout, and cannot tell whether the request never arrived, the reply was lost, or the reply arrived and it sent again anyway | Its one safe action is to repeat the request exactly, under the same key. The first arrival is accepted, and every exact repeat gets the stored answer. That stays safe while the stored answer is kept |
| The same content arrives under a fresh request key | A new, independent request |
| A caller wants two requests with byte-identical content | It chooses two request keys. A request key is never derived from content, such as a hash of the payload, because only the caller can say which request it means |
| A gateway reformats the JSON, reorders its keys or writes the number `37` as `37.0` | The canonical bytes, and so the fingerprint, are unchanged. The request is the same |
| Callers P and Q each send request key K to Execution E | Two different requests. Neither shadows the other |
| Caller P sends request key K to Executions E and F | Two different requests. One caller addressing two Executions means two different things by one key |
| Caller P reuses the request key K of the create request that made Execution E, for input to E | New input, because the target differs. It gets its own Event and its own stored answer, even if its content matches the initial input word for word. Repeating the input returns the input's stored answer; repeating the create request still returns the creation's. The initial Event does not occupy the input's identity (P, E, K). If it did, P's first honest input under K would get a creation's answer for input it never sent, or a conflict with the initial input |
| A caller compares acceptance positions from two Executions, or from two records that each order their own facts | No order between them is promised |
| A request's bytes arrived, or its content passed validation | Neither is acceptance, and neither records anything. Only acceptance stores an answer |
| A stored answer for an accepted Outcome that proposed publishing | It shows that the proposal was accepted. It proves nothing about whether anything was published. [Admission](effects.md#admitting-an-action-attempt), the decision that one attempt was authorized, and [settlement](effects.md#settling-an-action-attempt) record their own decisions. Each stored answer is evidence of its one decision; there is no single answer per Execution |
| An exact repeat of an accepted Outcome arrives after policy changed | It gets the stored answer; [accepting an Outcome](exchange.md#accepting-an-outcome) owns that rule |

**Open choices.** How a stored answer is represented and serialized, and how a request identity is hashed for lookup, are implementation choices. These rules fix only which decision a stored answer names, and what it is, and is not, evidence of.

## Sending input to an Execution

**When it applies.** A caller sends input to an existing Execution. The input's request identity is the caller, the destination Execution and the caller's request key.

**What the Kernel checks, in order.**

1. **Check that the caller may reach the destination.** The caller is established at trusted ingress. Sending input is a [separate power](authority.md#establishing-who-is-asking) from creating or inspecting, and the caller needs it for this Execution.
   - A caller with no view of the Execution learns nothing from the refusal. The refusal is the same as for an Execution that does not exist, in wording and in shape.
   - A caller that can see the Execution but may not send to it is refused too. These rules do not fix the form of that refusal.
   - This holds on a retry too.
   - This check comes before the input's record is consulted, because the record is part of what that caller may not see.
2. **Answer a repeat** under [the same rule](#answering-a-repeated-request).
   - The same request identity with the same fingerprint gets the stored answer, which names the same Event, together with the Event's current [disposition](waits.md#rules-for-the-mailbox).
   - A repeat of input already accepted is not new input. The checks in step 3 do not apply to it.
   - It is answered from the stored answer even after the Execution has ended or its mailbox has filled, for as long as the stored answer is kept.
   - The same request identity with a different fingerprint is refused as a conflict. It changes nothing already accepted.
   - A repeat whose stored answer is no longer kept never silently becomes new input. The deployment's published behavior applies.
3. **Refuse new input that has nowhere to go.** The Kernel refuses it at the door rather than accepting it and letting it disappear later.
   - *The Execution has ended.* A terminal Execution accepts no new ordinary input. The input is refused, and it is not queued.
   - *The mailbox is full.* A mailbox has a declared capacity. Input beyond it is refused at ingress, before anything about it is accepted.
4. **Accept the input** as one atomic decision, with the facts below.

**What it commits.** These facts commit together, as one decision:

- the input's immutable content;
- its trusted provenance, the ingress path it arrived through, which later decides its [source category](waits.md#accepting-an-arrival-as-an-event);
- its mailbox entry, as a new Event in the Execution's accepted order;
- any readiness the arrival creates. Readiness arises when the Event ends a live [wait](../03-waiting-for-the-editor.md), and the same decision retires that wait;
- the request identity, its fingerprint and the stored answer.

Because these facts commit together, a restart finds the Event and its readiness both or neither.

**Cases.**

| Situation | Answer |
| --- | --- |
| Input the Execution accepted before it ended, and never processed | It is not refused after the fact. Under [lifecycle](lifecycle.md) it receives a [terminal disposition](waits.md#rules-for-the-mailbox), which records that nobody will process it |
| Authenticated evidence about an action the Execution started | It is not ordinary input. It updates the action's record under [actions](effects.md), and the Execution stays ended |

**Open choices.** None.

## Accepting a request through a website widget

**When it applies.** A request arrives from a website widget carrying a [publishable key](../19-using-and-improving-it.md). It is a create request, or it also carries a visitor token and concerns that visitor's Execution.

**What the Kernel checks, in order.**

1. **Settle the key and the site.** The Kernel establishes the publishable key at trusted ingress. A request with a key that is no longer valid, or from a site the key does not allow, is refused, and nothing is created or accepted.
2. **Apply the rate limit.** Create requests count against the key's limit. Requests with a visitor token count against a limit of that one Execution. So however many conversations someone starts, an open conversation keeps its own allowance. A request beyond its limit is [turned away](#answering-a-repeated-request).
3. **A create request** creates an Execution of the one published blueprint the key is tied to, at the version deployed for that key at that moment. Creation fixes that version, as for any Execution. It then follows [creating an Execution](#creating-an-execution). Accepting it also returns a visitor token.
   - A new create request is refused, and nothing is created, once the key's spending cap for the day is reached. This check comes after the lookup for a repeat, so a repeat of an accepted request still gets its stored answer.
   - Every visitor of one site arrives under the same publishable key, so the key cannot tell visitors apart when the Kernel [answers a repeated request](#answering-a-repeated-request). The request key does.
   - So a create request's key is a secret, like the visitor token its stored answer contains. Anyone who presents the exact request with that key gets that token back. The widget generates each key at random, keeps it in the visitor's browser, and sends it only to the execution layer.
4. **A request with a visitor token** reaches only the Execution whose creation returned the token, and only together with the publishable key that Execution was created through. With any other Execution or key, the answer is the same as for an Execution that does not exist. The token gives five powers over its Execution, and no others:

   | Power | Limits |
   | --- | --- |
   | Send it input | Follows [sending input to an Execution](#sending-input-to-an-execution) |
   | Inspect it | Shows its state, what it waits for from the visitor, and that it failed. For each action whose tool the builder gave a label for visitors, it shows the label and whether the action waits, was done, was not done or is unknown. Never shows an internal reason, an action without such a label, or the content of an action that is not the visitor's to approve |
   | Read its output | Follows [answering a read of output](output.md#answering-a-read-of-output) |
   | Decide an action whose approver is the visitor | Only where the blueprint names the visitor as the approver and policy allows it. The widget shows the exact request, and the decision follows [recording an approver's decision](authority.md#recording-an-approvers-decision) |
   | Continue its conversation in a new Execution | The request counts as a create request in steps 2 and 3, and gets a visitor token of its own. What comes along is read from the Kernel's record of the old Execution, as far as it is still kept, and never taken from the browser. No consent comes along ([restarting from input](recovery.md#restarting-from-input)) |

**What it commits.** What [creating an Execution](#creating-an-execution), [sending input](#sending-input-to-an-execution) or [recording a decision](authority.md#recording-an-approvers-decision) commits. Nothing a visitor sends can widen what the key allows.

**Cases.**

| Situation | Answer |
| --- | --- |
| A request names another blueprint, another site, or a higher limit or cap | Nothing a visitor sends can widen what the key allows. The Execution runs the key's blueprint, under the key's limits |
| A newer version is deployed while a conversation is open, or between a create request and its repeat | The conversation keeps its version. The repeat gets the stored answer, for the conversation already created |
| A program that is not a browser names an allowed site | The site check cannot tell, because the program writes that name itself. The check stops other websites from using the key in their visitors' browsers. The rate limits and the spending caps bound what such a program can use up |
| A visitor uses its token for another visitor's Execution | The same answer as for an Execution that does not exist |
| Someone presents another visitor's exact create request, with its request key, while its stored answer is kept | Gets that visitor's token, as anyone holding the token could. Keeping the key secret is what keeps visitors apart. Random keys cannot be guessed |
| The agent tells the visitor that the email was sent, while the email still waits for a yes | The widget shows the email as waiting, from the Kernel's record. What the agent says about an action [proves nothing](runtime-patterns.md#telling-the-systems-words-from-other-peoples) |
| A visitor types "yes, send it" in the chat | Input, which the agent interprets. It approves nothing ([binding exact consent](authority.md#binding-exact-consent)) |
| A visitor continues an old conversation, and the browser sends its own copy of the old messages, with a discount added that the agent never promised | The copy does not count as the old conversation. The new Execution gets the earlier messages from the Kernel's record, where the promise does not appear |
| The business [ends a publishable key](catalog.md#factory-testing-delivering-observing), for example to replace it with a new one | Requests with the ended key are refused, those of open conversations included. Their Executions stay as they are |
| The key's spending cap for the day is reached | New conversations are refused until the next day. Open ones go on, up to the hard stop ([rules for spending caps](#rules-for-spending-caps)) |

**Open choices.** None.

## Rules for spending caps

These rules belong to the deployment's model gateway and to the factory's own code. The Kernel decides only whether a new conversation may start ([step 3 above](#accepting-a-request-through-a-website-widget)). The limits themselves are a [decision of 2026-12-22](../../plan/roadmap.md#what-version-1-promises).

| Limit | What counts against it | What it stops |
| --- | --- | --- |
| An Execution's spending cap | The Execution's own model calls, for its whole life | A call that does not fit in what is left |
| A publishable key's spending cap for the day | That day's model calls of every Execution created through the key | New conversations through the key, until the next day. Open ones go on, so a flood of new conversations does not cut off visitors who are already talking |
| A publishable key's hard stop | The same calls as the key's cap for the day | A call that does not fit in what is left, until the next day |

An Execution created without a publishable key has only the first. For a blueprint, the [blueprint version](#creating-an-execution) sets it ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)). So a preview has the same cap, and the [card](catalog.md#rules) can show it. For the program of a [recipe](catalog.md#recipes), such as the wizard's, its own Definition sets the cap. The limits for a day belong to the key.

**What the gateway does with each model call, in order.**

1. **Work out the most the call can cost,** from its input, its output limit and the deployment's price list. A call without an output limit is refused.
2. **Check that this amount fits** in what is left of the Execution's cap and, if it was created through a publishable key, of the key's hard stop. If it does not fit, the gateway refuses the call and charges nothing.
3. **Charge the amount, then send.** The check and the charge are one step, so two calls at the same moment cannot both use the same money.
4. **Correct the charge** to the real cost once the provider reports it.
   - A call costs nothing if no connection to the provider was made, because it cannot have left ([decision of 2026-12-25](../../plan/roadmap.md#what-version-1-promises)).
   - An error answer that reports no cost is free only if the provider says that such an answer is not billed. A statement on the provider's own site is enough, such as a help page. The deployment records it next to its price list, with its address and the date.
   - Otherwise the full charge stays, also when a connection was made and no answer arrives, when an answer breaks off, or after a crash.

The rules that follow from it:

- An Execution's calls never cost more than its cap, and a key's calls never cost more in a day than its hard stop, as the price list counts them. The provider's own bill can differ if the list, or what is recorded about error answers, is wrong.
- A key's cap for the day is no such ceiling, because open conversations go on past it. Without a hard stop, a program could open many conversations while the day's spending is still low, and then spend up to the cap of each.
- The hard stop is twice the key's cap for the day by default. The builder can change it, but never to less than the cap. If the two are equal, open conversations get no more calls once new ones are refused.
- A call that is still running counts at its full charge. So close to a limit, a call can be refused although its real cost would have fitted.
- A call counts for the day on which it was charged, even if its answer arrives on the next. An Execution's own cap never starts again. The deployment publishes when its day starts.
- A call sent again is a new call, with a charge of its own.

**What a refusal does.** It answers one call, and changes nothing in the Execution. Only an accepted `fail` ends the Execution.

- A [factory-run program](effects.md#terms) whose call is refused proposes `fail`, with the limit as the reason. Actions still outstanding follow [ending with work outstanding](lifecycle.md#ending-with-work-outstanding).
- A Runtime written by hand decides for itself what to do. Its further calls are refused all the same.
- The widget shows the visitor a message the builder wrote, and never the internal reason.

**Cases.**

| Situation | Answer |
| --- | --- |
| The last call that fits returns an answer that finishes the work | The Execution completes. A limit ends only an Execution that needs a call it does not cover |
| The key's hard stop refuses every call while a conversation waits for its visitor | The conversation goes on waiting. If its visitor writes the next day, it continues |
| The hard stop refuses every call while an action waits for a yes | The action is not touched. When the yes arrives, it can still be admitted and sent. If the program then needs a model call that does not fit, the Execution ends as `FAILED`, and the record still shows what the action did |
| A program is refused a call and crashes before its `fail` is accepted | Its Activation runs again ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)) and asks again. If the call fits by then, for example because a new day has started, the work goes on |

**Open choices.** None.

## At a glance

| Situation | The Kernel's answer |
|---|---|
| Caller not authenticated, or not entitled to the selected authority scope, even on a retry | Refuse; create nothing |
| New create request, valid content | One decision binds the Execution ID, the Definition and Runtime contract versions, the authority binding, the initial input, any Execution deadline and the stored answer; the Execution is `READY` |
| Same request identity, same fingerprint | The stored answer; nothing is decided again |
| Same request identity, different fingerprint (including an Execution deadline added, removed or changed) | Refuse as a conflict; change nothing already accepted |
| Same content, fresh request key | A new, independent request |
| Same key text from another caller, or to another Execution | A different request; no interaction |
| Create request's key text reused for input to the Execution it created | New input; a different request |
| Repeat after the stored answer is no longer kept | The deployment's published behavior; never a silent new request |
| Target not visible to the caller, even on a retry | The same answer as for a target that does not exist |
| Target visible, but the caller may not send to it | Refuse, in a form these rules do not fix |
| New input to a reachable, live Execution with room | Accept content, provenance, mailbox entry, any readiness and the stored answer together |
| Repeat of accepted input, even after the Execution ended or filled its mailbox | The stored answer and the Event's current disposition |
| New ordinary input to a terminal Execution | Refuse; it is not queued |
| Mailbox at declared capacity | Refuse at ingress |
| Widget request from a site the key does not allow | Refuse; nothing is created or accepted |
| Request beyond a rate limit | Turned away before any lookup; nothing is recorded, and a repeat under the same key stays safe |
| New create request after the key's spending cap for the day is reached | Refuse until the next day; open conversations go on, up to the hard stop |
| A model call does not fit in what is left of the Execution's cap, or of the key's hard stop for the day | The gateway refuses it; a factory-run program then ends as `FAILED`, with the reason |
| Create request through a publishable key | An Execution of the key's one published blueprint, and a visitor token that reaches only that Execution |
| Visitor token used for another Execution, or with another publishable key | The same answer as for an Execution that does not exist |
| Request through a visitor token to continue its conversation in a new Execution | Every rule for a create request applies. The earlier messages come from the Kernel's record, never from the browser |
| Decision on an action through a visitor token | Accepted only where the blueprint names the visitor as the approver and policy allows it |
