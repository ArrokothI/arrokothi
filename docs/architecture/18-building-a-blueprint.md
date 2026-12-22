# 18. Building a blueprint

*Blueprints, scenarios and factory functions*

Tuesday of week 37, a little after 10:00. Week 37 is `WAITING` for the final figures. The reporting team already has an idea for next week: the chart should show returns beside sales. This chapter answers how a team changes a program that is in use, and how it finds out whether the change is any good.

## What is in a blueprint?

A **blueprint** is the factory's description of one agent or workflow. The team never wrote code for the report agent. It filled in a blueprint, and the factory's agent loop runs what the blueprint describes. These are some of the parts of *Weekly report* v3:

| Part | In *Weekly report* v3 |
| --- | --- |
| Instructions | What the report must contain, and when to ask the editor |
| Model | The provider and the model that write it |
| Tools | Among others the publish tool: `publish_report` version 2, with the internal site fixed and an approval required |
| Skills | The guide for writing regional summaries ([chapter 14](14-inside-a-runtime.md)) |
| Safety presets | Personal data is masked |

A blueprint holds no keys. Those stay in the deployment, with the [trusted adapters](04-publishing-the-report.md) and the model gateway.

A published version never changes, as the [opening](README.md) showed. So the team cannot edit v3. What it edits is the **blueprint draft**, the one copy of the blueprint that can change. The report has drafts of its own, so this chapter always says *blueprint draft* for this one.

## Every button calls a function

A **factory function** is a public call that does one thing, such as changing a blueprint draft. Every button in the factory's screens calls one or more of them. When the team first gave the agent its publish tool, it clicked "Add a tool", and the screen called `blueprint.add_tool`. A program could have made the same call, with the same result. The screens have no other way to change anything.

The screen asked the team very little. For the rest, the function has **stored defaults**: values it uses when nobody chooses others. A tool that acts outside needs a person's approval by default, and the team left that on. It chose one value itself, the internal site, so the agent cannot pick another ([chapter 4](04-publishing-the-report.md)). The defaults are listed with each function. An advanced view shows them all, and lets a builder change them.

Changing a default has limits. If a blueprint turns an approval off, the blueprint stops asking for one. The deployment's [policy](05-the-editor-approves.md) may still demand the editor's yes, and then [admission](04-publishing-the-report.md) waits for it.

Some buttons do several things. Such a button runs a **recipe**: a list of factory functions, called one after another. A recipe can do nothing that its functions could not do one by one. The factory's assistant works this way too. Asked for a change, it proposes a list of calls. The team can read each one, edit it or refuse it before anything changes.

## From an idea to version 4

1. **The change.** A team member asks the assistant to show returns beside sales. The assistant proposes one call, `blueprint.set_instructions`, with new text. The team member corrects a sentence and accepts. The blueprint draft now differs from v3. Nothing else has changed.
2. **The preview.** The team tries the blueprint draft in a preview. The factory freezes a copy of it, and starts an [Execution](01-starting-a-report.md) whose [Definition](01-starting-a-report.md) is that copy. So the team can go on editing while the preview runs one fixed program. The agent writes a report and calls its publish tool. Nothing is published. In a preview, an outside action is simulated, and its result is labeled as simulated. The team can choose real actions for one preview. Those go through admission like any other.
3. **The scenarios.** One good preview shows little. A **scenario** is a saved conversation, together with the result it should reach. The team has several. One comes from week 36: it gives the agent preliminary figures and then a correction, and the finished report must show the corrected total. The factory runs every scenario against the blueprint draft, and reports whether it passed, failed or was inconclusive.
4. **Version 4.** At 11:00 the team presses "Publish". The button runs a recipe. It checks that nothing stops the blueprint draft from running, and runs the scenarios once more. They pass, so it freezes the blueprint draft as v4. Version 4 is a single file, and complete. It names the exact version of every operation its tools use. A deployment can run it without asking the factory for anything else.
5. **Week 37 goes on.** Its Definition is v3, fixed on Monday. The final figures arrive at 15:00, and the agent draws the chart the old way.

## What you can now predict

**A scenario fails.** Change one fact: with the new instructions, the agent forgets the correction in the week 36 scenario. The scenario fails, and the recipe stops before v4 exists. The team still has v3, and no report was harmed. But scenarios help only a team that runs them. A program that calls `blueprint.publish` by itself freezes a version without running any.

**Another team copies the blueprint.** Change a different fact: the reporting team shares *Weekly report* v4 in a gallery, and a team at another company copies it. The copy brings the instructions and the list of tools. It brings no keys, no [authority](01-starting-a-report.md) and nobody's approval. The safe defaults apply to it again, so its publish tool needs an approval even if the reporting team had turned that off. Before the copy can publish anything, the new team has to name its own site, and its own deployment needs a key for that site.

## Easy to confuse

- **What a blueprint asks for and what an Execution may do.** A tool in the blueprint lets the agent propose an action. Whether the action may happen still depends on the authority the Execution was created with, on policy and on approvals. Adding a tool to a blueprint gives nobody a new permission.
- **Passing the scenarios and being safe.** The scenarios show that the agent did well in those conversations. The same model can answer differently next time. They are not what keeps an unapproved report off the site. Admission does that, whatever the agent writes. The factory adds no guarantees of its own: the ones it relies on come from Parts I to III.

You can now say what a blueprint contains, how a change becomes a new version, and why work already in progress does not notice.

**Exact rules:** [the factory function catalog](factory/catalog.md).
