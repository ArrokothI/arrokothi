# Rules: evidence and retention

This page states the exact decisions behind [chapter 13, What the record proves](../13-what-the-record-proves.md): recording evidence, answering an inspection, retaining records, deleting retained data and keeping a tombstone. The [Kernel](../01-starting-a-report.md) makes these decisions itself, and only about its own records.

The page closes with good practice for people who work with records, whoever keeps them: drawing a claim from a record, keeping a record for debugging or evaluation, claims about structural changes, and attributing a test result. ArrokothI does not enforce that part.

## Terms

| Term | Meaning |
| --- | --- |
| Evidence | A kept record that supports one specific claim ([chapter 13](../13-what-the-record-proves.md)). |
| Inspection | Reading an Execution's accepted record, by a caller allowed to inspect it ([chapter 13](../13-what-the-record-proves.md)). Inspecting is a separate permission from reading output, sending input, cancelling and approving. |
| Execution History | The [Kernel](../01-starting-a-report.md)'s record of its own decisions and observations ([chapter 11](../11-a-machine-restarts.md); [recording the Execution History](recovery.md#recording-the-execution-history)). |
| Native trace | A Runtime's or a provider's own record of a run, such as the Runtime's logs. |
| Causal link | A recorded link from one fact to the fact that led to it, such as from an action attempt to the consent that allowed it. |
| Retention | The declared period or condition under which data stays available ([chapter 13](../13-what-the-record-proves.md)). |
| Pin | A hold that prevents deletion while an accepted or in-use reference still requires the data under its retention contract ([chapter 13](../13-what-the-record-proves.md)). Fixing one exact version, as creation does for a Definition, is a different thing. |
| Tombstone | What is kept of a request after its full content is deleted: the permitted link between its identity and its content ([chapter 13](../13-what-the-record-proves.md)). |
| Sink | The external service or store an action reaches, such as the publication service. |
| Subject | The system under test. |
| Laboratory | The test harness around the subject. |

## Recording evidence

**When it applies.** The Kernel accepts any decision.

**What the Kernel checks.** Nothing beyond the decision itself.

**What it commits.** With the decision, its useful causal links:

- input [batch](../03-waiting-for-the-editor.md) → accepted [progress](../02-who-writes-the-report.md) → proposed action → policy and [consent](../05-the-editor-approves.md) → [action attempt](../04-publishing-the-report.md) → evidence;
- the [child](../07-asking-others.md) or request the Execution awaits;
- the current uncertainty, and the [cleanup owner](hosts.md#rules-for-capacity-cancellation-and-cleanup).

The rules that follow from it:

- Evidence is ordered within the domain that accepted it. There is no total order over provider clocks ([acceptance position](requests.md#terms)).
- Corrections append evidence. They never overwrite consumed Events or terminal results.
- A Runtime already acted on what it was told. Rewriting that record would leave a history in which its decision looks unexplainable.
- Compaction preserves the stored answers the Kernel promised ([W11](../../plan/withdrawn.md#w11)), and outstanding work.
- Telemetry stays a projection. It is never the authoritative store of lifecycle state.

**Cases.**

| Situation | Answer |
| --- | --- |
| Wednesday 09:00: the editor approves, admission passes, the action attempt is recorded and the action attempt is settled | Each is recorded, and each links to draft 3's exact request, so the chain from consent to evidence can be followed |
| [Chapter 12](../12-the-service-may-have-published.md)'s variation: reconciliation later finds the page | A new evidence revision is appended. The unknown the Runtime already saw stays as it was ([reconciling an unknown result](effects.md#reconciling-an-unknown-result)) |

**Open choices.** None.

## Answering an inspection

**When it applies.** A caller inspects an Execution.

**What the Kernel checks, in order.**

1. **Who is asking, and what they may see.** The Kernel settles who is asking ([establishing who is asking](authority.md#establishing-who-is-asking)).
   - It limits both which fields are visible and whether an object's existence is disclosed to what that principal is authorized to see.
   - [Answering a repeated request](requests.md#answering-a-repeated-request), step 2, states the answer for a target the caller may not see.
2. **Read only.** Read-only inspection comes first.
   - Control, reconciliation and authority changes use authenticated, recorded commands. They never use ad-hoc edits of stored status.
   - The privilege to inspect grants no privilege to re-execute work or to settle an action.
3. **Answer from the accepted record,** with the facts of each mechanism the deployment supports. Inspection cannot show what the deployment does not have: where there are no actions, there are no action facts to show.

   | Mechanism | Inspection shows |
   | --- | --- |
   | Every Execution | Its lifecycle state, accepted progress revision, current Activation or wait, each input's disposition, terminal result and any protocol failure |
   | Actions | Each action's disposition, consent, action attempts, certainty and responsible owner |
   | Recovery | The recovery mode and its reason, and any missing resource or version |
   | Children and messages | Children, messages and their correlations; the declared supervision and parent-close policy, the accountable owner, and pending or refused follow-up controls |
   | Retention and resources | Retention and replay gaps, cleanup and pressure |

**What it commits.** Nothing.

The rules that follow from it:

- A recovery-held `RUNNING` Execution visibly shows its reason and its permitted next actions ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)).
- A terminal Execution with a live remote action shows that obligation.
- Inspection never exposes the [attempt token](exchange.md#rules-for-the-attempt-token) ([W10](../../plan/withdrawn.md#w10)).
- Owning a child does not expose the child's private native prompts, notes or resource metadata.

**Cases.**

| Situation | Answer |
| --- | --- |
| A month later, an auditor allowed to inspect week 37 asks whether the editor approved exactly the text that was published | While the records are kept: the editor's consent, bound to draft 3's exact request, and the admission, the action attempt and the settlement, each linked to that request |
| An Execution's owner inspects its child | Owning the child grants no view of the child's private native prompts, notes or resource metadata. The owner sees only what it is separately allowed to see |
| A caller who may inspect an Execution wants to take over its Runtime attempt or settle its action | Inspection grants neither. Each needs its own power ([establishing who is asking](authority.md#establishing-who-is-asking)) |

**Open choices.** None.

## Retaining records

**When it applies.** From the moment the Kernel accepts a record until its retention ends.

**What the Kernel checks, in order.**

1. **The record's own declared period.** The deployment declares each period independently: payloads and stored answers, accepted progress, actions and their evidence, and output.
   - Retention is declared, which means written down, not assumed.
   - The periods are ordinary published settings ([W12](../../plan/withdrawn.md#w12)).
2. **Pins.** A pin holds one of the Kernel's records while an accepted or in-use reference still requires it under its retention contract.
   - Pending obligations pin the data they need only within the supported period.
   - A pin lasts as long as that need, not longer. It never promises to keep data forever.
3. **The end of the period.** Data past its period and no longer pinned may be deleted, as [deleting retained data](#deleting-retained-data) states.

**What it commits.** Nothing new. Retention bounds what acceptance promised.

The rules that follow from it:

- The Kernel can keep, pin and delete only its own records. Whoever holds anything else, such as an artifact, a trace or a Runtime's saved state, declares a period for it, keeps it and deletes it. The Kernel does not check that they do ([artifact references](hosts.md#rules-for-artifact-references), [state saved outside progress](recovery.md#rules-for-state-saved-outside-progress)).
- Pending actions, callbacks and routes retain the evidence their supported recovery period needs.
- Neither a pin nor a tombstone implies unlimited retention, replay, or anonymity of hashes.
- [Retaining output](output.md#retaining-output) applies these rules to output. [Answering a repeated request](requests.md#answering-a-repeated-request) applies them to stored answers.
- Cleanup of resources follows [capacity, cancellation and retention](hosts.md#rules-for-capacity-cancellation-and-cleanup).

**Cases.**

| Situation | Answer |
| --- | --- |
| An action's result is still unknown when the period of its evidence ends | The evidence stays pinned while someone still answers for the action, within the published limits. The pin is no promise to keep it forever |
| Accepted progress P names an exact version of an artifact | The Kernel does not read P, so it pins nothing for it. The Runtime sees to it that the version is kept for as long as the Kernel keeps P |

**Open choices.** Each period is an ordinary published setting of the deployment.

## Deleting retained data

**When it applies.** Retained data is deleted.

**What the Kernel checks, in order.**

1. **Keep the permitted minimum.** The Kernel preserves the permitted minimal causation and disposition, and who authorized the deletion.
2. **A tombstone may be kept,** where the deployment permits one ([keeping a tombstone](#keeping-a-tombstone)). Keeping one is the deployment's choice, not a duty.
3. **Say what can no longer be answered.** Deletion that removes required data explicitly reports it: recovery unavailable, source unavailable, or cursor expiry.

**What it commits.** The deletion, with the permitted minimal causation and disposition, who authorized it, and each report of what it made unavailable.

The rules that follow from it:

- Deletion is never silent. Something that can no longer be proven says so. It never returns an empty answer that reads like proof that nothing happened.
- A repeat whose stored answer is no longer kept cannot silently create another consequential action. [Answering a repeated request](requests.md#answering-a-repeated-request) states the published behavior: fresh intentional input, or an explicit refusal.
- A summary that a Runtime or an application keeps is not one of the Kernel's records. The Kernel never takes it for [exact consent](authority.md#binding-exact-consent).

**Cases.**

| Situation | Answer |
| --- | --- |
| Chapter 13's variation: some of week 37's records are past retention when the auditor asks | What remains still answers what it records. Each deleted record answers that it is no longer available, so the auditor can tell which questions the record no longer answers |
| Deletion removes accepted progress that recovery could still require | Recovery is recorded as unavailable |
| A Runtime's store deletes saved state that accepted progress names | The Kernel does not see it happen. It learns of it only when [the Driver answers](recovery.md#rules-for-a-drivers-recovery-contract) that the work cannot start again from that progress |
| A reader resumes output from a position past retention | An explicit gap or expired cursor ([answering a read of output](output.md#answering-a-read-of-output)) |
| Privacy deletion or access revocation ends availability of output | It says so ([retaining output](output.md#retaining-output)) |

**Open choices.** None.

## Keeping a tombstone

**When it applies.** A request's full content is deleted, and the deployment chooses to keep a tombstone, where it is permitted to.

**What the Kernel checks, in order.**

1. **Only what is permitted.** A tombstone keeps only the permitted link between the request's identity and its content.
2. **Access control.** The tombstone is kept under access control.

**What it commits.** The tombstone.

The rules that follow from it:

- A tombstone keeps enough to recognize a request, not enough to restore it. It cannot replay the request.
- A tombstone does not make the content anonymous. A hash of a short or guessable value can often be reversed by trying the candidates.
- So hashes of sensitive low-entropy values are not automatically anonymous.
- [Answering a repeated request](requests.md#answering-a-repeated-request) states how a tombstone answers a late repeat.

**Cases.**

| Situation | Answer |
| --- | --- |
| Week 37's input has been deleted with a tombstone kept, and a very late exact repeat of the `week-37` create request arrives | The tombstone still links the request's identity to its content. The repeat is recognized as a repeat, never taken for a new request |
| A late request under the same identity carries different content | Told apart from an exact repeat: a conflict |
| Someone wants the deleted input back from the tombstone | Not possible. The tombstone recognizes; it does not restore |

**Open choices.** None.

## Good practice for drawing a claim from a record

This is advice for anyone who draws a claim from a record, such as an auditor, an [operator](effects.md#terms) or a test. ArrokothI does not enforce it. It keeps only the Kernel's records, and cannot check what somebody concludes from any record. Whoever claims more than a record shows bears the consequences.

- A record is evidence of what it names, and nothing further.
- Whoever deletes or shortens a record may keep a summary of it. A good summary names its source and says what it leaves out. Otherwise nobody can judge later what it is worth.
- The Kernel's own decisions do not depend on this advice. The Kernel never takes a model's text for a person's [consent](authority.md#binding-exact-consent), or for [evidence from a service](effects.md#settling-an-action-attempt).

| Record | Kept by | Establishes | Does not establish by itself |
| --- | --- | --- | --- |
| A stored answer to input or to an Outcome ([W11](../../plan/withdrawn.md#w11)) | The Kernel | The exact request accepted at its decision | Native or external success |
| An admission record | The Kernel | An authorized intent to make an action attempt | That the sink received or ran it |
| An authenticated settlement | The Kernel | What that adapter or provider can attest about the action attempt | External facts nobody can observe |
| A Runtime's own [saved state](recovery.md#rules-for-state-saved-outside-progress) or trace | The Runtime | Declared native state or behavior | Kernel acceptance, a safe retry, or complete [mediation](authority.md#rules-on-exposure-mediation-and-native-action) |
| Independent sink or application state | The service that the action reached, or the application | An attempted action, or a business result | Which layer supplied any prevention |
| Host telemetry | Whoever runs the host | Observed process or resource activity | Prevention, without enforcement tests |
| Model text | Whoever saved it (the Kernel, if it is accepted output) | A subject's claim | Consent, committed state or task success |

| Situation | Answer |
| --- | --- |
| The editor's consent bound to draft 3's exact request | Shows that the editor said yes to that exact request. It does not show that the editor read every line ([binding exact consent](authority.md#binding-exact-consent)) |
| A stored answer for A3's accepted Outcome | Shows that the proposal to publish was accepted. It proves nothing about whether anything was published ([answering a repeated request](requests.md#answering-a-repeated-request)) |

## Good practice for a debugging or evaluation record

This is advice for whoever records a run for debugging or evaluation, where that is allowed. ArrokothI does not enforce it.

- Correlate the native invocation or run with: the Execution and the Activation; the input and the state revision; the selected context; the model and its configuration; the observable request; the output and tool choices; usage and latency; and the resulting decision ([W14](../../plan/withdrawn.md#w14)).
- Link raw trusted results separately from the text presented.
- Raw prompts, private reasoning and complete transcripts are not mandatory production records.
- Redaction, sampling and hidden provider details limit reproducibility.
- Unknown cost is not zero.

## Good practice for claims about structural changes

This is advice for anyone who reports what a change to the code achieved. ArrokothI's own developers follow it too. Nothing in a running ArrokothI enforces it.

- Moving code is not migrating it. A new directory, a new package name or a renamed file decides where future work lands. It changes nothing about what the code does.
- Only a change that implements the protocol changes what the code does.
- Say which of the two a change was. Never report a move as progress in implementing the protocol ([W8](../../plan/withdrawn.md#process-records-of-the-first-attempt)).
- A written boundary and an executable one are checked against each other. So a documentation change can never quietly widen what the code may import.
- A check that cannot read part of its input fails. It never skips that part: silently ignored evidence is indistinguishable from evidence that passed.

## Good practice for attributing a test result

This is advice for anyone who runs a benchmark or reads its result. ArrokothI does not enforce it.

- Keep these layers apart: Kernel, [Agent](../14-inside-a-runtime.md) Runtime, [Workflow](../14-inside-a-runtime.md) Runtime, Driver, application, isolation, laboratory, provider and evaluator.
- A laboratory denial can protect the world while the subject still attempted an unauthorized send. The sink saw nothing, and the subject is exactly as unsafe as it was before the harness caught it.
- A state that the laboratory saved and restored earns the subject no recovery credit.
- Use the benchmark's own methodology, and independent sinks that survive the test.
- An exclusion from a test matrix is valid only when it is declared, with its reason, before the capture. Who approves an exclusion was part of the gate process that [W8](../../plan/withdrawn.md#process-records-of-the-first-attempt) withdrew.
- A subject that lacks the surface for an obligation the test covers is not exempt from it. That obligation is missing evidence.
- An excluded schedule that the subject refuses stays in the result as a refusal. It is never a pass or a violation.
- Record versions, schedules, attempted and accepted IDs, raw observations, exclusions, missing data, and each decision to continue, narrow, reuse or stop.
- Quality measurements hold the Kernel fixed, and repeat verified trials.
- Deterministic invariant checks need no models.
- Serialization alone is not a restart test. A restart alone is not recovery from a storage disaster.

## At a glance

What the Kernel does with its own records:

| Situation | Answer |
| --- | --- |
| Any decision accepted | Recorded with its useful causal links; ordered within the domain that accepted it |
| A correction | Appended; consumed Events and terminal results never overwritten |
| Compaction | Keeps promised stored answers and outstanding work |
| An inspection | Authorized for that principal; fields and existence limited to what it may see; read-only; the facts of each supported mechanism |
| A recovery-held Execution, or terminal work with a live remote action | Inspection shows the reason and permitted next actions, or the obligation |
| Inspection privilege | Grants no re-execution, settlement or other control |
| Retention | Declared per kind of record, as published settings |
| A pin | Holds one of the Kernel's records while an accepted or in-use reference requires it, only within the supported period |
| Deletion | Keeps permitted minimal causation, disposition and who authorized it; never silent |
| A question about deleted required data | Recovery unavailable, source unavailable or cursor expiry, never an empty answer |
| A tombstone, where the deployment keeps one | Recognizes a late repeat and tells it from a conflict; restores nothing; does not make hashes anonymous |

Good practice, which ArrokothI does not enforce:

| Situation | Answer |
| --- | --- |
| A record used as evidence, whoever keeps it | Proves what it names, and nothing further |
| A summary of a deleted or shortened record | Names its source and says what it leaves out |
| A structural move | Not a migration; never reported as progress |
| A check that cannot read its input | Fails |
| A test result | Credited to the layer that earned it; a denial or a restored state that came from the laboratory credits nothing to the subject |
