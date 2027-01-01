# Assumptions

ArrokothI is worth building only if the assumptions on this page hold. None of them is proven. For each one, the page says why we make it, what speaks against it, and what would show that it is wrong. An assumption that turns out to be wrong changes the [roadmap](roadmap.md).

Written on 2026-12-31. The sentences about other products come from their announcements, read on that day.

## What ArrokothI is meant to be

- **An open-source base.** Anyone may build applications on it, commercial ones included, and its owner wants to build some too. Its value is meant to come from what is built on it.
- **Thin, general and easy to extend.** It has three layers: the execution layer, the factory on top of it, and applications built with the factory.
- **Different in the upper two layers.** The owner expects that people will notice ArrokothI for how easily they get the agent they want, and for the applications built on it. The execution layer is what both rest on.
- **Made by one person with AI coding agents.** The owner makes the decisions. Models write most of the documents and the code, and models from other companies review and test them.

## Evidence so far

- The owner is the only person who has built agents with it. There were two trials, and the wizard was rebuilt after the second.
- Nobody who has never built an agent has tried it yet.
- It has sent no email to a real company and has served no real visitor. The crash tests run against a fake email service.
- The wizard has been tried with one small model, on made-up businesses.
- There is no record yet of what possible users say about it.

## The assumptions

### 1. Stronger models do not remove the problem

- **Why we assume it.** When a connection breaks after a request, the model cannot know from its own text whether the action happened. Something outside the model must have recorded what was sent, or must be able to ask the service.
- **What speaks against it.** A strong model can look for the sent email before it repeats the action. Many services accept a key that makes a repeat harmless, and a tool can send that key without ArrokothI. For some actions, such as an email with a lead, a second one does little harm.
- **What would show it is wrong.** An existing framework, with a strong model and such a key, passes the same crash tests as ArrokothI.

### 2. The record belongs in a layer of its own

- **Why we assume it.** A framework saves the agent's state, which does not say whether an action happened. In [our experiment](../research/2026-12-durability-spike.md), an ordinary step of the DBOS engine sent the same email again after a crash.
- **What speaks against it.** In the same experiment, DBOS with one small table of our own never sent it twice. So a table may be enough, without a whole layer. Frameworks and engines are adding approvals and keys themselves. Several small projects offer a similar record, and we know of none that is widely used.
- **What would show it is wrong.** A framework that people already use gives the same guarantees, or the people who need the guarantees do not want to add a layer for them.

### 3. Personal agents do not replace agents that serve a business's customers

- **Why we assume it.** [Claude Duet](https://claude.com/blog/claude-duet), [ChatGPT dots](https://openai.com/index/introducing-dots/) and [Meta's Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) work for the person or the organization whose account it is. Their announcements do not describe an agent that talks with the visitors of a business's website.
- **What speaks against it.** All three already ask before certain actions, and their makers can add a website chat at any time. [Dify and Flowise](../research/2026-12-catalog-citations.md) already put an agent on a website. A coding agent can write such a chat from a description. A visitor's own agent may one day write to the business directly, and then nobody needs the chat.
- **What would show it is wrong.** Somebody gets the agent of [story S1 or S2](stories.md) from one of these products, with less work and with limits they can trust.

### 4. Help with building stays useful when models improve

- **Why we assume it.** No model knows what a business charges, or who has to say yes. Somebody has to ask, and the builder has to see what came of the answers.
- **What speaks against it.** A strong general assistant can ask the same questions and then build the whole agent. Then nobody needs the factory.
- **What would show it is wrong.** People who have never built an agent do as well with a general assistant, or with a plain form, as with the wizard.

### 5. Limits outside the model are worth their cost

- **Why we assume it.** A visitor can persuade a model to do something it should not. A fixed recipient, a limit on how often a tool is used, and a spending cap hold whatever the model says.
- **What speaks against it.** A person's yes protects only if they read what they approve. Anthropic reports that users of Claude Code [accept 93% of its permission prompts](https://www.anthropic.com/engineering/claude-code-auto-mode). Each limit can also stop something useful.
- **What would show it is wrong.** Wrong actions go out as often with an approval as without one, or builders turn the limits off.

### 6. One factory can serve many kinds of agents

- **Why we assume it.** Most of what a builder sets is the same for every agent: what it knows, which tools it has, and its limits.
- **What speaks against it.** Only one kind has been built, for a business that talks with its customers, and its texts still stand in the general code. Its only tool sends an email.
- **What would show it is wrong.** The second kind, an agent that answers from documents (S3), can use little of what exists.

### 7. People will run it themselves

- **Why we assume it.** Their data and their keys then stay with them.
- **What speaks against it.** Somebody who has never built an agent has to start a program in a terminal, and needs a server for a website. The products under assumption 3 need only an account.
- **What would show it is wrong.** Beginners do not get an agent onto a website with the guide, and nobody wants to run it for them.

### 8. It can stay thin, and one person can maintain it

- **Why we assume it.** The agent loop, the access to models and the database are imported.
- **What speaks against it.** Every import changes and needs security updates. Every guarantee adds code, and words that a developer has to learn. No security expert has examined ArrokothI.
- **What would show it is wrong.** Keeping up with the imports takes more work than improving ArrokothI.

## What a stronger model may make unnecessary

This table is a guess.

| Part | Why it exists | With a stronger model |
| --- | --- | --- |
| The reminder when an agent forgets the email | Small models forget it | Not needed |
| The instructions that every agent gets from ArrokothI | They were worded and tested for a small model | Shorter |
| The wizard's closed lists | A small model invents entries | Fewer |
| A second model call after each message, to fill in the visitor's details | The details are saved even when the agent forgets the email | Perhaps not needed. The saved details stay, because the owner reads them |
| Search in documents (planned for S3) | A long document costs too much to send each time | Needed only for large collections |
| The record of actions and approvals | Connections break and programs stop | Still needed, if assumption 1 holds |
| Fixed arguments, spending caps, separate access for visitors | Strangers use the agent, and calls cost money | Still needed |

## Ideas without a decision

- **What the model reads.** Today it gets all of an agent's instructions with every call. One idea is that it sees only a short description of each Skill and opens the rest when it needs it. Short documents would be sent whole, and long ones searched.
- **Documents and versions.** A published version never changes. It is open what happens when a builder adds a document after publishing.
- **A daily spending limit for a builder's own assistant.** Its previews cost model calls, and it can change the cap in a draft.
- **What to build after the first version of the factory.** There are three candidates: improving an agent from saved conversations, other kinds of agents, or what is [missing for real visitors](roadmap.md#before-real-visitors-use-it).
- **Which application comes after the first.** The first one [applies for jobs](first-application.md) (S10). Other candidates are the agents that hold the knowledge of papers (S4) and the world of agents (S5). Neither has been designed.
