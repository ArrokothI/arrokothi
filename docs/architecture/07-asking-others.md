# 7. Asking others

*Children, messages and questions to people*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** How does the report get help from another Execution or from a person, and get the answer back?

**Where the report is.** Tuesday, 10:00, in A2. The agent needs the final figures, which the finance team's *Sales figures* blueprint produces. Looking back, A1's request to the editor was also a question to someone else.

**Names it introduces.**

- **Child**: an Execution started by another Execution, which becomes its **owner**. The owner stays answerable for the child's required result.
- **Human input request**: a question to a person. It fixes the form of the answer, who may answer, an optional expiry, and the one Execution the answer resumes.
- **Message** and **reply**: an Event one Execution sends to another it does not own, and the answer matched to it.

**How they work together.**

1. A2's Outcome proposes an Effect: start a *Sales figures* Execution for week 37, with only the authority it needs. The Kernel admits the Effect and creates the child.
2. The child runs on its own. When it completes, the Kernel routes its result to week 37 as an Event, which matches week 37's wait.
3. A1's request to the editor worked the same way. An Effect opened one human input request. The editor's answer closed it and arrived as an Event (chapter 3).

**What you can now predict.** The child fails. Week 37 does not fail with it. The failure arrives as an Event, and the agent decides what to do. Or the agent needs a number from the finance team's quarter-close Execution, which it does not own. It sends a message, and the reply comes back as an Event matched to that message.

**Easy to confuse.** A child does not inherit its owner's authority. It gets only what it was given, within what the owner may pass on and what policy allows now.

**Writer's notes.** The comparison between a child and a local worker belongs to chapter 14, after both are known.

**Exact rules.** `rules/children.md`, written with this chapter.

**Sources.** [Child and ownership](core/children-and-messages.md#child-and-ownership), [message and correlation](core/children-and-messages.md#message-request-and-correlation), [children](core/children-and-messages.md#children), [finite expansion](core/children-and-messages.md#finite-expansion-and-supervision), [messages and replies](core/children-and-messages.md#addressed-messages-and-replies), [interleaving a question](core/children-and-messages.md#interleaving-a-question), [handoff](core/children-and-messages.md#handoff-and-observation), [human input requests](core/input-and-waits.md#human-input-requests), [delegation](core/authority.md#principal-and-authority).
