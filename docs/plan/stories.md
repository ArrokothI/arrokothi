# User stories

These are the people ArrokothI is built for, and what each of them wants to do. A function enters the [catalog](../architecture/rules/catalog.md) only when one of these stories needs it, or when two or more surveyed systems have it. The [roadmap](roadmap.md) says when each story is served.

| ID | Story | Version |
| --- | --- | --- |
| S1 | A small business owner rebuilds Agenerateor's lead-collection agent: it collects contact fields, shows them for review, and sends one email to the business after the owner approves. A server restart in the middle neither loses the lead nor sends the email twice. The owner also finds the leads for which no email went out, or whose details changed after it. | v1 (factory acceptance target) |
| S2 | A lawyer with no programming background builds a client-intake agent from a description, using their own model API key, tests it, and embeds it on their website. Later they ask the assistant, the factory's own or one they already use, to improve it, and the conversations they saved as tests must still pass before the change is applied. | v1 |
| S3 | Someone builds an FAQ agent that answers from uploaded documents and links, without setting chunk sizes or embeddings. | v1 |
| S4 | A researcher builds "node agents" for papers: each holds a distilled skill pack, and agents query each other's knowledge. | later |
| S5 | A game designer builds a world of agents that act on shared world events. | later |
| S6 | A small business adds a chat assistant to the website it already has, by installing a WordPress plugin or pasting a snippet into a site hosted on Vercel. The assistant collects an inquiry, shows the visitor a summary to confirm, and emails exactly that summary to the business once. One provider runs the assistants of many such businesses: each business has its own settings, allowed website domains and limits, and personal data is masked before any model sees it. | v1 with one install per business, which a provider may run for each of its customers; one install hosting many businesses later |
| S7 | A business's own website, built with a web framework and hosted on Vercel, includes an assistant that talks with visitors by text or voice, collects a lead and emails it once when it is complete. The site's code calls the agent through an API. | v1 for text; voice later |
| S8 | Anyone builds blueprints on a hosted factory website, shares them, and browses or copies blueprints others have shared. A copied blueprint brings no keys, approvals or permissions with it. | later |
| S9 | A builder who wants privacy downloads the factory and runs it, together with the agents it builds, on their own machine or server. | v1 |
| S10 | Someone who looks for a job has an agent that finds suitable postings, adapts their resume to each one without inventing anything, and sends the application after their yes. It never applies twice for the same job, and they can see later what was sent to whom. | an application built on version 1 ([plan](first-application.md)) |
