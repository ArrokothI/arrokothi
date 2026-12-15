# ArrokothI: an overview

*Read first:* nothing. This is the first page.

## An email that went out twice

A small business owner puts a chat agent on their website. The agent talks to visitors and collects a name, a phone number and a short description of the job. When it has all three, it drafts an email to the business with the new lead. The owner reads the draft, clicks approve, and the agent sends it.

Now restart the server at the wrong moment. The agent has called the email service, and the service has sent the email. Before the agent can save the fact that it sent it, the process dies. When the server comes back, the agent framework resumes from its last saved point, which is just before the send. So it sends again, and the business gets the same lead twice.

Restart it at a slightly different moment and the opposite can happen. The framework saved "sent" just before calling the email service, and the process died before the call went out. After the restart, the agent believes the email was sent, and the lead is lost.

A third failure needs no restart at all. The owner approves the draft. Then, before sending, the agent rewrites one sentence. Nothing checks that the email that goes out is the one the owner approved.

None of these is a bug in the model or the prompt. Each one is a question the agent framework was never asked to answer: what has really happened so far, and which actions outside the program have really been done?

## One place decides what happened

ArrokothI answers those two questions and leaves everything else to existing tools. It splits the work in two:

- The **Kernel** records what has been accepted: which steps are done, which inputs have been taken into account, and which actions were requested, approved, sent, and confirmed.
- The **Runtime** does the work: the model calls, the tools, the graph, the memory. A Runtime can be an agent framework such as Pydantic AI or LangGraph, a workflow engine, or ordinary code.

In one line: **the Kernel manages execution; the Runtime decides how to do the work.** The Kernel never looks inside the Runtime's work. The Runtime never decides on its own that an action is done.

Two more pieces complete the picture.

- An **Execution** is one piece of work that is managed on its own, such as "handle this website visitor". The application decides how big one is. A chat session can hold several Executions, and a whole multi-agent workflow can be one.
- The **Driver** connects the Kernel to one kind of Runtime. It translates between the Kernel's messages and the Runtime's own API. A Driver can be a small function; it does not have to be a separate service.

The rest of these documents uses the word *native* for anything that belongs to the Runtime's own framework or service rather than to ArrokothI: a native API, a native session, a native tool call. The Driver is the only place where native work and the Kernel meet.

## How the two sides talk

The Kernel and the Runtime exchange two kinds of message.

An **Activation** is the Kernel's request: "advance this Execution, starting from this saved progress, taking these new inputs into account." The inputs in an Activation are fixed when it is sent. Nothing is added to it later.

An **Outcome** is the Runtime's answer. It proposes everything at once: the new progress to save, any output, any actions it wants done outside, and what the Execution should wait for next. The Kernel checks the Outcome and then accepts all of it as one decision, or rejects all of it. It never accepts half.

```mermaid
flowchart TD
  App[Application: create, input, inspect, cancel] --> K[Kernel]
  K -->|Activation: advance this work| D[Driver]
  D --> R[Runtime: code, agent or workflow]
  R --> D
  D -->|Outcome: proposed progress and next step| K
  K -->|Admitted action| S[Application or external service]
  S -->|Authenticated result| K
```

The Kernel does not sit and wait while the Runtime computes. It sends the Activation and records the Outcome when it arrives, which may be seconds or hours later.

## The email again, with ArrokothI

Here is the same lead, step by step.

1. A visitor opens the chat. The application asks the Kernel to create an Execution for this conversation.
2. Each message the visitor sends is recorded by the Kernel as an **Event**: an input that has been accepted for this Execution. The Kernel sends an Activation carrying the new Events. The Runtime replies, asks for the next field, and returns an Outcome that says "wait for the visitor's next message".
3. Once it has all three fields, the Runtime drafts the email. It does not send it. Its Outcome instead proposes an **Effect**: a request for the Kernel to perform the action on its behalf. The same Outcome saves the Runtime's progress and says "wait for the result of this Effect".
4. The Kernel accepts that Outcome. From this moment, the saved progress and the request to send exist together; there is no point at which one is recorded without the other.
5. The send needs the owner's approval. The owner is shown the exact email, and the Kernel binds their yes to that exact request. If anything about it changes later, even one sentence, it is a different request and needs a new yes.
6. The Kernel sends the email through the email service. The service's confirmation comes back as a new Event, and a later Activation hands it to the Runtime, which records the lead as done.

Now restart the server again at the worst moment: after the Kernel sent the email, before the confirmation arrived. When the server comes back, the Kernel's records say the send was attempted and the result never arrived. That result is **unknown**. The Kernel does not send again to find out, because sending again is exactly how the lead arrived twice. It asks the email service what happened, if the service can say. If the service can't, the Kernel records the answer as "unknown", where the owner can see it. A retry is allowed only when the email service itself guarantees that a repeated request is ignored, or when there is proof that the first one never ran.

The same restart no longer loses the lead either. Each visitor message the Kernel accepted is still recorded, and the Runtime's last accepted progress is still saved, so the conversation continues from there.

## What ArrokothI guarantees

- **One current line of work per Execution.** Many Executions can run at once, but for any one Execution only one attempt's answer can be accepted. Suppose an attempt loses its connection and a replacement takes over. If the old attempt reconnects later and returns an answer, that answer cannot overwrite what the replacement already got accepted.
- **Progress and requested actions are saved together.** Accepting an Outcome records its progress and its requested actions in one step. The actions themselves happen afterward. Nothing can roll back an email once a service has sent it.
- **Every accepted input is accounted for.** An input that arrives early is kept until the Runtime can handle it. The Runtime receiving an input is a separate fact from the Runtime confirming it took that input into account.
- **Recovery happens in two steps.** First the Kernel restores what it had accepted, provided its records are kept in storage that survives a restart. Then the Driver decides whether the Runtime's own work can safely continue. When nobody can show that continuing is safe, the Execution is held with a visible reason rather than resumed on a guess.
- **Permissions apply to actions that go through the Kernel.** An action proposed as an Effect is checked against current permissions and required approvals. A tool that reads files or calls the network directly, without going through the Kernel, is outside these checks. Keeping such tools contained is the deployment's job.

Finishing an Execution records its result. It does not prove that anyone read that result, that every remote process stopped, or that an action whose result is unknown failed. Each of those is a separate fact that needs its own evidence.

## Pieces, not machines

The diagram above shows responsibilities, not servers. One backend process can run the Kernel, the Driver and the Runtime together. Another deployment can run the Runtime on a separate host and keep the Kernel's records in a database. One process can host many Executions.

Moving a piece to another process changes where it runs, nothing more. It does not make that piece's state survive a crash, and it does not make its actions safe to retry.

## What stays outside ArrokothI

The application owns its users, its business rules, its resources and its screens. The Runtime owns model calls, prompts, graph steps, context and memory. ArrokothI imports the parts other projects already do well, such as the agent loop, model providers, MCP and storage.

The Kernel gains a new idea only when it needs that idea to keep one of the guarantees above. A feature that is useful inside a Runtime can stay inside the Runtime.

## How these documents are organized

There are two kinds of page.

**Articles**, like this one, explain how to think about ArrokothI, one angle at a time. They may repeat an idea that another article also covers, because each tells it from its own side.

**Architecture pages** state exactly what ArrokothI promises. Each term and each rule is defined on one page only, and the other pages link to it. When an article and an architecture page disagree, the architecture page is right, and the article needs fixing.

Neither kind says what has been built. The [roadmap](../plan/roadmap.md) says what each version builds, and [withdrawn claims](../plan/withdrawn.md) lists what ArrokothI no longer promises.

## What to remember

- The Kernel records what has been accepted. The Runtime does the work. The Driver connects them.
- An Activation asks the Runtime to advance one Execution. An Outcome is the Runtime's answer, accepted whole or not at all.
- Actions outside the program are Effects. The Kernel sends them, binds approval to the exact request, and keeps "unknown" as an honest answer instead of sending twice.
- Recovery restores the Kernel's records first, then asks whether the Runtime's work can safely continue.

## Read next

The next four articles each take one piece and look at it closely. Read them in this order:

1. [The Kernel](kernel.md): how accepted records coordinate the work.
2. [The Runtime](runtime.md): how the work stays in the Runtime's own framework.
3. [The Driver](driver.md): what translation and recovery must preserve.
4. [Deployment](deployment.md): where code runs, and what each setup can promise.

After those, the [architecture reading path](../architecture/README.md#reading-path) gives the exact rules in order. To look up one term, use the [reference index](../architecture/reference.md).
