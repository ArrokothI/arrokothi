# 18. Building a blueprint

*A program, its limits, and how it changes*

Tuesday of week 37, a little after 10:00. Week 37 is `WAITING` for the final figures. The reporting team already has an idea for next week: the chart should show returns beside sales. This chapter answers what the team has built, how it changes a program that is in use, and how it finds out whether the change is any good.

## A program and its limits

A **blueprint** packages one program with the limits on what that program may do. *Weekly report* v3 has these parts:

| | Part | In *Weekly report* v3 |
| --- | --- | --- |
| Program | Instructions | What the report must contain, and when to ask the editor |
| | Model | The provider and the model that write it |
| | Skills | The guide for writing regional summaries ([chapter 14](14-inside-a-runtime.md)) |
| Limits | Input and result | It takes a week and preliminary figures, and returns a page address |
| | Actions | Publish a report, to the internal site only, after a person approves |
| | Other blueprints | It may ask *Sales figures* for the final figures |
| | Spending | Its model calls stop once they have cost $5 for one report |

The program can be of three kinds. *Weekly report* is an [agent](14-inside-a-runtime.md), and the team built it without writing code. The factory's own agent loop runs it. A [workflow](14-inside-a-runtime.md) is a list of steps instead. A developer can also bring code, written with a framework they already use ([chapter 16](16-adapting-a-framework.md)). The limits look the same for all three. So the people who run, approve or copy a blueprint need not know which kind is inside.

A Skill tells a model how to do something, and the model may do it badly or ignore it. The limits of a blueprint do not depend on the model at all. [Admission](04-publishing-the-report.md) refuses any other site, and the model gateway refuses further calls once the spending limit is reached.

A blueprint holds no keys. Those stay in the deployment, with the [trusted adapters](04-publishing-the-report.md) and the gateway.

### The card

The factory shows the limits of every version on a **card**, in plain words:

```text
Weekly report, version 3

  Can       publish a report to the internal site, after a person approves
            ask a person a question
            ask Sales figures for a week's final figures
  Cannot    act outside in any other way
  Spends    stops at $5 of its own model calls for one report
```

Nobody writes the card. The factory makes it from the same limits that are enforced, so its author cannot promise less than the blueprint can do. Someone who cannot read a program can still read its card, before the program ever runs.

"Cannot" needs reasons. For *Weekly report*, there are three. The factory's agent loop offers its model only the tools listed. The agent holds no key. And its Skill contains only text, with no scripts to run. Code is different, whether a developer wrote it or it came inside a Skill. Code could do more than its blueprint lists. So the card of a blueprint that brings code has no "Cannot" line. It says instead that only a deployment that [isolates](17-where-it-runs.md) the code can hold it to this list.

## One blueprint can use another

*Weekly report* does not work out the final figures itself. It uses the finance team's *Sales figures* blueprint. To the report agent, *Sales figures* looks like one more tool: it gives a week, and gets figures back. What happens is what [chapter 7](07-asking-others.md) showed. The Kernel starts a [child](07-asking-others.md), with its own record and only the authority it was given. *Sales figures* has limits and a card of its own, and the line on *Weekly report*'s card leads to it.

So a blueprint never contains another one. It names the other one, at an exact version. When the finance team publishes a new version of *Sales figures*, nothing changes for *Weekly report* until the reporting team chooses the new version.

This works in every direction. An agent can use a workflow, a step of a workflow can use an agent, and either can use one that uses others. Each part can wait for a person, for days if it must, while the work that asked for it waits too. The Kernel limits how many children one piece of work can start in all, so blueprints that use each other cannot go on forever.

It also has a price. Every use is one more Execution to follow when something goes wrong. Often something smaller is enough:

| What the part needs | What to use |
| --- | --- |
| Instructions for a model to follow | A [Skill](14-inside-a-runtime.md) |
| More hands for the same piece of work | A [local worker](14-inside-a-runtime.md) |
| Its own team, limits, approvals or record | Another blueprint |

## Every button calls a function

A published version never changes, as the [opening](README.md) showed. So the team cannot edit v3. What it edits is the **blueprint draft**, the one copy of the blueprint that can change. The report has drafts of its own, so this chapter always says *blueprint draft* for this one.

Every button in the factory's screens calls a **factory function**: a public call that does one thing, such as changing the blueprint draft. When the team first gave the agent its publish tool, it clicked "Add a tool", and the screen called `blueprint.add_tool`. A program could have made the same call, with the same result. The screens have no other way to change anything. So a developer can build the same blueprint from code, and keep it as a file beside that code.

The screen asked the team very little. The function has a safe default for everything nobody chose, and an advanced view shows them all. A tool that acts outside needs a person's approval by default, and the team left that on. Turning it off would only stop the blueprint from asking. The deployment's [policy](05-the-editor-approves.md) could still demand the editor's yes.

Some buttons do several things. Such a button runs a **recipe**: a list of factory functions, called one after another. The factory's assistant works this way too. Asked for a change, it proposes a list of calls. The team can read each one, edit it or refuse it before anything changes.

## From an idea to version 4

1. **The change.** A team member asks the assistant to show returns beside sales. The assistant proposes one call, `blueprint.set_instructions`, with new text. The team member corrects a sentence and accepts. The blueprint draft now differs from v3. Nothing else has changed.
2. **The preview.** The factory freezes a copy of the blueprint draft, and starts an [Execution](01-starting-a-report.md) whose [Definition](01-starting-a-report.md) is that copy. So the team can go on editing while the preview runs one fixed program. The agent writes a report and calls its publish tool. Nothing is published. In a preview, an outside action is simulated, and its result is labeled as simulated. The team can choose real actions for one preview. Those go through admission like any other.
3. **The scenarios.** One good preview shows little. A **scenario** is a saved conversation, together with the result it should reach. One of the team's comes from week 36: it gives the agent preliminary figures and then a correction, and the finished report must show the corrected total. The factory runs every scenario against the blueprint draft, and reports whether it passed, failed or was inconclusive.
4. **Version 4.** At 11:00 the team presses "Publish". The button runs a recipe. It checks that nothing stops the blueprint draft from running, and runs the scenarios once more. They pass. The factory then shows what changes on the card, which is nothing: v4 draws a different chart, and may do no more than v3. The team confirms, and the blueprint draft is frozen as v4. A deployment can run v4 without asking the factory for anything else.
5. **Week 37 goes on.** Its Definition is v3, fixed on Monday. The final figures arrive at 15:00, and the agent draws the chart the old way.

## What you can now predict

**The card changes.** Change one fact: the assistant also proposed a tool that emails the report to customers, and the team member accepted it without noticing. Every scenario passes, because none of them looks for an email. But before v4 is frozen, the card shows a new line: "email a report to customers, after a person approves". The team sees it and takes the tool out again.

**Another team copies the blueprint.** Change a different fact: the reporting team shares *Weekly report* v4 in a gallery, and a team at another company wants it. They read the card first. The copy brings the program and its limits. It brings no keys, no [authority](01-starting-a-report.md) and nobody's approval. The safe defaults apply to it again, so publishing needs an approval even if the reporting team had turned that off. The new team has to name its own site, and say where its own final figures come from.

## Easy to confuse

- **What the card allows and what an Execution may do.** The card shows the most a blueprint can ask for. An Execution may be allowed less. That still depends on the authority it was created with, on policy and on approvals. Adding a tool to a blueprint gives nobody a new permission.
- **Passing the scenarios and staying within the limits.** The scenarios show that the agent did well in those conversations. The same model can answer differently next time. What keeps an unapproved report off the site is admission, whatever the agent writes.

You can now say what a blueprint contains, when one should use another, and how a change becomes a new version without disturbing work in progress.

**Exact rules:** [the factory function catalog](factory/catalog.md); one blueprint using another follows [creating a child](rules/children.md#creating-a-child).
