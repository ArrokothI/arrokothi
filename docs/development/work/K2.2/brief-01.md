# Brief 01 — K2.2

Drafted 2026-12-03 by the owner's Claude Code desktop session (`claude-opus-5-5`, planning role)
for the owner to accept, edit or reject. **This is a brief, not a release.** K2.1, its only
dependency, is accepted and integrated (main `ac3f2ed7`, PRs #77 and #78).

## Goal

Replace K2.1's named test admission with real admission. Before an accepted Effect intent becomes a
physical attempt:
- its operation must exist at the pinned revision;
- its input must pass a declared, enforced schema subset;
- current authority and any required consent must allow exactly that request;
- the decision must be recorded atomically with the attempt intent under current dispatch
  ownership.

A malformed or refused request reaches no executor. Stale ownership, a changed payload, version or
account, a duplicate approval, overlapping grants and a correction racing admission cannot bypass
that decision ([007](../../007-work-packets.md#k22--concrete-schema-and-admission)).

## Facts the brief starts from

- **The Layer-3 owners are written.**
  - [authority](../../../../mental-model/mechanisms/authority.md) covers ingress identity, concrete
    request checks, overlapping rules, exact consent, and revocation ordered against admission.
  - [actions](../../../../mental-model/mechanisms/actions.md) covers admission and sending.
  - [external protocols](../../../../mental-model/mechanisms/external-protocols.md) covers value and
    schema fidelity.
  - [Operation](../../../../mental-model/concepts/actions.md#operation) part 3 carries
    `OPEN(K2.2)`: the validator and the enforced subset. Admission carries
    `OPEN(unassigned)`: whether an action dispatcher is its own concept. K2.1 kept that marker open
    and recorded a working answer in 002.
- **K2.1 left these in place** (017 L-46 to L-49):
  - Effect mode exists only behind the internal test factory `createTestEffectCoordinator`.
  - Its only admission is `declareTestAdmission`.
  - Attempt rows carry no admission receipt.
  - `complete` is refused while any intent exists (K2.3 replaces that rule).
  - The public entry refuses Effects.
- **The Kernel package has no dependencies.** `@arrokothi/core` has none either, deliberately: its
  value-schema language is a small in-house set whose header says "no Zod/Ajv here", because schemas
  must stay serializable JSON.
- **The MCP path already refuses rather than weakening.** The adapter
  (`@modelcontextprotocol/client` 2.0.0, protocol baseline `2026-07-28` in
  [the MCP mapping note](../../../research/mcp-arrokothi-semantic-mapping.md)) translates JSON Schema
  into that language losslessly and refuses every other form with a reason
  (`packages/interoperability/mcp/src/schema/from-json-schema.ts`). Items 8 and 9 of the note's
  backlog, outcome fidelity and schema fidelity, are 007's named counterexamples.
- **AGENTS.md's third-party rule applies to any validator.** That means the exact revision's
  LICENSE, NOTICE and headers, compatibility with commercial use, and the obligations recorded in
  the packet. A familiar license name is not clearance.

## Shape: two packets (decision 1)

007 gives K2.2 two different jobs. One is the **operation contract**: what an operation is, which
schema features are enforced, and how custom, stock and MCP operations are validated. The other is
**authority**: grants, consent, revocation and the dispatch epoch. They meet only at the admission
call. Each has its own counterexample family.

| Packet | Owns | Ends with |
|---|---|---|
| **K2.2a** — operation contract | the validator and enforced subset (closes `OPEN(K2.2)`); operation catalog and pinned revisions; unknown operation and revision; exact binding of operation and input from intent to attempt; the custom, stock and MCP paths; MCP items 8–9 as refusals | admission that checks operation and input. Policy and consent still come from a test hook |
| **K2.2b** — authority and admission | grants and overlapping rules; exact consent; withdrawal and revocation ordered against admission; dispatch ownership and epoch; the admission record and receipt; a decision on `OPEN(unassigned)` | real admission replaces `declareTestAdmission` completely |

## Criteria (finishable)

**K2.2a**

| ID | Criterion | Closes by |
|---|---|---|
| K22a-1 | **A declared subset, enforced or refused.** One document names the selected validator, its pinned version and the enforced JSON Schema subset. Every keyword of the selected dialect outside that subset is refused when an operation is declared. None is silently ignored or weakened. | Deterministic: the dialect's keyword list, enumerated from the validator or specification, with one refusal test per out-of-subset keyword. A guard fails when a new dialect keyword has no disposition. |
| K22a-2 | **Zero executor calls for an invalid request.** An unknown operation, an unknown or retired revision, input failing the schema, and input outside the canonical-bytes core are all refused before the adapter, and the refusal is recorded. | Deterministic, with an adapter spy counting calls. |
| K22a-3 | **Exact binding from intent to attempt.** The attempt sends exactly the accepted intent's operation identity, revision and canonical input. A revision change or input change after acceptance is refused or becomes a new action, never a silent update. | Deterministic: mutate each bound field between acceptance and admission. |
| K22a-4 | **One subset on every path.** Custom, stock and MCP-imported operations go through the same validator and subset. A form the MCP translator refuses is also refused by direct declaration. MCP items 8 (JSON-RPC versus Tool errors and unknown outcomes stay distinct) and 9 (2020-12 pressure, output schemas, `$ref` bounds) each have a named refusal case. | Deterministic: one shared case table run through all three paths. |
| K22a-5 | **Third-party review recorded.** Source and version, license, NOTICE, obligations and reuse method, per AGENTS.md. This applies only if a third-party validator is selected (decision 2). | Bounded record review. |

**K2.2b**

| ID | Criterion | Closes by |
|---|---|---|
| K22b-1 | **Real admission.** The final policy and consent decision and the attempt intent are recorded atomically under current dispatch ownership, with an admission receipt and acceptance position. `declareTestAdmission` is removed or confined to tests and named as such. | Deterministic, plus a surface test. |
| K22b-2 | **Overlapping grants have explicit semantics.** Additive allows combine only under one policy contract, attenuations intersect, explicit denies survive any union, and load order never decides. | Deterministic: every permutation of a small rule set gives one answer. |
| K22b-3 | **Exact consent.** Consent binds the canonical arguments, operation revision, account and resource version. Any change needs new consent. A duplicate approval returns the original decision, and concurrent approval and withdrawal have one ordered result. | Deterministic. |
| K22b-4 | **Revocation and correction races.** A revocation or withdrawal accepted first blocks admission. After admission the result is reported as "may have acted", never as retracted. A correction message alone retracts nothing. | Deterministic, one schedule per order. |
| K22b-5 | **Stale dispatch ownership is refused.** An attempt under a superseded dispatch epoch makes no executor call. | Deterministic. |
| K22b-6 | **Current claims are true.** The three Layer-3 owners, 002 and 017 (L-46 to L-49 as they change) say what the code does. `OPEN(K2.2)` is closed in K2.2a. `OPEN(unassigned)` is decided or deliberately left open. | Bounded text review. |

## Known counterexamples to keep passing

- Every K1 and K2.1 test, sweep and mutant set (Packet verify).
- K2.1's refusal-confidentiality matrix and report isolation.
- SPARK-39195: a failure reported after an external commit gives no retry permission.
- `tests/conformance/k0` and `k0-candidate` are unchanged, pinned by E1.
- The MCP translator's existing refusals.

## Bounds and non-goals

- No settlement, result Event ingress or completion with intents. Those are K2.3's.
- No durable dispatch or cross-process ownership. That is K3's.
- No remote-policy freshness claim. Only local accepted policy facts are used, through a versioned
  decision checked at commit. A remote policy source is refused or declared in 017.
- No public Effect sending (decision 4).

## Stop conditions

- The selected validator needs runtime code generation, network access or unbounded `$ref`
  resolution inside a Kernel decision.
- A license term is restricted or unclear. Record the term and stop.
- A K2.2a criterion needs a K2.2b authority decision, or the reverse.
- Any change under `tests/conformance/k0` or `k0-candidate`.

## Owner decisions

1. **Split K2.2 into K2.2a and K2.2b, in that order.** *Recommended:* yes. Each half is about K2.1's
   size, with its own design note, check and review. A single K2.2 carries two counterexample
   families into every review round, which is the pattern that stretched K1.2 and E1.
2. **Where the validator lives and what it is.** *Recommended:*
   - **Placement.** The Kernel package stays dependency-free. Admission calls an operation-catalog
     and validator port. Its implementation lives in a separate package, and the Kernel records the
     port's answer.
   - **Selection.** K2.2a's design note compares three candidates against these constraints:
     - candidates: a mature interpreter-style JSON Schema validator (for example
       `@cfworker/json-schema` or `@hyperjump/json-schema`); Ajv, which generates code at runtime;
       and extending the in-house value-schema language;
     - constraints: a commercially compatible license, no runtime code generation, local `$ref`
       only, deterministic and bounded.
   - **Decision.** The owner picks at the design check.

   *Alternative:* the Kernel takes the dependency directly. That changes the zero-dependency rule,
   and it is not recommended.
3. **`OPEN(unassigned)`, the dispatcher concept.** *Recommended:* K2.2b's design answers it together
   with the dispatch epoch. The owner decides at that design check.
4. **Public exposure.** *Recommended:* the public entry and SDK keep refusing Effects until K2.3.
   Until then an Execution with intents cannot complete (L-48), so public Effects would strand
   Executions. K2.2 stays behind the internal facade, now with production admission inside it.
5. **Lifecycle.** Each packet runs design note, design check, build, review and cleanup.
   *Recommended:* no Prompt E for K2.2a. K2.2b may add one if its design check finds the race
   coverage thin.
6. **Roles.** In K2.1, GPT-6 completed a full code review with no filter block. *Recommended:*
   - a fresh Claude Opus 5.5 at high effort implements, which keeps continuity with K2.1's code;
   - GPT-6 does the design checks, the full independent reviews and the cleanups.

   *Alternative:* GPT-6 implements K2.2a, which is mostly a contract, a library selection and tests,
   and Claude reviews.

**Owner answer (2026-12-03), verbatim:** to the six recommendations above, "Accept all".
[Release 01](release-01.md) releases **K2.2a only**. K2.2b is held until K2.2a is accepted and
integrated, and it needs its own release. All six recommendations stand as written:
- the split, with K2.2a first;
- a dependency-free Kernel with the validator behind a port. The candidates are compared at K2.2a's
  design check, where the owner picks;
- `OPEN(unassigned)` is answered in K2.2b's design;
- the public entry refuses Effects until K2.3;
- no Prompt E for K2.2a;
- a fresh Claude Opus 5.5 at high effort implements, and GPT-6 does the design checks, full reviews
  and cleanups.

**K2.2b release (2026-12-05).** [Release 02](release-02.md) releases K2.2b after K2.2a's integration,
with these criteria and decisions 3 to 6, and bounds its design check and correction reviews.
