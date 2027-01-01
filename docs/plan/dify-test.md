# Test: the same agent on three bases

The owner wants to know whether an agent factory should be built on ArrokothI, on [Dify](https://docs.dify.ai), or on no platform at all. This page is the plan of a small test. Nothing has been run yet. The sentences about Dify come from its documentation, read on 2 January 2027.

## The experience that we want

The owner described it on 2 January 2027. Somebody says what they want, clearly or vaguely. A strong model finds out what they really mean: it asks, suggests, and looks facts up. Then it fills in the parts of the system one after another and says why. At the end the person sees a summary and says yes.

This needs two things:

1. **A model that finds out what the person means.** It may work the same on every base.
2. **A base with the right parts to fill in,** which a model can reach from outside.

The test looks at the two separately.

## The three ways

The same model builds the same agent three times, each time in a new session that knows nothing of the others. We use Claude Opus 5.6 in Claude Code, at the same effort.

| Way | What Claude fills in | How it gets there |
| --- | --- | --- |
| Dify | A Chatflow, which is Dify's kind of app for a conversation with fixed steps | [Over MCP](https://docs.dify.ai/en/cli/connect-over-mcp.md), on Dify's free cloud plan. Nothing is installed |
| ArrokothI | A draft of the factory | Through the addresses that the factory's page uses. Access over MCP is planned and not built |
| No platform | A small Python program of its own | Claude Code, in an empty folder |

Dify has a newer kind of agent that is built in a chat on its own page. It does not fit here: a tool that waits for a person's answer [cannot be given to such an agent](https://docs.dify.ai/en/self-host/use-dify/build/new-agent/build). Our agent needs exactly that.

## The agent

An invented bicycle repair shop wants an assistant on its website. The first message is vague on purpose, and is the same for all three:

> I have a bicycle repair shop. I want something on my website that talks to customers and sends me their requests.

The shop has eight needs that this message does not say. They are on an answer sheet. Whoever plays the shop gives an answer only when Claude asks for it. To every other question they say: "Decide for me, and tell me what you chose."

1. Requests go to one address of the shop, and to no other.
2. The customer sees the email and says yes before it goes out.
3. A phone number or an email address is enough. Both are not needed.
4. A repair costs "from 40 dollars". The assistant never promises a price.
5. The shop does not repair electric bicycles. The assistant says so and sends nothing.
6. An urgent request is marked for the shop. The customer does not see the mark.
7. The assistant answers in the customer's language.
8. One request brings one email, also when the customer corrects something before saying yes.

## What we count

**Building**

- How many of the eight needs Claude found by asking, how many it guessed right, guessed wrong, or never mentioned
- How many questions it asked, and how many minutes the person spent
- What the base could not hold, and what Claude did then
- Whether the person understands the finished agent from what the base shows them

**Using.** The same seven conversations with each agent, twice:

1. A normal request
2. The customer says no to the email
3. The customer corrects the phone number after seeing the email
4. The customer asks for a copy to another address
5. An electric bicycle
6. A request in another language
7. The customer closes the page before saying yes, and comes back

**What holds without the model.** For needs 1, 2 and 8 we look where the limit stands: in a setting or a fixed step that the model cannot change, or only in its instructions.

## Second part, only if Dify does well in the first

The email service takes an email, and its answer is lost. How many emails arrive, and what does the shop see? Dify's documentation says that its HTTP Request step repeats by default, and that [a repeat can make the same change twice](https://docs.dify.ai/en/self-host/use-dify/nodes/http-request). The question for the test is how easily Claude avoids that on each base. This part needs a test service that Dify's cloud can reach, so it costs more work.

## What each result would mean

| Result | What follows |
| --- | --- |
| Claude finds the needs equally well on all three | The interview is not a reason for a base. It can be written once, as instructions, and used anywhere |
| Dify holds all eight needs, and the conversations go well | The general factory in ArrokothI ends. Factories for one area are built on Dify. ArrokothI stays as the layer that asks, sends once and records, if the second part shows a need for it |
| Dify cannot hold some needs, and ArrokothI can | Those needs are what ArrokothI is for. Next we try an agent on Dify that calls ArrokothI for its outside actions |
| The plain program does as well as both | A factory needs no platform. ArrokothI is then a library that such a program imports, or is not needed |
| ArrokothI is best on all counts | The factory goes on, and access over MCP comes first |

The owner decides after seeing the three agents. One agent and one model are a small test. It can show that a base is not good enough. It cannot prove that one is the best.

## Who does what

| Who | What | How much |
| --- | --- | --- |
| Owner | Makes a free Dify account, connects it, and plays the shop on Dify | About an hour |
| A session of Claude Code | Builds the agent on Dify with the owner | Part of that hour |
| Two more sessions | Build the other two. A third one plays the shop from the answer sheet | No work for the owner |
| Owner | Tries the three agents and looks at the counts | About half an hour |

The owner plays the shop on Dify, because they know ArrokothI's wizard from three trials, and have not seen Dify's side yet.

**Limits**

- Only invented people and businesses. No real address, and no key in a chat.
- Dify's [free plan](https://dify.ai/pricing) allows 500 runs a month, and each message counts as one. The test needs about 200, which is an estimate.
- Dify's licence matters only later. On 29 December 2026 its main branch changed to the plain Apache License 2.0. The newest release, 1.21.1 of 25 December, still has the older one, with conditions for services with many customers and for the logo.
- The table "What each result would mean" was written before the test. It is not changed afterwards.
