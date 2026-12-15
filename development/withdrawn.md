# Withdrawn claims

These are claims the [mental model](../mental-model/README.md) used to make and no longer does. Each one was removed from its page because it is unrealistic, defends a threat the architecture disclaims, belongs to the earlier JavaScript implementation, or no longer has a use. A claim that is still wanted but not yet built is not here: it stays on its page, and the [roadmap](roadmap.md) says when. So are ideas kept to be tested later, such as child supervision and ArrokothI's own Agent and Workflow implementations.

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
*Why:* `void` assignability, thenables and UTF-16 truncation are JavaScript concerns, and the remaining motive was hostile same-process code (see W1). *Instead:* the Driver still reports whether a hand-off was acknowledged; the delivery reporting boundary keeps that rule without the JavaScript mechanics.

**W5. Fixed value limits** (row 50). Every value root had fixed limits: 65,536 scalars per string, 4,096 entries per container, depth 32 and 1 MiB, with an 8 MiB adapter cap. Sources: [values.md fixed limits](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L174), [canonical bytes](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/concepts/values.md#L313).
*Why:* no story needs these particular numbers, and the string-length check counted JavaScript code units. *Instead:* values stay bounded and limits are checked before a value is expanded; the numbers are implementation configuration.

## Authority machinery

**W6. Delegation by intersecting powers** (row 28). Delegated authority was the intersection of the requested, delegable and current powers, and kept revocation dependencies across generations of delegation. Source: [authority.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/authority.md#L21).
*Why:* it serves many services delegating to one another; nothing imported can carry it without a new relationship model, and no story needs it. *Instead:* the backend checks who may approve and who may inspect. A policy engine such as Cedar is a later import.

**W7. Ordering remote policy changes against admission** (row 31). A policy change made in a remote service could be ordered against admission only through a checked version or a shared decision authority. Source: [authority.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/authority.md#L50).
*Why:* it exists for a remote policy service, which version 1 does not have; even with one, a revocation can land between the remote check and the local commit. *Instead:* withdrawal of consent recorded in the same database is ordered by its transaction.

## Process records of the first attempt

**W8. Gates, status ledger and package inventory** (row 60). Support was tracked through the earlier gate list, a status ledger and a private package inventory. Sources: [README.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/README.md#L85), [evidence.md](https://github.com/ArrokothI/arrokothi/blob/7314009/mental-model/mechanisms/evidence.md#L49).
*Why:* those records describe the first implementation, archived in [arrokothi-2026](https://github.com/ArrokothI/arrokothi-2026), and cannot establish what the Python implementation does. *Instead:* the [roadmap](roadmap.md) holds version scope.
