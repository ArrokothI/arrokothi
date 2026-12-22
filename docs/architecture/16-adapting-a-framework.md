# 16. Adapting a framework

*Drivers and external protocols*

The report agent is built with an existing agent framework. Before the first weekly report could run, someone had to write the [Driver](02-who-writes-the-report.md) for that framework. The framework already does a lot by itself. It keeps the conversation, starts helper agents, retries failed tool calls and can pause for a person. This chapter answers what a Driver must do about each of these, and how tools and agents from elsewhere connect.

## Keep what the framework does well

A **native feature** is something the framework already does by itself. For each one, a Driver has three honest choices. It can leave the feature alone, translate it into the [Kernel](01-starting-a-report.md)'s terms, or say that the feature is not supported. This is what week 37's Driver does:

| Native feature | The Driver's choice | Why |
| --- | --- | --- |
| Model calls, [local branches](14-inside-a-runtime.md) and helper agents | Leaves them alone | They are the Runtime's own work |
| Saving the conversation | Puts it in [progress](02-who-writes-the-report.md) | The next [Activation](02-who-writes-the-report.md) continues from it |
| Running a tool | Pauses the agent at the call, and turns the call into an [Effect](04-publishing-the-report.md) | The Kernel can then check and record the action |
| Retrying a failed tool call | Turns it off | A retry the Kernel does not know about can repeat an action |
| Pausing for a person | Turns it into a [human input request](07-asking-others.md) and a [wait](03-waiting-for-the-editor.md) | The answer then comes back in one way only |
| Reporting "success" | Checks what the word means here | This framework also says "success" when it has paused for a person. That is a wait, not a `complete` |

The last row is easy to miss. A Driver translates what a word means, not the word itself.

### Change as little as possible

The less a Driver changes in the framework, the fewer places it can go wrong. So its author starts from the smallest connection that does the job:

- **One action.** Another Execution needs one thing from the framework, such as a chart. The whole framework can then stand behind one [operation](04-publishing-the-report.md). The Kernel sees one action and its result.
- **One Runtime.** The framework does an Execution's work, and nothing it does outside needs the Kernel's check. The Driver translates only Activations and [Outcomes](02-who-writes-the-report.md).
- **A Runtime with its tools connected.** The framework also acts outside, and those actions need approval or a record. The Driver then turns its tool calls into Effects too. The report agent needs this, because it publishes.

If the framework alone already does everything a team needs, the team may not need ArrokothI for that work. A fair comparison has to be able to end that way.

## The support record says what holds

Other people rely on a Driver without reading its code. So a Driver comes with a **support record**: its author's published statement of which guarantees the Driver keeps for its framework, and what shows it. These are some lines from the record of week 37's Driver:

| Question | Answer | What shows it |
| --- | --- | --- |
| Can an Activation be run again after a crash? | Yes. What repeats is model calls, reads, and new files in the agent's own folder. Nothing uses those files until an accepted Outcome names them | A test that stops the process at each point of an Activation |
| Can the Driver find work that is still running after the worker restarts? | Not supported. The framework runs only inside the worker | |
| Which actions go through the Kernel? | Every tool the blueprint declares. The framework's own web search is turned off | A test that calls each tool and checks the Kernel's record |
| Does cancelling stop the model call? | No. The Driver asks the framework to stop, but the call already sent is still billed | A test that cancels during a call |

"Not supported" is a useful answer. Because of the second line, the Kernel knows never to try to [reattach](11-a-machine-restarts.md) for this Driver. A record that says yes to everything is either a remarkable Driver or an untested one, and a reader cannot tell which.

Each yes needs a test against the framework version it names. Reading the framework's code is not enough, and a new framework version needs the tests again.

## Tools and agents from elsewhere

Some tools and agents speak a public protocol. **MCP** is a protocol through which a server offers tools to agents. **A2A** is a protocol through which one agent asks another for work. Neither changes what the Kernel does. Someone maps the protocol's things onto the ones this book has taught.

### Bringing tools in

The finance team's *Sales figures* blueprint, which produces week 37's final figures ([chapter 7](07-asking-others.md)), uses two tools from an MCP server. The finance team brought them in when it built the blueprint.

1. **Choose the server.** The finance team names the server, and the deployment logs in to it. The login is kept by the [trusted adapter](04-publishing-the-report.md), never by the agent.
2. **Read its list.** The server lists its tools, with a description of each. The descriptions are claims made by the server's author. "This tool is safe and needs no approval" tells the team what the author thinks. It grants nothing.
3. **Turn tools into operations.** The team picks two tools. Each becomes an operation with its own version, arguments and result, and the blueprint names the exact version of both. Tools the team did not pick do not reach the agent.
4. **Use them like any other.** When the agent calls one, the call becomes an Effect. It passes [admission](04-publishing-the-report.md), and the trusted adapter makes the call.
5. **Read the answer carefully.** The server's "OK" says that the request arrived and was answered. It does not say that the work was done. If the answer makes no sense, and nothing else shows whether the work happened, the result is unknown ([chapter 4](04-publishing-the-report.md)).

If the server later changes a tool's arguments or its result, that takes a new version of the operation. The published blueprint version still names the old one, so its Executions do not pick up the change unnoticed. But a server can also change what a tool does and say nothing. Naming an exact version does not protect against that. So choosing a server means trusting whoever runs it.

### Letting others in

The reporting team can also offer its own work outside. Suppose it lets another team's agent ask for a weekly report through A2A. It chooses exactly what to offer: starting a report and reading its result. Here, each A2A task becomes an Execution. The caller is a [principal](05-the-editor-approves.md) like any other, and the new Execution gets only the [authority](01-starting-a-report.md) the team set for such callers. Nothing else becomes visible, such as the Execution History, the other tools or the agent's memory. Knowing a task's ID gives no right to read it.

## What you can now predict

**The Driver leaves the framework's retry on.** Change one fact: the Driver's author forgot that the framework retries failed tool calls. On Wednesday, the publication service does not answer, and A4 tells the agent that the result is unknown. The framework takes that as a failure and calls the publish tool again. The Driver turns this call into a new Effect. The application has set no idempotency key that would match it to the first one. So to the Kernel it is a new action, not a retry ([chapter 12](12-the-service-may-have-published.md)). Admission holds it for a yes of its own. If the editor gives one without noticing, the report may be published twice. For an operation that needs no yes, not even that would stand in the way. So a support record has to say what the framework repeats by itself. The simplest answer is to turn the retry off, as the table at the start of this chapter does.

## Easy to confuse

- **A job ID and work that can be recovered.** Suppose a framework ran the agent as a job on its own service. It gives the Driver a job ID. The ID is a [locator](11-a-machine-restarts.md). It can help find the job. It does not show that the job is still there, that only one worker controls it, or that running it again is safe. And if the connection breaks before the ID arrives, the Driver has a job it cannot name. So the Driver chooses a name for the job, and records it before starting the job. That helps if the service can look the job up by that name, or returns the same job when asked to start it again. If it can do neither, the support record says so, and the Kernel may have to [hold](11-a-machine-restarts.md) the work.
- **Speaking a protocol and keeping a promise.** "This server speaks MCP" says how to call its tools. It does not say whether a call can safely be repeated, or whether a failure is certain. Those answers belong to the operation the tool became.

You can now say what a Driver does with each thing its framework already does, and what a support record must be able to show.

**Exact rules:** [Drivers and external protocols](rules/drivers.md).
