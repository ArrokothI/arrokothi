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
| | Spending | Its own model calls for one report may cost $5 at most |

The program can be of three kinds. *Weekly report* is an [agent](14-inside-a-runtime.md), and the team built it without writing code. The factory's own agent loop runs it. A [workflow](14-inside-a-runtime.md) is a list of steps instead. A developer can also bring code, written with a framework they already use ([chapter 16](16-adapting-a-framework.md)). The limits look the same for all three. So the people who run, approve or copy a blueprint need not know which kind is inside.

A Skill tells a model how to do something, and the model may do it badly or ignore it. The limits of a blueprint do not depend on the model at all. [Admission](04-publishing-the-report.md) refuses any other site. The model gateway refuses a call when what is left of the $5 does not cover it.

A blueprint holds no keys. Those stay in the deployment, with the [trusted adapters](04-publishing-the-report.md) and the gateway.

### The card

The factory shows the limits of every version on a **card**, in plain words:

```text
Weekly report, version 3

  Can       publish a report to the internal site, after a person approves
            ask a person a question
            ask Sales figures for a week's final figures
  Cannot    act outside in any other way
  Spends    at most $5 on its own model calls for one report
```

Nobody writes the card. The factory makes it from the limits themselves, and a line goes on it only if something enforces that line. So the author cannot promise less than the blueprint can do. Someone who cannot read a program can still read its card, before the program ever runs.

The "Cannot" line holds because the factory's own code runs this agent from start to end. It offers the model only what is listed, and the agent holds no key. A blueprint that runs a developer's code, even a script inside a Skill, gets no such line. What that code can reach depends on [where it runs](17-where-it-runs.md), and the card says so.

## One blueprint can use another

*Weekly report* does not work out the final figures itself. It uses the finance team's *Sales figures* blueprint. To the report agent, *Sales figures* looks like one more tool: it gives a week, and gets figures back. What happens is what [chapter 7](07-asking-others.md) showed. The Kernel starts a [child](07-asking-others.md), with its own record and only the authority it was given. *Sales figures* has limits and a card of its own, and the line on *Weekly report*'s card leads to it.

So a blueprint never contains another one. It names the other one, at an exact version, and the Kernel starts no other. When the finance team publishes a new version of *Sales figures*, nothing changes for *Weekly report* until the reporting team chooses the new version.

This works in every direction. An agent can use a workflow, a step of a workflow can use an agent, and either can use one that uses others. Each part can wait for a person, for days if it must, while the work that asked for it waits too.

It also has a price. Every use is one more Execution to follow when something goes wrong. Often something smaller is enough:

| What the part needs | What to use |
| --- | --- |
| Instructions for a model to follow | A [Skill](14-inside-a-runtime.md) |
| More hands for the same piece of work | A [local worker](14-inside-a-runtime.md) |
| Its own team, limits, approvals or record | Another blueprint |

## From an idea to version 4

A published version never changes, as the [opening](README.md) showed. So the team cannot edit v3. What it edits is the **blueprint draft**, the one copy of the blueprint that can change. The report has drafts of its own, so this chapter always says *blueprint draft* for this one.

1. **Change it.** A team member tells the factory's assistant what they want: returns beside sales. The assistant proposes new instructions, and the team member corrects a sentence and accepts. Only the blueprint draft has changed.
2. **Try it.** The team runs a preview. The agent writes a report and publishes it, but only in appearance: in a preview, outside actions are simulated unless the team asks for real ones.
3. **Test it.** One good preview shows little. A **scenario** is a saved conversation, together with the result it should reach. One of the team's comes from week 36: the agent gets preliminary figures and then a correction, and the finished report must show the corrected total. The team goes on only when the blueprint draft passes them all.
4. **Publish it.** At 11:00 the team compares the cards. Nothing has changed there: v4 draws a different chart, and may do no more than v3. The team publishes, and the blueprint draft is frozen as v4. Had somebody changed it since the comparison, the factory would have refused. What becomes v4 is exactly what the team looked at.
5. **Week 37 goes on.** Its [Definition](01-starting-a-report.md) is v3, fixed on Monday. The final figures arrive at 15:00, and the agent draws the chart the old way.

A person does all this in the factory's screens. A program can do the same, because the factory keeps nothing for its screens alone. So a developer can build a blueprint from code, and keep it as a file beside that code. A team that already works with an assistant of its own can let it change and test the blueprint draft. Publishing stays with a person: the assistant's key cannot do it.

## What you can now predict

**The card changes.** Change one fact: the assistant also proposed a tool that emails the report to customers, and the team member accepted it without noticing. Every scenario still passes, and none of them looks for an email. But before v4 is frozen, the card shows a new line: "email a report to customers, after a person approves". The team sees it and takes the tool out again.

**Another team copies the blueprint.** Change a different fact: the reporting team shares *Weekly report* v4 in a gallery, and a team at another company wants it. They read the card first. The copy brings the program and its limits. It brings no keys, no [authority](01-starting-a-report.md) and nobody's approval. The copy still names the first team's site and the *Sales figures* blueprint, but a name gives no right to use either. Until the new team puts its own in their place, the agent gets no final figures and publishes nothing.

## Easy to confuse

- **What the card allows and what an Execution may do.** The card shows the most a blueprint can ask for. An Execution may be allowed less. That still depends on the authority it was created with, on policy and on approvals. Adding a tool to a blueprint gives nobody a new permission.
- **Passing the scenarios and staying within the limits.** The scenarios show that the agent did well in those conversations. The same model can answer differently next time. What keeps an unapproved report off the site is admission, whatever the agent writes.

You can now say what a blueprint contains, when one should use another, and how a change becomes a new version without disturbing work in progress.

**Exact rules:** [the function catalog](rules/catalog.md); one blueprint using another follows [creating a child](rules/children.md#creating-a-child).
