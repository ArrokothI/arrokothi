# 19. Using and improving it

*Deploying, inspecting, approving and improving*

> This chapter is an outline. It fixes what the chapter teaches, in the order the [style sheet](../maintenance/style.md#chapters) gives. The story follows [the running example](../maintenance/example.md). *Sources* lists the pages the chapter will be written from.

**Question.** What happens when people use a published blueprint, and how does it get better?

**Where the report is.** Monday of week 38. The application asks for week 38's report.

**Names it introduces.**

- **Run location**: an installation of the execution layer, where agents run and their records are kept. A provider may host it for many businesses, or a business may deploy it to its own cloud account, install it on its own machine, or run it inside its app's own process.
- **Ways in**: how a site or an app reaches a published agent. A widget snippet or WordPress plugin on a website, an API key for the site's own code, or a library call inside the app.
- **Publishable key**: the key a widget carries, safe to show in a web page. It reaches one published blueprint, only from the sites allowed to use it, under a rate limit and a daily spending cap. Each visitor gets a token that reaches only their own conversation.
- **Operator inbox**: the builder's daily view of recent Executions, actions waiting for approval, and results that are unknown.
- **Improvement**: the assistant proposing edits to the draft, applied only if the saved scenarios still pass.

**How they work together.**

1. The team deploys v4 to its run location. The report application calls it with an API key and starts week 38 on v4. Week 37 has already completed on v3.
2. The editor's approvals arrive through the operator inbox, which shows each waiting action's exact content.
3. A publication whose result is unknown shows up in the inbox, and a person records what they found out.
4. The editor's corrections over several weeks lead the assistant to propose a change, which becomes v5 once the scenarios pass.

**What you can now predict.** A small business pastes the widget snippet of its own intake blueprint into its WordPress site. Visitors talk to the agent through the widget, and the run location keeps each conversation as an Execution, exactly as for the weekly report. A visitor who tries to make the agent email someone else gets nowhere: the blueprint fixed the recipient. A visitor who floods the widget hits the key's rate limit, and each conversation is limited by its spending cap. What happens when a cap is reached is still open ([rules](rules/requests.md#accepting-a-request-through-a-website-widget)). The widget shows no remote images from the agent's replies, so a reply cannot leak the conversation to another site. And the two Mondays from the opening: v5 is published on a Tuesday, the report already running keeps its version, and the next Monday's report uses v5.

**Easy to confuse.** The factory and the run location can be the same installation or different ones. The book describes them apart; the [roadmap](../plan/roadmap.md#where-agents-run) says which arrangement each version installs.

**Writer's notes.** Chapter 17 no longer says how the ways in map onto its processes, so say it here. With a widget or an API key, the site calls a separate deployment. With a library inside the app, the app's own process is both Kernel Worker and Execution Host, and the app supplies the database.

**Exact rules.** The [factory function catalog](factory/catalog.md).

**Sources.** [The factory page](factory/README.md), [the function catalog](factory/catalog.md), its stories S6, S7 and S9, [where agents run](../plan/roadmap.md#where-agents-run).
