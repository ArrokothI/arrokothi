# Rules: what a Runtime does inside

This page states the rules behind [chapter 14, Inside a Runtime](../14-inside-a-runtime.md), and [chapter 15, What the model sees and remembers](../15-what-the-model-sees.md). The [Kernel](../01-starting-a-report.md) requires none of the patterns those chapters describe. A [Runtime](../02-who-writes-the-report.md) that uses one keeps the rules here, because the book's guarantees depend on them. How else to build a Runtime is left to its author and its framework ([W15](../../plan/withdrawn.md#w15)).

The Kernel does not see what happens inside a Runtime, so it cannot stop a Runtime that breaks one of these rules there. In a [factory-run program](effects.md#terms), the factory's own code keeps them. In any other Runtime, that is up to its developer.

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
- A handle for outside work lets the Runtime find that work again. It permits nothing.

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

- A [view](../15-what-the-model-sees.md) is what may be read now, for the current principal. It is not a stored list. A label, a folder name or a family relation between Executions locates information. It never gives permission to read it.
- Whoever holds the data checks permission when a thing is read, whatever index or cache led to it. Permission to write is separate, and is checked at each write.
- A deployment that must be able to show later what was read has the holder of the data log each read. A cached copy carries no permission. Content whose permission was revoked never enters a new request because it was cached.
- A provider's own limited search does not prove access control. What it actually returns is tested.
- A search is authorized before its query goes to a remote embedding or ranking provider, because the query itself is a disclosure.
- Resending a model request sends the same request again, unchanged. It needs both the provider's safety for a repeat and permission to disclose that content now. A request built again from newer data is a new request, and is never reported as a repeat of the old one.
- A disclosure cannot be taken back. Narrowing a view affects later reads only. What a provider already received follows that provider's and the application's retention terms.
- Disclosure includes titles, field names, counts, excerpts, the effect of hidden items on ranking, and version values that show that something hidden changed. Each needs the same check as content.

### Keeping a thing what it is

- Selecting may shorten, reorder and redact. It never makes an inference look like an assertion, or an excerpt look like the whole.
- A selected item keeps what it applies to, such as its account and period, and its version. A summary keeps the references and warnings a reader needs to judge it.
- A high place in a search says nothing about whether the source can be trusted.
- Missing evidence is shown as unavailable. It is never shown as proof that nothing exists.
- Putting a claim into a context does not assert that the claim is true.

### Telling the system's words from other people's

The Kernel keeps its own Events apart from what others send [by the path they arrive on](waits.md#which-events-can-end-a-wait). A model has no such path. It reads one text, and a visitor can write a line that looks like a notice from the system.

- What a visitor, a service or another agent wrote never reaches a model in the form of a system notice.
- The factory's agent loop does two more things ([decision of 2026-12-25](../../plan/roadmap.md#what-version-1-promises)). When a message imitates a system notice, it tells the model so. With each new message, it tells the model again, from the record, which of the model's requests are not done yet.
- None of this makes a model tell the truth. What a model says about an action proves nothing, and [admission](effects.md#admitting-an-action-attempt) never depends on it.
- So a page on which someone talks to an agent also shows the state of the agent's actions, taken from the Kernel's record. A visitor sees [only what the builder labeled for visitors](requests.md#accepting-a-request-through-a-website-widget).

### Names of tools

- A tool's shown name means the operation version that the Execution's [blueprint version](requests.md#creating-an-execution) pins ([W14](../../plan/withdrawn.md#w14)). A reply is read by the names that call showed.
- Two tools in one call never share a name. The Runtime refuses the pair or renames one before it sends the call.
- A local control and an operation can look the same to a model. The Runtime keeps track of which is which. A local control never passes as a mediated operation, and an operation never skips [admission](effects.md#admitting-an-action-attempt) by passing as a local control. Discovering a tool never creates a local control.
- If a Runtime cannot tell what a name in a reply meant, it refuses the call. It never guesses.
- Shortening a saved conversation keeps every call that still has no result, with what is needed to read its answer, and any state that recovery depends on. A request still waiting for its answer is not a cache, and is never dropped to save space.
- Leaving something out of one call does not change the saved conversation. Shortening the saved conversation does. The shorter one counts only once an accepted Outcome carries or names it. If it is [saved outside progress](recovery.md#rules-for-state-saved-outside-progress), it never replaces the one that accepted progress names.

## Rules for a failing model call

These are rules for the factory's own code ([decision of 2026-12-24](../../plan/roadmap.md#what-version-1-promises)). A Runtime written by hand decides for itself.

- When the model provider gives no answer, or an answer that means the call may work later, such as "unavailable", "overloaded" or "too many requests", a [factory-run program](effects.md#terms) does not propose `fail`. It makes the call again within the same [Activation](../02-who-writes-the-report.md), with pauses that grow up to a limit.
- It goes on until a call succeeds, a [spending limit](requests.md#rules-for-spending-caps) refuses one, or the Execution is [cancelled](lifecycle.md#cancelling-an-execution). An [Execution deadline](waits.md#execution-deadline) that passes also cancels it.
- Meanwhile the Execution stays `RUNNING`. New input waits in the mailbox for a later Activation. An action accepted earlier is not affected: a person can still approve it, and it can still be sent.
- Each repeat is a new call with a charge of its own. [What the gateway does](requests.md#rules-for-spending-caps) states what each one costs. A call that reached the provider and got no answer keeps its full charge, so a long outage can still use up a spending limit, and the program then ends as that limit's rules state.
- A repeated call is not a re-execution of the Activation, and does not count toward [the limit on those](recovery.md#deciding-permission-before-replacing-work).
- When the answer names something a person can fix, such as an expired key or an empty account, the program goes on repeating the call, at its longest pause. The deployment shows the reason to its [operators](effects.md#terms) where they look after their agents, and not only in a log.
- When the same call would fail every time, such as a request the provider calls invalid, the program proposes `fail` with the reason. It does the same when it cannot tell what kind of error it got.
- When an answer arrives garbled, such as a tool call that the provider could not read, the program throws it away and makes the call again, with the same pauses. After three such repeats in a row, it proposes `fail` with the reason ([decision of 2026-12-25](../../plan/roadmap.md#what-version-1-promises)). It never takes a garbled answer to mean that the agent has nothing to say.
- A visitor does not have to wait without a word ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)). After a while with no answer, the website widget shows a message that the builder wrote, such as a phone number, and goes on waiting.
  - The time counts from the visitor's message. The reason does not matter: the model gives no answer, the Execution is [held](recovery.md#terms), or a process is down. The widget never shows the reason.
  - An answer that still comes appears as usual.

## Rules for the fields an agent collects

These are rules for the factory's own code ([decision of 2026-12-26](../../plan/roadmap.md#what-version-1-promises)). Some agents collect details that somebody else uses later, and it is known beforehand which details. A business that calls back needs a name and a phone number. A help desk needs the program's version and the error message. The blueprint of such an agent declares these as fields, like the lines of a questionnaire. An agent that collects nothing for somebody else needs no fields, and then nothing in this section applies to it.

### Saving the fields

- The agent loop saves the fields as [accepted output](output.md#accepting-output), whenever they change. Saving them does not wait for an action, and does not depend on what becomes of one. They stay when an email about them is never requested, is refused or fails.
- The model does not decide whether to save. A model can promise a call back and then forget to request the email. So the loop asks it for the fields known so far each time it answers a message.
- The fields say what the model understood. It can miss a value or get it wrong. What the person really wrote stays in the conversation, next to them.

### When somebody follows up

Usually an action passes the fields on, such as an email to the business or a new ticket at the help desk. Then a person does something about them. Two things can go wrong: the action never happens, or the fields change after it.

- When all required fields are known, and the model has asked for no action that would pass them on, the loop reminds it once. The reminder asks for nothing itself.
- The people who look after the conversations have a list of those that still need somebody ([decision of 2026-12-28](../../plan/roadmap.md#what-version-1-promises)). A conversation is on this list as long as both are true:
  - **No action has passed its newest fields on.** An action has done so if it [acts outside](effects.md#what-an-operation-touches), is known to have happened, and was proposed in the Outcome that saved these fields, or in a later one. This comes from the Kernel's record, never from the model.
  - **No person has marked its newest fields as done.** Whoever has dealt with the fields, for example by calling the visitor, can mark them as done ([`execution.set_aside`](catalog.md#execution-layer-level-2)). That takes the conversation off the list.
- A person can mark only the fields that they saw. Suppose the owner sees a phone number on the list and calls it. Meanwhile the visitor corrects the number, and the agent saves the new one. When the owner then marks the old number as done, the Kernel refuses the mark. The conversation stays on the list, with the new number. Without this check, it would leave the list although nobody had seen the new number.
- The list is only for the people who look after the conversations. Whether a conversation is on it changes nothing for the visitor and the agent. They can go on talking.
- When the fields change after an email, or after somebody marked them as done, the conversation comes back to the list. Sometimes the change is small, such as a corrected spelling, and somebody looks at it for no reason. That is better than calling a wrong number.
- When the visitor says no to an email, the email is not sent. But the fields and the conversation are saved, and the business can read them. So a page on which visitors talk to an agent tells them that the business can read the conversation.

## Rules for what the work keeps

- The Kernel offers no store for facts, claims or notes. A note inside progress is kept with that progress, and the Kernel never reads it.
- A Runtime that is allowed to read old records can use them as context. That does not make the Kernel's records an agent's memory.
- An [asserted fact](../15-what-the-model-sees.md) has a declared shape. The application or service that holds it owns its validation, its revisions and how long it is kept. A verified value can be asserted directly, without being a claim first.
- An [inferred claim](../15-what-the-model-sees.md) is kept with its source. Whoever keeps the claim owns that link and its correction. Reading the source needs its own permission.
- A claim becomes an asserted fact only by an explicit decision of the application. The decision needs three things: validation, the authority to assert the value, and a record of where the value came from.
- A valid shape proves nothing. A model can produce a well-formed claim that is false.
- A correction is added and can be traced. The earlier claim stays explainable. Correcting a claim never undoes an accepted action or consent by itself.
- Asserted facts that rested on the corrected claim are flagged for the application to review.
- Two claims that contradict each other are both kept. Retrieval never drops the disagreement by accident.
- Deleting content for privacy may remove the claim's payload. What provenance may still be kept is kept, and the source is marked unavailable.
- Neither a claim nor an asserted fact is a person's [consent](authority.md#binding-exact-consent). [Rules on content that looks like authority](authority.md#rules-on-content-that-looks-like-authority) state what each can support.
- A child or a branch inherits only what was explicitly selected for it. Notes are never copied back to an owner by themselves.
- Whether a note survives a crash is decided in advance. A note the work cannot continue without belongs in its progress or in the saved state that the progress names. Losing any other note is a declared loss of quality, not a loss of accepted state.

## Rules for shared state

- The service that holds shared state declares its owner, the fields that can be read and written, its revisions, the conditions a write can carry, and exactly what an update does.
- Reading and writing are separate permissions.
- Where the Kernel's mediation is claimed, a read or a write is an Effect. A trusted read may stay native, with its access owner declared.
- A write that depends on "still revision 17" either writes the value, where it came from and a new revision together, or conflicts and changes nothing. The writer then reads again and decides again, or fails. There is no silent last write wins and no silent merge.
- If the content changes after a conflict, it is a new action, and an earlier approval does not cover it.
- A rule that spans several fields is protected by the service's own transaction. Several independent Effects are not one transaction.
- Owning an Execution's progress does not serialize another Execution's writes to the same state.
- One revision number for a whole store can show that a hidden field changed. A model limited to some fields is not shown that number. It gets a version for its own fields, or trusted code keeps the number and uses it for the write.

## Good practice for actions that belong together

Sometimes two things must both happen, or neither of them: a room is booked, and its invoice is made. As two tools, they are two independent actions, and the second can fail after the first has happened. ArrokothI has no transaction over several actions, because it cannot take back what another service has already done.

If one service can do both things in a transaction of its own, make them one tool, such as `book_room_with_invoice`. ArrokothI does not enforce this. The developer of the tool decides it.

- For the Kernel, it is then one action, with one result, and with one approval if it needs any. The service does both things or none.
- The tool's arguments name everything that it does, so that whoever approves the action sees the invoice as well as the room.
- A tool that calls two services one after the other is not a transaction. The first call can succeed and the second fail, and the one result cannot say that clearly. Keep those as two tools, so that each action has its own approval and its own result.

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
| A model request is sent again | The same request, if a repeat is safe and the content may still be disclosed. Otherwise it is a new request |
| The model provider is down | A factory-run program repeats the call with growing pauses, until a call succeeds, a spending limit refuses one or the Execution is cancelled |
| The model provider refuses a call for a reason a person can fix | A factory-run program goes on repeating it at its longest pause, and the deployment shows the reason to its operators |
| A model call would fail every time, or its error is unclear | A factory-run program ends as `FAILED`, with the reason |
| A model's answer arrives garbled | A factory-run program repeats the call, at most three times in a row, and then ends as `FAILED`, with the reason |
| An agent collects a phone number, and no email about it goes out | The number is saved as output, and the conversation stays on the list until an action passes the number on, or a person marks it as done |
| The visitor corrects the number after the email went out | The conversation is on the list, unless a later email passed the new number on |
| No answer comes to a visitor's message | After a while, the widget shows a message the builder wrote, and goes on waiting |
| A shortened, missing or inferred item in a context | Shown as shortened, unavailable or inferred |
| A visitor's message imitates a system notice | It reaches the model without the form of one, and the model is told that the message imitates one |
| An agent says that an action was done | Proves nothing. The page shows the action's state from the Kernel's record |
| A tool name whose operation has a newer version | Means the version the blueprint version pins |
| A claim that is well formed, or read often | Still a claim until an application with the authority validates and asserts it |
| A claim is corrected | The old one stays explainable; facts that rested on it are flagged for review |
| A saved conversation is shortened | Calls without a result stay |
| A conditional write that finds a newer revision | A conflict; nothing changes |
| Two things must both happen, or neither | One tool, if one service can do both in its own transaction. Two tools are two independent actions |
