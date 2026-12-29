# Rules: acting on the outside world

This page states the exact decisions behind [chapter 4, Publishing the report](../04-publishing-the-report.md), and [chapter 12, The service may have published](../12-the-service-may-have-published.md): declaring an operation, accepting an Effect, admitting an action attempt, settling and reconciling it, retrying an action, withdrawing one, and keeping someone answerable for it.

## Terms

On this page, an *action* is Kernel-mediated work, unless a sentence calls it native. The *exact request* is what an action sends to the outside service: the operation, its version and its arguments. It is not a request that a caller sends to the Kernel, which [requests and identity](requests.md) covers.

| Term | Meaning |
| --- | --- |
| Operation | A named, versioned, pre-declared contract for one kind of Kernel-mediated work, such as `publish_report` ([chapter 4](../04-publishing-the-report.md)). |
| Effect | A proposal, carried in an [Outcome](../02-who-writes-the-report.md), for one Kernel-mediated action ([chapter 4](../04-publishing-the-report.md)). |
| Proposal key | The Runtime's stable local name for one Effect within its Activation. |
| Effect ID | The immutable identity of one logical action within its Execution. Acceptance binds it to the proposal key. It identifies no send. |
| Logical action | The immutable action record the Kernel creates when it accepts an Effect ([chapter 12](../12-the-service-may-have-published.md)). Its input never changes. |
| Intent | A logical action's accepted obligation to perform or route the work later. It is not evidence that the work ran. |
| Admission | The ordered decision that authorizes one concrete action attempt ([chapter 4](../04-publishing-the-report.md)). |
| Action attempt | One invocation of a logical action through a trusted adapter ([chapter 4](../04-publishing-the-report.md)). A [Runtime attempt](../10-two-workers-one-question.md), an effort to answer an Activation, is a different thing. |
| Trusted adapter | The deployment's code that holds the keys for an outside service and makes the calls the Kernel admitted ([chapter 4](../04-publishing-the-report.md)). |
| Admitting worker | The one [Kernel Worker](hosts.md#rules-for-process-roles) that may admit and send actions now. [Which worker admits and sends](#which-worker-admits-and-sends) states its rules. |
| Settlement | Accepting authenticated evidence about one action attempt, and recording its observation for the Runtime ([chapter 4](../04-publishing-the-report.md)). A refusal at [admission](#admitting-an-action-attempt) settles the intent itself, with no action attempt. |
| Reconciliation | Querying or inspecting existing external work, through a trusted path, to resolve uncertainty ([chapter 12](../12-the-service-may-have-published.md)). |
| Evidence revision | One accepted version of what is known about an action attempt ([kinds of revision](requests.md#kinds-of-revision)). |
| Action disposition | What has been decided about the action: it waits for approval, was denied, was withdrawn, was closed by a cancellation, or gets no more action attempts. It says nothing about what the outside service did. |
| Certainty | What is known about what happened outside: no action attempt, may have run, observed success, definite failure, or unknown. |
| Result validity | Whether the returned value satisfies the operation's result contract, even if the action ran. |
| Responsible owner | Who still owes settlement or a required result: this Execution, or another named durable owner that explicitly accepted it. An explicit policy decision can instead abandon it. Ending the Execution does neither. |
| Withdrawal | An explicit control that prevents future admission of a named action. The application applies it, or an Outcome of the Execution that proposed the action ([chapter 12](../12-the-service-may-have-published.md)). |
| Operator | A person the deployment allows to look after its running work, for example to cancel an Execution, stop further attempts at an action, or report what an action really did. Each of these is a [power](authority.md#terms) of its own. The word has nothing to do with an *operation*. |
| Compensation | A new authorized action intended to counter an earlier one ([chapter 12](../12-the-service-may-have-published.md)). |
| Factory-run program | A program that the factory's own code runs from start to end: its agent loop, its workflow steps, or the program that a [recipe](catalog.md#recipes) starts, such as the wizard's. A program that contains a developer's code, even as a script inside a [Skill](../14-inside-a-runtime.md), is not one. |
| Fixed argument | An operation argument that the [blueprint](../18-building-a-blueprint.md) sets. The agent fills in only the rest. |
| Limit on how often | How many actions of one operation one Execution may have at most. The [blueprint](../18-building-a-blueprint.md) sets it, for example two emails in one conversation. An operation without one has no such limit. |
| Preview | An Execution that tries out a [blueprint draft](../18-building-a-blueprint.md). [Simulating an action in a preview](#simulating-an-action-in-a-preview) states what becomes of its actions. |

## What a factory-run program and a trusted adapter hold

These are rules for the deployment and the factory, not a decision the Kernel makes.

- A factory-run program holds no key for an outside service, the model provider's included ([catalog rule 7](catalog.md#rules)).
- Trusted adapters hold those keys. They make the calls the Kernel admitted.
- Keys alone would not stop a service that needs none, such as an open web form. What stops it is that a factory-run program can act only by calling the tools declared for it:
  - the agent loop offers the model only the tools the blueprint declares, a workflow step calls only those, and each is a declared operation;
  - the agent loop may offer the model one control besides them: taking back an action that has not been admitted yet. It becomes a [withdrawal](#withdrawing-an-action) in the Outcome, and sends nothing;
  - the program of a recipe has no blueprint, and can use only the tools that its own Definition declares. The wizard's declares none;
  - the model calls the execution layer makes turn on none of the model provider's own tools, such as web search or code execution.
- So a factory-run program acts outside only through the operations that its blueprint, or its own Definition, declares.
- A trusted adapter sends the exact request that admission recorded.
- A factory-run program's model calls go through a gateway in the execution layer, which holds the model provider's key and meters the calls. They are the Runtime's own work, never Effects, and the Kernel never sees them. [Rules for spending caps](requests.md#rules-for-spending-caps) state what each call is charged against, and what happens when it does not fit.
- None of this covers any other program, such as a Runtime written by hand. One that holds network access can still act without asking. [Rules on exposure, mediation and native action](authority.md#rules-on-exposure-mediation-and-native-action) state what can and cannot stop that.

## Declaring an operation

**When it applies.** An operation is declared, before any Effect can name it.

**What the Kernel checks, in order.**

1. **The schema uses only enforced features.** Enforcement is a declared subset of the schema language. A schema may use only the features in that subset, plus annotations that constrain nothing. A schema that uses any other feature is refused when the operation is declared. It is never ignored or weakened.
2. **The version is new.** A declared version never changes. The same name and version with a different contract is refused. A changed contract needs a new version.

**What it commits.** The operation's contract, as one record under its name and version. The developer who declares the operation writes all of it. The Kernel can enforce some parts. For the others it relies on the developer:

| Part | What it says | Who makes it true |
| --- | --- | --- |
| Identity | The name, which stays the same across versions, and the version. `publish_report` stays `publish_report` when its schema changes | The Kernel. Admission, approval and evidence all point at this name and this version |
| Input and output schema | The shape of the arguments and of the result. `publish_report` takes the draft to publish and returns the page's address | The Kernel. It checks the arguments at admission and the result at settlement |
| Reason schema, optional | The shape of what the service says when it refuses, such as "10:00 is taken" | The Kernel. It checks the reason at [settlement](#settling-an-action-attempt) |
| What it touches | Whether carrying it out acts outside, only reads outside, or stays inside ([what an operation touches](#what-an-operation-touches)) | The developer. The Kernel cannot see what a trusted adapter does |
| Supported schema features | Which parts of that shape are enforced, and how strictly | The Kernel. Step 1 refuses a schema that uses anything else |
| Exact input meaning | What a valid-looking argument truly asks for. The argument that names the draft must name the exact draft the editor reviewed, not any string of the right shape | The developer. The Kernel sees only that an argument has the right shape. It cannot tell what the argument means to the service |
| Result certainty | What an action attempt can ever prove afterward: whether a definite failure is possible at all, or whether every failed action attempt stays unknown | The developer, who has to know the service. The Kernel relies on the declaration, and records no more certainty than it allows. An adapter's report that it [never started the send](#which-worker-admits-and-sends) is not limited by it |

The rules that follow from it:

- The Kernel never admits a call that has no operation contract. A person is never asked to approve one, and later evidence is never interpreted against one.
- Validation only decides whether an argument fits. It never fills in a missing field, coerces a value or rewrites the argument. So the argument admitted is exactly the argument proposed.
- A [fixed argument](#terms) is part of the proposal too. The tool the agent sees asks only for the arguments the blueprint left open. The Runtime adds the fixed values when it proposes the Effect, and admission checks each against the value the Execution's blueprint version fixed. So the request a person approves, and the request admitted, are the whole proposed request, fixed part included.
- Whether a property the schema does not name is refused is the schema's own declaration. A closed object refuses it.
- The certainty declaration fixes what evidence can establish about certainty. An operation with no safe query or retry can still establish success or failure through authenticated evidence from the original action attempt, even when it arrives late.
- Without trustworthy evidence, the result stays unknown, however the Kernel records it.
- An operation keeps its identity when it is shown under a friendlier label. The [tools a model is shown](../15-what-the-model-sees.md) may include `publish_report` as "Publish this week's report", and the caller still invoked `publish_report`.
- A [blueprint version](requests.md#creating-an-execution) pins the versions of the operations it uses, so a label cannot change meaning during an Execution ([W14](../../plan/withdrawn.md#w14)).

### What an operation touches

An operation is one of three kinds ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)):

| Kind | What carrying it out does | Example |
| --- | --- | --- |
| Acts outside | It changes something at an outside service | Sending an email |
| Reads outside | It changes nothing there, but its arguments leave the deployment | A web search |
| Stays inside | It sends nothing out. It calculates, or reads what the deployment itself holds | Working out how much material a wall needs |

- An operation whose contract does not name its kind counts as one that acts outside.
- Reading outside is not harmless. The text of a search can carry what a visitor wrote.
- The kind loosens none of the Kernel's checks. All three kinds go through [admission](#admitting-an-action-attempt), and policy can require a yes for any of them.
- Others use the kind: the factory, to decide [whether a tool needs a yes by default](catalog.md#factory-building-blueprints-level-3); a [preview](#simulating-an-action-in-a-preview), to decide what it simulates; and the list of [conversations that somebody has to see to](runtime-patterns.md#rules-for-the-fields-an-agent-collects).

**Cases.**

| Situation | Answer |
| --- | --- |
| A resource, a service or a Skill | None is an operation. A resource is acted on rather than called. A service is a private implementation behind selected operations. A [Skill](../14-inside-a-runtime.md) packages instructions. Treating any of them as an operation would put permission and evidence on the wrong object |
| One Activation proposes several operations, or many Activations name one operation over time | Both are allowed. The Activation is the exchange; the operation is the kind of work |
| An implementation later enforces more schema features | Allowed. A feature it does not enforce is refused, never approximated |

**Open choices.** The enforced subset of the schema language, and the validator that enforces it, belong to each implementation, which publishes both. Also open: whether an operation that does not act outside may get another action attempt after an unknown result, without the grounds that [retrying an action](#retrying-an-action) asks for. Until that is decided, the Runtime can propose it again, as a new action.

## Accepting an Effect

**When it applies.** An Outcome carries one or more Effects.

**What the Kernel checks.** The steps of [accepting an Outcome](exchange.md#accepting-an-outcome). They include the refusal of an Outcome that carries an Effect where the deployment supports none ([accepted intents are separate records](exchange.md#accepted-intents-are-separate-records)). Each Effect belongs to one of two families:

- An Effect that invokes a service or reads governed data names one operation's identity and pinned version. Its arguments are validated against that operation's schema. Each Effect names at most one operation.
- An Effect that asks a person for input, creates a child or sends a message uses its own shape and names no operation. [Children and messages](children.md) and [human input requests](waits.md#opening-a-human-input-request) own those shapes.

Admission, consent and settlement resolve through both the Effect and the operation it names.

**What it commits.** In the same decision as the progress that proposed them ([all of it or none of it](exchange.md#all-of-it-or-none-of-it)), for each accepted Effect:

- a logical action, with immutable input;
- its intent;
- its Effect ID, bound to its proposal key. The Runtime can name the Effect by that key, because the Effect ID does not exist until acceptance ([waiting for an Effect](waits.md#waiting-for-an-effect)).

The rules that follow from it:

- Until the Kernel accepts the Outcome, an Effect is only a proposal. It is not an obligation, a permission or a send.
- An accepted intent means that the action was asked for. Whether it may run is a later, separate decision: [admission](#admitting-an-action-attempt).
- When the Kernel closes an action without carrying it out, the same decision records an Event that tells the Execution, if it has not ended. That covers a refusal at admission, an approver's no, an expiry and a withdrawal. Otherwise a wait for the action could last without end. A [cancellation](lifecycle.md#cancelling-an-execution) closes actions too, but it has ended the Execution, so there is nobody left to tell.
- A crash between acceptance and the first action attempt leaves a recorded obligation, not a lost action. The Kernel knows the action was asked for. It does not know whether it happened.
- One Effect is one action. Effects in one Outcome are independent and have no order. They are not a transaction or a sequence, and no Effect implies a sibling. [Retrying an action](#retrying-an-action) says how a Runtime gets a real sequence.
- Logical IDs stop a repeated acceptance of the same Outcome from creating another action.
- An optional idempotency key chosen by the application can match proposals across Activations. It does so only under a declared principal, operation and resource, with immutable content and a declared expiry.
- Equal payloads alone never match. Two intentional purchases can be identical.

**Cases.**

| Situation | Answer |
| --- | --- |
| A Runtime calls the service natively and reports the call afterward | Not a Kernel-mediated action. No later report turns a native call the Kernel never saw into one |
| The Runtime produces draft 3 | Draft 3 is an [Emission](../06-the-team-follows-along.md), output the Runtime produced, and the Kernel admits nothing for it. Asking the publication service to publish draft 3 is the Effect |
| A read of governed data | It can be an Effect, admitted and settled like any other ([state service contract](runtime-patterns.md#rules-for-shared-state)). Not every read must be one. A read the deployment leaves native stays native, with its access owner declared, and no rule on this page applies to it |
| A question to a person, a child or a message forced into an operation | Never. Each binds facts an operation schema has no place for: who may answer, who stays answerable for the new work, what counts as send success |
| A replaced Runtime attempt submits an Outcome that carries an Effect | Refused with the rest of that Outcome. The [attempt token](exchange.md#rules-for-the-attempt-token) fences the whole acceptance, Effect intents included |

**Open choices.** None.

## Admitting an action attempt

**When it applies.** The Kernel is to authorize an action attempt for an accepted intent: the first action attempt, or any later one.

**What the Kernel checks, in order.**

1. **Only an accepted intent.** No proposal, and nothing of a refused Outcome, reaches an adapter ([accepted intents are separate records](exchange.md#accepted-intents-are-separate-records)).
2. **The operation and its input,** for an Effect that names an operation. Effects that ask a person, create a child or send a message have their own checks ([children and messages](children.md), [human input requests](waits.md#opening-a-human-input-request)).
   - The operation, at the version named, must be one the Execution's [Definition](../01-starting-a-report.md) declares. A blueprint version pins its operations' versions ([W14](../../plan/withdrawn.md#w14)). Any other operation is refused, even one the deployment knows and the Execution's authority covers.
   - An unknown operation, invalid input or an unsupported schema construct is refused before the trusted adapter is invoked.
   - An action that changes a fixed argument is refused ([decision of 2026-12-19](../../plan/roadmap.md#what-version-1-promises)).
   - An action beyond the [limit on how often](#terms) is refused, before anybody is asked for a yes ([decision of 2026-12-26](../../plan/roadmap.md#what-version-1-promises)). The Kernel counts the Execution's other accepted actions of the same operation. It leaves out those that closed without an action attempt, and those known to have failed. So an action that still waits for a yes counts, and so does one whose result is unknown. A further action attempt at the same action adds nothing to the count.
   - A refusal here settles this one intent and discards no other ([accepted intents are separate records](exchange.md#accepted-intents-are-separate-records)).
   - An action refused here makes no action attempt, and never will.
3. **Authority, policy and consent.** The action must lie within the Execution's [authority](../05-the-editor-approves.md), be permitted by current policy, and carry exact consent where current policy or the Execution's Definition requires it. [Checking a concrete request](authority.md#checking-a-concrete-request) and [binding exact consent](authority.md#binding-exact-consent) own these checks and their refusals.
   - An action waiting for a person's yes has made no action attempt, and costs none while it waits. Its case is open, not closed.
   - When the yes arrives, admission carries on from this step.
4. **Commit before sending.** The Kernel records the final policy and consent decision and the action attempt atomically ([ordering a revocation against admission](authority.md#ordering-a-revocation-against-admission)).
   - If the Kernel accepted a withdrawal or a revocation first, or the action expired first, nothing is admitted ([withdrawing an action](#withdrawing-an-action)).
   - If the Kernel accepted a cancellation of the Execution first, nothing is admitted ([cancelling an Execution](lifecycle.md#cancelling-an-execution)).
   - A worker that is no longer the [admitting worker](#which-worker-admits-and-sends) records nothing and sends nothing.
5. **Send.** The worker that admitted the action attempt has the trusted adapter send the exact request that the admission recorded, within the [time limit on starting a send](#which-worker-admits-and-sends). An action that a preview [simulates](#simulating-an-action-in-a-preview) is never sent.

**What it commits.** Together, before the send:

- the final policy and consent decision;
- the action attempt record: the adapter and operation version, the account or resource, the policy and consent decision, the exact payload, the action attempt's identity and its admission order.

The rules that follow from it:

- The record is written before the send. A crash between the two still leaves evidence that something may be running in the world.
- A recorded action attempt does not mean the request reached the service. Admission cannot prove that the far end received it.
- Admitted work whose send or result was lost may have executed. A missing response is evidence the Kernel did not get, never evidence that the service did not act. It is never turned into definite failure.
- Admission decides whether this action may run now. An Execution allowed in general to publish is not thereby allowed to publish this draft to this account under today's policy.
- A person's standing willingness to approve publications is not a yes to this one.

### Which worker admits and sends

- One worker at a time admits actions. The database ensures it, for example with a lock that ends when the worker's connection ends. An admission commits only while its worker holds that lock.
- This limits who admits, not how much runs at once. An admission is one short database transaction. After it, the admitting worker can have many sends under way at the same time. How many Runtimes work at the same time does not depend on it either.
- Only the worker that admitted an action attempt sends it, and it sends it once. Sending again is another action attempt, with an admission of its own ([retrying an action](#retrying-an-action)).
- The next admitting worker may find an action attempt with no recorded result. It treats the result as unknown and [reconciles](#reconciling-an-unknown-result) it. It never sends that action attempt.
- The lock cannot stop a send. A worker can freeze after the admission, lose the lock, wake up and still send. So a service that has no record of the action does not prove that the action will not happen. It is proof only when the earlier send can no longer arrive.
- Starting a send has a time limit, counted from the admission. The deployment sets it, for example to one minute. Time during which the worker was frozen or its machine was asleep counts too.
  - Just before it sends, the trusted adapter checks the limit. If the limit has passed, it sends nothing and reports that.
  - The report proves that this one action attempt did not run and never will. It is the adapter's own knowledge, so it holds whatever the operation's contract says about the service's answers. It says nothing about other action attempts.
  - The limit makes a late send rare, not impossible. A worker can still freeze between the check and the send.
- The [attempt token](exchange.md#rules-for-the-attempt-token) plays no part here. It says which Runtime attempt may answer an Activation, not who may send an action.

### Simulating an action in a preview

An Execution is a [preview](#terms) from its [creation](requests.md#creating-an-execution) on, and stays one ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)).

- In a preview, the Kernel simulates each action whose operation acts outside or reads outside. Steps 1 to 4 come first, as for any action. So what would be refused in earnest is refused here too.
- In place of the send, the Kernel gives the answer itself, in the same decision as the action attempt. The answer is a success, with a simple value of the shape that the contract promises.
- So no worker ever has such an action to send, and no wrong setting of a worker can send it.
- The record says that the action was simulated. It proves nothing about an outside service.
- Whoever runs the preview decides in everybody's place, also in the visitor's. The exact request says that it is simulated. So such a yes never covers a real action.
- An operation that stays inside is really carried out. Nothing leaves the deployment, and the preview shows the real result.
- The builder can choose real sends when creating a preview. That choice is fixed at creation too. Nothing is simulated then, and each action needs the yes it would need in earnest. The builder stands in only for the visitor.
- Lists of work that people look after leave out the previews that simulate. A preview that sends for real is listed like any other Execution, because its actions can end as unknown too.

**Cases.**

| Situation | Answer |
| --- | --- |
| A3's Effect proposes `publish_report` with draft 3, and policy requires the editor's exact consent | No action attempt yet. The action waits, costs nothing, and continues when the yes arrives |
| Wednesday 09:00: the editor approves draft 3, to the internal site, under `publish_report` version 2 | Admission passes. The Kernel records the action attempt, and then the trusted adapter calls the publication service |
| The blueprint requires a yes for an action, and policy does not | Held until the yes arrives. Policy can ask for more than the blueprint does, never for less |
| An Effect changes an argument the blueprint fixed | Refused at step 2. No action attempt is made |
| The blueprint allows one email in a conversation, and the agent proposes the same email again while the first waits for a yes | The second is refused at step 2. The person is asked once |
| One Outcome proposes more emails than the limit has room for | As many as fit go on, and the others are refused. Effects in one Outcome [have no order](#accepting-an-effect), so which ones go on is not promised |
| An Effect names an operation the Execution's blueprint version does not declare | Refused at step 2, even if the deployment knows the operation and authority covers it |
| The Execution fails while one of its actions still waits for a yes | The action stays open, and a later yes can still lead to its admission, under the policy of that moment. A Runtime that does not want this withdraws the action in the Outcome that proposes `fail`. A cancellation instead [closes the action](lifecycle.md#cancelling-an-execution) |
| The service refuses the request after the send | An observation the Runtime can handle, not necessarily the Execution's failure |
| An agent in a preview proposes an email | It is checked like any other, and waits for a yes where one is required. Whoever runs the preview gives it. Then the Kernel answers, and no email leaves |
| The process dies between the record and the send | The record remains. The action may be running. The next admitting worker reconciles it and does not send it |

**Open choices.** Which other answers a simulation can give, such as a failure.

## Settling an action attempt

**When it applies.** Evidence about an action attempt reaches the Kernel through trusted settlement ingress.

**What the Kernel checks, in order.**

1. **Authenticate the evidence** against all of these: the adapter, the provider, the account, and the original action attempt. This holds even after the Execution was cancelled. A correlation, resource ID or `user_id` written by a model cannot authorize settlement ([establishing who is asking](authority.md#establishing-who-is-asking)).
2. **Validate** the evidence's schema and identity.
3. **Answer a repeat.** Evidence carries a request key. A repeat follows [answering a repeated request](requests.md#answering-a-repeated-request) ([W11](../../plan/withdrawn.md#w11)).
   - Changed content under the same evidence identity is a conflict, whatever request key it carries.
4. **Keep contradictions.** When trusted reports contradict each other, the Kernel keeps all of them and flags reconciliation. It never lets the last write win.
   - A provider's sequence number does not make an untrusted report authoritative.
5. **Commit** the facts below.

**What it commits.** Together, as one decision:

- the evidence, as a new evidence revision;
- the action's state, with an action observation for the Runtime;
- the result Event;
- any readiness that Event creates. [Wait rules](waits.md#which-events-can-end-a-wait) apply when the Event is accepted at its destination.

The rules that follow from it:

- Admission is the last point at which the Kernel controls anything about the action. From settlement on, the Kernel records what can be established, including that nothing can.
- Settlement keeps four dimensions apart: action disposition, certainty, result validity and responsible owner.
- An implementation need not store a cell for every combination. It must never collapse two of them into one field that cannot tell them apart.
- On the certainty axis, unknown is an answer. It is not a failure, and not a gap to fill with a guess.
- Until something proves otherwise, a lost admitted action attempt may have executed. Waiting longer does not settle that.
- An agent's confident summary of what happened is text the Runtime produced, not evidence from the service.
- Work that was admitted and never confirmed either way is unknown.
- A denial with no action attempt is not evidence of external failure.
- Stopping further action attempts changes the action disposition and leaves certainty where it was. An [operator](#terms)'s "stop trying" says what this Execution does next, not what the service did.
- Acknowledging an unknown observation changes neither certainty nor the responsible owner. The work is still owed ([accepting completion](lifecycle.md#accepting-completion)).
- A malformed result can coexist with proven external success when the adapter tells them apart. Otherwise the uncertainty stays.
- Raw evidence is kept apart from what the model is shown.
- A definite failure can carry the service's own reason, such as "10:00 is taken", where the operation's contract declares a shape for it ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)). The action observation hands it to the Runtime, so an agent can offer another hour.
  - A reason that does not fit that shape is left out of the observation. The failure stands.
  - The reason is what the service wrote. It reaches a model as [the service's words](runtime-patterns.md#telling-the-systems-words-from-other-peoples), never as an instruction.
  - An adapter's own note about a failure is for the people who look after the deployment. The Runtime does not get it.
- A provisional status need not create a business Event unless something subscribed to it.

**Cases.**

| Situation | Answer |
| --- | --- |
| Wednesday 09:00: the publication service returns the page's address | The Kernel settles the action attempt as published, and records the result as an Event for week 37 |
| The service confirmed the action ran, and the value it returned is unusable | Observed success with an invalid result. Neither fact justifies a blind new action attempt |
| The attempt was settled as unknown, and the service's own answer arrives late | It is settled like any other evidence: a new evidence revision, and an Event for the Execution. The earlier unknown stays in the record. No reconciliation was needed |
| An appointment service answers that the hour is taken | Definite failure, with the service's reason. Asking for another hour is a new action, with its own yes where one is required |
| Nobody can tell whether the action ran | Unknown. That does not justify a blind new action attempt either |
| Evidence arrives after the Execution failed or was cancelled | It updates the original action record and its responsible owner. The Execution does not reopen, and its terminal result stays |

**Open choices.** None.

## Reconciling an unknown result

**When it applies.** An action attempt's certainty is unknown, or trusted reports about it disagree.

**What the Kernel checks, in order.**

1. **The path is trusted and authorized.** Reconciliation reads need their own authorization from the service ([ordering a revocation against admission](authority.md#ordering-a-revocation-against-admission)).
2. **It asks; it never acts again.** Reconciliation queries or inspects the existing work. It never sends the action again to find out.
3. **Commit** what it found.

**What it commits.**

- When it finds the answer: a new immutable evidence revision and a new action-observation Event. Evidence the Runtime already acknowledged is never edited.
- When trusted reports still disagree: all of them stay, and so does the disagreement.
- When no reliable query exists: the result stays unknown, and the Kernel escalates it to the application.

The rules that follow from it:

- Only trusted evidence can turn unknown into observed success or definite failure. It arrives in one of two ways: reconciliation finds it, or the original action attempt's own answer arrives late and is [settled](#settling-an-action-attempt).
- Elapsed time, an agent's prose or absence in a weakly consistent read cannot establish success or failure.

### What a person can report

Sometimes only a person can find out, by looking in the service's own records. A person with the [power](authority.md#establishing-who-is-asking) to settle this action gives one of three answers ([decision of 2026-12-24](../../plan/roadmap.md#what-version-1-promises)). The Kernel records it as new evidence, with who gave it and what they looked at:

| The answer | When it is right | What the Kernel records |
| --- | --- | --- |
| It happened | The service's records show the action | Observed success |
| The service rejected it | The service's records show that it refused the request. So the action did not happen, and no longer can | Definite failure, where the operation's [contract](#declaring-an-operation) says that one can be proven. Otherwise the result stays unknown |
| Nobody can tell | Neither of the above. That includes not finding the action, because a send may still arrive ([which worker admits and sends](#which-worker-admits-and-sends)) | The result stays unknown. The duty is [abandoned](lifecycle.md#terms), so the Execution may complete, and the action gets no more action attempts |

- Each answer creates an Event that tells the Execution, if it has not ended.
- No answer sends anything. If the work is still wanted, the Runtime proposes a new action, with its own yes where one is required. After "nobody can tell", the first action may have happened after all, so a new one may do the same thing twice.
- Evidence that arrives later still updates the record. If it contradicts the person's answer, both stay ([settling an action attempt](#settling-an-action-attempt)).

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 12's variation: the adapter's call to the publication service times out | The action attempt is settled as unknown. If reconciliation later finds the page, it adds an evidence revision saying it was published. The unknown the Runtime already saw stays as it was |
| No reliable query exists, and a person looks for the email in the service's own records and does not find it | They answer "nobody can tell". The result stays unknown, and the Execution no longer has to account for it. Not finding the email never becomes "it was not sent" |
| Two trusted reports disagree | Both stay. A record that quietly resolved the disagreement would look certain and not be |

**Open choices.** None.

## Retrying an action

**When it applies.** A further action attempt at the same logical action is considered.

**What the Kernel checks, in order.**

1. **Retry of uncertain work is safe.** When an earlier action attempt's result is not known, a retry needs either provider-enforced idempotency valid for both this request's provider deduplication scope and its window, or reliable proof that the earlier action attempt did not run and no longer can ([which worker admits and sends](#which-worker-admits-and-sends)). Otherwise there is no retry.
   - A key in the Kernel's own database is not provider deduplication. It can stop this Kernel from sending twice. It cannot stop the provider from acting twice on two requests that both arrived.
   - The provider's promise covers a send only if the send arrives within the window. So a retry on that ground is refused once too little of the window is left, counted from the admission of the first action attempt. What must be left is at least the [time limit on starting a send](#which-worker-admits-and-sends) plus the longest time the adapter waits for an answer.
   - A send that starts in time can still arrive after the window, because its worker froze or the network was slow. Then the provider can act twice. Nothing here prevents that rare case ([accepted on 2026-12-24](../../plan/roadmap.md#what-version-1-promises)).
2. **Same arguments.** A retry keeps the logical action's identity. Changed arguments make a new action.
3. **Fresh admission.** Every further action attempt goes through [admission](#admitting-an-action-attempt) again, with valid consent ([ordering a revocation against admission](authority.md#ordering-a-revocation-against-admission)).

**What it commits.** A new action attempt record under the same logical action, through admission.

The rules that follow from it:

- Retrying a local computation is free. Retrying an action may do an external thing twice, and no Kernel bookkeeping can undo the second one.
- For "reserve, then charge, then publish", the Runtime proposes the charge only after the reservation's result, and the publication only after the charge's result.
- The failure of a second action cannot roll back the first. Recovering from it is compensation, and nothing here performs one on its own. Where one service can do both things together, [one tool for both](runtime-patterns.md#good-practice-for-actions-that-belong-together) avoids the problem.

**Cases.**

| Situation | Answer |
| --- | --- |
| The editor's approval has expired by the time a retry is allowed | Admission checks current consent. The expired approval does not cover the retry |
| The first email's answer was lost, and the provider's window is nearly over | No retry on the provider's promise. The result stays unknown until it is [reconciled](#reconciling-an-unknown-result) or a person [reports](#what-a-person-can-report) |
| A worker freezes between recording an action attempt and sending it, and wakes hours later. Meanwhile the next worker's retry has sent the email | The first worker's adapter finds the time limit passed and sends nothing. There is one email |
| A retry starts in time, but the network delivers it after the provider's window has ended | The provider no longer knows the key, and can send a second email. The Kernel cannot take it back |
| A retry with changed arguments | A new action, with its own admission and consent |
| Compensation for an action that happened | A new authorized action ([withdrawing an action](#withdrawing-an-action)) |

**Open choices.** None.

## Withdrawing an action

**When it applies.** A named action is to be stopped, in one of two ways:

- **The application** applies an explicit control: it withdraws the action, or invalidates the consent or the resource it rests on.
- **The Execution's own Outcome** carries a withdrawal of an action it proposed earlier ([decision of 2026-12-22](../../plan/roadmap.md#what-version-1-promises)).

**What the Kernel checks, in order.**

1. **Who may withdraw it.** The application needs the [power](authority.md#establishing-who-is-asking) for this control. An Outcome needs no further permission and no person's yes, because a withdrawal can only stop something. But it can name only an Effect that:
   - an earlier Outcome of the same Execution proposed, named as [a wait names one](waits.md#waiting-for-an-effect);
   - names an operation. A question to a person, a child and a message have rules of their own.

   Any other name refuses the whole Outcome.
2. **Which decision the Kernel accepted first,** the withdrawal or an admission ([ordering a revocation against admission](authority.md#ordering-a-revocation-against-admission)).
   - *The withdrawal.* It atomically prevents every admission and records the refusal. The action never runs. A yes that was already given no longer counts, and [a later one is refused](authority.md#recording-an-approvers-decision).
   - *An admission.* The action may still happen. Nothing the Kernel accepts afterward can catch a request already on its way to a remote service. The application's withdrawal stops every further action attempt. The Kernel cancels the one under way only where the provider supports it, and still treats the action as possibly executed. An Outcome's withdrawal changes nothing about the action.

**What it commits.** If the withdrawal came first: the withdrawal, the refusal, and the Event that tells the Execution. An Outcome's withdrawal commits these with the rest of that Outcome. If an admission came first: for the application's withdrawal, no further admission of the action; for an Outcome's, only the answer that it came too late. Such an Outcome is still accepted, with everything else in it. The evidence of an existing action attempt always stays.

The rules that follow from it:

- **The Execution is told either way, by an Event about the action.** It says that the action was withdrawn, or it is the action's own result, "unknown" included. A Runtime that has to know names the action in its next [wait](waits.md#waiting-for-an-effect).
- **One Outcome can withdraw an action and propose another in its place.** The two stay independent. The new action has its own admission, and needs its own yes where one is required. It is accepted even if the withdrawal came too late, so both actions may happen, unless a [limit on how often](#terms) leaves no room for the new one. A Runtime that must not risk that withdraws first, waits for the answer, and only then proposes the new action.
- Only an explicit control can promise retraction. An ordinary correction is input. It cannot retract an action, invalidate consent, or count as a second person's yes. Whether a message is a correction is for the Runtime to judge. The Kernel never withdraws an action because of a message.
- An action that expires before admission is closed. An expiry after the send does not prove the action did not run.
- A wait deadline is a separate clock, and says nothing about either ([the three clocks](waits.md#rules-for-the-three-clocks)).
- Stopping an action leaves the original action attempt's evidence in the record. Evidence that arrives later updates that record without reopening the Execution.
- Compensation is not a rollback of external history. A retraction notice is a second publication, not the unpublishing of the first.
- Compensation goes through admission like any other action, and can fail like any other action.
- Application or [Workflow](../14-inside-a-runtime.md) saga policy decides whether to compensate. The Kernel never invents a compensating Effect because the original one settled badly.

**Cases.**

| Situation | Answer |
| --- | --- |
| The editor writes "actually, don't publish" into week 37's mailbox | Ordinary input. The agent may not read it for a while, and the send may already be admitted |
| An email with a visitor's phone number waits for a yes, and the visitor writes "wait, my number is wrong" | The message ends the agent's wait. One Outcome withdraws the email and proposes a corrected one, which needs its own yes |
| The first email was admitted just before that Outcome is accepted | The withdrawal comes too late, and the first email may go out. The agent gets its result. The corrected email still waits for its own yes. If the blueprint allows only one email, the corrected one is refused instead, and the agent can say so |
| The agent does not notice that the message was a correction | Nothing is withdrawn. The first email goes on waiting, and a person can still say no |
| The provider supports cancelling a sent request | The Kernel may cancel the action attempt. The action may still have gone through |

**Open choices.** None.

## Who answers for an action

**When it applies.** From the acceptance of an action until a known disposition is accounted for.

**What the Kernel checks, in order.**

1. **A known disposition, accounted for.** Then the responsibility ends.
2. **Otherwise, an explicit change.** A named durable owner explicitly accepted responsibility, or an explicit policy decision abandoned it. A person whom policy allows to settle the action makes that decision by answering ["nobody can tell"](#what-a-person-can-report).
3. **Otherwise this Execution still answers for it.** Ending the Execution changes nothing about that.

**What it commits.** Nothing by itself. A change of responsible owner, or an abandonment, is an explicit decision of its own.

The rules that follow from it:

- An operator's "stop trying" changes the action disposition or the responsible owner. It does not change external truth.
- Acknowledged unknown evidence cannot satisfy [completion](lifecycle.md#accepting-completion).
- After failure or cancellation, the Kernel keeps the work's evidence and its owner in the application ([ending with work outstanding](lifecycle.md#ending-with-work-outstanding)).
- An implementation may refuse arbitrary [detachment](children.md#detaching-a-child). Failures still need an application reconciliation owner.

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 8's variation: the publication result is still unknown when the agent proposes completion | Week 37 still answers for it. It can complete only after a named durable owner accepts the duty, or policy abandons it |

**Open choices.** None.

## At a glance

| Situation | The Kernel's answer |
| --- | --- |
| A call with no operation contract | Never admitted, never shown for approval, its evidence never interpreted |
| A schema that uses an unenforced feature, or a declared version with a different contract | Refused when the operation is declared |
| An Outcome proposes an Effect | A proposal only. Accepting the Outcome creates a logical action and its intent, with the progress |
| Several Effects in one Outcome | Independent actions, in no order |
| Unknown operation, invalid input or unsupported schema construct | Refused before the adapter is invoked; no action attempt, ever |
| An action changes a fixed argument | Refused at admission |
| An action beyond the blueprint's limit on how often | Refused at admission, before anybody is asked for a yes |
| An action names an operation its blueprint version does not declare | Refused at admission |
| Outside authority or current policy | Refused at admission ([authority and consent](authority.md)) |
| Consent required and not yet given | The action waits; no action attempt, no cost |
| Admission passes | The decision and the action attempt record commit, then the adapter sends |
| A worker that is no longer the admitting worker tries to admit | Records nothing, sends nothing |
| An action attempt that another worker admitted, with no recorded result | Reconciled, never sent |
| A send that would start too long after its admission | The adapter sends nothing, and reports that this action attempt did not run |
| Withdrawal, revocation, expiry or cancellation accepted before admission | Nothing admitted |
| An action in a preview acts outside or reads outside | Checked like any other, then answered by the Kernel. Nothing is sent, unless the builder chose real sends when creating the preview |
| A service refuses and says why | Definite failure, where the contract allows one. The Runtime gets the reason if the contract declares its shape |
| Send or result lost | Unknown: it may have executed. Never relabeled as failure |
| Exact repeat of evidence | [Answering a repeated request](requests.md#answering-a-repeated-request) |
| Contradictory trusted reports | All kept; reconciliation flagged |
| Reconciliation finds the answer, or the service's own answer arrives late | A new evidence revision and action observation; nothing edited |
| No reliable query | Stays unknown; escalated to the application |
| A person reports on an unknown result | It happened, the service rejected it, or nobody can tell. Not finding the action proves nothing |
| A further action attempt after an uncertain one | Only with provider idempotency for its deduplication scope and window, or proof the earlier one did not run and no longer can. Not on the provider's promise once too little of the window is left. Every further action attempt needs fresh admission with valid consent |
| Changed arguments, or compensation | A new action |
| An Outcome withdraws an action it proposed earlier, before any admission | The action never runs. A replacement in the same Outcome is a new action, with its own yes |
| The application withdraws an action after admission | The action may still execute; no further action attempt; the one under way is cancelled only where the provider supports it |
| An Outcome withdraws an action after admission | Too late: nothing changes, and the action's result still comes |
| An action closes without an action attempt | An Event tells the Execution, if it has not ended |
| Late evidence after failure or cancellation | Updates the action record and its owner; the Execution stays ended |
| An operator says "stop trying" | The disposition or owner changes; certainty does not |
