# Rules: children and messages

This page states the exact decisions behind [chapter 7, Asking others](../07-asking-others.md): creating a child, routing its result, detaching it, ending an owner while a child is live, replacing a child, sending a message and accepting a reply. Questions to people follow [human input requests](waits.md#opening-a-human-input-request).

## Terms

| Term | Meaning |
| --- | --- |
| Child | An ordinary Execution that another Execution created through an accepted [Effect](../04-publishing-the-report.md) ([chapter 7](../07-asking-others.md)). It has its own ID, mailbox, authority and lifecycle, like an Execution an application created. |
| Owner | The Execution that created a child. It stays answerable for the child's required result ([chapter 7](../07-asking-others.md)). |
| Peer | An Execution that already exists when another Execution addresses it, whether or not the sender owns it. Owning an Execution gives no permission to send it a message. |
| Required work | The mediated actions and the children an Execution owns, which must have a known disposition before it can [complete](lifecycle.md#accepting-completion). |
| Call | Creating a child and handling its terminal result as required work. |
| Spawn | Creating a child without waiting for it now. The child is still owned and still required. |
| Detachment | The transfer of responsibility for a child to a named durable owner that accepted it. |
| Supervision | The declared policy for a child that fails or is cancelled, and for a live child whose owner ends. |
| Spawn credit | One unit of the root Execution's finite allowance for creating children. |
| Message | Input one Execution addresses to a peer ([chapter 7](../07-asking-others.md)). |
| Request/reply record | The durable record that binds a requester to an eligible responder, holds whether the question is still open, and may carry an expiry. |
| Correlation | An identifier that links related facts: a reply to its request, a result to the wait that asked for it, a child's outcome to its owner. |
| Routing obligation | An accepted duty to deliver a fact to a destination later ([terms](output.md#terms)). |

Three relations stay apart. *Ownership* is responsibility for required work. *Communication* is addressed input between Executions. *Waiting* is a declared dependency the Kernel can see.

- They cross freely. An owner can own a child it is not waiting for, and wait for a peer it does not own. Two Executions can wait on each other while neither owns the other.
- An ownership tree can contain peer messages and cyclic waits.
- None of the three is a permission. None replaces authenticated application relationships.

## Creating a child

**When it applies.** An accepted Outcome proposes a child creation Effect. A child is never created through [creating an Execution](requests.md#creating-an-execution).

**What the Kernel checks, in order.**

1. **The child's program.** The child's Definition, at the version named, must be one the owner's Definition declares. Any other is refused, even one the deployment knows and the owner's authority covers. The same holds for [operations](effects.md#admitting-an-action-attempt).
2. **The child's authority.** The child gets only what [delegating authority to a child](authority.md#delegating-authority-to-a-child) allows.
3. **A repeat.** One stable request identity names one child, however many times the request is repeated ([creation cases](requests.md#creation-cases)). A retry or a timeout cannot create a second child or debit the budget twice.
4. **The spawn credits.** Finite spawn credits, held by the root, bound total autonomous expansion. An implementation may also bound active descendants or depth.
   - A rejected creation releases its reservation and mints no credit.
5. **Commit** the facts below.

**What it commits.** Together:

- the child's ID, bound to the creation's stable request identity;
- the owner's correlation to the child;
- the root budget reservation, consuming one spawn credit;
- the child's Definition version and Runtime contract version, its explicit input, its delegated authority, its limits, and the resources and context handed to it. The Effect fixing these is immutable.

If the creation is fulfilled asynchronously, the Kernel records the creation, link and budget obligation atomically, and fulfills it with a preallocated child ID.

The rules that follow from it:

- Every Kernel decision commits to one transactional database ([W12](../../plan/withdrawn.md#w12)). Atomic creation across shards would need a real protocol, and is not promised.
- Accepting the creation shows that the child exists. It does not show that the child will complete.
- A child is required owned work by default. The owner may continue other work, but must account for the child's required result before it completes.
- A spawn skips immediate waiting, not the obligation.
- Recursive Definitions are legal.
- A credit is consumed once per accepted creation, and is never refunded when the child finishes. Otherwise a Definition that spawns one child, waits for it, then spawns another would return to full credit every time.
- Descendants subdivide the root's allowance.
- A logical active-child slot is released exactly once, at the child's terminal disposition. A physical compute slot needs its own [release evidence](hosts.md#rules-for-capacity-cancellation-and-cleanup).
- The Kernel hands a child explicit values or authorized references. It never hands over its owner's private mailbox, credentials, Runtime store or transcripts. Whether a child's code can reach them on a shared host is a matter of [isolation](hosts.md#rules-for-trusted-and-isolated-execution).
- [State handoff](runtime-patterns.md#rules-for-what-the-work-keeps) selects the inherited information and a separate writable frame. A child's results do not implicitly copy its notes back.

**Cases.**

| Situation | Answer |
| --- | --- |
| Tuesday 10:00: A2's Outcome proposes a *Sales figures* child for week 37's final figures | The Kernel creates the child, with only the authority it was given. Week 37 owns it |
| The agent asks for a newer version of *Sales figures* than *Weekly report* v3 names | Refused at step 1. A new version of the owner's blueprint can name it |
| Work only needs to run in parallel, call a model, or run in another framework | No reason for a child. A child is for work that needs its own authority, address, lifecycle, recovery or inspection. A Runtime can run [local branches and workers](../14-inside-a-runtime.md) inside itself instead |
| An owner wants its child's working notes, mailbox or credentials | Ownership grants no access to them. Ownership is responsibility, not permission |
| An owner's interface reads the child's output | The ordinary [output rules](output.md#answering-a-read-of-output) apply, and the owner is not woken |
| A native framework starts its own sub-runs | They stay under their native Runtime owner unless explicitly created as children. A native stop tree or retry loop is declared in the [Driver's support record](../16-adapting-a-framework.md), not inferred from a matching parent ID |

**Open choices.** None.

## Routing a child's result

**When it applies.** A child reaches a terminal state.

**What the Kernel checks, in order.**

1. **Is the owner live?** A terminal owner receives a recorded terminal routing disposition. The result is never redirected into a later, unrelated session, and neither lifetime reopens.
2. **Otherwise, deliver** to the owner's mailbox as an Event.

**What it commits.** The child's terminal result, together with its routing to the owner or a durable routing obligation. This routing is not an Effect the child's Runtime proposes when it completes.

The rules that follow from it:

- Retrying the routing does not run the child again. A redelivered result is the same result.
- The owner's wake follows the Event's acceptance at the destination, not the creation of the routing intent ([ending a wait](waits.md#ending-a-wait)).
- A child's failure or cancellation does not by itself fail its owner. The Kernel routes the terminal observation. The owner's Runtime decides whether to continue, fail, ask to cancel siblings or propose a replacement child. The observation chooses none of these.

**Cases.**

| Situation | Answer |
| --- | --- |
| Tuesday 15:00: the *Sales figures* child completes | The Kernel routes its result to week 37 as an Event, which matches week 37's wait |
| Chapter 7's variation: the child fails | Week 37 does not fail with it. The failure arrives as an Event, and the agent decides what to do |

**Open choices.** None.

## Detaching a child

**When it applies.** Responsibility for a child is to move away from its owner.

**What the Kernel checks, in order.**

1. **Detachment is supported.** Support is optional. An implementation without it refuses detachment outright rather than pretending to perform it.
2. **A named durable owner explicitly accepted responsibility.** The child itself cannot be that owner; it is the work, not the party answering for it. A transfer with nobody receiving it would be indistinguishable from dropping the obligation.

**What it commits.** The transfer of responsibility to that owner.

The rules that follow from it:

- Each piece of required work stays an obligation until exactly one of three things happens. The owner accounts for it, a named durable owner explicitly accepts it, or an explicit policy decision abandons it.
- Reaching a terminal state is none of the three. Cancelling an owner publishes nothing, retracts nothing, and settles nothing about a request already sent.
- After that cancellation, each obligation and its evidence keep the owner they had.

**Open choices.** None.

## Ending an owner while a child is live

**When it applies.** An owner reaches a terminal state while one of its children is still live.

**What the Kernel checks, in order.**

1. **The declared parent-close disposition.** Retaining the child keeps it running with an accountable owner. Requesting its cancellation uses the child's ordinary authorized control path.
2. **The follow-up it needs.** When closing the owner requires a follow-up control or routing, that obligation commits with the terminal transition. Alternatively, the Kernel retains enough committed information to reconstruct it without running the terminal owner again.

**What it commits.** With the owner's terminal transition:

- the responsible application reconciliation owner of each live child and action;
- any follow-up obligation, bound to its trigger, the policy and its version, the exact child, the responsible principal, and a stable request identity for the control.

The rules that follow from it:

- Supervision keeps choosing a policy apart from carrying it out. The application or Runtime chooses the policy; ancestry does not choose it for them.
- The Kernel preserves the child links, the required-work accounting, accepted control decisions and their outstanding routing obligations.
- The terminal transition does not depend on a final callback from the owner's Runtime. A policy stored only in the owner's live Runtime cannot discharge obligations after that Runtime stops.
- The application owner may be an existing application service, or a list of open cases that an [operator](effects.md#terms) works through. It need not be another Execution or a new supervisor service.
- Neither retaining nor requesting cancellation proves physical termination.
- Closing the owner's wait, or abandoning its interest in a reply, cannot erase the child's independent lifetime, or the application's reconciliation responsibility.
- Ancestry implies neither cascade cancellation nor immunity. It gives no permission to control a child or a sibling. A child's authority is fixed at its creation and keeps no link to its owner's ([delegating authority to a child](authority.md#delegating-authority-to-a-child)).
- A parent-close policy cannot silently detach required children to make `complete` pass.
- The two supervision decisions, a child ending while its owner is live and an owner ending while a child is live, are declared separately. That holds even when both use the minimum: report and retain.
- An implementation may support only reporting child results and retaining outstanding work under the responsible application owner. It must state that default, and refuse unsupported automatic policies.
- Retrying the follow-up neither creates a second child nor applies control to an unrelated replacement.
- The follow-up's pending, accepted, refused or unresolved state is recorded apart from the child's lifecycle and its native stop evidence.
- The Kernel rechecks authority when it admits a new control. A refusal leaves a visible obligation for its owner, not an invented success.
- An application worker may fulfill the follow-up through existing Kernel controls. No universal policy interpreter is required inside the Kernel.
- Cancelling a wait, requesting a child's cancellation and physically stopping it are independent. After a cancellation, the record of accepted decisions, unknown obligations and cleanup are all kept.

**Open choices.** None.

## Replacing a child

**When it applies.** A policy retries a child's terminal work.

**What the Kernel checks, in order.**

1. **A new Execution.** The replacement is a new child, created as [creating a child](#creating-a-child) states, with explicit causation to the one it replaces, authorized input and a new budget debit.
2. **The lineage's bounds.** The number of replacements and the total work across the replacement lineage are bounded. Root credits are never reset when a replacement finishes or a supervisor restarts.

**What it commits.** What creating a child commits, plus the causation.

The rules that follow from it:

- Driver recovery of the same unresolved Activation, and a native provider's own retries, are different operations, governed by [recovery](../11-a-machine-restarts.md).
- Replacing a child does not authorize repeating an unknown external action of the earlier child. That action keeps its original evidence and reconciliation owner ([who answers for an action](effects.md#who-answers-for-an-action)).

**Open choices.** None.

## Sending a message

**When it applies.** An accepted Outcome proposes a message Effect to a peer. The Effect carries a stable sender and destination, a request key, immutable content, its causation, and optionally a request correlation.

**What the Kernel checks, in order.**

1. **Bind the sender** from the authenticated Execution context.
2. **Authorize the send to that destination,** before exposing anything about the target. Permission to read the destination's output, and ancestry, grant no send authority.
3. **Answer a repeat.** A retry carries the same request key and content ([answering a repeated request](requests.md#answering-a-repeated-request)). A lost reply to the sender cannot create a second mailbox entry. An exact repeat gets its stored answer even if the destination's mailbox has filled since.
4. **The destination can accept.** A full, terminal or refusing destination cannot yield success.
5. **Commit** the facts below.

**What it commits.** The accepted intent creates a routing obligation. The send succeeds only when the destination's mailbox durably accepts the message as an Event. The sender's settlement and the destination's acceptance use one transaction, or a recoverable idempotent obligation.

The rules that follow from it:

- Sending confers no control over the peer's lifetime, mailbox or current dependencies.
- Success promises acceptance at the destination's mailbox, and nothing more. It does not promise that the destination processed the message, replied or noticed it, or anything about timing.
- A message that matches no dependency need not wake the destination. It stays in the mailbox, accepted and unacknowledged.
- A notify-only send settles at mailbox acceptance. An ask stays required until a reply, an explicit expiry or an abandonment.
- Knowing a correlation identifier is not permission to use it. The responder is authenticated separately ([rules on content that looks like authority](authority.md#rules-on-content-that-looks-like-authority)).

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 7's variation: the agent needs a number from the finance team's quarter-close Execution, which week 37 does not own | Week 37 sends it a message. The reply comes back as an Event matched to that message |

**Open choices.** None.

## Accepting a reply

**When it applies.** A reply arrives for a message that asked for one.

**What the Kernel checks, in order.**

1. **A request/reply record exists.** `expectsReply` is valid only with one.
2. **The responder** is authenticated and permitted for that request. A wrong peer or a guessed ID is refused.
3. **Answer a repeat** under [answering a repeated request](requests.md#answering-a-repeated-request) ([W11](../../plan/withdrawn.md#w11)). An exact repeat of the accepted reply gets its stored answer, though the request has closed; changed content conflicts.
4. **The reply names the open request.** A new reply after the request closed is refused.
5. **Commit** the facts below.

**What it commits.** The reply, the closing of its dependency, and delivery to the requester, atomically or through an idempotent durable routing obligation.

The rules that follow from it:

- A request's expiry is a fourth duration, separate from [the three clocks](waits.md#rules-for-the-three-clocks). A wait timing out does not close the request. The request expiring does not by itself end a wait.
- Expiry bounds how long the requester treats the answer as still owed. It does not prove that the peer did no work.
- Reply content can still be wrong.
- `reply_and_ask` is optional. Two ordered operations are the baseline. A compound atomic API would need tested close-old, open-new and deliver semantics, and cannot invent a reply expectation without a new request record.

**Open choices.** None.

## Rules for a Runtime asked a question while it waits

These are rules for the Runtime. Owner P and child C:

```text
P creates child C, and waits for C's result and for a question from C
C asks P for a missing parameter
P handles the question, answers, and waits again for C's still-required result
C completes; P accounts for the result and may complete
```

- The question ends P's whole wait, not just one alternative ([ending a wait](waits.md#ending-a-wait)). P's next Outcome registers what is still needed.
- P revalidates its local assumptions about how to continue after the new input.
- A join that the Runtime owns, waiting for all of several results, keeps the results it has seen and waits for the rest.
- Cycles of waits are diagnosable, not automatically deadlocks. Deadlines or replies may break them.
- An answer to a human input request is an observation. It is neither [exact consent](authority.md#binding-exact-consent) nor [settlement](effects.md#settling-an-action-attempt) of an action.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| An Outcome proposes a child | One child per stable request identity, with delegated authority, a correlation and one spawn credit |
| A child whose Definition version the owner's Definition does not declare | Refused |
| A retry or timeout of child creation | No second child; no second debit |
| A child finishes | Its credit is not refunded |
| A child reaches a terminal state | Its result commits with routing to the owner, or a durable routing obligation |
| The owner is already terminal | A recorded terminal routing disposition; nothing reopens |
| A child fails | The owner does not fail by itself; its Runtime decides |
| Detachment without support, or without a named durable owner that accepted it | Refused |
| An owner ends with a live child | The declared parent-close disposition; an application owner kept; follow-up committed with the transition |
| Ancestry | No cascade cancellation, no immunity, no permission |
| Policy replaces a child | A new Execution, with causation and a new debit; credits never reset |
| A message is sent | Succeeds only on durable acceptance at the destination's mailbox |
| Full, terminal or refusing destination | No success |
| A message matching no dependency | Accepted; wakes nothing |
| A reply from a wrong peer, under a guessed ID, or a new reply after closure | Refused. An exact repeat of the accepted reply gets its stored answer |
| A request's expiry | Ends the requester's interest; proves nothing about the peer |
| Reading a child's output | Wakes nothing ([output](output.md#observation-sends-no-input)) |
