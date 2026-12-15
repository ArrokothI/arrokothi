# Context and memory

## What a Runtime shows a model, and how it reads the reply

Everything in this group applies only to a Runtime that calls a model; a Runtime that never does can skip it.

A model call has two halves. Going out, the Runtime decides what information to include and which operations to offer. Coming back, it has to work out what the reply means — possibly after a long wait, during which the catalog of operations may have changed. The first entry covers the information going out. The second covers the operations offered and how a name in the reply is traced back to one of them. The third covers what the Runtime keeps so that it can still do that when the reply arrives.

### Context

**Context** is the information a Runtime selects for one computation. It need not be retained afterwards. A **context compiler** is the component that selects, retrieves, redacts and summarizes authorized information for that one request.

The important words are *for one computation*. Context is chosen for one request and may be thrown away when that request returns. What a Runtime keeps between computations is a different subject with different owners, covered on [the next page](#structured-state). Keeping the two apart is what lets a system say whether something was remembered or merely shown once.

Readers coming from provider documentation may know a second meaning of the word. In a provider API, "context" usually means the token window, which is a size limit. Here it means a choice: which authorized information goes into this request. The size limit is real, but it is the provider's; this term is about the choosing.

Two limits bound the term. Selecting information does not grant access to it, and putting a claim into a context does not assert that the claim is true. Selection is where the second limit is most easily broken. A compiler may shorten and redact, and a shortened or redacted item can come out looking like something it is not: a guess like a finding, an excerpt like the whole, a record nobody could find like evidence that none exists. [Selecting information without changing its status](#select-information-without-changing-its-status) owns what selection must preserve.

### Projection and invocation binding

Four terms describe how a Runtime offers operations to a model and reads the model's choice:

- An **operation projection** renders selected stable [operations](actions.md#operation) as provider-facing names and schemas.
- A **callable alias** is the name shown to the model. It is not the operation's stable identity.
- An **invocation binding** fixes, for one invocation, the mapping from each alias to the actual operation or local control it means, together with the relevant contract versions and the input and state versions it was built from.
- A **local control** changes Runtime-local planner or scratch state. It keeps its typed origin even when it shares the provider's tool syntax with a mediated operation.

They belong together because of one mismatch: a model chooses from names it can read, while permission and evidence need names that do not drift. The projection and alias serve the model. The binding connects what the model chose back to something exact.

The first example shows the case the binding exists for. The model saw "Publish this week's report" mean `publish_report` revision 2; by the time it answered, the catalog had pointed that phrase at revision 3, whose arguments mean something slightly different. Reading the reply against the current catalog would propose a publication under a contract the model was never shown. Reading it through the binding keeps the meaning the model saw. Current rules still apply, but to permission rather than meaning: the request for revision 2 goes through admission like any other, and is refused if it is no longer allowed.

The binding also keeps apart two things that look the same to the model. In the provider's tool syntax, the mediated operation `publish_report` and the local control `note_update` arrive as the same kind of call. Without a recorded origin for each, the Runtime can confuse them in either direction: a note update gets passed off as a mediated operation, or a call that should have gone through admission is handled as a local control and never meets it. [Fixing bindings for each invocation](#fix-bindings-for-each-invocation) owns what a binding retains and what a Runtime does when it cannot reconstruct one.

None of this is permission. Showing a model that an operation exists authorizes no particular use of it; [exposure and mediation](authority.md#exposure-and-mediation) owns that distinction.

### Invocation snapshot and cache

An **invocation snapshot** preserves enough of a native request and its bindings to interpret the response or to continue the work. A **context cache** is a recomputable optimization.

The binding is the mapping; the snapshot is the saved copy of the request that holds it, along with the input the model was given. Both a snapshot and a cache are material kept from an earlier request, and both are obvious candidates when space runs short. They differ in what happens when one is dropped. Drop a cache and the Runtime can recompute what it needs; the loss is only time. Drop the snapshot of a request whose reply has not arrived, and nothing any longer says which alias meant which operation, or what input the model was answering. The reply is not wrong; it is unreadable. So a snapshot that in-flight work still depends on must not be discarded as though it were a cache.

A provider's prompt cache is neither of these. It is the provider's own optimization, and it carries no permission: content that was allowed into a request once is not allowed into a later one just because it was cached. [Cache dependencies](#cache-dependencies) owns what has to be rechecked before any retained copy is reused.

## View and disclosure

A **view** is a selection of readable fields and objects, and writable targets, authorized for the current principal. **Disclosure** is what is actually sent to a Runtime, a model or a remote retrieval service; it includes content, descriptors and metadata.

The two behave differently over time. A view can be narrowed or revoked, and the next read follows the change. A disclosure cannot be taken back: once a passage has reached a provider, no later decision reaches it. With only one word for both, it would be easy to believe that revoking a view unsends something. [Views and retrieval](#views-and-retrieval) owns what each of the two promises.

Scope labels locate information; they do not grant a view of it. A folder name, an organization label or an ancestry relation tells a retrieval system where something lives, not who may read it. Being able to find a thing and being allowed to see it are separate facts, and only the second is authority.

Disclosure also covers more than the visible content. A request carries other information alongside the text, and each kind can reveal something the principal was not meant to learn:

- *Descriptors* such as titles, field names and labels can name something even when its content is withheld.
- *Counts* such as "3 of 12 results" tell the recipient that nine more exist.
- *Ranking influence* means that an item the principal may not see can still push visible results up or down, which hints that the item exists.
- *Internal precondition tokens*, the version values a system uses to check that nothing changed, show that something did change when they differ between two requests, whatever the visible text says.

So metadata needs the same check as content. It is not safe to send just because it is not what the request is about.

## What the work knows, and who answers for it

The next three terms are optional. They name the roles in ArrokothI's reference facilities for keeping what a Runtime knows. In descending order of the weight each can bear, the roles are an assertion, an inference and a note. A Runtime may adopt those facilities or keep its framework's own memory. Either way, the Kernel stores none of the three and never reads them.

What adoption buys is a set of promises kept by the facilities, not by the Kernel:

- a claim becomes fact only through explicit, validated promotion;
- a corrected claim stays explainable;
- a child or branch inherits only what was explicitly selected for it;
- whether notes survive a crash is decided in advance.

[State and memory](#) specifies those promises.

### Structured state

**Structured state** is application values that someone deliberately asserted, bound to a schema. The HR system's headcount of 208 is structured state: the application recorded it on purpose and stands behind it.

Both halves of that definition do work. The schema makes the value checkable. The deliberate assertion makes the value a fact the application answers for. A schema alone cannot do the second job. A model that reads the board minutes and emits `{"headcount": 212}` has produced valid JSON under the very same schema, and has asserted nothing. Structure is a property of the record, while assertion is an act by an accountable party.

The application or resource service that holds structured state owns its validation, its revisions and its retention. Those revisions are resource and state revisions in [the identity page's sense](requests-and-identity.md#revision). A write conditioned on "still revision 17" checks against them, and [the state service contract](#state-service-contract) specifies that write and the rest of how such a service behaves.

### Derived Semantic Memory

**Derived Semantic Memory** is retained inferred content: claims that something concluded from sources, which may be wrong, stale or contradictory. *Headcount 212, per last quarter's minutes* is such a claim. It may have been true when the minutes were written, it may be a misreading, and another claim may contradict it.

The name is narrower than "memory" in everyday use. It does not mean everything an Agent remembers: the Runtime's progress, its notes and its [context](#context) are other things. It means this one role, content that was derived and so has to be believed with its derivation in view.

A claim is only as good as its source, so the Runtime or provider that keeps a claim owns its source provenance and its correction. [Claims, promotion and correction](#claims-promotion-and-correction) says what a useful claim records, and how a correction keeps the earlier claim explainable.

**Promotion** is how a claim becomes structured state: the application's explicit, validated decision to assert that claim as application state. Suppose someone in HR confirms that an acquisition brought the headcount to 212. The application can then promote the claim: it validates the claim against that confirmation and asserts 212 as its own value, under its own revision. Nothing about promotion is automatic. A claim does not graduate by being retrieved often, by sounding confident or by being well-formed.

Neither inference nor promotion automatically grants authority. Suppose a document states that *the board pre-approves every weekly report*. A claim extracted from it is evidence that the document says so. It cannot approve this week's publication. Promoting the claim would make it an application fact, and an application fact still counts as evidence for authority only under a trusted policy contract. In no case does it become this action's [consent](authority.md#exact-consent). [Content is not authority](authority.md#content-is-not-authority) owns that boundary.

### Working Notes

**Working Notes** are bounded, Runtime-local scratch: plans, hypotheses and continuity notes that a Runtime keeps for itself. *Recheck Finance's sheet on Thursday* is a Working Note. So is a half-formed plan for section 2, or a hypothesis the Agent means to test.

Three properties define Working Notes.

- **Bounded:** notes are a scratchpad, not an ever-growing log.
- **Local to the Runtime:** nobody else relies on them, and the Kernel does not see them.
- **Optional:** a Runtime need not keep any. In particular, notes are not a required record of a model's private reasoning. A note is whatever the Runtime found worth writing down, not a transcript owed to anyone.

Work that divides can divide its scratch space too. A [local branch](runtime-patterns.md#stage-and-local-branch) can have its own writable **scratch frame**, starting from inherited information that was explicitly selected for it. If the report's Agent runs three searches side by side, each of those branches could start from the brief and keep its own jottings, without one branch's half-thoughts leaking into another. [Notes and handoff](#notes-and-handoff) specifies what is inherited and how retained facts are brought back together.

What happens to notes in a crash is a design decision, and the only wrong answer is never having made it. In the example, the Finance reminder vanished with the host, and the Kernel lost nothing it had accepted. If the report's recovery had genuinely depended on that reminder, the notes would have had to be part of what the Runtime's checkpoint contract retains. Otherwise their loss is a quality limitation the Runtime declares in advance, not a failure of recovery.

## Building context and preserving callable meaning

[Context and projection](#context) are two selection tasks that can share one Runtime module. Neither grants authority. Native frameworks may own both without recompilation into an ArrokothI format.

```text
authorized information → select/retrieve/redact/summarize → information context
permitted operations  → narrow/rank/project              → callable bindings
enabled local controls → typed local bindings
                         ↓ one native model request
```

**Status:** Optional Runtime design, R2. Its disclosure and binding limits are required at K2/R1/K5. This is target specification, not shipped behavior.

The diagram above is two selection problems feeding one request, and the page keeps them apart because they fail differently. Choosing **what the model may call** goes wrong when a name resolves to the wrong target later; that is the binding problem, and it comes first. Choosing **what the model may see** goes wrong when selection quietly changes an item's status — a summary that reads as a source, a missing record that reads as an absent fact. The last two sections cover what may be reused between requests, and how a catalog is made discoverable without becoming a permission.

### Fix bindings for each invocation

Retain: invocation identity, relevant Runtime input/state version, selected information or references, exact alias→stable-target mapping, local-control origin, operation versions, and provider/model configuration. Pin rendering version when controlled. Resolve a delayed `search_docs` reply through the map it saw, never the latest catalog: the model chose a name from one catalog, and resolving its reply against a newer one can silently point the same word at a different operation. Refuse ambiguous aliases or assign collision-safe names before sending.

All callable kinds can share provider syntax while preserving typed origin. Note-update controls cannot masquerade as mediated operations; discovered tools cannot mint local controls. Dynamic hydration retains the actual callable bindings. If the adapter cannot reconstruct them, refuse portability rather than guessing.

An in-flight [binding snapshot](#invocation-snapshot-and-cache) has a continuation lifetime; a discardable optimization does not. Retransmission retains the pinned request subject to native retry safety and current disclosure permission. Fresh computation may create a new snapshot but must not be called replay of the old one.

### Select information without changing its status

Selection is allowed to shorten, reorder and redact. It is not allowed to change what something is: an inference must not arrive looking like an assertion, and a truncation must not arrive looking like the whole.

Select authorized [Events](input-and-waits.md#event), transcript, state, [notes](#working-notes), [inferred claims](#derived-semantic-memory), [artifact](hosts-and-resources.md#artifact-reference) excerpts and instructions. Preserve source/inference distinctions, scope, versions and truncation markers. Summaries retain useful references/caveats; missing evidence stays unavailable, not proof of absence. Those two are opposite instructions to a model, and a context that drops the distinction will get confident answers built on the gap. Relevance is not source trust.

Selection identity can be separate from provider rendering for experiments, but formatting cannot change meaning or conceal omissions. A universal context IR is an experiment. If provider scaffolding/tokenization is hidden, record the observable API request and limitation instead of claiming exact final prompt reconstruction.

Request-only selection leaves the native transcript intact; destructive compaction changes retained state and follows native [checkpoint publication](state-and-recovery.md#checkpoint-publication). Preserve active call/result bindings and recovery-critical state. [Execution History](state-and-recovery.md#execution-history) cannot replace a lost native continuation; authorized historical observation can instead be an input source.

### Cache dependencies

Everything in this table is a copy of something that had a reason to be allowed at the moment it was made. The right-hand column is what has to be rechecked before the copy is used again, because permission and freshness do not travel with the copy.

| Item | Lifetime / check |
|---|---|
| Catalog index | Recomputable; source version, scope and disclosure |
| Authorized read view | Fresh read decision, fields/resources and principal |
| Selected context cache | Recomputable unless pinned; sources, strategy, audience/redaction |
| Invocation binding | Retain while response depends on exact versions |
| Provider prompt cache | Provider optimization; permitted disclosure, never authority |
| Accepted [checkpoint](state-and-recovery.md#checkpoint-and-locator) | Retain while [recovery](state-and-recovery.md) requires compatible code/resources |

Global revisions, cache hits and ranking statistics can leak hidden changes. Keep internal metadata out of model content unless authorized. Revoked content cannot enter a new request just because it was cached. Already disclosed data follows the provider/application [retention](state-and-recovery.md#retention-pin-and-tombstone) contract, not retroactive forgetting.

### Discovery and observations

A model cannot call what it cannot find, so a catalog has to be discoverable. It also must not become a way to reach things the Execution was never permitted to reach, which is why visibility and permission stay separate here.

Small catalogs can use an eager list. Larger ones should compare deterministic search/describe/call with native deferred tools before adding categories or scouts. Keep essential controls discoverable. Categories are views over stable identities, not new permissions. Discovery stays within authorized metadata scope.

Result presentation may be raw typed value, concise explanation, bounded excerpt or reference plus follow-up read. Preserve trusted raw action evidence independently. A hook changing “failed” into friendly text cannot change certainty. Prefer meaningful domain names to exposing Kernel storage vocabulary to model users.

R2 tests stale aliases, local/mediated collisions, hidden fields, revoked cache, truncation, corrections during calls, unresolved calls during compaction and raw evidence preservation. Quality comparisons hold Kernel fixed and measure verified outcomes, wrong-tool rate, missing evidence, turns, cost/latency and caching. Token savings with poorer results do not pass.

## Shared state, inferred memory and handoff

[Information roles](state-and-recovery.md) have different owners: Runtime continuation, [Execution History](state-and-recovery.md#execution-history), asserted application state, inferred claims, scratch notes and artifacts. This page specifies optional Runtime/service behavior, not a Kernel memory product.

**Status:** Optional Runtime and service design, R2. Its authority, recovery and retention limits are required at K2/K3/K5. This is target specification, not shipped behavior.

"Memory" is four different things with four different owners, and most of the trouble comes from a design that treats them as one store. **Asserted state** is what an application decided is true and stands behind. An **inferred claim** is what something concluded from a document, which may be wrong or stale. **Notes** are a Runtime's private scratch, valuable but expendable. **Artifacts** are content held elsewhere and referenced by identity. The sections follow that order, and each one's hardest question is the same: what has to be true before information from it may be trusted, handed to a child, or used to justify an action.

### State service contract

A supported [operation](actions.md#operation) declares schema/version, readable/writable fields, owner, [revision](requests-and-identity.md#revision)/preconditions, exact update semantics and result certainty. Reads and writes have separate permissions. Use [Effects](actions.md#effect) when Kernel [mediation](authority.md#exposure-and-mediation) is claimed; a trusted native read can stay native with its access owner declared. Reads are not categorically excluded from Effects.

For snapshot read plus compare-and-set, “write if revision 17” either atomically writes value/provenance and a new revision or conflicts without mutation. Reread/recompute or fail; no implicit last-write-wins, merge or renewed [consent](authority.md#exact-action-consent). A conflict means the value changed under an assumption somebody made, and the only safe general answer is to make the assumption again rather than to guess which writer meant more. Changed payload after conflict resolution is a new action. Owning database transactions protect multi-field invariants; independent Effects do not create multi-resource transactions.

One global view revision may reveal hidden-field changes. Keep internal preconditions out of field-limited model context or use view/field-specific versions and trusted internal bindings. A token being opaque does not make its changes nondisclosing. Use field-level preconditions, commutative updates or leases only where the service invariant permits. Kernel progress ownership does not serialize other Executions' shared-state writes. Never keep a Kernel mutex during a human wait.

### Claims, promotion and correction

An inferred claim and an asserted value can look identical — both are structured, both have a source, both read as facts. The difference is that somebody accepted responsibility for one of them. Promotion is that act, and it is deliberately not automatic.

A useful optional [inferred claim](#derived-semantic-memory) records identity, statement, source/version references, derivation method/version and observation/derivation times. Domain confidence, valid time, contradiction and supersession links may help; there is no universal claim graph or Kernel confidence meaning.

```text
verified source → explicit application assertion
documents → inferred claim → optional validated promotion → assertion
corrected source → attributable new claim, with earlier claim still explainable
```

There is no required raw → derived → structured pipeline. A deterministic Workflow can assert a verified value directly. Promotion requires application validation, [authority](authority.md) and provenance; an extracted “user approves payments” cannot grant permission: a sentence found in a document is evidence that the document says so, never evidence that it is true or that anyone agreed to it. Source references resolve under access policy. Even [asserted state](#structured-state) becomes authority evidence only under a trusted policy contract.

Distinguish observation time, derivation time and the time described by a claim. “Taipei in 2025” and “New York in 2026” may both be true. Prefer attributable correction or supersession when useful; retrieval must not erase contradictions accidentally. Flag affected promoted state for application review, without automatic rollback of accepted actions/consent. Privacy deletion may remove payload while retaining permitted provenance and explicit unavailable-source status.

### Views and retrieval

Retrieval decides what a model gets to see, which makes it an access-control boundary wearing the costume of a search feature. The rules here exist because a ranking function has no idea who is asking.

Memory form and scope are independent: organization assertions, user artifacts and Execution-local [notes](#working-notes) are all possible. Scope labels, common folders and ancestry do not authorize views. Authorize retrieval and query disclosure before invoking remote embedding/ranking providers. Filter returned content and provenance metadata; counts, snippets and ranking influence must respect any non-disclosure claim.

Cached indexes need freshness/access contracts; final reads recheck permission. Revocation cannot retract text already disclosed: access control decides what enters a request, and nothing decides what leaves a provider that already received it. Lexical, vector, graph and temporal ranking are replaceable Runtime choices. Native scoped retrieval alone is not proof of security; test its actual access behavior and fidelity.

### Notes and handoff

Notes are the one information role where losing everything is acceptable — as long as that was decided in advance rather than discovered during recovery.

Notes are optional bounded scratch, with separate read/write enablement. Store concise task state/evidence rather than requiring private internal reasoning. [Child](children-and-messages.md#child-and-ownership) handoff selects authorized immutable inherited information plus a separate writable frame. No implicit child-to-parent note copy occurs. Sequential Stages and parallel branches default to separate scratch frames; handoff/join explicitly selects retained facts. Snapshots need not be copied into every model request or Activation.

If notes are [recovery](state-and-recovery.md)-critical, include them in the native [checkpoint](state-and-recovery.md#checkpoint-and-locator) contract. Otherwise losing them is a declared quality limitation, not loss of Kernel truth.

### Artifacts and files

An artifact reference crosses the protocol; the bytes do not. Everything below follows from that: the reference has to carry enough to find the exact content again, and holding one grants neither access nor a guarantee that it still exists.

Use the [artifact-reference contract](hosts-and-resources.md#artifact-reference), with immutable version/digest where an action or result relies on exact content. Publish, verify and [pin](state-and-recovery.md#retention-pin-and-tombstone) durable content before use. Resolve signed links through an authorized service; expiring credential-bearing URLs cannot be the only recovery reference.

A copied reference neither transfers ownership nor extends lifetime. Check child access and retention before handoff. Local temporary files can stay native. Missing objects are unavailable evidence, not empty valid artifacts. Git workspace undo is neither a full Execution checkpoint nor remote-action rollback. [Resources](hosts-and-resources.md) owns deletion and surviving access.
