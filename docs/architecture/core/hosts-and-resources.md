# Hosts, trust and resources


The [core vocabulary](execution.md) names what the [Kernel](execution.md#kernel) decides. This page names what happens to those decisions once they leave the Kernel.

The gap between the two is real, and it is the reason this page exists. The Kernel accepts an [Outcome](exchange.md#outcome) atomically; whether that acceptance survives a power cut is a separate question with a separate answer. The Kernel accepts a cancellation; whether the container running the work actually stopped is another. The Kernel authorizes a mediated action; whether the code could have taken that action anyway, without asking, is a third. Each of these gaps gets a word here, because a gap without a name is quietly assumed to be shut.

The terms fall into three families:

- **Where code runs and what it may touch** — two process roles, two trust modes, and the published profile that says which failures a deployment actually survives.
- **Time** — three clocks that expire for unrelated reasons and mean unrelated things.
- **Executions talking to each other and to observers** — children, messages, observation, and the costs left over afterwards.

They share a page because none is large enough to carry its own, not because they add up to something. Do not look for structure across them: knowing what a scheduler lease bounds tells you nothing about what a routing obligation is. The things themselves interact all the time: a child Execution runs on an Execution Host like any other. But the *definitions* do not build on one another, so the three families can be read in any order.

## A first example

The application that produces the weekly report from the [core vocabulary](execution.md) is deployed twice — once on the laptop it is written on, once in production. Watching a report [Execution](execution.md#execution) run under each puts most of the terms on this page to work. They are two different Executions, one per deployment; nothing here moves between them.

On the developer's laptop the application runs as a single process. That process performs the Kernel's transitions and also runs the report's own code, so it is both a **Kernel Worker** and an **Execution Host**. The report's code can open any file the developer can open: it is a **Trusted Execution**. Nothing is written to a database, so this deployment's **operating profile** promises nothing about surviving a crash. Kill the process and the report is gone.

In production the same application runs across a pool of Kernel Workers backed by Postgres, and a report's code is confined to a container that can reach one approved API and nothing else — an **Isolated Execution**. The laptop's profile could promise nothing about surviving a crash; production's profile can: a report's accepted state outlives the process that was advancing it, because the storage does.

Between the two deployments, nothing in the protocol changed: the same [Activations](exchange.md#activation), Outcomes, [batches](input-and-waits.md#batch-reservation-and-acknowledgment) and [writer epoch](exchange.md#writer-epoch) rules, running the same [Definition](execution.md#definition). What changed is which promises can honestly be made about them. Naming the things that vary while the protocol holds still is the first family's job.

Take the production deployment for the rest of the tour. The second family appears as soon as a report has to wait. The editor is on holiday, so the Runtime declares a wait with a one-week **wait deadline**, which the Kernel registers when it accepts the Outcome carrying it. The application separately insists the report be finished this quarter — an **Execution deadline**. Both of those persist for as long as they say, whether or not anyone is touching the report. The **scheduler lease** does not: it exists only in the moments some process is actually advancing the report, and lasts thirty seconds each time. Three numbers, three clocks, three meanings — two of them standing durations, one of them a claim that comes and goes.

The third family appears as soon as the report stops being alone. It creates a **child Execution** to gather last quarter's figures, and **owning** that child means the report must account for it before it can finish. It sends a **message** to a peer Execution that already holds the headcount numbers, and matches the answer to its question through a **correlation**. A dashboard follows the report's output through a **cursor**, resuming where it left off when the browser tab reconnects — without waking the report or changing anything about it. When the dashboard's reader falls behind, **backpressure** decides what gives. And when the report is cancelled halfway through, the container it was running in does not vanish on its own; what remains is **cleanup debt**.

The rest of this page says what each of those words actually promises, and adds the few the report has not needed yet.

## Where code runs and what it may touch

The Kernel, the [Execution Runtime](execution.md#execution-runtime) and the [Execution Driver](execution.md#execution-driver) are responsibilities. None of them is a process, and the architecture deliberately never says how many processes there are. But deployments are made of processes — things that start, crash, restart, hold memory and scale — and every sentence about restarting or scaling needs words for them. The first two terms supply those words. The next two name the one fact no protocol can establish for itself: what a Runtime can physically reach. The last term is the sheet where a deployment writes down which guarantees it is actually making. Three of the five — *trusted*, *isolated*, *durable* — are words that sound like reassurances, and a reassurance is exactly what none of them is here. Each names a claim somebody has to be able to check, which is why the sections below spend most of their length on what would count as evidence.

### Kernel Worker

A **Kernel Worker** is a process role that performs Kernel transitions: accepting Outcomes, accepting ingress, minting [timeout Events](input-and-waits.md#timeout-event), preparing [dispatches](exchange.md#dispatch-and-delivery).

*Role*, not *service*, is the important word. "Kernel" names a set of responsibilities and nothing you can restart, so without a second word, "restart the Kernel" and "the Kernel crashed" are ambiguous between the responsibility and the process hosting it — and the two behave completely differently. Killing a Kernel Worker destroys no accepted record if the deployment's storage survives; the responsibility simply continues in another process that can reach the same records. That is what makes horizontal scaling coherent — given a shared store and an agreement about who may advance what — and it raises the obvious next question: if the responsibility can move between processes, what stops two of them advancing the same Execution at once? A [scheduler lease](input-and-waits.md#three-clocks) bounds one process's claim to be the one advancing it. But a lease is a scheduling device, and it is not what decides which answer commits. That is the [writer epoch](exchange.md#writer-epoch)'s job, and running the two together is an expensive mistake.

A Kernel Worker is not a required standalone service. In the laptop deployment, the process performing the role is the developer's script. Nor does performing the role require building a scheduler, a queue or a database: [the Kernel page](../../articles/kernel.md) is explicit that owning the semantics does not mean owning the machinery.

*Worker* is badly overloaded in this vocabulary, and it is better to say so once than trip over it repeatedly. A Kernel Worker performs Kernel transitions. A [local or delegated worker](runtime-patterns.md#local-worker) is internal work a Runtime manages inside itself, invisible to the Kernel. An Execution Host, next, runs Runtime code. A sentence using the bare word *worker* is almost always underspecified — say which one.

### Execution Host

An **Execution Host** is a process role that runs Runtime code.

It is not the Runtime: the Runtime is the code and its algorithm, the host is the process the code executes inside. It is not the Driver either, though the two may share a process: the Driver adapts the protocol, the host supplies the CPU and memory. They may equally be kept apart, and a deployment that wants its adapter outside the Runtime's isolation boundary will keep them apart on purpose. Where no host of your own fits, a remote provider's service can play the part, reached through an adapter — the work runs on someone else's machines, but it is still Runtime code running somewhere.

One process may be both Kernel Worker and Execution Host, and for many applications that is the right answer. Sharing is cheap, and it is also shared fate: a process that dies takes both roles with it. Two names exist anyway because the roles fail for different reasons and are bounded by different limits. Separate them into two processes and the difference is visible. Runtime code that tries to allocate twelve gigabytes exhausts the Execution Host's memory and kills that process — while the accepted record, which lives in storage the Kernel Worker owns, sits untouched. That holds only as far as something enforces it: two processes on one machine share that machine's memory, so the separation is real when the host imposes a limit per process, and decorative when it does not. A storage outage does the reverse: Kernel transitions stop while native jobs carry on running, unaware. Keeping the roles apart is what lets each be limited and restarted alone — and the moment they run as separate services rather than as two processes of one application, the connection between them has to be authenticated, so neither can be impersonated.

Put both roles in one process with nothing persistent behind it and those two failures collapse into one. The same allocation kills the single process, and the accepted record goes with it, because it never lived anywhere except that process's memory. Note what decided that: not the roles, which behaved exactly as before, but the deployment's choice to colocate them and keep no storage. It is a property of the profile.

Splitting buys less than it appears to. It makes nothing durable and nothing idempotent; it only moves where a failure lands. And it doubles the failure cases to test, because a Runtime can now outlive its Kernel Worker and a Kernel Worker can outlive its Runtime. [Deployment](../../articles/deployment.md#roles-are-not-required-services) owns which arrangements are sensible.

### Trusted Execution

A **Trusted Execution** is one whose Runtime intentionally holds ambient host capabilities — filesystem, network, the ability to start processes — and uses them directly, without asking the Kernel.

*Trusted* is a declaration, not an assessment. It does not mean "we reviewed this code and think it is fine." It means the deployment has stated, on purpose, that this Runtime's reach is not physically bounded, and that the Kernel's guarantees apply only to the [mediated paths](authority.md#exposure-and-mediation) that actually run through the Kernel. Read as a scoping statement, the mode stops sounding like an admission of weakness.

It is frequently the correct choice: a personal CLI tool, a single-tenant backend whose Runtime was written by the same team. Choosing Trusted is not a failure to isolate; choosing it *silently* is, because a reader then assumes containment that was never built.

One piece of code is worth naming here, because it has no mode of its own: *Trusted* and *Isolated* classify an Execution's Runtime, never a [Driver](execution.md#execution-driver). A Driver holds whatever powers the deployment handed it. So the rule the modes supply is a boundary rather than a placement. A credential broad enough to act for the whole service — as opposed to a narrow per-request token — stays out of isolated Runtime code. Isolation bounds what that code can reach, and such a credential hands the reach straight back. Which component does hold it is something the deployment writes down, in the Driver's [support record](drivers-and-protocols.md#support-record) and its own [containment claims](#containment-claims), rather than something either mode decides.

Two things do not turn Trusted into something stronger. An interface contract does not: an interface tells cooperating code how it is meant to be called, and hostile, compromised or merely buggy code in the same process, holding the same credentials, is under no obligation to use it. And Kernel authority does not: the Kernel governs the mediated paths, and a Trusted Runtime by definition also holds an unmediated one. Where the threat model needs more, the answer is the next term, not a stricter interface.

### Isolated Execution

An **Isolated Execution** is one whose Runtime is physically restricted in what it can reach — by a sandbox, container, virtual machine or equivalent — under a threat model the deployment has declared and tested.

*Tested threat model* carries the weight of that definition, in three ways.

First, a threat model can permit things. Isolation is not a synonym for "reaches nothing." An isolated profile may deliberately allow one approved external API, one mounted directory, one egress host. Isolation bounds *reach*; the Kernel's [admission](actions.md#admission-and-physical-action-attempt) bounds what may be done with a reach that exists. The two are independent in both directions, and each direction surprises a different reader. An isolated Execution can make an unmediated native call to the one API it is allowed to reach — contained, not mediated. A fully mediated Execution can run on a bare host with no sandbox at all — mediated, not isolated. A deployment that needs both must build and test both.

Second, this term — alone on these pages — cannot be earned by writing a design. A container image, an orchestration label, a sandbox dependency in a manifest, a policy document: none of these is evidence that anything is restricted, because none of them records an escape that was tried and blocked. *Isolated* is a claim about a test result: inherited credentials, path traversal, egress tricks, subprocess bypass, resource exhaustion, run against the real backend.

A deployment without such a result does not have an Isolated Execution. What it has is an untested claim, and an untested claim is not the same thing as a Trusted one — Trusted is a decision somebody made on purpose, and nobody decided this.

Third, the claim has to name its scope, because the word covers a Runtime and sandboxes are usually fitted to tools. Putting the one tool that runs shell commands inside a container leaves the process around it — plugins, model clients, network — exactly as reachable as before, and that process is the Runtime. One contained tool is not an Isolated Execution. [Containment claims](#containment-claims) owns what has to be tested and what counts as passing.

Telemetry deserves one sentence, because it is the thing most often offered in place of both isolation and mediation. Logging a call, scanning a prompt, alerting afterwards — all of that is evidence about the past, none of it is prevention, and a record that something happened is the opposite of the thing not happening.

### Operating profile and durability

An **operating/support profile** is a deployment's published statement of what it was tested against and what it therefore promises: supported storage, Runtime and host versions; assumed failure modes; available recovery modes; capacity limits; retention windows; and who is responsible for cleanup.

The profile exists because every other guarantee on these pages is conditional on one, and an implicit condition is how a correct architecture produces a false promise. The Kernel commits an Outcome's progress, acknowledgments, [Emissions](observing.md#emission-result-and-output-obligation) and action intents as one atomic decision — but atomicity stores nothing. It guarantees the accepted state is coherent rather than half-applied. Whether that coherent state is still there tomorrow is decided entirely by the profile's storage. Both deployments in the example accept Outcomes under the very same all-or-nothing rule; only the one with surviving storage behind it can add that the result outlives the process.

A published profile also decides what a later loss can be blamed on. With one, a lost Execution is attributable: the profile said this would happen and it did, or the storage broke a guarantee it gave, or a Kernel, Driver or deployment defect broke an assumption the profile was resting on. With none, all of those look identical from outside, and [telling failure domains apart](observing.md#attribution-and-gates) is its own concern.

**Durable** is the word for a claim of that shape, and it never stands alone. It has three parts: *which* facts survive, *which* failures they survive, and *for how long*. "Durable" with no failure and no period named cannot be checked, so it cannot be wrong, so it is not a promise. Asked "is this deployment durable?", the only honest answer points at the profile. And a profile grows by stating more, never by implying more: the first persistent profile in [Deployment](../../articles/deployment.md) covers process failure with surviving storage, and that is all it covers. Not a destroyed disk. Not another data center. Not mutually distrusting tenants sharing one deployment. And not the Runtime's own work: surviving storage brings back what the Kernel accepted, never the half-finished native computation behind it, which is the [Driver](execution.md#execution-driver)'s question and not the database's.

These pages also use the adjective in a second, narrower sense. A *durable* request, record or routing obligation is one kept as accepted state rather than only in some process's memory, and a *named durable owner* is a party that persists independently of the Execution handing it work — an application service or an operator queue, say. That sense says where a fact is kept, not how long it lasts: whether it survives a given failure is still the profile's claim.

Retention belongs to the profile for the same reason. Keeping accepted output, receipts and action evidence forever has unbounded cost; deleting them silently has a correctness problem, because a reader can no longer tell "this never happened" from "the evidence expired." The resolution is a published period with explicit behavior at its edges, owned by [retention and deletion](observing.md#retention-and-deletion).

## Backpressure and cleanup debt

The last two terms name costs. Both describe something accumulating under somebody's name while every individual decision looked locally fine, which is why they need words at all: an unnamed cost has no owner.

**Backpressure** is what a system does when a consumer cannot keep up with what it is being given.

The report's dashboard is the concrete case: a browser on a bad connection reading Emissions more slowly than the report produces them. The permitted responses are to buffer within a bound, or to disconnect the reader and hand it a resumable cursor and an honest gap. Two responses are forbidden, and they are the two that happen by default when nobody decides. A slow consumer may not pin accepted records indefinitely, turning one stalled browser tab into unbounded storage. And a slow consumer may not block the Runtime's progress, turning a reader into something that can halt the work it is merely watching.

At the producing end the same pressure meets a harder rule, because that end is where a promise gets made rather than kept. An accepted Outcome commits an [output obligation](observing.md#emission-result-and-output-obligation) along with everything else in it, so a deployment that cannot store what it is about to promise has to refuse or hold that Outcome *before* the commit rather than accept it and discard the output afterwards. The mechanism varies; the refusal always precedes the promise, because accepting is the promise. [Bounded retention](observing.md#bounded-retention) owns where the line sits.

**Cleanup debt** is resource cleanup still owed after a logical decision has already been recorded, together with the owner answerable for it and the cost it keeps running up until somebody does it.

Cancel the report and the Kernel's record reaches a terminal state immediately. Meanwhile the container is still running, the provider is still holding a slot, and the workspace is still allocated. None of that is a bug in cancellation. It is the ordinary consequence of the Kernel deciding what has been accepted while a world outside it keeps its own state, and cleanup debt is the name for that particular remainder.

Two other remainders fall out of the same cancellation, and the word deliberately does not stretch to cover them. The model call already in flight will still be billed: that is cost already incurred, and no amount of cleanup recovers it. The publication request already sent may still go through: that is an unsettled action, and its evidence and owner belong to [settlement and reconciliation](actions.md#settlement-and-reconciliation). Keeping the three apart is what makes each of them actionable. Releasing the container settles neither of the other two, and a system that files all three under one word will believe it has finished when it has only released the container.

It is comfortable to assume a terminal Execution state settles all of this. **It does not: the debt has not disappeared, and the remote work has not stopped.** Logical cancellation, native interruption and physical cleanup are three separate things that each succeed or fail on their own, and a remote job can outlive the host that started it. The architecture does not ask for a guarantee that cleanup happened — it cannot offer one. It asks that the remainder be recorded with an owner and a deadline instead of assumed away. The opposite error is equally wrong: deleting resources that admitted work or reconciliation still needs. Between leaking and destroying there is a third verb, and it is the safe one — [release is not destruction](#resource-binding-and-attachment). Closing a client ends *this* Execution's attachment and leaves the backing resource exactly where it was, for whoever still needs it. [Capacity, cancellation and retention](#capacity-cancellation-and-retention) owns how these costs are measured and bounded.

That last point generalizes to the whole page. Every term here sits where a Kernel decision meets a world that did not necessarily obey it: a crash the storage may not survive, a native call the authority never saw, a timer that proves less than it looks, a container that outlives its cancellation. The Kernel's job is to be exact about what it accepted. This vocabulary's job is to keep anyone from reading that exactness as a claim about everything else.

Next in the reading order: [roles](runtime-patterns.md) — what is commonly built inside a Runtime, none of which the Kernel sees.

## What the work holds outside the protocol

The last three terms concern things an Execution depends on that live in stores the Kernel does not own. These are work products and source material; backing resources such as a workspace or a session; and the rules that stop either from being deleted while something still needs it. In each case, what crosses the protocol is small — a reference, a binding, a retention obligation — and the thing itself stays where it is.

## Artifact reference

An **artifact** is source material or a work product held by an application or native store: the twelve-page draft, the Q3 sheet, a generated chart. An **artifact reference** is how an artifact crosses the protocol. It does not carry the bytes. It carries a bundle of facts sufficient to find exactly the right content again, and to say who is responsible for it:

- the store or namespace, and the object within it;
- the exact immutable version or digest the reference requires;
- a media or schema hint;
- the size;
- the access owner, whose permission governs reading the artifact;
- the retention responsibility, which says who keeps the artifact available.

`draftRef` in the report's progress is an artifact reference. Its version is what makes "the draft" mean v3 specifically, even after a v4 exists. Its access owner is why a replacement host still needs permission to read v3. Its retention responsibility says who answers for v3 staying available while accepted progress points at it.

This is a contract for what a reference must carry, not a universal Kernel Artifact class. Artifacts stay in whatever stores the application and Runtime already use.

A URL or a hash on its own falls short in both directions. A hash identifies content without saying where it is or whether it still exists. A URL says where to look without guaranteeing that the bytes are there, that they are the intended ones, or that the reader may fetch them. Neither supplies access, and neither supplies availability. [Artifacts and files](context-and-memory.md#artifacts-and-files) covers publishing, verifying and handing references on.

## Resource binding and attachment

A **resource binding** associates a workload or principal with a specific backing resource: a workspace, a native session, a database view. It records the resource's intended owner, its identity and version, the sharing that is permitted, and who is responsible for cleaning it up or retaining it. An **attachment** is temporary access to that resource, through a host's client or a lease.

The two last for very different lengths of time. The report's binding to its workspace lasts as long as the report needs the workspace: across Activations, across hosts and across the crash. Each attachment lasts only as long as one host's use of the workspace. So releasing an attachment does not destroy the backing resource. When the host that died on Wednesday lost its client, the workspace was still there, and so was the binding that says whose it is, ready for recovery. Destroying a resource is a separate operation, with its own check of ownership.

A serialized client is not a durable binding. Save a live database client into progress and restore it after a restart, and what comes back is configuration, not a connection. It may even be a credential stored somewhere a credential should never be. The binding is the durable fact, and fresh clients are made from it.

Creation has an asymmetry of its own. A resource can be allocated successfully and then have its handle lost before anyone records it. That is not a failed allocation: the resource exists, and no record names it. [Resource operations](#resource-operations) owns the whole allocate, attach, release and destroy sequence, including how such an orphan is found.

## Resource lifetime and physical enforcement

[Bindings and attachments](#resource-binding-and-attachment) separate a persistent resource from a temporary connection. Deployment/native services own the backing resource; Kernel owns accepted requests and references. No mandatory Home/Workspace/Machine hierarchy is introduced.

**Status:** Deployment and resource-service obligation. Introduced by R1/K3/K5; physical containment only under D1. This is target specification, not shipped behavior.

The Kernel accepts requests and holds references. It does not own workspaces, sessions, filesystems or sandboxes, and this page is mostly about what follows from that gap. Its four sections answer four questions the Kernel cannot answer alone: what the lifecycle operations on a resource actually mean, what happens when two writers reach the same resource, what a containment claim has to be backed by, and who is accounting for the cost and the cleanup. The through-line is that a Kernel decision is not an enforcement mechanism — accepted state can say an attempt is fenced, and only the resource's own owner can make that true.

### Resource operations

| Operation | Contract |
|---|---|
| Allocate/create | Stable request identity; return after ready; clean partially created owned resources on failure |
| Attach/acquire | Authenticate current access and verify the exact backing resource survives |
| Release | Close local clients/transports without deleting backing resources or other holders |
| Snapshot/publish | Identify immutable content; state whether processes/jobs are included |
| Destroy | Explicit ownership/target; idempotence; respect preservation and retention pins |
| Resource lost | Distinguish confirmed loss from temporary unavailability; refuse empty fake restoration |

Release and destroy are the pair most often confused. Closing a workspace client at the end of an Activation releases a connection; it must not delete the workspace, which the next Activation still needs.

Allocation success before handle recording creates an orphan risk: the resource exists and nothing in the Kernel's records knows its name, so nothing will ever release it. Use provider idempotency/query by precommitted allocation identity or scoped reconciliation/cleanup inventory. Clean only provably owned resources, not arbitrary broad prefixes. Failed cleanup retains an owner and cost/retention consequence. Credentials stay outside persisted progress and artifacts.

### Shared mutation

The Kernel's single-writer rule is often read as a general concurrency guarantee. It is not one. It decides whose progress is accepted, and that is all it decides.

Kernel [single-writer](exchange.md#writer-epoch) acceptance cannot fence a shell, filesystem or native session. Before takeover, enforce native ownership/fencing or prove the old writer stopped. A reused PID or expired unenforced lease is insufficient; otherwise hold/refuse. Both are guesses that a process is gone, and a guess that is wrong produces two live writers on one session with no record of which wrote what. [Recovery](state-and-recovery.md) owns the replacement order.

Per-Execution process limits do not serialize another Execution's access to shared resources. Use service preconditions/transactions or enforced resource leases. Immutable snapshots can be shared while writable state remains separate. Copying a filesystem does not legitimately copy authority/credentials.

### Containment claims

Containment is the one claim on these pages that cannot be established by design review at all. Either the tests below were run against a real backend and something was actually prevented, or the isolation is unverified and cannot be advertised as supported. Unverified is not a synonym for Trusted: [Trusted Execution](#trusted-execution) is an intentional permission to use ambient capabilities, never a label a profile acquires by failing to test for containment.

For a [Trusted or Isolated profile](#trusted-execution), list who accesses Kernel storage, policy/secrets, native sessions, workspaces and sinks, and how access is enforced. The trusted computing base includes store/admission, authenticated ingress, adapters and relevant host/containment components. Same-process interfaces cannot contain arbitrary hostile code sharing credentials and objects: an interface describes how cooperating code is meant to be called, and code that is not cooperating is under no obligation to use it.

State which code is contained. Sandboxing a terminal or code-execution tool does not isolate the enclosing agent process, its plugins or its other network clients. Trusted/Isolated classify Runtime reach; a Driver or privileged broker is separately included in the deployment's trusted computing base wherever its powers can affect the guarantee. Keep broad service credentials outside isolated Runtime code, and enumerate their actual holders rather than inferring them from a component's role.

A claimed isolated profile tests:

- inherited credentials/environment, control sockets and direct store access;
- resolved filesystem paths, traversal/symlinks, mounts and cross-owner workspaces;
- egress, redirects/DNS changes, private/link-local/metadata addresses and subprocess bypass;
- process-tree termination, CPU/memory/time/output limits and crash cleanup;
- permitted work through the bridge and denied work with zero sink attempts;
- restore/credential rotation without fallback to unrestricted local execution.

Use an established sandbox/container/VM backend and native browser/terminal services. Prompt scanning, signatures, static checks and telemetry do not establish physical containment or [exact action authorization](authority.md#exact-action-consent). Read plus send permission is not complete information-flow control; stronger declassification remains a separate profile.

### Capacity, cancellation and retention

Cost and cleanup are the parts of resource ownership that nothing forces anyone to look at until they are already a problem. Each rule below names a place where work, money or storage accumulates under someone's name without an obvious owner.

Measure coordinator transitions separately from active native compute, READY admission, provider concurrency, output queues and dormant [waits](input-and-waits.md). An embedded CPU loop can block the event loop; use process/worker pools where needed. A timeout field does not preempt it. Kernel bounds mediated work/[children](children-and-messages.md#child-and-ownership), Runtime/provider bounds internal calls, [host](#execution-host) bounds physical resources. Estimates and unknown consumption must stay labeled.

Polling keeps resources occupied unless the provider supports dormant subscription or [reattachment](state-and-recovery.md#recovery-and-re-execution). Stored outer state does not make native waiting free: an Execution that looks idle in Kernel records can still be holding a connection, a process and a provider slot for the whole wait. Logical [cancellation](lifecycle.md#cancellation-order), native interruption and physical cleanup are separate; a remote job may survive host death. Do not delete resources required by admitted work/reconciliation, or silently retain them forever. Record retention deadlines and [cleanup debt](#backpressure-and-cleanup-debt).

Track logical active-child slots separately from physical compute slots. Child terminalization can release the former while an uninterruptible native job still occupies the latter. Cleanup debt records the resource, responsible owner, last evidence, next check/deadline and any unsuccessful cleanup attempt. An unknown external action retains its action/reconciliation record; deleting a container or declaring cleanup complete cannot settle that action.

Handoff includes access and lifetime. Parent completion cannot accidentally delete a child's pinned [artifact](#artifact-reference). Privacy deletion may require loss of recovery availability; record what was erased and which guarantee ended. Never expose secret URLs in receipts, logs or context. R1 establishes ownership, K3 tests resource loss and stale writers, K5 tests cost/rotation/retention, and D1 tests physical adversarial access. A laboratory builder container does not count as subject containment.
