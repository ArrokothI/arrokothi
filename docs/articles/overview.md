# ArrokothI: an overview

*Read first:* nothing. This is the first page.

## An email that went out twice

A small business owner puts a chat agent on their website. The agent talks to visitors and collects a name, a phone number and a short description of the job. When it has all three, it drafts an email to the business with the new lead. The owner reads the draft, clicks approve, and the agent sends it.

Now restart the server at the wrong moment. The agent has called the email service, and the service has sent the email. Before the agent can save the fact that it sent it, the process dies. When the server comes back, the agent framework resumes from its last saved point, which is just before the send. So it sends again, and the business gets the same lead twice.

Restart it at a slightly different moment and the opposite can happen. The framework saved "sent" just before calling the email service, and the process died before the call went out. After the restart, the agent believes the email was sent, and the lead is lost.

A third failure needs no restart at all. The owner approves the draft. Then, before sending, the agent rewrites one sentence. Nothing checks that the email that goes out is the one the owner approved.

None of these is a bug in the model or the prompt. An agent framework is built to run the agent, not to keep a trustworthy record of two things: what has really happened so far, and which actions outside the program have really been done. All three failures come from that missing record.

## One place keeps the record

ArrokothI keeps that record. It splits the work in two:

- The **Kernel** records what has been accepted: which steps are done, which inputs have been taken into account, and which actions were requested, approved, attempted and confirmed.
- The **Runtime** does the work: the model calls, the tools, the memory. A Runtime can be an agent framework such as Pydantic AI or LangGraph, a workflow engine, or ordinary code.

In one line: **the Kernel manages execution; the Runtime decides how to do the work.** The Kernel never looks inside the Runtime's work. The Runtime never decides on its own that an action the Kernel governs is done.

Two more pieces complete the picture.

- An **Execution** is one piece of work that is managed on its own, such as "handle this website visitor". The application decides how big one is. A chat session can hold several Executions, and a whole workflow of several agents can be one.
- The **Driver** connects the Kernel to one Runtime framework, such as Pydantic AI. It translates between the Kernel's messages and that framework's own API. A Driver can be a small function; it does not have to be a separate service.

The rest of these documents uses the word *native* for anything that belongs to the Runtime's own framework rather than to ArrokothI: its API, its saved sessions, its tool calls. The Driver is the only place where native work and the Kernel meet.

## How the two sides talk

Two messages move the work forward.

An **Activation** is the Kernel's request: "advance this Execution, starting from this saved progress, taking these new inputs into account." The Kernel fixes the inputs of an Activation when it prepares it, before sending. Nothing is added to it later.

An **Outcome** is the Runtime's answer. It proposes everything at once: the new progress to save, any output, any actions it wants done through the Kernel, and one next step. The next step is to continue, to wait for something, to complete, or to fail. The Kernel checks the Outcome and then accepts all of it as one decision, or rejects all of it. It never accepts half.

Other signals also cross between the two sides, such as a request to cancel. They keep the exchange running, but only an accepted Outcome changes what the Kernel records as done.

```mermaid
flowchart TD
  App[Application: create, send input, inspect, cancel] --> K[Kernel]
  K -->|Activation: advance this work| D[Driver]
  D --> R[Runtime: code, agent or workflow]
  R --> D
  D -->|Outcome: proposed progress and next step| K
  K -->|Approved action| A[Adapter for an external service]
  A -->|Result| K
```

The application talks to the Kernel through four requests: create an Execution, send it input, inspect it, and cancel it. The Kernel does not sit and wait while the Runtime computes. It sends the Activation and records the Outcome when it arrives, which may be seconds or hours later.

## How a tool call becomes an Effect

An agent acts on the world through tools. To the model, sending the email is an ordinary tool, `send_email`, with a recipient and a body. The difference is what happens when the model calls it.

The Driver does not run the tool. It pauses the agent at that tool call, saves the agent's state, and returns an Outcome that proposes an **Effect**: a request for this exact action to go through the Kernel. The Kernel decides whether it may happen and records what came of it; a trusted adapter performs it. When the action's result arrives, a later Activation hands the result back to the paused agent, which carries on as if the tool had just returned.

Not every tool has to work this way. A tool that only reads, or whose repetition does no harm, can stay native and run inside the Runtime. Only actions that go through the Kernel get the Kernel's guarantees. Which tools to route through the Kernel is a decision for whoever builds the agent.

## The email again, with ArrokothI

Here is the same lead, step by step.

1. A visitor opens the chat. The application asks the Kernel to create an Execution, with the visitor's first message as its first input.
2. Each later message is recorded by the Kernel as an **Event**: an input that has been accepted for this Execution. The Kernel sends an Activation carrying the new Events. The Runtime's reply to the visitor is output in its Outcome; the application reads that output from the Kernel and shows it in the chat. The Outcome's next step is to wait for the visitor's next message.
3. Once it has all three fields, the agent drafts the email and calls `send_email`. Its Outcome proposes the Effect, proposes saving its progress, and asks to wait for the result.
4. The Kernel accepts that Outcome. From this moment, the saved progress and the request to send exist together; there is no point at which one is recorded without the other.
5. The send needs the owner's approval. The owner is shown the exact email, and the Kernel binds their yes to that exact request. A change that alters what the email says or who receives it makes it a different request, which needs a new yes. Waiting for that yes does not need the Runtime to be running.
6. With the yes recorded, the Kernel admits the send: it checks permissions once more and records that it is about to send. Then an adapter, the trusted code that talks to the email service, sends the exact approved request.
7. The service's authenticated confirmation comes back as a new Event. A later Activation hands it to the agent, which proposes completing the Execution. The Kernel accepts that, and the work is done.

Now restart the server at the worst moment: after the Kernel recorded the send, before any confirmation came back. The Kernel recorded the send *before* the adapter sent it, so its records cannot say whether the email went out. The process may have died just before the send or just after it. So the result is **unknown**.

The Kernel does not send again to find out, because sending again is exactly how the lead arrived twice. If there is an authorized way to ask the email service what happened, the Kernel asks. If there is none, the result stays "unknown", the Kernel reports it to the application, and the email stays an open item until someone resolves it.

A retry is allowed in only two cases. The first is when the email service itself ignores a repeated request with the same key, within the time that guarantee lasts. The second is when there is proof that the first attempt never ran. Even then, the retry is the same action, not a new one, and it is checked again against current permissions and the owner's approval.

The same restart no longer loses the lead either, provided the Kernel's records are kept in storage that survives a restart. Each visitor message the Kernel accepted is still recorded, and the Runtime's last accepted progress is still saved. Whether the agent can pick up from there is the Driver's call, which comes next.

## What ArrokothI guarantees

- **Only the current attempt's answer counts.** One run of the Runtime answering one Activation is a *Runtime attempt*, or *attempt* for short. If an attempt loses its connection, an authorized takeover can give the same Activation to a replacement attempt. If the old attempt reconnects later and returns an answer, that answer is refused; it cannot overwrite what the replacement got accepted. Many Executions can run at once, and each still has only one current line of work.
- **Progress and requested actions are saved together.** Accepting an Outcome records its progress and its requested actions in one step. The actions themselves happen afterward. Nothing can roll back an email once a service has sent it.
- **Every accepted input is accounted for.** An input that arrives early is kept until the Runtime can handle it. Handing an input to the Runtime is one fact; the Runtime's accepted Outcome confirming it took the input into account is another. An Execution that ends with inputs never handled has to say what became of each one.
- **Recovery happens in two steps.** First the Kernel restores what it had accepted, provided its records survive the restart. Then the Driver decides whether the Runtime's own work can safely continue. When nobody can show that continuing is safe, the Execution is held with a visible reason rather than resumed on a guess.
- **Permissions apply to actions that go through the Kernel.** An Effect is checked against current permissions and required approvals. A native tool that reads files or calls the network directly is outside these checks. Keeping such tools contained is the deployment's job.

Ending an Execution records how it ended: a result if it completed, an error if it failed. It does not prove three things. The result may not have reached anyone yet. Some process working on it may still be running. And an action whose result is unknown is still unknown, not failed. Each of those is a separate fact that needs its own evidence.

## Pieces, not machines

The diagram above shows responsibilities, not servers. One backend process can run the Kernel, the Driver and the Runtime together. Another setup can run the Runtime on a separate host and keep the Kernel's records in a database. One process can host many Executions.

Splitting the pieces across processes changes which failures each piece survives on its own, and the pieces then have to authenticate each other. It does not make a piece's state survive a crash of that piece, and it does not make its actions safe to retry. Those come from durable storage and from the rules above.

## The factory on top

Everything so far is ArrokothI's execution layer. On top of it sits the **factory**: the part where people, including people who have never built an agent, assemble agents and workflows with an AI assistant's help. What they build is a **blueprint**, and each published version of a blueprint is a program the execution layer can run. The lead-collection agent above could be built this way, and it would get the guarantees above without its builder knowing they exist. The [factory pages](../architecture/factory/README.md) describe it.

## What stays outside ArrokothI

The application owns its users, its business rules, its resources and its screens. The Runtime owns model calls, prompts, context and memory.

ArrokothI's own code is meant to stay small. Where a good open-source project already does a job, such as the agent loop, model providers, MCP (the Model Context Protocol, a standard way to connect tools to models) or storage, ArrokothI uses it instead of rebuilding it.

A new idea is added to the Kernel only when the Kernel needs it to keep one of the guarantees above. A feature that is useful inside a Runtime can stay inside the Runtime.

## How these documents are organized

There are two kinds of page.

**Articles**, like this one, explain how to think about ArrokothI, one angle at a time. They may repeat an idea that another article also covers, because each tells it from its own side.

**Architecture pages** state exactly what ArrokothI promises. Each term and each rule is defined on one page only, and the other pages link to it. When an article and an architecture page disagree, the architecture page is right, and the article needs fixing.

Neither kind says what has been built. The [roadmap](../plan/roadmap.md) says what each version builds, and [withdrawn claims](../plan/withdrawn.md) lists what ArrokothI no longer promises.

## What to remember

- The Kernel records what has been accepted. The Runtime does the work. The Driver connects them.
- An Activation asks the Runtime to advance one Execution. An Outcome is the Runtime's answer, accepted whole or not at all.
- An action that goes through the Kernel is an Effect. To the agent it is an ordinary tool call that pauses until the result comes back.
- The Kernel binds approval to the exact request, records each attempt before it is sent, and keeps "unknown" as an honest answer instead of sending twice.
- Recovery restores the Kernel's records first, then asks whether the Runtime's work can safely continue.

## Read next

The next four articles each take one piece and look at it closely. Read them in this order:

1. [The Kernel](kernel.md): how accepted records coordinate the work.
2. [The Runtime](runtime.md): how the work stays in the Runtime's own framework.
3. [The Driver](driver.md): what translation and recovery must preserve.
4. [Deployment](deployment.md): where code runs, and what each setup can promise.

After those, the [architecture book](../architecture/README.md) follows one report through every part of the system. To look up one term, use the [reference index](../architecture/reference.md).
