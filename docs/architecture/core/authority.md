# Authority and consent

## Principal and authority

Admission asked whether a request is permitted. The next three sections define what "permitted" is measured against: who is asking, what bound applies, and when a human must decide.

A **principal** is an authenticated application identity — a user, a service, or an acting-on-behalf-of identity — with tenant or application scope where that applies. An Execution is not a principal. It holds an authority binding, which bounds what may be done *on behalf of* a principal. Confusing the two is how a page starts treating "this work" as "this person," and then wonders why late results addressed to an Execution ID cannot be treated as that person's consent.

**Authority** is the upper bound of Kernel-mediated operations and resources available to an Execution. **Policy** decides whether a concrete request is permitted now, and can only narrow that bound. A **grant** records authority and, when applicable, the constraints on passing it on.

Those three are not three words for permission. Authority is the ceiling. Policy is the present. A grant is the record. An Execution whose authority includes `publish_report` can still be refused today because policy has narrowed the allowed accounts, and a grant that is still on file is not therefore current permission — signatures authenticate origin, they do not prove that the bound still holds.

**Delegation** gives a child only what survives three simultaneous limits: what was requested for it, what the parent was allowed to pass on, and what current policy permits now. A parent that may publish to one account cannot give a child the power to publish anywhere by asking for it. The child gets that one account, or nothing. Being created by someone never by itself grants what the creator has. Ancestry is responsibility, not permission: owning a [child](children-and-messages.md#child-and-ownership) means remaining answerable for required work, not inheriting the parent's bound. [Checking the concrete request](#check-the-concrete-request) owns how those three limits are applied.

Permission is not one thing, either. Sending, inspecting, cancelling, delegating, reading, writing and impersonating are separate powers, and holding one says nothing about holding another. Knowing a correlation identifier is not permission to reply or settle. Holding a cursor is not permission to keep reading. A `user_id` that a model wrote authenticates nobody.

## Exact consent

**Exact consent** is one human's yes to one unchangeable action.

It binds four things at once, and a yes that is missing any of them is not this decision:

- the specific action — which Execution, which logical action;
- the exact request — validated arguments under a pinned operation version;
- the real-world targets — the account, resource, or content it will touch;
- the approval itself — who may approve, and how long the yes lasts.

Ordinary feedback is not that decision. Standing intent is not that decision. Approving "Plan A" need not approve its eventual recipient and payload. An editor writing "looks good" into the Execution's [mailbox](input-and-waits.md#mailbox) is input the Runtime must interpret; it is not a yes to `publish_report` against this draft, this account, this operation revision.

The gap this term exists to close is the gap between what a person was shown and what the adapter sends. Once the yes is given, the request is frozen: anything that changes what it means — different arguments, a different account, different content under the same name, a different operation revision, a default quietly filled in on the way out — makes it a different request, and a different request needs its own decision. [Exact action consent](#exact-action-consent) owns the full binding and the mutation rules, down to why a hash of the draft does not prove that anyone read the draft.

One yes covers one logical action — the logical action, not each physical attempt at it — and not the next action that happens to look the same. Whether a person approved an action and what then becomes of it are two different facts. Even with the yes in hand, the action can still be denied, [withdrawn](actions.md#withdrawal-and-compensation) or expire. Multi-approver policy is optional, not required for the idea to make sense.

A reply to a human input request is an observation, not this. Settling "which region should I search?" does not publish the report.

## Exposure and mediation

**Exposure** is filtered visibility of authorized operation metadata or callable choices. It is not a grant, and it is not a mandatory durable object. Showing a model that `publish_report` exists does not authorize any particular publication. A [Skill](runtime-patterns.md#skill-and-package) manifest that *requests* publication is still a request. Retrieved text, [working notes](context-and-memory.md#working-notes) and [inferred memory](context-and-memory.md#derived-semantic-memory) can influence what a Runtime proposes; they cannot supply grants, approvals or settlement facts. [Content is not authority](#content-is-not-authority) is the general form of this rule.

**Mediation** means the specific action path goes through Kernel admission and settlement. That is the path this page has been describing. It is also a narrower claim than it is often read as.

**Ambient native action** uses powers the Runtime's host or native system already provides — filesystem, network, a provider SDK, a subprocess. A Runtime that already holds those powers can publish without asking the Kernel at all. No Kernel decision stops such an action. Telemetry that observes it neither mediates it nor prevents it, and neither a model's refusal nor a log of a native call is evidence that anything was prevented.

Stopping ambient action takes one of two things, and they do not substitute for each other. Mediation, if the Runtime actually uses the mediated path. Physical [isolation](hosts-and-resources.md#isolated-execution), under a tested threat model, if the host must be prevented from acting even when the Runtime does not ask. A well-isolated Execution can still make an unmediated native call that isolation permits, and a well-mediated Execution may have no isolation at all. [Isolated Execution](hosts-and-resources.md#isolated-execution) owns that independence and [containment claims](hosts-and-resources.md#containment-claims) owns the evidence an isolation claim has to rest on. This page needs only the vocabulary: exposure is not permission, mediation is a path, telemetry is neither, and native action is outside the Kernel's verbs.

## Checking authority and binding exact consent

[Principals, authority and consent](#principal-and-authority) separate authenticated identity, a permission ceiling and a decision about a concrete action. This page owns their ordering; [actions](actions.md) owns attempts/results. The target does not select a universal token format, grant language or remote policy backend.

**Status:** Required Kernel contract. Introduced by K2.2; extended by K4 and K5. This is target specification, not shipped behavior.

Four questions in a fixed order, and a guard. **Who is asking** is settled at trusted ingress, before any content is read. **May they do this at all** measures the concrete request against the Execution's authority ceiling and the policy that narrows it. **Does a person have to decide this one** is exact consent, bound to an immutable action rather than to a plan. **What if permission changes while the request is in flight** is the ordering of revocation against admission. The last section is the guard the other four rest on: none of these answers may come from retrieved text or model output.

### Establish identity at trusted ingress

The application supplies service/acting-on-behalf-of principal, tenant/application scope and relevant relationship facts. Bind create/input/inspect/cancel, callback, restore and resource access to those facts. A model-generated `user_id`, correlation or resource ID cannot authenticate a caller or authorize settlement.

Send, inspect, cancel, delegate, read, write and impersonate are separate powers. Ownership ancestry is not the application's relationship graph. Return scoped refusals without disclosing hidden object existence. The Kernel copies the authenticated caller and its request as plain data at entry, after trusted ingress; a refusal of their shape discloses no Execution fact, and scoping still precedes any protected lookup or diagnostic. Trusted settlement ingress additionally checks the adapter, provider/account and original attempt, even after cancellation.

### Check the concrete request

Ingress settles who is asking. It does not settle what they may do, and the two must not be run together: an authenticated caller is not therefore a permitted one.

Authority is an upper bound; current application policy may narrow it. When grants are used, retain holder/delegator, operation/resource constraints, validity/expiry, delegability and policy provenance. Trusted records can suffice in one trust domain; signatures authenticate origin but do not prove current permission.

Delegate only the intersection of requested power, the parent's delegable bound and current policy. A parent that may email one address cannot give a [child](children-and-messages.md#child-and-ownership) the power to email any address by asking for it: the child gets that one address, or nothing. Retain the delegating dependency through grandchildren so revocation or narrowing affects future admissions. An explicitly surviving grant can outlive parent termination; its lifetime must be declared. Child budgets do not grant permission.

Overlapping policy rules need explicit semantics: additive allows combine only under the same policy contract; attenuation constraints intersect; explicit denies cannot disappear through a union. Source order must never decide the match by accident: if the answer depends on which rule file loaded first, the same request can be permitted on one worker and refused on another, and neither result is the policy anyone wrote. Unknown identities, resources/operations or unavailable required policy lead to refusal/hold, never ambient fallback. Concrete `check(request)` is fundamental; bulk enumeration is optional.

Descriptor [disclosure](context-and-memory.md#view-and-disclosure) is itself authorized before ranking or sending metadata to a model/search provider. A cached catalog or stale exposure view cannot authorize arguments. [Invocation bindings](context-and-memory.md) preserve alias identity separately from this decision.

### Exact action consent

Policy decides most requests without a person. A few actions are consequential enough that a human must decide this one — and the decision has to bind to the action that will actually run, not to the plan that produced it. Everything in this section exists to close the gap between what a person was shown and what the adapter sends.

Validate and normalize before requesting approval. Bind the decision to:

- Execution/principal scope and logical action ID;
- operation identity/[revision](requests-and-identity.md#revision) and fully validated [canonical](values.md#canonical-form) arguments;
- destination/account and resource revision or immutable content digest where meaningful;
- eligible authenticated approver, decision ID, validity and required approval policy.

Show the values that matter, drawn from that exact bound request. A publication approval should show the recipient and immutable draft, not just an Agent's reassuring summary. Large content needs an accessible preview plus immutable version/digest. A hash alone does not prove the person saw the content. The application owns the UI.

After approval, only meaning-preserving transport encoding is allowed. Changing arguments, account, resource content/version or operation revision requires new action and consent or refusal: an approval is evidence that a person agreed to one specific thing, and a request that has changed since is no longer the thing they agreed to, however small the change looks. Hidden defaults, coercions and argument-mutating hooks must not run after approval. Native output presentation cannot rewrite trusted evidence.

Approval state is separate from action disposition: an approved action can later be denied, [withdrawn](actions.md#withdrawal-and-compensation) or expire. Refusal closes the same dependency. Duplicate approval returns its original decision, and so does a later contrary decision: the first decision for one action under one contract is final, so a denial cannot later become an approval. Changing one's mind about an approved action is [withdrawal](actions.md#withdrawal-and-compensation), which is permanent for that action; reconsidering needs a new action. Concurrent approval/withdrawal has an ordered outcome. Approvers do not use a privileged alternate dispatch path. Consent normally covers one logical action, including safe physical retries while still valid, not all future equal-looking actions. Multi-approver policy is optional, not a K2 prerequisite.

### Order revocation against admission

Authority and consent are both decided at a moment in time, and the world does not hold still afterwards. A grant can be revoked, an approval withdrawn, a policy narrowed — possibly while a request is already on its way out. This section decides which of the two accepted decisions came first, because that is the only question the Kernel can actually answer.

Record the final policy/consent decision and attempt intent atomically under current [action-dispatch ownership](actions.md#admission-and-physical-action-attempt). Revocation accepted first blocks admission; an already admitted request may still execute after revocation. That asymmetry is not a gap to be closed later: once a request has left for a remote service, nothing the Kernel accepts afterwards can reach it. Recheck at a trusted gateway where possible, but no local transaction can recall a remote action. Every additional physical attempt needs fresh admission and valid consent.

Local accepted policy facts are immediately consistent with the last accepted store write. Remote policy is not instantly fresh merely because its API looks synchronous. Use a versioned decision checked at commit, serialize changes through an admission authority, or refuse the stronger ordering claim. Do not hold a database transaction across a remote policy call. K2 declares actual remote freshness; K0/K1 promises none.

For example, a user typing "wait, not that recipient" changes nothing on its own: it is ordinary input the Runtime may not read for another second, and the send may already be admitted. A correction message does not retract an action. To promise retraction, the application must withdraw the named pending action or invalidate its consent/resource binding before admission under this ordering. After admission, report “may have acted” and use reconciliation or compensation. Revoking action permission does not erase evidence; reconciliation reads require their own service authorization.

### Content is not authority

The three sections above describe where permission comes from. This one names everything that resembles permission but is not, because each of these routinely arrives inside an Execution looking authoritative.

Retrieved text, [notes](context-and-memory.md#working-notes), [inferred memory](context-and-memory.md#derived-semantic-memory), [Skill](runtime-patterns.md#skill-and-package) manifests and provider descriptions can influence proposals but cannot supply grants, approvals or settlement facts. [Asserted state](context-and-memory.md#structured-state) is policy evidence only under an explicit trusted policy contract. Login/OAuth can satisfy a prerequisite without widening authority. Credential refresh retains the intended account; account substitution needs a new decision.

Complete mediation claims require inspection of nested tools, fallbacks, subprocesses and shared credentials, plus [physical enforcement](hosts-and-resources.md#containment-claims). An LLM refusing a request and a log of a native action are not evidence of prevention.
