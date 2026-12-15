# Roadmap

The [mental model](../mental-model/README.md) describes what ArrokothI is meant to be. This page says which part of it each version builds, what it imports instead of building, and what comes later. Claims the mental model no longer makes are in [withdrawn claims](withdrawn.md).

## Version 1

**Goal.** The three version 1 stories of the [factory catalog](../factory/catalog.md#user-stories) work end to end: a lead-collection agent (S1), an intake agent built from a description and improved against saved tests (S2), and an FAQ agent over uploaded documents (S3). The acceptance test is S1: the lead-collection agent rebuilt as a blueprint survives a restart without losing the lead, and its email is sent exactly once, after approval.

**Target.** Four to six weeks from 2026-12-15 for the execution layer; the factory follows on top of it.

### What version 1 promises

From the mental model, version 1 builds:

- An [Execution](../mental-model/concepts/core.md#execution) that can be created, given input, inspected and cancelled, with a stable identity and a retry-safe creation request.
- [Outcome acceptance](../mental-model/mechanisms/execution-cycle.md#outcome-acceptance) as one decision: progress, acknowledged input, output, Effect intents and the next step commit together or not at all.
- Waiting for one input or one approval at a time, including a [human input request](../mental-model/mechanisms/communication.md#human-input-requests) that is answered once.
- The effect chain: an accepted intent, [exact approval](../mental-model/mechanisms/authority.md#exact-action-consent), dispatch, then a result or an honest "unknown", and reconciliation when the result is unknown.
- A pinned [Definition](../mental-model/concepts/core.md#definition): a published blueprint version.
- Recovery that restores accepted state first and holds an Execution visibly when continuing is not proven safe.
- Output that is retained and can be read again without waking the Execution.

### How it runs

One backend process holds one Kernel Worker, one Driver and the Runtime code, over a Postgres database. Execution is [trusted](../mental-model/concepts/operations.md#trusted-execution): the Runtime has ordinary access to its host, and only tool calls routed through the Kernel are governed. The core is written in Python and served over HTTP; the web UI is TypeScript, using a client generated from the service's OpenAPI description.

### What version 1 imports

Each import needs the license review in [AGENTS.md](../AGENTS.md) before it is added. The two marked *spike* are decided by the spike below.

| Need | Candidate | Mental model |
| --- | --- | --- |
| Atomic commits and conditional writes | PostgreSQL transactions | [atomic decisions](../mental-model/mechanisms/execution-cycle.md#atomic-decisions-across-the-system) |
| Durable steps, dispatch and timers | DBOS (*spike*) | [before sending](../mental-model/mechanisms/execution-cycle.md#before-sending) |
| Agent loop, pausing on a tool call and resuming with its result, conversation state | Pydantic AI (*spike*) | [mediated tool sequence](../mental-model/mechanisms/integration.md#mediated-tool-sequence) |
| Tool argument and result validation | jsonschema | [value and schema fidelity](../mental-model/mechanisms/external-protocols.md#value-and-schema-fidelity) |
| Canonical JSON for hashing approved payloads | an RFC 8785 (JCS) library | [values](../mental-model/concepts/values.md#the-rules) |
| Retrieval for S3 | pgvector | [views and retrieval](../mental-model/mechanisms/state.md#views-and-retrieval) |
| Skill packages | the Agent Skills format | [skill and package](../mental-model/concepts/roles.md#skill-and-package) |
| MCP tools | the MCP Python SDK | [mapping worksheet](../mental-model/mechanisms/external-protocols.md#mapping-worksheet) |

### The spike

Two days, before the build. It answers three questions on S1's path, with a process killed at each step:

1. Does a Pydantic AI run paused on a deferred tool call resume correctly from history saved in Postgres after the process is killed? This is the seam both approval and, later, children rely on.
2. Which of ArrokothI's own promises can DBOS carry: retry-safe creation through workflow IDs, dispatch, cancellation, a durable mailbox, timers? And which steps does it re-run on its own, so that no step that may have sent the email is ever re-run [automatically](../mental-model/deployment.md#check-what-a-durable-substrate-retries-on-its-own)?
3. Can the saved conversation and the accepted Outcome commit in one transaction? If they can, a separate native checkpoint store, with its retention problem, is not needed.

The result decides between DBOS and a plain Postgres transaction for the execution layer, and confirms or replaces Pydantic AI.

### How it is tested

- **An independent oracle.** A fake email API that counts sends, drops replies and commits late. It is written by a different model family from the implementation, so the implementation cannot hide a duplicate.
- **Real faults from the first day.** Process kills against a real Postgres, not an in-memory fake.
- **One model check.** The effect chain (intent, approval, dispatch, unknown, reconcile) is specified once in TLA+ or a similar checker. The prose is not reviewed again after that.
- **Reviews** block only on a failing test, a production defect or a claim the code contradicts.

### Mental model changes for version 1

- Remove the [withdrawn claims](withdrawn.md) from their pages.
- Correct [lifecycle](../mental-model/mechanisms/lifecycle.md) wording: it lists six states, not five.
- Reword rules that assume JavaScript so that they hold in any language.
- Close the open question on the form of a Definition: a published blueprint version.
- Replace the old gate map in `mental-model/roadmap.md` with a link to this page.

## Later

These stay on their pages as goals. Each comes in when a story needs it.

| Goal | Brought in by | Mental model |
| --- | --- | --- |
| Child Executions in the smaller form: spawn, wait, cancel, account for required results, a spawn budget. Nested blueprints arrive with them | S4, S5 | [children](../mental-model/mechanisms/communication.md#children) |
| Messages between Executions, likely through A2A | S4, S5 | [addressed messages](../mental-model/mechanisms/communication.md#addressed-messages-and-replies) |
| Waits on several alternatives, wait timeouts and Execution deadlines | a story with deadlines | [waits](../mental-model/mechanisms/waits.md#declare-what-can-wake-the-execution) |
| Resumable output subscriptions | live dashboards or replay | [output](../mental-model/mechanisms/output.md#authorized-subscriptions-and-replay) |
| Several Kernel Workers and takeover of a stale attempt | load beyond one process | [writer epoch](../mental-model/concepts/identity.md#writer-epoch) |
| Runtimes outside the process: remote jobs, exposing blueprints over A2A | a remote Runtime | [Driver](../mental-model/driver.md#recovery-needs-more-than-a-job-id) |
| Isolated Execution through an imported sandbox, and distributed profiles | running untrusted code | [containment](../mental-model/mechanisms/resources.md#containment-claims) |
| Managed resources: reattachment, cleanup, capacity | sandboxes or workspaces | [resources](../mental-model/mechanisms/resources.md#resource-operations) |
| Progress migrations and forks | long-lived Executions across releases | [compatibility and migration](../mental-model/mechanisms/recovery.md#compatibility-and-migration) |
| Policy rules evaluated by Cedar | approval rules beyond "who may approve" | [check the concrete request](../mental-model/mechanisms/authority.md#check-the-concrete-request) |

## Future experiments

Ideas kept to be tested, each with the test that keeps or drops it.

| Experiment | Test | Kept if |
| --- | --- | --- |
| Child supervision: detaching or handing off a child, replacement by policy, control when the parent closes | Once children exist, run S4 or S5 with and without it | It prevents a failure the smaller children goal cannot handle |
| ArrokothI's own Agent and Workflow implementations, with stage barriers, joins, memory and context handling | Build one story both ways: on the imported framework and on the own implementation | The own implementation is clearly better on that story |
