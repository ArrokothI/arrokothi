# Actions on the outside world


The [Kernel](execution.md#kernel) records what has been accepted about an [Execution](execution.md#execution). This page names the terms that appear when that Execution asks the world to do something — publish a report, read governed data, create a child, put a question to a person — and the terms that appear when it produces output that is not a request at all. On these pages, **action** means Kernel-mediated work unless a sentence explicitly qualifies it as native.

Each term is defined here and nowhere else. How they interact is specified elsewhere: [authority](authority.md) owns the order in which permission is checked, [actions](#) owns how an accepted request becomes an attempt and then evidence, and [output](observing.md) owns how produced content becomes available to read. This page says what the pieces are.

## A first example

Return to the weekly report. The Runtime has drafted it. Drafting happened inside the Runtime: model calls, files, whatever the application chose. None of that asked the Kernel to do anything in the world.

Publishing is different. The application controls a publication service, and it wants the Kernel to mediate the send — to check that this Execution may publish, to record that it asked, and to retain whatever evidence comes back. The Runtime cannot do that by calling the service on its own and reporting the call afterwards. A native call the Kernel never saw is not a Kernel-mediated action, and no later story about it becomes one.

So the Runtime proposes, in its [Outcome](exchange.md#outcome): please publish this draft. That proposal is an **Effect**. It points at a named **operation** that already exists — `publish_report` — because the Kernel cannot admit, and a person cannot approve, a request that has no stable contract. The Outcome also carries the saved progress and a wait for the publication result. None of this is true yet. An Outcome is still a proposal.

The Kernel accepts it as one decision. The progress and the request are now accepted together: there is a **logical action** with an **intent** — an obligation to try the publication, not evidence it ran. Before anything is sent, **admission** checks the request against the Execution's **authority**, current **policy**, and, if the operation requires it, a human's **exact consent**. A **physical action attempt** may then go out through a trusted adapter. **Settlement** records what is known about that attempt, along four dimensions that must not be collapsed into one status field.

Two further terms qualify the middle of that story. **Exposure** is showing a model that `publish_report` exists; it is not permission to publish. **Mediation** is the path going through admission and settlement; a Runtime that already holds network access can still publish without asking, and no Kernel decision stops that. After a request exists, **withdrawal** can prevent a future attempt, and **compensation** can try to counter one that already happened — a retraction notice, not an undo of the first publication.

The last section is about what is not an action at all. The draft itself is an **Emission**: output the Runtime produced. Making it available to read is an **output obligation**. Sending it to a channel is a separate mediated action.

The terms below follow that order. The same report is the running example.

- **What can be asked** — [Operation](#operation), then [Effect](#effect).
- **What acceptance creates** — [Logical action and intent](#logical-action-and-intent).
- **Permission to try, and trying** — [Admission and physical action attempt](#admission-and-physical-action-attempt).
- **Evidence of what happened** — [Settlement and reconciliation](#settlement-and-reconciliation).
- **Who may act, and when a person must** — [Principal and authority](authority.md#principal-and-authority), [Exact consent](authority.md#exact-consent).
- **What the path is, and is not** — [Exposure and mediation](authority.md#exposure-and-mediation).
- **After a request exists** — [Withdrawal and compensation](#withdrawal-and-compensation).
- **What is not an action** — [Emission, result and output obligation](observing.md#emission-result-and-output-obligation).

## Operation

An **operation** is a named, versioned, pre-declared contract for one kind of Kernel-mediated work. The Kernel will not admit a request, a person will not be asked to approve one, and later evidence will not be interpreted, against a call that has no such contract.

Pre-declaration is the property that makes the rest of this page possible, and it is worth saying why a name invented at the moment of the call would not do. Admission has to measure a request against a bound that already exists. Consent has to bind to arguments whose meaning is already fixed. Settlement has to interpret a result through a certainty rule that was declared before anyone needed it. A contract invented in the Outcome that proposes the work would let the Runtime choose, at the last moment, what "publish" is allowed to mean. The operation has to exist first.

The contract has five parts, and they answer five different questions:

1. **Identity.** The stable name across every revision, so `publish_report` remains `publish_report` when its schema moves from revision 2 to revision 3. Admission, approval and evidence all point at this name plus a pinned [revision](requests-and-identity.md#revision).
2. **Input and output schema.** The shape of arguments and results: `publish_report` takes `{ reportRef }` and returns `{ publishedAt }`.
3. **Supported schema features.** Which parts of that shape are actually enforced, and how strictly. Enforcement is a declared subset of the schema language: a schema may use only the features the subset enforces, plus annotations that constrain nothing, and a schema that uses any other feature is refused when the operation is declared, never ignored or weakened. Validation only decides whether an argument fits. It never fills in a missing field, coerces a value or rewrites the argument, so the argument admitted is exactly the argument proposed. Whether a property the schema does not name is refused is the schema's own declaration: a closed object refuses it.
4. **Exact input meaning.** What a valid-looking argument truly asks for. `reportRef` must name the exact reviewed revision, not any string of the right shape.
5. **Result-certainty behavior.** What an attempt can ever prove afterwards: whether "definitely failed to publish" is even reachable, or whether every failed attempt stays [unknown](#settlement-and-reconciliation).

The middle two parts are the ones a reader is most likely to skip, and they are the ones that do the work. A schema check only confirms shape. A human approving the action needs the meaning behind a valid shape, which is why [exact consent](authority.md#exact-consent) binds the validated arguments and not the plan that produced them. And the certainty declaration determines what evidence can establish on settlement's certainty axis, one of its four dimensions. An operation with no safe query or retry can still establish success or failure through authenticated evidence from the original attempt, even if it arrives late. Without trustworthy evidence, the result remains "unknown," however the Kernel records it.

A model chooses from names it can read. Permission and evidence need names that do not drift. So an operation keeps its identity when it is shown under a friendlier label. A [projection](context-and-memory.md#projection-and-invocation-binding) may display `publish_report` as "Publish this week's report," but the caller still invoked the same operation. That matters because the label can change between requests, while a late reply must still resolve to the operation the caller actually saw, not to whatever the catalog offers under that label now.

Nearby contracts are easy to confuse with an operation because they also have names. A [resource](hosts-and-resources.md#resource-binding-and-attachment) is acted on rather than called. A [service](runtime-patterns.md#service-and-interaction-template) is a private implementation behind selected operations. A [Skill](runtime-patterns.md#skill-and-package) packages instructions rather than exposing a call. None of those is an operation, and treating any of them as one would put permission and evidence on the wrong object.

Operations and [Activations](exchange.md#activation) vary independently. One Activation can propose many operations. Many Activations can name the same operation over time. The Activation is the exchange; the operation is the kind of work.

Part 3 is where an operation declares its own enforcement, because that is a property of the operation. The subset itself, and the validator that enforces it, belong to an implementation, which publishes both; this repository's are in [BASELINE](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#operation-contract-k22a). An implementation may enforce more features later, but a feature it does not enforce is refused, not approximated.

## Effect

An **Effect** is a proposal for one Kernel-mediated action, carried in an [Outcome](exchange.md#outcome).

"One" is load-bearing. Three Effects in one Outcome are three independent requests, not a transaction and not an order. Proposing "reserve, then charge, then publish" in a single array says only that three requests are wanted; it says nothing about sequence, and nothing about one depending on another. An Effect never implies a sibling. How a Runtime gets a real sequence instead, and why the failure of the second cannot roll back the first, belongs to [retrying an action](#retrying-an-action).

Not every Effect points at an [operation](#operation). Two families exist, and mixing them is how a page starts treating every request as a service call.

Invoking a service and reading governed data do point at an operation. The proposal names the operation's identity and pinned revision, and its arguments are validated against that operation's schema. Each Effect points at at most one operation; many Effects over time can point at the same one. The rest of this page — admission, consent, settlement — resolves through both the Effect and the operation it named.

A read is not exempt from any of this. A read of governed data can be an Effect like any other, admitted and settled the same way, and [the state service contract](context-and-memory.md#state-service-contract) is explicit that reads are not excluded. What it does not say is that every read must be one. A read the deployment chooses to leave native stays native, with its access owner declared, and is then outside this page's verbs entirely.

Requesting [human input](children-and-messages.md#message-request-and-correlation), creating a [child](children-and-messages.md#child-and-ownership) and sending a [message](children-and-messages.md#message-request-and-correlation) use their own shapes instead, and point at no operation. A person is not a service. A child is not a function call. A message is not an invocation. Each of those binds facts an operation schema has no place for — who is eligible to answer, who remains answerable for the new work, what counts as send success — and [communication](children-and-messages.md) owns those bindings. Forcing them through an operation schema would flatten them into argument fields.

An [Emission](observing.md#emission-result-and-output-obligation) is not an Effect. Output is something the Runtime has produced. An Effect is something it wants done. The draft of the report is an Emission; asking the publication service to send it is an Effect. Collapsing those two would make "I wrote this" look like "please publish this," and the Kernel would then try to admit a request that was never made.

A **proposal key** is the Runtime's stable local name for that proposal within the Activation. Acceptance binds it to an **Effect ID** — the immutable logical request identity within the Execution. The Effect ID is not the identity of a physical send. A wait registered in the same Outcome may refer to the proposal by its local key, because at the moment the Outcome is submitted the Effect ID does not yet exist.

Until the Kernel accepts the Outcome, the Effect is only a proposal. Nothing about it is an obligation, a permission or a send. [Outcome acceptance](exchange.md#outcome-acceptance) is the decision that turns it into the next term.

## Logical action and intent

A **logical action** is the immutable action record created when an Effect is accepted. An **intent** is an accepted obligation to perform or route specified work later. It is not evidence that the work already ran.

The gap between those two is the whole point of having both words. Accepting the Outcome commits the Runtime's [progress](state-and-recovery.md#progress) and this intent in one decision. A crash between that acceptance and the first attempt therefore leaves a recorded obligation rather than a lost request. The Kernel still knows that publication was asked for. It does not yet know whether publication happened.

That is also why progress and requested actions have to agree, and why [Outcome acceptance](exchange.md#outcome-acceptance) takes all of it or none of it. [The Outcome entry](exchange.md#outcome) shows what an intent accepted without its progress would cost; the reverse matters here, because it is the one that leaves an action unaccounted for. Progress that decided to publish, with no intent recorded: the Runtime believes it asked, and nothing will ever try. The request exists only inside continuation data the Kernel does not read, so there is nothing to admit, nothing to settle, and nothing for [completion](lifecycle.md#completion-is-an-accounting-check) to notice is missing.

An intent is a request that now exists. Whether it may run is a later, separate question. That question is admission.

## Admission and physical action attempt

**Admission** is the ordered decision that authorizes a concrete attempt under the Execution's [authority](authority.md#principal-and-authority), current policy, and required [consent](authority.md#exact-consent). It records that intent under current dispatch ownership, meaning the current right to send this particular action. A **physical action attempt** is one invocation of that logical action through a trusted adapter.

An accepted intent is a request that exists. Admission is whether that request may run *now*. The two must not be run together. An Execution that is allowed, in general, to publish is not therefore allowed to publish this draft to this account under today's policy, and a human's standing willingness to approve publications is not a yes to this one.

Admission can precede sending, and it cannot prove receipt at the far end. The attempt is therefore recorded before the adapter sends, so that a process dying in between still leaves evidence that something may be running out in the world. What is missing afterwards is a receipt the Kernel did not get, never proof that the service did not act — and treating absence as failure is how a system comes to retry a payment it cannot see.

Dispatch ownership for an action is fenced independently of the Runtime's [writer epoch](exchange.md#writer-epoch). The Runtime attempt that proposed the action and the action dispatch that performs it are two different efforts, with two different fences. The writer epoch fences the whole of an Outcome acceptance, so a stale Runtime Outcome cannot sneak a second intent through by arriving after a replacement attempt has taken over the exchange.

**Action-dispatch ownership** is the right to admit and send actions in one dispatch domain. A domain has one owner at a time, and its dispatch epoch says which. Only an explicit takeover of dispatch advances that epoch: time, an adapter's report and an admission's answer never do. An admission tried under a superseded epoch records nothing and sends nothing. An attempt admitted before the takeover stays recorded under its own epoch, and its send may already be on its way. <!-- OPEN(implementation): what a dispatch domain is, and how ownership and its epoch are represented. The architecture fixes only one owner per domain, an epoch that only an explicit takeover advances, and no admission record or send under a superseded epoch. The in-process binding's choice, recorded in BASELINE #admission-k22b: one domain per coordinator, an integer epoch, and the owner as a capability object compared by identity; durable and cross-process ownership is not settled there. An implementation that settles the domain or the representation: record its answer here as that implementation's choice, with a pointer to where it is written down, and leave this marker in place. Only a later decision to fix them architecturally deletes it. open-choices.md §4 -->

Admission also keeps the line between *a request exists* and *something went out to the world* crisp. A request refused at validation never crosses that line: no attempt is made, and none ever will be. A request parked waiting for a human yes has not crossed it either, but its case is open rather than closed — it is waiting, not half-sent, and it costs no attempt while it waits. If the yes arrives, admission carries on from there and an attempt can go out. Past the line, a service's own refusal — it will not publish to that account — is an observation the Runtime can handle, not necessarily the end of the Execution. [Admission and sending](#admission-and-sending) lists what refuses on which side, and [authority](authority.md) owns the ordered permission check itself.

Whoever runs the dispatch loop is a deployment role, not a Kernel concept: Kernel correctness depends on the dispatch fence, not on who holds it. What is decided is that admission is a Kernel decision, that it records the attempt before the send under current action-dispatch ownership, and that a recorded attempt does not mean the request reached the service.

## Settlement and reconciliation

After an attempt, the Kernel needs evidence of what happened. It gets that evidence in one of two ways, and they are not interchangeable.

**Settlement** accepts authenticated evidence for a particular action attempt and records its observation for the Runtime. **Reconciliation** queries or inspects existing external work through a trusted path to resolve uncertainty. Reconciliation is not blind re-execution. When the answer to "did the publish run?" went missing, reconciliation asks the service, rather than publishing again to find out. Publishing again to find out is how a report appears twice.

What settlement records has more than one axis. Keep four dimensions distinct:

| Dimension | Meaning, on the report |
|---|---|
| Request disposition | The fate of the request itself: waiting for approval, denied, withdrawn, or no more attempts |
| Attempt evidence / certainty | What is known externally: no attempt, may have run, observed success, definite failure, unknown |
| Result validity | Whether the returned value satisfies the result contract, even if the action ran |
| Responsibility / obligation | Who still owes settlement or required results: this Execution, another named durable owner that explicitly accepted it, or an explicit policy decision to abandon it — which ending the Execution does not by itself make |

These are conceptual dimensions, not a mandated enum cross-product. An implementation is not required to store a cell for every combination. It is required not to collapse any two of them into one field that cannot tell them apart.

Collapsing any two loses a real fact. "The service confirmed it ran" and "the value it returned is unusable" can both be true of one publication, and an application must act differently on each. Stopping retries moves the disposition and leaves the certainty exactly where it was: an operator's "stop trying" says what this Execution will do next, not what the service did. Acknowledging an unknown observation changes neither the certainty nor the obligation — the Runtime has seen the uncertainty, the work is still owed, and [completion](lifecycle.md#completion-is-an-accounting-check) will not accept "we noted that we do not know" as accounting.

On the certainty axis, **unknown** is an answer, not a failure, and not a gap waiting to be filled in with a guess. Until something proves otherwise, a lost admitted attempt may have executed. Waiting longer does not settle that. Neither does an Agent writing a confident summary of what it believes happened: the summary is text the Runtime produced, not evidence from the service. The Kernel records what it knows, including that it does not know.

What can change an unknown is authorized reconciliation. It changes it by adding rather than editing: a new evidence revision, and a new observation for the Runtime, with the evidence the Runtime already acknowledged left as it was. [Settlement and refinement](#settlement-and-refinement) owns those rules, including what to do when two trusted sources disagree — which is to keep the disagreement, because a record that quietly resolves it looks certain and is not.

Denial without a physical attempt is not evidence of external failure either. Work that was admitted and never confirmed one way or the other is unknown, not a coin flip weighted towards success.

## Withdrawal and compensation

Two controls apply after a request exists, and they act on different things. One acts on the request's future. The other acts on the world the request already changed.

**Withdrawal** is an explicit control preventing future admission of a named request. It is something the application applies to that intent, which is exactly what a correction message is not. An editor writing "actually, don't publish" is ordinary input: the Runtime may not read it for another second, and the send may already have been admitted. Ordinary correction cannot retract an action, invalidate consent, or count as a second person's yes. A promise of retraction has to come from an explicit control — withdrawing the named request, or invalidating the consent or resource binding it rests on.

Whether that promise can be kept is therefore a question of order, and [ordering revocation against admission](authority.md#order-revocation-against-admission) owns it: the Kernel asks which of the two decisions it accepted first, because that is the only question it can actually answer. Win that race and the request never runs. Lose it and the request may still execute, because nothing the Kernel accepts afterwards can catch a request already on its way to a remote service. Cancelling the attempt at that point — where the provider supports cancellation at all — still leaves an action that may have gone through, and so does an expiry that lands after the send rather than before it. A wait deadline expiring is a different clock again, and says nothing about any of this.

**Compensation** is a new authorized action intended to counter an earlier one. It is not rollback of external history. A retraction notice is a second publication, not the unpublishing of the first. Compensation goes through admission like any other action, and can fail like any other action. [Retrying an action](#retrying-an-action) owns how it sits against retry and changed arguments. Application or [Workflow](runtime-patterns.md#workflow) saga policy owns whether to attempt compensation; the Kernel does not invent a compensating Effect because the original one settled badly.

What neither control can do is unsay a send, and that is the gap [responsibility](#settlement-and-reconciliation) exists to cover: stopping a request leaves the original attempt's evidence on the ledger, and evidence arriving later updates that ledger without reopening the Execution.

## From accepted Effect to external evidence

An accepted [logical action](#logical-action-and-intent) has immutable input. [Admission](#admission-and-physical-action-attempt) authorizes a physical attempt; [settlement](#settlement-and-reconciliation) records what is known. K2 introduces these mechanisms; a profile that supports no [Effects](#effect) refuses them at [Outcome](exchange.md#outcome) validation.

**Status:** Required Kernel contract. Introduced by K2.1–K2.3. This is target specification, not shipped behavior.

One accepted intent travels through four stages, and the page follows them in order: **admission and sending** turns a request into at most one authorized attempt; **retrying** decides when a second attempt is safe, which is rarely; **settlement** records what can be known about an attempt that already happened; and **withdrawal** covers the request that should not run, or should stop being this Execution's problem. The thread running through all four is that the Kernel is recording what it knows, not what it hopes — an action whose result never came back stays unknown, and unknown is a disposition, not a failure.

### Admission and sending

```text
accepted intent → operation/input validation → current policy and consent
                → recorded attempt admission → trusted adapter sends exact request
                → authenticated evidence, action observation, result Event/readiness
```

Sending starts from accepted intents only: no proposal, and nothing of a refused Outcome, can reach an adapter, and each physical attempt is its own record under the intent it serves. Unknown [operations](#operation), invalid input and unsupported schema constructs refuse before executor invocation. A business refusal is an observation the Runtime can handle, not necessarily Execution failure. Waiting for [consent](authority.md#exact-consent) consumes no physical attempt. [Authority](authority.md#order-revocation-against-admission) owns the final ordered admission.

An attempt records adapter/operation [revision](requests-and-identity.md#revision), account/resource, policy/consent decision, exact payload, attempt identity and admission order. That record is written before the send, so that a crash in the middle leaves evidence that something may be running out in the world. Admitted work with a lost send/result may have executed. Do not turn absence of a receipt into definite failure: the receipt is evidence the Kernel did not get, not evidence the service did not act.

Logical IDs prevent repeated Outcome acceptance from creating another action. An optional application idempotency key can bind proposals across [Activations](exchange.md#activation) only under a declared [principal](authority.md#principal-and-authority)/operation/resource scope, immutable content and expiry contract. Equal payloads alone do not deduplicate: two intentional purchases can be identical.

### Retrying an action

Retrying a local computation is free. Retrying an action means possibly doing an external thing twice, and no amount of Kernel bookkeeping can undo the second one.

Retry uncertain work only with provider-enforced idempotency valid for the scope/window or reliable proof of non-execution. A key in the Kernel's own database is not provider deduplication: it can stop this Kernel from sending twice, but it cannot stop the provider from acting twice on two requests that did arrive. Physical retries retain logical identity and recheck authority/consent. Changed arguments form a new action; compensation also forms a new authorized action.

An array of Effects is independent unordered intent, not a transaction or execution sequence. Proposing three Effects together says only that three requests are wanted, not that they run in that order or that any of them is conditional on another. For “reserve → charge → publish,” propose charge only after reserve's result, and publication only after charge's result. Failure of action 2 cannot roll back action 1; recovering from that is [compensation](#withdrawal-and-compensation), and nothing here performs one on its own.

### Settlement and refinement

Admission is the last point at which the Kernel controls anything. From here on it is a recorder: something happened, or may have happened, and the job is to write down what can actually be established about it, including that nothing can.

Authenticate evidence against adapter/provider/account and original attempt. Validate its schema and identity. Exact duplicates return their original [receipts](requests-and-identity.md#acceptance-boundary-and-receipt); changed content under the same evidence identity conflicts. Retain contradictory trusted reports and flag reconciliation rather than choosing last-write-wins. Two trusted sources disagreeing is a real fact about the world that someone needs to resolve; picking the later one hides it and produces a record that looks certain and is not. Provider sequence numbers do not make an untrusted report authoritative.

Settlement commits evidence, action state, the result [Event](input-and-waits.md#event) and applicable [readiness](input-and-waits.md#readiness) together. [Wait rules](input-and-waits.md) apply at destination acceptance. Provisional status need not generate a business Event unless subscribed to.

Unknown may later refine to observed success or definite failure through authorized reconciliation. Append a new immutable evidence revision and action-observation Event; do not edit one the Runtime already acknowledged. A malformed result can coexist with proven external success when the adapter distinguishes them; otherwise keep uncertainty. Preserve raw evidence independently of model-facing presentation.

For example, “payment succeeded, receipt body is malformed” differs from “we cannot tell whether payment ran.” Neither justifies blindly submitting a new payment.

### Withdrawal and remaining responsibility

Two different things can be true of a request nobody wants any more: it has not run and can still be stopped, or it may have run and can only be accounted for. Withdrawal addresses the first. Nothing addresses the second, which is why responsibility outlives it.

[Withdrawal](#withdrawal-and-compensation) before admission atomically prevents future admission and records refusal. If admission already won, attempt cancellation only where supported, and still treat the action as possibly having executed. Expiry before admission closes the request; expiry after send does not prove non-execution. Wait expiry is a separate clock.

Every accepted action retains responsibility until a known disposition is accounted for or ownership changes explicitly. An operator's “stop trying” changes disposition or responsibility, not external truth: it is a decision about what this Execution will do next, not a discovery about what the service did. Acknowledged unknown evidence cannot satisfy [completion](lifecycle.md#completion-is-an-accounting-check).

Late authenticated evidence after [failure/cancellation](lifecycle.md#cancellation-order) updates the original ledger and responsible owner, without reopening the Execution. Without a reliable query, the ledger retains the result as unknown and escalates to the application; elapsed time, Agent prose or weakly consistent absence cannot establish success or failure. Refusing arbitrary detachment is compatible with the minimal release, but failures still need an application reconciliation owner.
