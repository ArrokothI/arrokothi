# Rules: what a Runtime does inside

This page states the rules behind [chapter 14, Inside a Runtime](../14-inside-a-runtime.md), and [chapter 15, What the model sees and remembers](../15-what-the-model-sees.md). The [Kernel](../01-starting-a-report.md) requires none of the patterns those chapters describe. A [Runtime](../02-who-writes-the-report.md) that uses one keeps the rules here, because the book's guarantees depend on them. How else to build a Runtime is left to its author and its framework ([W15](../../plan/withdrawn.md#w15)).

## Terms

| Term | Meaning |
| --- | --- |
| Local work | Anything inside a Runtime that the Kernel does not see: a step, a [local branch](../14-inside-a-runtime.md) or a [local worker](../14-inside-a-runtime.md). |
| Local control | A tool the model may call that changes only the Runtime's own scratch state, such as a note. |
| Shared state | Values an application or a service holds for more than one Execution. |
| Template | A prepared request with blanks that a Runtime fills in from a default or from its context. |

## Rules for local work

- Local work has no mailbox, no authority and no lifecycle in the Kernel, whatever lifecycle its own framework gives it.
- The Kernel never asks whether a Runtime is an agent or a workflow, and records nothing that says so.
- The Runtime, with its [Driver](../02-who-writes-the-report.md), answers for its local workers: their identities, retries, cancellation and results.
- Work stops being local only when it is explicitly created as Kernel work, such as a [child](children.md#creating-a-child).
- An [Effect](../04-publishing-the-report.md) inside a submitted Outcome is the only way local work can ask for a mediated action. There is no second call for it.
- The Kernel's single-writer rule decides whose progress is accepted. It does not serialize two branches that write the same file, row or native session. The Runtime keeps them apart, or uses the resource's own protection ([shared mutation](hosts.md#rules-for-shared-mutation)).
- A function that returns does not prove that the work it started has finished. Before it proposes an Outcome that relies on local work, the Runtime collects that work's result, failures included.
- Two branches' proposals in one Outcome carry distinct keys, so that a loop or a retry cannot make them collide.
- Cancelling a branch does not prove that it stopped.

## Rules for Skills and templates

- A Skill's list of operations, and any list of allowed tools it brings, is a request. It grants nothing and widens no [authority](authority.md#rules-on-content-that-looks-like-authority).
- Enabling a Skill is the deployment's decision, and it decides only that. What the Skill's instructions lead to stays within the Execution's authority and current policy.
- A check that everything a Skill names is present does not check that it is permitted.
- A Skill's descriptions are untrusted content. Its scripts run only where the Runtime and isolation requirements stated for them are met.
- An enabled Skill is pinned to its source, its publisher and its version.
- Credentials, local sessions and private memory never go into a Skill.
- Filling in a template's blank decides what is asked for. It approves nothing. If the filled-in value differs from the one a person approved, the request is a new one and needs its own decision ([binding exact consent](authority.md#binding-exact-consent)).

## Rules for what a model is shown

### Reading and sending

- A [view](../15-what-the-model-sees.md) selects what may be read, and what may be written, for the current principal. A label, a folder name or a family relation between Executions locates information. It never grants a view.
- Permission is checked when a thing is read, whatever index or cache led to it. A cached copy carries no permission. Content whose permission was revoked never enters a new request because it was cached.
- A provider's own limited search does not prove access control. What it actually returns is tested.
- A search is authorized before its query goes to a remote embedding or ranking provider, because the query itself is a disclosure.
- A disclosure cannot be taken back. Narrowing a view affects later reads only. What a provider already received follows that provider's and the application's retention terms.
- Disclosure includes titles, field names, counts, excerpts, the effect of hidden items on ranking, and version values that show that something hidden changed. Each needs the same check as content.

### Keeping a thing what it is

- Selecting may shorten, reorder and redact. It never makes an inference look like an assertion, or an excerpt look like the whole.
- Missing evidence is shown as unavailable. It is never shown as proof that nothing exists.
- Putting a claim into a context does not assert that the claim is true.

### Names of tools

- A tool's shown name means the operation version that the Execution's published blueprint version pins ([W14](../../plan/withdrawn.md#w14)). A reply is read by the names that call showed.
- Two tools in one call never share a name. The Runtime refuses the pair or renames one before it sends the call.
- A local control and an operation can look the same to a model. The Runtime keeps track of which is which. A local control never passes as a mediated operation, and an operation never skips [admission](effects.md#admitting-an-action-attempt) by passing as a local control. Discovering a tool never creates a local control.
- If a Runtime cannot tell what a name in a reply meant, it refuses the call. It never guesses.
- Shortening a saved conversation keeps every call that still has no result, with what is needed to read its answer.

## Rules for what the work keeps

- The Kernel offers no store for facts, claims or notes. A note inside progress is kept with that progress, and the Kernel never reads it.
- An [inferred claim](../15-what-the-model-sees.md) is kept with its source. It becomes an [asserted fact](../15-what-the-model-sees.md) only when the application validates it and decides to assert it.
- A valid shape proves nothing. A model can produce a well-formed claim that is false.
- A correction is added and can be traced. The earlier claim stays explainable. Correcting a claim never undoes an accepted action or consent by itself.
- Deleting content for privacy may remove the claim's payload. What provenance may still be kept is kept, and the source is marked unavailable.
- Neither a claim nor an asserted fact is a person's [consent](authority.md#binding-exact-consent). [Rules on content that looks like authority](authority.md#rules-on-content-that-looks-like-authority) state what each can support.
- A child or a branch inherits only what was explicitly selected for it. Notes are never copied back to an owner by themselves.
- Whether a note survives a crash is decided in advance. A note the work cannot continue without belongs in its progress or in the checkpoint the progress names. Losing any other note is a declared loss of quality, not a loss of accepted state.

## Rules for shared state

- Reading and writing are separate permissions.
- Where the Kernel's mediation is claimed, a read or a write is an Effect. A trusted read may stay native, with its access owner declared.
- A write that depends on "still revision 17" either writes the value and a new revision together, or conflicts and changes nothing. The writer then reads again and decides again, or fails. There is no silent last write wins and no silent merge.
- If the content changes after a conflict, it is a new action, and an earlier approval does not cover it.
- Owning an Execution's progress does not serialize another Execution's writes to the same state.
- One revision number for a whole store can show a reader that a hidden field changed. A reader limited to some fields is not given that number.

## At a glance

| Situation | Answer |
| --- | --- |
| A branch, step, helper agent or background task | Local work: invisible to the Kernel; the Runtime answers for it |
| Local work that wants something done outside, through the Kernel | An Effect in the Execution's Outcome, checked like any other |
| Two branches write one file | Not protected by the Kernel; the Runtime or the resource must keep them apart |
| A Skill lists an operation | A request; grants nothing |
| A template fills in another account than the one approved | A new request, needing its own decision |
| A cached item whose permission was revoked | Never enters a new request |
| Something already sent to a provider | Cannot be taken back |
| A shortened, missing or inferred item in a context | Shown as shortened, unavailable or inferred |
| A tool name whose operation has a newer version | Means the version the blueprint version pins |
| A claim that is well formed, or read often | Still a claim until the application asserts it |
| A saved conversation is shortened | Calls without a result stay |
| A conditional write that finds a newer revision | A conflict; nothing changes |
