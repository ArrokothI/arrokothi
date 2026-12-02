# Brief 01 — K2.1

Drafted 2026-12-01 by the owner's Claude Code desktop session (`claude-opus-5-5`, planning role)
for the owner to accept, edit or reject. **This is a brief, not a release.** K2.1 depends on
K1.4-gate, which is accepted but not yet integrated. The release waits for that merge.

## Goal

The Kernel starts accepting [Effects](../../../../mental-model/concepts/actions.md#effect). An
accepted Outcome commits every proposed Effect as an intent, in the same atomic decision as its
acknowledgment, progress, emissions and next state. A wait in the same Outcome may name an Effect by
its proposal key. A dispatcher acts only on accepted intents, and each physical attempt is recorded
apart from the intent it serves. This is the first K2 packet and the first semantic change since K1.

## Facts the design starts from

- **The Kernel refuses Effects today.** `packages/kernel/src/outcome.ts` `refuseEffects` refuses any
  non-empty `effects` list whole, reading only its length (EF-1, EF-2). No Effect ID, intent,
  admission or attempt record exists. `index.ts` and 002 say "Effects are K2's".
- **The target contract is written.** The owners are:
  - [execution-cycle § Outcome acceptance](../../../../mental-model/mechanisms/execution-cycle.md#outcome-acceptance):
    one atomic step, whole-envelope refusal, "Bind any same-Outcome Effect reference by its local
    proposal key";
  - [actions mechanism](../../../../mental-model/mechanisms/actions.md);
  - [actions concepts](../../../../mental-model/concepts/actions.md): Effect, proposal key → Effect
    ID, logical action and intent, admission and physical attempt.

  Each says "K1 refuses Effects", and K2.1 makes that false.
- **K2.1 does not own admission.** K2.2 owns schema, validator, policy, consent and the ordered
  admission ([007](../../007-work-packets.md#k22--concrete-schema-and-admission)).
- **K2.1 does not own settlement.** K2.3 owns settlement, uncertainty and result Events.
- **What K2.1 owns.** Intent, binding, dispatch-from-accepted-records and attempt records.
- **Legacy code is migration debt, not the target.** The 0.8.x Harness has a five-Effect vocabulary
  and an Effect journal (002 §2: `effects/journal.ts`, `runtime/effect-processor.ts`). Its names are
  not to be imported into Kernel semantics.
- **E1's pin covers `packages/kernel/src`.** Any K2.1 change moves the bytes E1 pinned at
  `e0064da4`. The accepted K1 result stays a statement about `e0064da4`.
  `tests/conformance/k0-candidate/` keeps running in this repository as the candidate's own report.
- **The K0 fixture names Effects.** It already carries `effects` and `effectIntents` fields, and
  `effect.result` Events with correlations. `kernelCandidate` reports `effectIntents` as a constant
  `[]` (017 L-41).

## Criteria (finishable)

| ID | Criterion | Closes by |
|---|---|---|
| K21-1 | **One atomic decision.** An accepted Outcome with N Effect proposals records N intents, each with a Kernel-minted Effect ID, in the same commit as acknowledgment, progress, emissions and next state. No observer sees one without the others. | Deterministic: inspection before and after acceptance. The existing fault-injection sweep extended to the new commit step shows all or nothing. |
| K21-2 | **Whole-envelope refusal.** A malformed Effect 2 rejects the whole envelope: no intent for Effect 1 or 2, no acknowledgment, no progress and **zero dispatcher calls**. The same holds for a duplicate proposal key and for a wait naming an unknown key. | Deterministic: one case each, with a dispatcher spy counting calls. |
| K21-3 | **A stale or invalid Outcome dispatches nothing.** Superseded epoch, missing or wrong submission authority, the cancellation fence and a terminal Execution each create no intent and make no dispatcher call. | Deterministic: one case per refusal class, through the existing refusal order. |
| K21-4 | **Exact replay creates no second intent.** A duplicate of an accepted Outcome returns the original receipt. The intent count and dispatcher calls are unchanged. | Deterministic, matching the worked trace in execution-cycle, step 4. |
| K21-5 | **Dispatch only from accepted records; attempts recorded apart.** The dispatcher reads committed intents only. An attempt record, with its own attempt identity and the Effect ID it serves, is written before the adapter is invoked. | Deterministic: an adapter that inspects Kernel state at invocation sees its attempt record. A structural guard shows the dispatcher has no path from a proposal to a send. |
| K21-6 | **One failed attempt disturbs nothing else.** A failure while attempting Effect 2 (the adapter throws or reports failure) preserves Effect 1's attempt evidence and Effect 2's intent. Effect 2's attempt is recorded as failed or unknown, never as "intent removed", and is not retried automatically. | Deterministic. Includes SPARK-39195's shape, where the adapter reports failure after its external commit: the record stays unknown and no second attempt is made ([research](../../research/2026-11-14-apache-spark-lessons.md#1-commit-arbitration-nine-years-on-one-small-component)). |
| K21-7 | **Same-Outcome key binding.** A wait registered in the same Outcome may name an Effect by its proposal key. Acceptance binds it to the Effect ID. An unknown or duplicated key refuses the envelope (K21-2). | Deterministic: the binding is visible in inspection; key and ID are distinct values. |
| K21-8 | **Current claims are true.** The three Layer-3 owners, 002, 017 (L-41 and any limit K2.1 creates), `index.ts`, the coordinator header and the OA/EF rows of `mental-model/rewrite-index.md` and `sources.md` say what K2.1 does and what stays K2.2's and K2.3's. Spec pages carry no status. | Bounded text review, plus a grep for "refuses Effects" and "Effects are K2's" outside `work/`. |

## Known counterexamples to keep passing

- Every K1 corpus, sweep and conformance test, including the poison and fault sweeps (`npm run
  test:kernel-sweeps`).
- `tests/conformance/k0` and `tests/conformance/k0-candidate` unchanged and green. Their bytes are
  pinned by E1 (decision 5).
- The cases in the table above, kept as named regression tests.

## Suspect design to check in the design note

- **Is an action dispatcher its own concept?** concepts/actions.md carries
  `OPEN(unassigned): whether an action dispatcher is its own concept`. K2.1 is the first packet that
  needs an answer. The design note proposes one. The owner decides it at the design check, or it stays
  open with the design's working answer recorded.
- **EF-2's "a `complete` proposes no new Effect".** Does it survive K2.1 as a completion rule, or is it
  the completion accounting check's job (lifecycle)? The design note answers this; it is not decided
  here.
- **Admission does not exist before K2.2.** Decision 1 resolves this, so no K2.1 path can send without
  an admission step K2.2 can later fill.

## Questions the design note must answer

1. Effect ID minting and its domain, and how it differs from the proposal key and the attempt
   identity. Use the K1.1 identity rules.
2. The record shapes for intent, binding and attempt, and where each lives in `state-records`.
3. Where the commit step's single atomic decision is extended, and what the fault sweep must newly
   cover.
4. The dispatcher's contract under decision 1. Who calls it, what it reads, what it may write, and how
   an attempt's failure is recorded without touching other records.
5. Which current tests pin EF-1/EF-2, and how each is replaced or kept.

## Bounds and non-goals

- No schema validator, policy, consent or admission order. Those are K2.2's.
- No settlement, uncertainty disposition, result Event ingress or reconciliation. Those are K2.3's.
  A wait on an Effect can end only by deadline or cancellation until K2.3.
- Only the operation-invoking family (service call, governed read). Human input, child and message
  proposals are refused by name, because communication owns them.
- No change to `tests/conformance/k0`, `tests/conformance/k0-candidate`, the SDK's public surface
  (decision 1) or the legacy Harness.
- No durability, real Driver or provider integration.

## Stop conditions

- The design needs an admission or settlement decision to make a K2.1 criterion pass. Stop and ask
  rather than build a K2.2 or K2.3 placeholder.
- A K1 corpus case must change its expected verdict. Stop and ask.
- Any change under `tests/conformance/k0` or `tests/conformance/k0-candidate` appears necessary.

## Owner decisions

1. **Dispatch before admission exists.** *Recommended:* K2.1 builds the dispatcher contract and attempt
   records behind an explicit admission hook. The hook's only implementation in K2.1 is a test admission
   that conformance tests declare by name. The public entry and SDK keep refusing Effects until K2.2
   supplies real admission, so no shipped path sends unadmitted work. *Alternative:* expose dispatch
   publicly with an allow-all admission. This is not recommended: it ships unadmitted sends.
2. **Effect families in K2.1.** *Recommended:* operation-invoking only. The other families are refused
   by name.
3. **Wait on an Effect before K2.3.** *Recommended:* the wait is accepted and bound (K21-7), and until
   K2.3 can end only by deadline or cancellation. This is stated in 017. *Alternative:* refuse waits on
   Effects until K2.3. That keeps K2.1 smaller, but it leaves K21-7 without a consumer.
4. **Lifecycle.** K2.1 changes Kernel semantics, so 006 requires a design note and a design check
   before code. *Recommended:* design note, design check, build, independent review, cleanup.
   No Prompt E.
5. **E1 and the K1 result after K2.1.** *Recommended:* K2.1 does not ask the benchmark to re-capture.
   The in-repository `k0-candidate` suite is the K1 regression check, labelled as the candidate's own
   report. E1's next capture comes with its K2 extension, released separately in the benchmark.
6. **Roles.** In this repository, the owner's GPT-6 has been blocked whenever it read Kernel source.
   The source is full of hostile-input wording ("capture-time side effect", Proxies, realms), and
   implementing K2.1 means editing `coordinator.ts` and `outcome.ts`. *Recommended:*
   - a fresh Claude Opus 5.5 at high effort implements;
   - GPT-6 does the design check from the brief and design note, which is text only;
   - GPT-6 is the reviewer of record, with a fresh Claude code witness, as in benchmark reviews
     06–09;
   - GPT-6 does the cleanup.

   *Alternative:* GPT-6 implements, accepting the risk that a filter block stops the build partway.

**Owner answer (2026-12-01), verbatim:** to the six recommendations above, "Accept all".
[Release 01](release-01.md) releases the packet. All six recommendations stand as written:
- dispatch sits behind an admission hook. Its only K2.1 implementation is a named test admission,
  and the public entry and SDK keep refusing Effects until K2.2;
- only the operation-invoking family is supported;
- a wait on an Effect is accepted and bound, and until K2.3 it ends only by deadline or cancellation;
- the lifecycle is design note, design check, build, review and cleanup;
- the benchmark is not asked to re-capture E1;
- a fresh Claude Opus 5.5 at high effort implements. GPT-6 does the design check, is the reviewer of
  record with a fresh Claude code witness, and does the cleanup.
