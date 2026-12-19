# 2. Who writes the report

*Runtime, Driver, Activation and Outcome*

Monday, 09:00. The [Kernel](01-starting-a-report.md) has just created week 37, an [Execution](01-starting-a-report.md) the application can address by its ID. The Kernel keeps week 37's record but never runs its program, so something else has to write draft 1. This chapter answers two questions. Who does the work? And how does the Kernel stay in charge of what counts?

## A Runtime does the work, and the Kernel decides what counts

The **Runtime** is the code that does an Execution's work. It can be an agent framework, a workflow engine or a plain script. It keeps its own way of working, such as its model loop and its memory. The Kernel never looks inside. Week 37's Runtime is the report agent, in which a model decides what to do next.

A **Driver** is a small adapter that knows one kind of Runtime and translates between it and the Kernel. The report agent is built with an existing agent framework. A Driver for that framework turns the Kernel's questions into calls the framework understands, and turns the framework's answers back. A Driver can be as small as one function in the same process.

An **Activation** is the Kernel's question to the Runtime: continue this Execution from exactly this saved progress, with exactly these new inputs. Week 37's first Activation is A1. It starts from no progress and carries the input from the create request.

An **Outcome** is the Runtime's proposed answer to one Activation. It holds new progress, anything the Runtime produced or wants done, and one next step. A1's Outcome will hold draft 1.

**Progress** is the saved state the Runtime needs to continue later. The Kernel stores it and hands it back unchanged, but never reads it. Each time the Kernel accepts new progress, it gives it the next number: revision 1, revision 2, and so on. The Kernel assigns these numbers, not the Runtime.

**Acceptance** is the Kernel's decision that turns an Outcome from a proposal into part of the record. The Kernel accepts all of an Outcome or none of it.

The **Runtime contract** is the versioned set of rules a Driver follows when it translates. It says how an Activation becomes a call to the Runtime. It also says how the Runtime's answer, including its progress, becomes an Outcome. Like the [Definition](01-starting-a-report.md), the program week 37 runs, the contract's revision was fixed when week 37 was created. The version of the format its progress is stored in was also fixed at creation.

## One question and one answer

Here is A1, from question to accepted answer.

1. Week 37 is ready to run. Before sending anything, the Kernel records A1: no progress yet, the input from the create request, and the versions week 37 fixed at creation.
2. The Kernel hands A1 to the Driver and stops waiting. The agent may answer in a second or in an hour. Meanwhile the Kernel is free for other work.
3. The Driver translates A1 into a call the report agent understands. The agent writes draft 1 and decides to ask the editor for a review.
4. The Driver turns the agent's answer into A1's Outcome. Its progress holds draft 1. It asks for the editor's review. Its next step is to wait for the editor's answer.
5. The Kernel checks the Outcome. It must answer A1, build on the progress A1 started from, come from the worker allowed to answer A1, and be well formed.
6. The Kernel accepts the whole Outcome in one decision. The progress becomes revision 1.

The Kernel records A1 before sending it. Suppose it sent first and crashed before recording. A Runtime could then be working on a question that nobody can reconstruct: which inputs, and from which progress? With A1 recorded first, a restart finds the exact question and can send it again unchanged. Whether sending it again is safe is a separate matter, which [chapter 11](11-a-machine-restarts.md) takes up.

Once recorded, A1 never changes. New input needs a new Activation. Suppose the Kernel slipped a note from the editor into A1 while the agent was working. The agent's answer would then be accepted against inputs it was never computed from. [Chapter 3](03-waiting-for-the-editor.md) shows where such input waits instead.

An Activation has at most one accepted Outcome. [Chapter 10](10-two-workers-one-question.md) shows whose answer counts when two arrive.

### The Driver translates, and the Kernel decides

Each party keeps to its own role. The Kernel never calls the agent's framework itself, and it never reads progress. The Driver translates in both directions, but it decides nothing about what counts. Only acceptance turns the agent's work into part of week 37's record.

A Driver adapts one kind of Runtime, not one Execution. Any number of Executions can share one Driver, and week 37 is only one of them. A Driver can also be replaced, even in the middle of an Execution. The replacement must follow the same Runtime contract revision.

### Every Outcome ends with one of four next steps

- `continue`: there is more to do and nothing to wait for. The Execution is due for another Activation at once.
- `await`: the Runtime cannot go on until something arrives that the Kernel can see. A1's next step is this one: wait for the editor. [Chapter 3](03-waiting-for-the-editor.md) follows it.
- `complete`: the work is finished, with a result. The Kernel checks this claim before accepting it, as [chapter 8](08-finishing.md) explains.
- `fail`: the work ended without a result.

### The Kernel accepts all of an Outcome or none of it

The parts of an Outcome describe one decision the agent made. So the Kernel accepts them together or not at all. Picture the Kernel accepting A1's request for a review, but not the progress that decided to make it. The Kernel would then hold a request that the agent's saved state has no record of making. Picture the reverse, and the agent's saved state would expect a review that nobody was asked for. Neither record describes a decision the agent actually made.

## What you can now predict

On Tuesday the team upgrades the Driver. The new Driver saves the agent's conversation in a different shape. That is a new Runtime contract revision: the same program, translated differently.

Week 37 fixed the old contract revision on Monday. Every later Activation for week 37, from A2 on, carries that revision. So only a Driver that follows the old revision may continue week 37. The new Driver would read week 37's saved conversation under the wrong rules, and the agent would resume with a damaged conversation. If no Driver for the old revision is available, week 37 must not continue. A matching revision is required, but it is not all that continuing requires. [Chapter 11](11-a-machine-restarts.md) covers the rest, and what happens to work that cannot safely continue.

Tuesday's other change is a different kind. At 11:00 the team publishes *Weekly report* v4. That is a new Definition: a different program. Week 37 fixed its Definition at creation too, so it keeps v3. Each kind of change has its own version, so the Kernel can detect either one instead of guessing.

## Easy to confuse

- **An Outcome and what happened.** Suppose the Kernel rejects A1's Outcome. None of it is accepted: not the progress, not draft 1, not the request for a review, not the next step. The Kernel may still record the rejection and its reason. Rejection also undoes nothing the agent already did, such as its model calls. The Kernel decides what counts, and it cannot reverse what has already happened.
- **The contract and the progress format.** Both have versions, and both concern reading saved progress. The format version says how stored bytes become a value, such as JSON text becoming a structure. The contract says what that value means when the agent resumes. After Tuesday's upgrade, week 37's progress still reads as valid JSON. Only the contract revision shows that its meaning changed.

You can now follow one question and its answer between the Kernel and the report agent, and say what the Kernel has accepted.

**Exact rules:** [one exchange](rules/exchange.md).
