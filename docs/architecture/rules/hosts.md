# Rules: hosts, trust and resources

This page states the rules behind [chapter 17, Where it runs](../17-where-it-runs.md): what each process role does, what storage promises, what trusted and isolated execution claim, who answers for resources and their cleanup, and what a deployment publishes. These are obligations of the deployment and of the services that hold resources. The [Kernel](../01-starting-a-report.md) accepts requests and keeps references. It owns no workspace, session, file system or sandbox, and none of its decisions physically stops anything.

## Terms

| Term | Meaning |
| --- | --- |
| Kernel Worker | A process role that performs the Kernel's transitions: accepting Outcomes and input, creating timeout Events, preparing dispatches ([chapter 17](../17-where-it-runs.md)). |
| Execution Host | A process role that runs Runtime code ([chapter 17](../17-where-it-runs.md)). Chapters 10 and 11 call it the worker. |
| Trusted computing base | Every component whose failure or compromise could break a claimed guarantee: the store, admission, authenticated entry points, adapters, and the relevant host and isolation parts. |
| Resource record | The durable record that ties an Execution or a principal to one backing resource, such as a workspace, a native session or a database view. |
| Attachment | Temporary access to a backing resource, through one host's client or a lease. |
| Artifact | Source material or a work product held in an application's or a native store. |
| Backpressure | What a system does when a consumer cannot keep up. [Retaining output](output.md#retaining-output) states it for output. |
| Cleanup debt | Resource cleanup still owed after a logical decision was recorded, with its owner and its running cost ([chapter 17](../17-where-it-runs.md)). |

## Rules for process roles

- Kernel Worker and Execution Host are roles, not services or machines. One process may hold both.
- Stopping a Kernel Worker destroys no accepted record. Any other Kernel Worker that reaches the same store continues.
- When several Kernel Workers share a store, a [scheduler lease](waits.md#scheduler-lease) limits who advances an Execution now. It never decides whose answer counts. The [attempt token](exchange.md#rules-for-the-attempt-token) does. Admitting actions is not shared this way: [one worker at a time](effects.md#which-worker-admits-and-sends) does it.
- Connections between separate processes are authenticated, so that neither side can be impersonated.
- Two processes on one machine share its memory, disk and network. A claim that one role survives the other names what enforces it, such as different hosts or limits per process.
- A Runtime can outlive its Kernel Worker, and a Kernel Worker can outlive its Runtime. A deployment that separates them tests both, and tests a network partition between them.
- Dispatching several Activations does not divide processor time fairly. A tight loop in one Runtime can starve every Execution that shares its process, and a timeout setting does not interrupt it.

## Rules for running as a service or a library

- **As a service,** ArrokothI is a program of its own, and applications reach it over its API. **As a library,** it is part of the application's code, and the application calls it directly.
- The service uses only the library's public functions. So the Kernel makes the same checks and the same decisions in both.
- An application that uses the library decides which of its processes are Kernel Workers and which are Execution Hosts. One process may be both, and there may be several of each. A process that only creates Executions still makes a Kernel decision, so it uses the same store as the Kernel Workers.
- An application that uses the library is itself the [trusted ingress](authority.md#establishing-who-is-asking): it states which principal is asking. It belongs to the trusted computing base.
- The Kernel's guarantees cover only what goes through the Kernel. They do not cover application code that changes the Kernel's tables, calls an outside service without admission, or gives Runtime code a credential. The library cannot prevent any of these.
- Runtime code in a process that also holds the application's credentials is not isolated from them. A deployment can choose [trusted execution](#rules-for-trusted-and-isolated-execution) for it. It cannot claim isolated execution.

## Rules for storage

- Every accepted decision is committed to a Postgres database. On a person's own computer, ArrokothI can start and stop one itself. On a server, it uses one that somebody runs. In-memory storage is only for tests, and promises nothing ([W12](../../plan/withdrawn.md#w12)).
- Committed means that a power cut does not erase it. Postgres has settings that give this up for speed. A power cut could then erase a person's yes, or the record that an email may have gone out, and a second email could follow. So when ArrokothI starts, it refuses a Postgres that has `fsync`, `full_page_writes` or `synchronous_commit` turned off ([decision of 2026-12-26](../../plan/roadmap.md#how-it-runs)).
- ArrokothI sees only these settings. It cannot see a drive that reports a write as done while the data is still in the drive's own memory. Whoever runs the database answers for the drive. For the Postgres that ArrokothI starts itself, ArrokothI also asks the drive to empty that memory at each commit, where the system offers it.
- A claim of durability names three things: which facts survive, which failures they survive, and for how long.
- What survives a process failure is what the Kernel accepted. The Runtime's unfinished work is a question for its Driver ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)).
- None of this promises recovery from a destroyed disk or availability across regions.

## Rules for trusted and isolated execution

- *Trusted* and *isolated* describe an Execution's Runtime. They never describe a Driver, an adapter or the application. What those may reach is written down separately, component by component.
- **Trusted execution** is a decision to let Runtime code use whatever its host can reach. The Kernel's guarantees then cover only what actually goes through the Kernel. It is never a label that a deployment gets by not testing.
- **Isolated execution** is a claim that Runtime code is physically restricted, under a declared threat model, with tests to show it. A claim without those tests is unverified. It is neither isolated nor trusted.
- A threat model may permit things, such as one approved outside service. A call to it is contained, not mediated.
- Isolation and [mediation](authority.md#rules-on-exposure-mediation-and-native-action) are independent. A deployment that needs both builds and tests both.
- The deployment lists its trusted computing base, and who can reach the Kernel's store, policy, secrets, native sessions, workspaces and the outside services that actions reach, with what enforces each limit.
- An interface contains no hostile code. Code in the same process, with the same credentials, need not use it.
- Isolated Runtime code never holds a credential that can act for the whole service. The deployment lists who actually holds each one.
- Isolated Runtime code cannot reach a [trusted adapter](effects.md#what-a-factory-run-program-and-a-trusted-adapter-hold). A direct call to one would act without admission.
- A sandbox around one tool isolates that tool, not the Runtime around it.
- Tenants that do not trust one another share a deployment only under isolated execution.
- Scanning prompts, signatures, static checks and telemetry do not by themselves show that code is physically contained, or that an exact action was authorized.
- Permission to read and permission to send do not add up to control over where information flows.

### What an isolation claim tests

Each against the real setup:

- inherited credentials and environment, control sockets, and direct access to the store;
- file paths as finally resolved, traversal and symbolic links, mounts, and other owners' workspaces;
- outgoing connections, redirects and name changes, private, link-local and metadata addresses, and bypass through a subprocess;
- stopping a whole process tree, limits on processor, memory, time and output, and cleanup after a crash;
- permitted work succeeding through the path meant for it, and denied work with no attempt reaching its target;
- restoring, and changing credentials, without falling back to unrestricted local execution.

Use an established sandbox, container or virtual machine. The claim says which code it covers.

## Rules for resources

| Operation | Contract |
| --- | --- |
| Create | Carries a stable request identity. Returns once the resource is ready. On failure, removes what it partly created and owns |
| Attach | Checks current access, and that the exact backing resource still exists |
| Release | Closes this host's clients. Deletes neither the backing resource nor another holder's access |
| Snapshot | Names immutable content, and says whether processes and jobs are included |
| Destroy | Names its target and checks ownership. Can be repeated safely. Deletes nothing that still has to be kept |
| Find it lost | Tells confirmed loss from temporary unavailability. Never attaches an empty replacement as if it were the original |

- A resource record names the owner, the resource's identity and version, the sharing it permits, and who cleans it up or keeps it. It lasts across Activations and hosts. An attachment lasts only as long as one host's use.
- A saved client is configuration, not a connection. A fresh client is made from the resource record.
- Credentials never go into progress or an artifact.
- A resource can be created and its handle lost before anyone records it. So the creation's identity is recorded before the request is sent. The provider can then be asked for the resource by that identity, or return the same resource when the request is repeated. A limited cleanup inventory is another way to find it.
- Cleanup removes only what is provably owned, never everything that matches a broad prefix.

## Rules for shared mutation

- Single-writer acceptance decides whose progress the Kernel accepts. It fences no shell, file system or native session.
- Before a takeover, native ownership is enforced, or the old writer is proven stopped. Otherwise the takeover is held or refused ([deciding permission before replacing work](recovery.md#deciding-permission-before-replacing-work)).
- A reused process ID, or a lease that nothing enforces, proves nothing about the old writer.
- Several Executions that reach one resource use that service's own preconditions, transactions or enforced leases. A limit per Execution does not serialize them.
- Immutable snapshots can be shared. Writable state stays separate.
- Copying a file system copies no authority and no right to use a credential found in it.

## Rules for artifact references

What crosses the protocol is a reference, never the bytes. It carries:

- the store and the object within it;
- the exact immutable version or digest it requires;
- a hint of the media type or schema, and the size;
- the access owner, whose permission governs reading it;
- who is responsible for keeping it available.

The rules that follow from it:

- Holding a reference grants no access, and does not guarantee that the content still exists. Neither a URL nor a hash alone is enough.
- Where an action or a result relies on exact content, the content is published and verified before use, and the store that holds it keeps it for as long as it is needed. The Kernel cannot pin what another store holds ([retaining records](evidence.md#retaining-records)).
- Copying a reference transfers no ownership and extends no lifetime. A child's access and the retention period are checked before a hand-over.
- An authorized service resolves a signed link, and checks access when it does.
- A link that expires or carries a credential is never the only way back to the content. Secret links never appear in the record, in logs or in a context.
- A missing object is unavailable evidence, never an empty valid artifact.
- Undoing files in a workspace neither takes the Execution back to an earlier state nor reverses an outside action.

## Rules for capacity, cancellation and cleanup

- Costs are measured where they arise: the Kernel's transitions, work that is `READY` and not yet started, active native compute, provider slots, output queues and long waits. An estimate or an unknown amount stays labeled as one.
- Each layer enforces its own limit. The Kernel limits mediated actions and children, the Runtime, provider or gateway limits model calls, and the host limits physical resources. None replaces another.
- A `WAITING` Execution can still hold a connection, a process and a provider slot. Polling holds them until the provider offers a subscription that needs none, or a way to reattach.
- Cancelling an Execution, interrupting native work and cleaning up are three separate things. Each succeeds or fails by itself.
- Cleanup debt records the resource, its owner, the last evidence, the next check or deadline, and any failed attempt to clean up. A failed cleanup keeps its owner, and what it goes on costing.
- Three remainders of a cancellation stay apart: cleanup still owed, cost already incurred, and an action whose result is unsettled. Removing a container settles no action.
- Resources that admitted work or a reconciliation still needs are not deleted. Neither are they silently kept forever: how long each is kept is recorded as a deadline of its own.
- A child that has ended frees its logical place. Its native job may still hold a physical one.
- An owner's completion never deletes an artifact that is kept for its child.
- Deleting content for privacy may end the ability to recover. What was erased, and which guarantee ended, is recorded.

## Rules for an engine that repeats steps

These apply when the deployment builds on an engine that provides storage, timers or dispatch.

- Repeating its own recorded history is safe, because the engine hands back answers it already holds.
- Repeating a step whose answer never arrived is safe when the step only computes and computing it again costs nothing. A metered model call is billed again and may answer differently, so repeating one is safe only where the application has accepted that.
- Before adoption, the deployment finds out which steps the engine repeats by itself.
- The engine's automatic retry never covers a step whose outside action may already have happened. Such a step follows [retrying an action](effects.md#retrying-an-action).

## What a deployment publishes

- the versions it was tested with, the storage it runs on and the failures it covers;
- how long each kind of record is kept ([retaining records](evidence.md#retaining-records));
- its recovery limits: how often one Activation may be re-executed, and what happens when no Driver for a version is left ([recovery](recovery.md#deciding-permission-before-replacing-work));
- that it shuts workers down during a wait, if it does ([what a wait means and holds](waits.md#rules-for-what-waiting-means));
- capacity limits, and who is responsible for cleanup;
- for each Runtime, whether execution is trusted or isolated, and what the tests covered.

## At a glance

| Situation | Answer |
| --- | --- |
| A Kernel Worker stops | No accepted record is lost; another continues |
| An application uses ArrokothI as a library | The same Kernel and the same checks. The application is the trusted ingress, and what goes around the Kernel is not covered |
| A claim that something is durable | Names the facts, the failures and the period |
| A container without tests of the real setup | Unverified: neither isolated nor trusted |
| One tool in a sandbox | Isolates that tool, not the Runtime |
| Isolated code that could call a trusted adapter | Not allowed; it would act without admission |
| Tenants that do not trust one another | Isolated execution |
| Releasing a resource | Closes access; destroys nothing |
| A resource that cannot be found | Lost or unavailable, stated; never replaced by an empty one |
| Two Executions write one resource | The resource's own service must serialize them |
| An artifact reference | Finds exact content; grants no access; guarantees no availability |
| An Execution ends or is cancelled | Native work and resources may remain; cleanup debt has an owner and a next check |
| An engine repeats a step by itself | Never one whose outside action may already have happened |
