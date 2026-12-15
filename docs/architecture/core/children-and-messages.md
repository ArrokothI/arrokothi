# Children and messages

## Executions talking to each other and to observers

An Execution that never reaches outside itself needs none of the words below. As soon as it creates a child, sends a message, or is watched by a dashboard, three relationships appear, and the most useful fact about them is that they are **three independent axes**:

- **Ownership** is responsibility for required work.
- **Communication** is addressed input travelling between Executions.
- **Waiting** is a declared dependency the Kernel can see.

They cross freely. A parent can own a child it is not waiting for, and wait for a peer it does not own; two Executions can wait on each other while neither owns the other. Drawing one edge says nothing about the other two, and none of the three is a permission. Nearly every confusion in this family starts by reading one edge as if it implied another.

## Child and ownership

A **child Execution** is an ordinary [Execution](execution.md#execution) created by another one, through an [Effect](actions.md#effect) the Kernel accepted. It gets its own ID, its own [mailbox](input-and-waits.md#mailbox), its own authority and its own lifecycle, exactly like an Execution the application created directly. Being a child makes it no lesser kind of thing.

That is the first boundary to draw, because the obvious reading of "child" is *subroutine*, and a subroutine is the one thing it is not. A child buys separation — a second lifetime the Kernel can address, authorize, recover and inspect on its own — and costs that second lifetime, which someone now has to coordinate and account for. Work that merely needs to run in parallel, or inside some other framework, gains nothing for that cost: a Runtime can hold [parallel branches and delegated workers](runtime-patterns.md#stage-and-local-branch) inside itself, and those have no Kernel mailbox, authority or lifecycle at all. [Children](#children) owns the test for when the separation is worth it.

**Ownership** is responsibility for required work, not universal access. Both halves matter. Responsibility means the parent must account for the child before it can [complete](lifecycle.md#completion-is-an-accounting-check) — and completion is checked against the Kernel's records, not the Runtime's memory of what it spawned, so a parent that forgot a child cannot finish by declaring success. Not-access means the parent does not get to read the child's [working notes](context-and-memory.md#working-notes), mailbox or credentials by virtue of being its parent. What a child receives and what a parent may see are disclosure decisions owned by [handoff and observation](#handoff-and-observation). Ancestry is responsibility, not permission.

**Required work** names something concrete rather than a category: the [mediated actions](actions.md#logical-action-and-intent) and the child Executions this Execution owns and must have a disposition for before it can finish. In the running example that is the child gathering last quarter's figures, and the request the report sent to the publication service.

Each piece of it stays an obligation until exactly one of three things happens: this Execution accounts for it, a named durable owner explicitly accepts it, or an explicit policy decision abandons it. Reaching a terminal state is not one of the three. Cancelling the report ends the report — it does not publish anything, retract anything, or settle what the service did with the request already sent, and the obligation and its evidence keep the owner they had.

Two helper shapes get names because the difference between them is the one most often misread. A **call** creates a child and handles its terminal result as required work. A **spawn** creates a child without waiting for it right now — without *waiting*, not without *owing*. "Fire and forget" is exactly the picture the word invites and exactly the wrong one: a spawned child is still owned and still required.

**Detachment** is the operation that genuinely transfers responsibility, and it needs a named durable owner that has accepted it. The child is not that owner — the child is the work, not the party answering for it. A transfer with nobody on the receiving end is indistinguishable from dropping the obligation, so supporting arbitrary detachment is not required: an implementation may refuse it outright rather than pretend to perform it.

**Supervision** is the declared policy for what happens when a child fails, and for what happens to a live child when its parent ends. The application or Runtime chooses that policy; ancestry does not choose it for them. Ancestry implies neither cascade kill nor immunity: a child's failure does not automatically fail its parent, and a parent's failure does not automatically stop its children — which is why a failed parent leaves live children to application reconciliation rather than to a rule. What the Kernel supplies is not the policy but the things a policy needs in order to still mean something afterwards: the child links, the required-work accounting and the authorized control paths, none of which depend on the parent's Runtime still being there. [Finite expansion and supervision](#finite-expansion-and-supervision) owns the declarable policies and the credits that keep recursive creation from running away.

## Message, request and correlation

A **message** is input one Execution addresses to a peer that already exists.

The difference from a child is in what the sender got to decide. A parent fixes its child's code, input and delegated authority at creation, because the child did not exist before. A peer's lifetime, mailbox and current dependencies were settled before the sender showed up, and sending to it confers control over none of them. A send therefore promises much less than a call does — exactly this much:

**Destination-mailbox acceptance.** The message became an accepted [Event](input-and-waits.md#event) in the destination's mailbox. That is the whole promise. It does not promise the destination processed the message, replied, or even noticed, and it promises nothing about timing. Whether an arriving Event wakes anything depends entirely on what the destination is waiting for; a message matching no dependency sits in the mailbox, accepted and unacknowledged, until something asks for it. Delivery and attention are different achievements, and only the first is the sender's to claim.

A **request/reply record** is the durable object that makes a reply checkable. It binds a requester to an eligible responder, holds whether the question is still open, and may carry an expiry. Without one, "this is a reply to that" is a claim on the wire with nothing behind it; with one, there is a specific open question that an arriving reply either matches or does not, which is what lets a wrong peer or a guessed identifier be refused rather than believed. [Addressed messages and replies](#addressed-messages-and-replies) owns what makes a particular reply valid.

That expiry is a fourth duration, and it belongs to the record rather than to any of the [three clocks](input-and-waits.md#three-clocks). A wait timing out does not close the request, and the request expiring does not by itself end a wait. Nor does expiry prove the peer did nothing: it bounds how long this Execution keeps treating the answer as still owed, which is a statement about the asker's patience and not about the other side's work.

**Correlation** is an identifier linking related facts — a reply to its request, a result to the wait generation that asked for it, a child's outcome to the parent that owns it. Its most important property is negative: **knowing a correlation identifier is not permission to use it.** Identifiers locate; authority permits. A caller holding an identifier has exactly the authority it had before it learned the number, which is why the responder is authenticated separately and why [content is never authority](authority.md#content-is-not-authority).

A **human input request** is a durable question put to a person, with one owner and one path back into the Execution.

It gets its own term rather than being modeled as a slow service call because a person differs from a service in exactly the ways that break naive designs. The answer may come in seconds, next week, or never. The process holding the question will very probably restart in between. And the same question must never become two forms that can each independently resume the run. Making the request a durable object with a single resume owner resolves all three at once: a restart reconstructs the same request wherever the profile's storage survives it; showing the form again creates no second request, because the form is a *view* of the request rather than the request itself; and a second answer is refused by the request's own closure.

One boundary closes the term: an answer is an observation. It is not [exact consent](authority.md#exact-consent), which binds one named person's yes to one unchangeable action under a pinned operation version. It is not [settlement](actions.md#settlement-and-reconciliation), which is trusted evidence about what an action actually did. A person typing "yes, looks good" into a text box has produced input, and input is all it is. [Human input requests](input-and-waits.md#human-input-requests) owns the mechanism, including what a restart may show that person again.

## Children, messages and human replies

Use a [child Execution](#child-and-ownership) when work needs independent authority, addressability, lifecycle, recovery or inspection. A parallel function, model call or foreign framework alone is not a reason. This page owns K4 interaction semantics; actions/input requests begin with K2's Effect foundations.

Keep ownership, communication and waits distinct. An ownership tree can contain peer messages and cyclic waits. None of those edges replaces authenticated application relationships or grants every permission.

**Status:** Required Kernel contract. Introduced by K4.1–K4.3. This is target specification, not shipped behavior.

Three ways one Execution can involve someone else, each with a different obligation attached. A **child** is work this Execution owns and must account for. A **message** is input addressed to a peer, which may or may not be waiting for it. A **human input request** is a durable question put to a person, who may answer hours later or never. The two sections between them cover what keeps children from multiplying without bound, and what a question interleaved into an existing wait does to that wait. Throughout, ownership, communication and waiting stay separate axes: owning a child does not mean waiting for it, and waiting for a peer does not mean owning it.

### Children

Child creation is an immutable [Effect](actions.md#effect) binding Runtime/[Definition](execution.md#definition) revisions and progress [codec](values.md#codec) version, explicit input, delegated authority, limits and selected resource/context handoff. Bind its stable request to one child ID, parent correlation and root budget reservation. A creation [receipt](requests-and-identity.md#acceptance-boundary-and-receipt) proves existence, not completion. `spawn` skips immediate waiting, not obligation.

The [first profile](hosts-and-resources.md#operating-profile-and-durability) uses one transactional authority domain. If fulfillment is async, record the creation/link/budget obligation atomically and fulfill it with a preallocated child ID. Retry/timeout cannot create a second child or debit twice. Cross-shard atomic creation needs a real protocol and is not promised here.

Children default to required owned work: the safe default is that somebody is still answerable for work that was started, and detaching from it has to be a decision rather than an oversight. The parent can continue other work but must account for required child results before [completing](lifecycle.md#completion-is-an-accounting-check). Child failure/cancellation does not automatically fail the parent. Transfer/detachment requires a named durable owner accepting responsibility. Support for detachment is optional; an implementation without it refuses detachment. Parent failure/cancellation leaves application supervision/reconciliation responsible for live children and actions; that owner may be an existing application service or an operator queue, and need not be another Execution or a new supervisor service.

Commit child terminal result with parent routing or a durable [routing obligation](observing.md#observation-cursor-and-routing). Retrying routing does not run the child again. Destination Event acceptance, rather than source intent creation, applies the [wait wake rules](input-and-waits.md#ending-a-wait). A terminal parent receives a recorded terminal routing disposition; never redirect the result into a later unrelated session or reopen either lifetime.

### Finite expansion and supervision

Recursive Definitions are legal. Bound total autonomous expansion by root-scoped finite spawn credits; optionally also bound active descendants/depth. Consume total credit once per accepted creation and do not refund it when a child finishes. Otherwise sequential recursion can evade the bound: a Definition that spawns one child, waits for it, then spawns another would return to full credit every time and run forever inside a limit that was supposed to stop it. Descendants subdivide the root allowance. Release logical active-child slots exactly once at their terminal disposition; physical compute slots require their own [resource release evidence](hosts-and-resources.md#capacity-cancellation-and-retention). Rejected creation releases reservations without minting credit.

Supervision separates policy choice from reliable execution of that choice. The application or Runtime decides how to respond to failure. The Kernel preserves child links, required-work accounting, accepted control decisions and their outstanding routing obligations. A policy stored only in the parent's live Runtime cannot discharge obligations after that Runtime has stopped.

Declare two decisions separately, even when both use the minimum report-and-retain behavior:

| Trigger | Policy owner and consequence |
|---|---|
| Child fails or is cancelled while the parent is live | Route its terminal observation. The parent Runtime decides whether to continue, fail, request sibling cancellation or propose a replacement child. A failure observation does not itself choose any of those actions. |
| Parent becomes terminal while a child remains live | Apply the declared parent-close disposition and preserve the responsible application reconciliation owner. Retaining the child keeps it running with an accountable owner; requesting cancellation uses the child's ordinary authorized control path. Neither proves physical termination. |

An implementation may support only reporting child results and retaining outstanding work under the responsible application owner; it must state that default and refuse unsupported automatic policies. Parent success still requires the [completion accounting check](lifecycle.md#completion-is-an-accounting-check); a parent-close policy cannot silently detach required children to make `complete` pass. Ancestry alone implies neither cascade cancellation nor permission to control a child or sibling. [Authority](authority.md) owns transitive grant revocation.

When parent closure requires follow-up control or routing, commit that obligation with the terminal transition, or retain enough committed information to reconstruct it without running the terminal parent again. Bind the trigger, policy/version, exact child identity, responsible principal and stable control request identity. Retrying fulfillment must neither create a second child nor apply control to an unrelated replacement. Record pending, accepted, refused or unresolved fulfillment separately from the child's lifecycle and native stop evidence. Recheck authority when admitting a new control; refusal leaves a visible obligation for its owner, not an invented success. An application worker may fulfill this record through existing Kernel controls; no universal policy interpreter is required inside Kernel.

A policy-driven retry of terminal child work creates a new Execution with explicit causation, authorized input and a new budget debit. Bound attempts and total work across the replacement lineage; do not reset root credits when a replacement finishes or a supervisor restarts. Driver recovery of the same unresolved Activation and native provider retries are different operations governed by [recovery](state-and-recovery.md). Retrying a child does not authorize repetition of an unknown external action from the prior child. Preserve that action's original evidence and reconciliation owner.

Native grandchildren stay under their native Runtime owner unless explicitly created as Kernel children. A native framework's stop tree or retry loop is declared in the [Driver support record](drivers-and-protocols.md#support-record), not inferred from a matching parent ID.


### Addressed messages and replies

A child is created by its parent. A peer already exists, which changes what sending to one can promise: the destination has its own lifetime, its own mailbox and its own idea of what it is waiting for, none of which the sender controls.

[Message](#message-request-and-correlation) send is an Effect carrying stable sender/destination, input identity, immutable content, causation and optional request correlation. Bind sender from authenticated Execution context and authorize destination-scoped send before exposing target details. Output-read permission and ancestry grant no send authority.

Accepted intent creates a routing obligation. Success occurs only on durable destination [mailbox](input-and-waits.md#mailbox) acceptance. Retry with the same input identity/content; lost receipts cannot create a second mailbox entry. Sender settlement and destination acceptance use a transaction or recoverable idempotent obligation. Full/terminal/refused destinations cannot yield success. An unmatched message need not wake the destination; send success does not prove processing or reply. Delivery and attention are different achievements: the message is in the mailbox either way, and whether anything happens next depends on what the destination is waiting for.

For request/reply, retain the [request/reply record](#message-request-and-correlation). `expectsReply` is valid only with that record. A valid reply names the open request and authenticated permitted responder. Wrong peers, guessed IDs and new replies after closure are refused. Exact authenticated retry returns its original receipt; changed content conflicts. Accept reply, close its dependency and create requester delivery atomically or by an idempotent durable routing obligation.

A notify-only send settles at mailbox acceptance; an ask stays required until reply, explicit expiry or abandonment. Expiry is not proof the peer did no work. Reply content can still be semantically wrong. `reply_and_ask` is optional: two ordered operations are the baseline. A compound atomic API would need tested close-old/open-new/deliver semantics and cannot invent a reply expectation without a new request record.

### Interleaving a question

```text
A creates B, waits for B's result and a peer-question dependency
B asks A for a missing parameter
A handles the question, answers, and waits again for B's still-required result
B completes; A accounts for the result and may complete
```

The question retires A's whole wait, not just one alternative. A's next [Outcome](exchange.md#outcome) registers what is still needed. Local continuation assumptions must be revalidated after new input. Runtime-owned all-of joins retain seen results and wait for the rest. Cycles are diagnosable, not automatically deadlocks; deadlines or replies may break them.

### Handoff and observation

Children receive explicit values or authorized references, not private parent mailboxes, credentials, RuntimeStore or transcripts. [State handoff](context-and-memory.md#notes-and-handoff) selects inherited information and a separate writable frame. Results do not implicitly copy child [notes](context-and-memory.md#working-notes) back. Parent-facing UI reads use the normal [output contract](observing.md) and do not wake the parent. Cancel-wait, child-cancel request and physical stop are independent; retain receipts, unknown obligations and cleanup after cancellation.
