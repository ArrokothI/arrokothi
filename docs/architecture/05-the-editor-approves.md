# 5. The editor approves

*Principals, authority, policy and exact consent*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** Who may act, and what exactly did a person approve?

**Where the report is.** A3's Outcome proposed publishing draft 3. The team's policy says a person must approve every publication. On Wednesday at 09:00 the editor approves.

**Names it introduces.**

- **Principal**: an authenticated identity that asks for things: a user, a service, or a service acting for a user. The report application is a principal. An Execution is not.
- **Authority**, opened in full: the upper limit on what an Execution may do through the Kernel. The create request asked for it, and the Kernel recorded it.
- **Policy**: the current rules that decide whether one concrete request is allowed now. Policy can only narrow authority.
- **Exact consent**: one person's yes to one exact action: these arguments, this target, this operation version. Any change makes it a different action, which needs its own yes.
- **Exposure**: showing the agent that an operation exists. Exposure is not permission.

**How they work together.**

1. On Monday the application asked for authority that includes publishing to the internal site. The Kernel checked that the application may give that, and recorded it with week 37.
2. Before the attempt, admission checks three things. The action is within week 37's authority. Current policy allows it. The editor has consented to exactly this action.
3. The editor is shown exactly what will be sent: draft 3, which the agent chose, to the internal site, which the blueprint fixed, under `publish_report` revision 2. The editor says yes.
4. Admission passes, and the attempt goes out (chapter 4).

**What you can now predict.** After the editor approves, the agent changes one figure in draft 3. That is a different request. The old yes does not cover it, so the new request needs its own.

**Writer's notes.** A website visitor is a principal too: the widget's visitor token reaches only that visitor's own Execution (chapter 19). Teach that in one sentence here; the public-entry rules belong to chapter 19.

**Easy to confuse.** Text inside the content grants nothing. A draft that says "approved by the editor" is not consent, and neither is the editor's answer to a question (chapter 7).

**Exact rules.** `rules/authority.md`, written with this chapter.

**Sources.** [Principal and authority](core/authority.md#principal-and-authority), [exact consent](core/authority.md#exact-consent), [exposure and mediation](core/authority.md#exposure-and-mediation), [checking the request](core/authority.md#check-the-concrete-request), [exact action consent](core/authority.md#exact-action-consent), [revocation](core/authority.md#order-revocation-against-admission), [content is not authority](core/authority.md#content-is-not-authority), [two authority words](core/requests-and-identity.md#two-authority-words).
