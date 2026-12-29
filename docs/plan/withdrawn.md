# Withdrawn claims

These are claims the [architecture](../architecture/README.md) used to make and no longer does. Each one was removed from its page because it is unrealistic, defends a threat the architecture disclaims, belongs to the earlier JavaScript implementation, or no longer has a use. A claim that is still wanted but not yet built is not here: it stays on its page, and the [roadmap](roadmap.md) says when. So are ideas kept to be tested later, such as child supervision and ArrokothI's own Agent and Workflow implementations.

The links point at the pages as they stood before the withdrawal, at commit `7314009`. The triage that produced this list is in [the claim review](../research/2026-12-claim-review.md); the row numbers below are its IDs.

A withdrawn claim comes back only if a user story needs it, or an imported component reaches it through a named seam, and the owner agrees.

## Defences against hostile code in the same process

**W1. Live-object capture defences** (row 51). The Kernel metered the capture of live objects, guarded prototypes and intrinsics, copied `Uint8Array` roots, and re-encoded every field through a second validator. Sources: [values.md fixed limits](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L197), [canonical bytes](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L287), [in-process value capture](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L354), [Outcome acceptance](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/execution-cycle.md#L91), [compatibility and migration](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/recovery.md#L69).
*Why:* these defend against hostile JavaScript running in the same process, a threat the architecture disclaims, and in-process checks cannot contain such code anyway. *Instead:* the Kernel validates one owned snapshot of each value it accepts.

**W2. Timing-indistinguishable refusals** (row 4). Refusals for a hidden object and a missing object had to be indistinguishable even by response time. Sources: [creation.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/creation.md#L113), [identity.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/identity.md#L202).
*Why:* database lookups and scheduling make exact timing equality unachievable. *Instead:* the refusal itself stays uniform in content.

## Rules tied to JavaScript

**W3. JavaScript string identities** (row 9). Activation IDs accepted any JavaScript string, including empty strings and lone surrogates, compared by exact UTF-16 code units. Source: [identity.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/identity.md#L87).
*Why:* the core is written in Python, and the rule only described what a JavaScript string can hold. *Instead:* minted identifiers must round-trip unchanged through every control and replay.

**W4. The `void` delivery callback** (row 10). A first-report-wins callback recorded each delivery, using an `undefined` return, bounded diagnostics and Promise handling owned by the Driver. Sources: [execution-cycle.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/execution-cycle.md#L49), [integration.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/integration.md#L7).
*Why:* `void` assignability, thenables and UTF-16 truncation are JavaScript concerns, and the remaining motive was hostile same-process code (see W1). *Instead:* nothing; [W9](#w9) withdrew the delivery report itself.

**W5. Fixed value limits** (row 50). Every value root had fixed limits: 65,536 scalars per string, 4,096 entries per container, depth 32 and 1 MiB, with an 8 MiB adapter cap. Sources: [values.md fixed limits](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L174), [canonical bytes](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L313).
*Why:* no story needs these particular numbers, and the string-length check counted JavaScript code units. *Instead:* values stay bounded and limits are checked before a value is expanded; the numbers are implementation configuration.

## Authority machinery

**W6. Delegation by intersecting powers** (row 28). Delegated authority was the intersection of the requested, delegable and current powers, and kept revocation dependencies across generations of delegation. Source: [authority.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/authority.md#L21).
*Why:* it serves many services delegating to one another; nothing imported can carry it without a new relationship model, and no story needs it. *Instead:* the backend checks who may approve and who may inspect. A policy engine such as Cedar is a later import.

**W7. Ordering remote policy changes against admission** (row 31). A policy change made in a remote service could be ordered against admission only through a checked version or a shared decision authority. Source: [authority.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/authority.md#L50).
*Why:* it exists for a remote policy service, which version 1 does not have; even with one, a revocation can land between the remote check and the local commit. *Instead:* withdrawal of consent recorded in the same database is ordered by its transaction.

## Process records of the first attempt

**W8. Gates, status ledger and package inventory** (row 60). Support was tracked through the earlier gate list, a status ledger and a private package inventory. Sources: [README.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/README.md#L85), [evidence.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/evidence.md#L49).
*Why:* those records describe the first implementation, archived in [arrokothi-2026](https://github.com/ArrokothI/arrokothi-2026), and cannot establish what the Python implementation does. *Instead:* the [roadmap](roadmap.md) holds version scope. The rules on how to report a move of code as progress went the same way on 2026-12-30: they were about the work on ArrokothI's own code, not about ArrokothI.

## Simplified by the owner's review (2026-12-19)

The owner accepted six simplifications after an architecture review. Each keeps the guarantee and drops machinery that a database transaction or one standard mechanism already provides. Sources point at the pages as they stood at commit `47620fa`.

<a id="w9"></a>**W9. Delivery reports.** The Driver reported, through a one-use reporting capability, whether a hand-off reached the Runtime; the first report won, and late reports were filed against their own delivery. Source: [rules/exchange.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/rules/exchange.md#reporting-a-delivery).
*Why:* by its own rules a report changed nothing: no state, no permission to resend. It was logging. *Instead:* a Driver logs hand-offs like any other operational event.

<a id="w10"></a>**W10. Writer epoch, submission authority and attempt envelope as three concepts.** An ordered epoch fenced stale attempts, a separate Kernel-issued proof showed the submitter was the current attempt, and an envelope carried both. Source: [rules/exchange.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/rules/exchange.md#who-may-answer-an-activation).
*Why:* one secret token does both jobs. *Instead:* each Runtime attempt gets an unguessable **attempt token**, replaced on takeover. The Kernel accepts a fresh Outcome only with the current token, never exposes it to inspection, and stores only its hash, so it survives a Kernel restart. This closes `OPEN(K3.2)`.

<a id="w11"></a>**W11. Separate request identities and six kinds of receipt.** Request keys, Input IDs, Creation request IDs and lookup keys each had their own rules, and six named acceptance boundaries each issued their own receipt. Source: [rules/requests.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/rules/requests.md).
*Why:* they are one idempotency rule applied to different requests, and developers already know that rule from payment APIs. *Instead:* every request that changes state carries a request key. The Kernel keeps who sent it, what it targets, the key, a fingerprint of the content and the response. A repeat gets the stored response; a different fingerprint is a conflict; the record is kept for a published period. The record of accepted decisions is the audit evidence.

<a id="w12"></a>**W12. Operating profiles with storage that may not survive a restart.** Many rules held "if the deployment's storage survives the restart", and deployments published a profile saying whether it did. Source: [core/hosts-and-resources.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/core/hosts-and-resources.md#operating-profile-and-durability).
*Why:* every version runs on a transactional database, so the condition is always true. *Instead:* the Kernel commits every decision to a [Postgres database](../architecture/rules/hosts.md#rules-for-storage). In-memory storage exists only for tests and promises nothing. Retention periods and limits are ordinary published settings.

<a id="w13"></a>**W13. The canonical-bytes core and in-process value capture.** A second validator re-encoded every accepted value, and capture rules protected the Kernel from live objects handed over in the same process. Source: [core/values.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/core/values.md#canonical-bytes-core).
*Why:* the core is Python, values arrive as JSON, and W1 already withdrew the defences against hostile same-process code. *Instead:* values are JSON, validated once at ingress. Two values are equal when their [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) canonical bytes are equal, and every value has a size limit.

<a id="w14"></a>**W14. A separate progress codec pin, and invocation bindings.** An Execution pinned its progress codec version apart from its Runtime contract version, and each model invocation recorded a binding from tool names to operation versions. Sources: [core/values.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/core/values.md#codec), [core/context-and-memory.md](https://github.com/ArrokothI/arrokothi/blob/47620fa/docs/architecture/core/context-and-memory.md#projection-and-invocation-binding).
*Why:* the Kernel never decodes progress, and operation versions can be fixed where the program is. *Instead:* a change of progress format is a new Runtime contract version. A blueprint version pins the versions of the operations it uses, so a tool name cannot change meaning during an Execution.

## Simplified while writing Part IV (2026-12-22)

<a id="w15"></a>**W15. Exact rules for optional Runtime patterns.** Two pages specified how a Runtime should build its own inside: stages and completion barriers, forks, joins and reducers, scratch frames for notes, a context compiler, cache lifetimes, tool discovery, the fields of a Skill's manifest and of an inferred claim, and how to accept and measure a reference Runtime. Sources: [core/runtime-patterns.md](https://github.com/ArrokothI/arrokothi/blob/016149f/docs/architecture/core/runtime-patterns.md), [core/context-and-memory.md](https://github.com/ArrokothI/arrokothi/blob/016149f/docs/architecture/core/context-and-memory.md).
*Why:* the Kernel requires none of these patterns, no guarantee depends on them, and version 1 imports its agent loop instead of building one. *Instead:* [one short page](../architecture/rules/runtime-patterns.md) keeps the rules that a guarantee does depend on. The rest is left to a Runtime's author and its framework.

## Simplified while the owner read the rules (2026-12-24 to 2026-12-26)

<a id="w16"></a>**W16. A recorded execution view.** The Kernel recorded in every Activation which data the Runtime may read and which targets it may write. Source: [rules/exchange.md](https://github.com/ArrokothI/arrokothi/blob/12b9983/docs/architecture/rules/exchange.md#sending-an-activation).
*Why:* the list decides nothing. When the rules change during an Activation, the current rules must win, and the Kernel does not hold the data, so it could not enforce the list either. *Instead:* whoever holds the data [checks each read and each write](../architecture/rules/runtime-patterns.md#reading-and-sending) when it happens. *What is lost:* the record of an Activation no longer shows what could be read during it. A deployment that needs this logs the reads themselves.

<a id="w17"></a>**W17. Dispatch domains and dispatch epochs.** Actions were divided into groups. Each group had one owner that could admit and send, and a mark that changed when another process took over. Source: [rules/effects.md](https://github.com/ArrokothI/arrokothi/blob/12b9983/docs/architecture/rules/effects.md#admitting-an-action-attempt).
*Why:* no story needs several processes that admit actions at the same time, and the mark cannot stop a send that is already under way. *Instead:* [one worker at a time admits actions, and only the worker that admitted an action attempt sends it](../architecture/rules/effects.md#which-worker-admits-and-sends). *What is lost:* admitting actions in parallel. It can come back when the load of a story needs it.

<a id="w18"></a>**W18. Rules for checkpoints and locators.** Progress came in three forms that a record had to keep apart: the state itself, a checkpoint and a locator. The Kernel accepted a checkpoint by pinning it, and a page prescribed how a Runtime publishes one. Source: [rules/recovery.md](https://github.com/ArrokothI/arrokothi/blob/b251b66/docs/architecture/rules/recovery.md#accepting-a-checkpoint-reference).
*Why:* the Kernel never reads progress. So it cannot tell the forms apart, and cannot pin what one of them names. How a Runtime saves its state is the Runtime's own business. *Instead:* the Kernel asks the Driver [three questions](../architecture/rules/recovery.md#rules-for-a-drivers-recovery-contract) about work that stopped, and holds the work when it gets no *yes*. *What is lost:* nothing that was enforced. A Runtime now answers openly for keeping the state its progress names.

<a id="w19"></a>**W19. SQLite as the database on one machine.** Accepted decisions went to SQLite on one machine and to Postgres on a server. Source: [rules/hosts.md](https://github.com/ArrokothI/arrokothi/blob/c6123d2/docs/architecture/rules/hosts.md#rules-for-storage).
*Why:* the aim was a start without Docker, and ArrokothI can now start a Postgres of its own. With two databases, every decision would have to be written and tested twice. *Instead:* [Postgres everywhere](../architecture/rules/hosts.md#rules-for-storage). *What is lost:* a database that is one file and needs no process of its own.
