# Architecture

These pages state exactly what ArrokothI promises. Each term and each rule is owned by one page; other pages link to it instead of restating it. For the ideas behind the rules, told as stories from different angles, start with the [articles](../articles/overview.md).

To look up where a term is defined, use the [reference index](reference.md).

## Reading path

The pages under `core/` describe the execution layer, and the pages under `factory/` describe the factory built on it. Read them in this order: each page assumes the ones before it in its group, and the first group is assumed by everything after it.

**How one Execution runs.** Read these first, in order.

1. [Executions and who does the work](core/execution.md): the Kernel, an Execution, the Runtime that does the work, the Driver that adapts it, and the Definition an Execution pins.
2. [Requests, identity and receipts](core/requests-and-identity.md): how an Execution is created, how later input reaches it, and how a retried request is recognized as the same one.
3. [One exchange: Activation and Outcome](core/exchange.md): the question the Kernel asks a Runtime, the answer it gets back, and how that answer is accepted.
4. [Input, waits and time](core/input-and-waits.md): Events, the mailbox, what an Execution may wait for, and the clocks that bound waiting.
5. [Lifecycle, cancellation and completion](core/lifecycle.md): the states an Execution moves through, and what has to be true before it may finish.

**Acting on the world outside.** Read after the first group.

6. [Actions on the outside world](core/actions.md): from an Effect the Runtime proposes, through admission and dispatch, to the evidence that comes back or an honest "unknown".
7. [Authority and consent](core/authority.md): who is asking, what they may do, and how a person approves one exact action.
8. [Output, observation and evidence](core/observing.md): what makes output readable, how observers follow it, and what each kind of record proves.

**Working with others.** Read after the second group.

9. [Children and messages](core/children-and-messages.md): Executions that own other Executions, and messages between peers.

**When things break.** Read after the first two groups.

10. [Saved state and recovery](core/state-and-recovery.md): what an Execution saves so it can continue, and how it is recovered after a crash.
11. [Drivers and external protocols](core/drivers-and-protocols.md): what a Driver must preserve when it adapts a native framework, and how MCP, A2A and other protocols map in and out.

**Running it.** Read after the first group.

12. [Hosts, trust and resources](core/hosts-and-resources.md): where code runs, what it may touch, and who owns workspaces, sessions and their cleanup.

**Inside a Runtime.** Optional: these describe patterns and facilities a Runtime may use, not Kernel guarantees.

13. [Agents, workflows and other Runtime patterns](core/runtime-patterns.md)
14. [Context and memory](core/context-and-memory.md)

**The factory.** Read after the first two groups.

15. [The factory](factory/README.md): what the factory is for, and the ideas it is built on.
16. [Function catalog](factory/catalog.md): every function the factory offers, and why each one is there.

**When exactness matters.**

17. [Values, codecs and canonicalization](core/values.md): the encoding and equality rules the other pages assume. Read it when a question turns on exact bytes, not to follow the shape of the system.
