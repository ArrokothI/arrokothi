# 17. Where it runs

*Processes, trust, storage and resources*

The team runs the report application in two places. One is a developer's laptop, where they build and try it. The other is production, where week 37 lives. Both run the same *Weekly report* v3 under the same rules. This chapter answers what a deployment has to provide, and what it may honestly promise.

## Two jobs for processes

The [Kernel](01-starting-a-report.md) and the [Runtime](02-who-writes-the-report.md) are not processes. Something has to run them.

A **Kernel Worker** is a process that makes the Kernel's decisions: accepting an [Outcome](02-who-writes-the-report.md), recording an [Event](03-waiting-for-the-editor.md), sending an [Activation](02-who-writes-the-report.md). When [chapter 11](11-a-machine-restarts.md) said that the Kernel restarts, it meant this process. The Kernel's records are in the database, so another Kernel Worker can carry on from them.

An **Execution Host** is a process that runs Runtime code. Chapters 10 and 11 called it the worker. If week 37's agent uses too much memory, it is the Execution Host that crashes.

| | On the laptop | In production |
| --- | --- | --- |
| Kernel Worker | One process does both jobs | Several processes share the work |
| Execution Host | The same process | A container for the agent |
| Database | A Postgres that ArrokothI starts and stops itself | A Postgres that runs on a server |
| What the agent's code can reach | Everything the developer's account can reach | Only the Kernel, the model gateway and the data the team granted |
| The services' keys | In the same process as the agent's code | In the [trusted adapters](04-publishing-the-report.md) and the gateway, outside the container |

In both, the Kernel commits every decision to the database before anyone acts on it. So what it accepted survives when a process dies. Neither column promises more than that. A destroyed disk is a different failure. It needs protection of its own, such as a backup.

Separate processes cost more to run and to test. In return, a crash of one does not have to take down the other. That works only if something enforces it. Two processes on one machine still share its memory, unless each has a limit.

## How far can the agent's code reach?

**Trusted execution** means that the deployment lets Runtime code reach whatever its process can reach, and says so. The laptop works this way. The report agent still acts outside only through its blueprint's tools, because the factory's agent loop offers the model nothing else. But nothing confines the code itself. Code written by hand could open any file, or read the keys kept in the same process. "Trusted" does not mean that someone checked the code. It means that someone decided not to confine it.

**Isolated execution** means that Runtime code can reach only what it was given, and that tests have shown it. Production works this way. The agent's container can reach the Kernel, the model gateway and the granted data. It cannot reach the publication service, or the trusted adapter that calls it. If it could call the adapter itself, it could publish without [admission](04-publishing-the-report.md).

A container alone does not make an Execution isolated. The team has to try to break out, against the real setup: read another team's files, call an address outside, find a key left in the environment. What was never tested is not isolated. It is also not trusted execution, because nobody decided to allow it. It is unknown.

## Week 37 in production

1. **A Kernel Worker sends A3.** It records A3, and the [Driver](02-who-writes-the-report.md) passes it to the container.
2. **The agent works.** Its model calls go to the gateway. The gateway holds the model provider's key and counts what each call costs. So a limit on spending is enforced there, not in the agent.
3. **The agent needs a workspace.** It draws the report's charts as new files in a folder, and draft 3 names the ones it uses. The deployment records that this folder belongs to week 37, and who must remove it later. The container's connection to the folder can close and open again. Closing it never deletes the folder.
4. **The Outcome goes back.** A Kernel Worker accepts A3's Outcome. It need not be the one that sent A3.
5. **Week 37 is `WAITING`.** That does not tell the deployment that the agent has stopped ([chapter 3](03-waiting-for-the-editor.md)). This deployment shuts containers down during a wait, and its published settings say so.
6. **Week 37 is `COMPLETED`.** The folder is still there. `COMPLETED` is a decision in the Kernel's record, and it removes nothing. **Cleanup debt** is what still has to be cleaned up after an Execution has ended. The deployment records the folder, who must remove it and by when.

Step 6 matters even more after a cancellation. The Kernel's record says `CANCELLED` at once. The container may still be running, and a model call already sent is still billed. An action already sent may still happen, and removing the container does not settle it ([chapter 8](08-finishing.md)).

## What the deployment publishes

Earlier chapters left some choices to the deployment. Whoever builds on it needs to know them, so it publishes its answers:

- how long it keeps stored answers, output and action records ([chapters 9](09-the-reply-is-lost.md) and [13](13-what-the-record-proves.md));
- how often it runs one Activation again before it [holds](11-a-machine-restarts.md) the Execution;
- what happens to an Execution when no Driver for its version is left ([chapter 11](11-a-machine-restarts.md));
- that it shuts workers down during a wait, if it does;
- whether execution is trusted or isolated, and what the tests covered.

## What you can now predict

**Many businesses share one deployment.** Change one fact: a provider runs the assistants of a hundred small businesses in one deployment. Each business is a [principal](05-the-editor-approves.md) of its own, with its own [authority](01-starting-a-report.md), settings and limits. The Kernel keeps their requests apart. But some of these assistants run code the provider did not write, such as scripts in an imported [Skill](14-inside-a-runtime.md). Under trusted execution, one business's script could read another's data directly, without asking the Kernel for anything. So this provider needs isolated execution.

**The team builds on an engine that repeats steps.** Change a different fact: the team builds its deployment on an existing engine that already provides storage and timers. Such an engine may run a step again by itself when the step's answer never arrives. That is harmless for a step that only computes, if computing it again costs nothing that matters. A repeated model call is billed again and may answer differently, so the team has to accept that. For the step that calls the publication service, it could publish the report twice, and the Kernel would have admitted only one [action attempt](04-publishing-the-report.md). So before the team adopts the engine, it finds out which steps the engine repeats. It turns that off for every step that acts outside, and leaves those to the rules of [chapter 12](12-the-service-may-have-published.md).

## Easy to confuse

- **Kernel Worker and Execution Host.** They are two jobs, not two machines. On the laptop, one process does both.
- **Isolated and mediated.** Isolation limits what the agent's code can reach. [Mediation](04-publishing-the-report.md) checks and records an action that goes through the Kernel. Either can exist without the other. On the laptop, the publication is mediated and nothing is isolated. Now suppose a hand-written agent runs in a container that may also reach a weather service. Its call there stays within the isolation, and no Kernel checks it.
- **Ended and cleaned up.** `COMPLETED` and `CANCELLED` say what the Kernel decided. They say nothing about whether a folder is gone or a container has stopped.

You can now say what the laptop and production each provide, and which of week 37's promises rest on each.

**Exact rules:** [hosts, trust and resources](rules/hosts.md).
