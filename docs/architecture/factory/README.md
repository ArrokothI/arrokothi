# The factory

The factory is the part of ArrokothI where people build agents and workflows. A person describes what they want, an AI assistant helps turn that into a **blueprint**, and the person tests it and puts it on a website or behind an API. The [execution layer](../../articles/overview.md) underneath runs what they built. This page explains what the factory is for and the few ideas it is built on. The [function catalog](catalog.md) lists what it can do.

## Who it is for

The first readers of the factory's screens are people who have never built an agent: a small business owner who wants leads collected from their website, a lawyer who wants new clients' details taken before a first meeting. They know their own work well and know nothing about prompts, tools, graphs or retrieval settings, and they should not have to learn any of that to get a working agent.

The second group is people who will build further on top: researchers who want agents that hold a paper's knowledge and answer each other, designers who want worlds full of agents. They need every control the first group never sees, and they need to reach it from code.

One design has to serve both. The rest of this page is how.

## Why it exists

ArrokothI grew out of Agenerateor, an earlier agent builder for non-technical users with an AI wizard. Agenerateor's builder worked; what failed was underneath it. Without a reliable layer to run agents, it was cut back to two hard-coded products: an FAQ agent and a linear lead-collection agent that emails the business after the owner confirms. The factory is that builder again, on a layer that can carry it.

Existing builders were not the answer either. Dify and OpenClaw were too hard to learn for people who do not already think in agents, and the [function survey](../../research/2026-12-function-survey.md) found where builders in general lose such people: expression languages and JSON schemas, setting up tool sign-ins, several overlapping ways to do one thing, state that is hidden until it breaks, retrieval settings, and products that change or close under their users.

## Everything is a function

The factory's central rule is that everything a person can do is a public function call. Clicking "Add a tool" calls `blueprint.add_tool`. Choosing "Balanced" calls `blueprint.set_params` with stored values. Nothing the screens do bypasses the functions.

The screens stay simple because each function comes with **stored defaults**. When the lawyer adds an email tool, the screen fills in every argument they did not choose — among them, that sending needs their approval first. The defaults are part of the function, not hidden in the screen, so an advanced view can show and change every one of them, and a program calling the same function gets the same defaults unless it says otherwise.

Larger actions are **recipes**, made only of public functions. "Create an agent from a description" is the assistant proposing a sequence of ordinary calls — create a blueprint, set instructions, declare the fields to collect, add tools, turn on safety presets — which the person accepts or edits. Because a recipe has no private path, three things follow:

- A program can do anything the screens can, step by step.
- What the assistant proposes is a list of visible calls, not a change the person has to take on trust.
- A recipe can be added, replaced or removed without changing the functions under it.

This is also how the catalog stays honest. A function enters only when a user story needs it or two or more surveyed systems have it, and every function of the execution layer must be called by some factory function. A capability with no caller is not built.

## Blueprints

A **blueprint** packages one program with the limits on what it may do ([chapter 18](../18-building-a-blueprint.md)). The program is an agent, with its instructions, model, fields, knowledge and skills, or a workflow, with its steps. The limits are its tools, their fixed arguments and approvals, its safety presets and its spending cap. Version 1 blueprints do not use one another. That comes later, together with child Executions, which give each part a lifetime of its own that can be inspected and cancelled.

A blueprint has a draft and published versions. The draft is what the person edits and tests. Publishing freezes the draft as a new version that never changes. When someone starts work with a published version, that work keeps the version it started with for its whole life, however many times the blueprint is edited and republished meanwhile. A blueprint version is what an Execution pins as its [Definition](../core/execution.md#definition): a published one, or, in a preview, a frozen copy of the draft.

In version 1 a workflow is a list of steps in order. Branching graphs come later, when a story needs them.

## What the factory relies on

The factory adds no execution guarantees of its own. It relies on the execution layer for four:

- Each piece of work has a stable identity and survives a server restart without losing accepted progress.
- An action with consequences outside — sending an email, charging a card — happens under the exact approval that was given. A changed message cannot ride on an approval of the old one.
- Such an action happens once, or its result is honestly reported as unknown, so a person can find out and record what happened.
- Work runs the blueprint version it started with.

Those guarantees are why the factory can offer non-technical people agents that act in the world. Without them, "the agent sent the email twice" or "the agent sent an email nobody approved" would be ordinary failures.

## Safe by default

Defaults choose the safe side, and the advanced view can change each one:

- Tools that act outside need approval.
- Preview runs simulate outside actions and label them as simulated; a builder opts in to real sends for one run.
- Personal data is masked in places it does not need to appear.
- Knowledge is retrieved automatically, with no settings to get wrong.

## Version 1

Version 1 serves three stories from the [catalog](catalog.md#user-stories): the lead-collection agent, a lawyer's intake agent built from a description, and an FAQ agent over uploaded documents. The [roadmap](../../plan/roadmap.md#where-agents-run) lists the parts of the website-assistant stories (S6, S7) and the private install (S9) that version 1 also covers. Its acceptance test is Agenerateor's lead-collection agent rebuilt as a blueprint, surviving a restart, with its email sent exactly once after approval.

Blueprints that use one another, agents that query each other, shared world events, graph workflows and exposing blueprints to other systems over A2A or MCP are later. They wait until a story that needs them moves into a version.
