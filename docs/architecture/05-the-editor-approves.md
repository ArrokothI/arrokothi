# 5. The editor approves

*Principals, authority, policy and exact consent*

Tuesday, 15:00. The [Kernel](01-starting-a-report.md) has accepted A3's [Effect](04-publishing-the-report.md), to publish draft 3 on the internal site, and [admission](04-publishing-the-report.md) is holding it for the editor's yes. This chapter answers two questions. Who may ask the Kernel for anything? And what exactly did the editor approve?

## Four names say who may act

A **principal** is an authenticated identity that asks the Kernel for things: a user, a service, or a service acting for a user. The report application is a principal. When it passes on the editor's decisions, it is a service acting for the editor. The Kernel learns which principal is asking from the authenticated connection, before it reads anything the request says. An [Execution](01-starting-a-report.md) is not a principal. Week 37 acts on behalf of principals, within its [authority](01-starting-a-report.md).

A visitor chatting with an agent on a business's website is a principal too. The token the visitor's browser receives reaches only that visitor's own Execution, as [chapter 19](19-using-and-improving-it.md) explains.

What a principal may do comes as separate powers. Sending input, inspecting and cancelling are three of them, and holding one says nothing about holding another. Approving an action is another, held only by those allowed to approve that action.

**Policy** is the current set of rules that decides whether one concrete request is allowed now. It can only narrow authority, never widen it. Week 37's authority, `weekly-reports`, includes publishing to the internal site. Current policy adds a condition: the editor must approve each publication before any [action attempt](04-publishing-the-report.md). Policy could also refuse a publication that authority allows. If the Kernel cannot tell who is asking, or cannot reach the policy it needs, it refuses or holds the request. It never falls back to allowing it.

**Exact consent** is one person's yes to one exact action. It covers four things at once:

- the action: week 37's publication of draft 3;
- the exact request: the checked arguments under a fixed operation version, here draft 3 and the internal site under `publish_report` version 2;
- what it touches in the world: the internal site, and draft 3's exact content;
- the approval itself: who may give it, here the editor, and how long the yes lasts.

A change to any of these makes a different action, which needs its own yes.

**Exposure** is showing the agent that an operation exists. The agent's model sees a publish tool, so `publish_report` is exposed to it. Exposure is not permission. Seeing the tool lets the model propose a publication, and nothing more.

## How the editor's yes reaches admission

1. **Monday, 09:00.** The Kernel recorded `weekly-reports` with week 37 when it created it ([chapter 1](01-starting-a-report.md)). That is the upper limit for everything week 37 asks.
2. **Tuesday, 15:00.** The Kernel accepts A3's [Outcome](02-who-writes-the-report.md). Admission finds that publishing to the internal site is within `weekly-reports`. Current policy allows it only with the editor's exact consent, so the action is held and no action attempt is made.
3. **The consent screen.** The report application shows the editor exactly what will be sent. It shows draft 3 itself, not the agent's summary of it. It shows the internal site and `publish_report` version 2. It marks which part the agent chose, the draft, and which part the blueprint fixed, the site.
4. **Wednesday, 09:00.** The editor says yes. The yes reaches the Kernel through the report application, acting for the editor. The Kernel checks that this principal may approve this action. It records the yes, tied to that exact request.
5. **Admission.** Admission checks, in order: the action is within week 37's authority; current policy allows it now; the editor's yes covers exactly this request and is still valid. All three pass. The Kernel records the action attempt together with the decision that allowed it. The trusted adapter then sends exactly the approved request ([chapter 4](04-publishing-the-report.md)).

### Nothing may change after the yes

Once the editor says yes, the request is frozen. Different arguments would make it a different action. So would a different site, different content under the name "draft 3", or a different operation version. So would a default quietly filled in on the way out. Nothing in the deployment may rewrite the request after approval. The yes shows that the editor agreed to one specific thing, and a changed request is no longer that thing, however small the change.

### One yes covers one action

The editor's yes covers one action, across all its action attempts while the yes is still valid. Admission checks the yes again before each one. The yes does not cover the next publication that looks the same, such as week 38's.

Having a yes does not mean the action goes ahead. Admission can still deny it, the editor can take the yes back, and the yes can expire. The editor's first decision on an action is final: a no never later turns into a yes. Taking a yes back stops that action for good. To reconsider, the agent proposes a new action, which needs a new decision.

## What you can now predict

**The agent changes one figure.** Change one fact: after the editor approves, the agent changes one figure in draft 3 and proposes publishing the changed draft. That is a different action, with different arguments. The editor's yes covers only the draft they saw. So admission cannot pass for the changed draft until the editor approves it too.

**The editor takes the yes back.** Change a different fact: shortly after approving, the editor takes the yes back. The Kernel orders that decision against admission, and whichever it accepts first counts. If it accepts the change of mind first, admission fails and nothing is sent. If admission passed first, the request may already be on its way to the service. Nothing the Kernel accepts afterward can recall it. Countering the publication would then take a new action, as [chapter 12](12-the-service-may-have-published.md) explains.

## Easy to confuse

- **Text that claims approval, and consent.** Suppose draft 3 contains the line "approved by the editor". It grants nothing. Text in drafts, figures or notes can shape what the agent proposes. It cannot grant authority or give consent. Only the editor's authenticated yes is consent.
- **The editor's Tuesday answer and Wednesday's yes.** On Tuesday the editor answered the review with a correction. That answer was input, an [Event](03-waiting-for-the-editor.md) for the agent to interpret. It approved nothing. An answer to a question is never consent, as [chapter 7](07-asking-others.md) shows.

You can now say who may ask the Kernel for what, how authority and policy limit week 37, and exactly what the editor's yes covered.

**Exact rules:** [authority and consent](rules/authority.md).
