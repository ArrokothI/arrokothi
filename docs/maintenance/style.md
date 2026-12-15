# Writing style

This page is how ArrokothI's documents are written. Every writer and reviewer uses it, human or model. The [writing study](writing-guide.md) explains the reasons behind most of these rules; this page is the short version to apply.

## The test

A reader finishes a page able to explain its points, without rereading a sentence to untangle it and without asking anyone, or any AI, what a word means. Anthropic's engineering blog is the bar: hard ideas, plain words, and nothing the reader has to look up elsewhere to follow the argument.

## Who the reader is

An engineer who knows Python, has used LLMs and agent frameworks, and knows what a database transaction is. They have not read the rest of ArrokothI's documents, and they are not a distributed-systems specialist. Words such as *idempotent*, *lease*, *fencing* or *at-least-once* get one plain sentence of explanation the first time a page uses them.

## Two kinds of document

| | Articles (`docs/articles/`) | Architecture (`docs/architecture/`) |
| --- | --- | --- |
| Purpose | Show how to think about ArrokothI, from one angle each | State exactly what ArrokothI promises |
| Voice | "We", conversational, a story first | Neutral, present tense |
| Rules | Never define a rule; explain it and link to it | Every term and rule is owned by exactly one page |
| Overlap | Allowed: two articles may tell the same idea from different angles | Not allowed: a second statement of a rule is a defect |
| Example | The lead-collection agent (S1): one email, sent once, after approval | The weekly report, which also covers children and messages |
| If they disagree | The architecture page wins | |

Neither kind carries version or build status. What a version builds lives in the [roadmap](../plan/roadmap.md).

## Paragraphs

- One idea per paragraph, stated in its first sentence. The rest of the paragraph supports it.
- A concrete case comes before the general rule. Show the email sent twice, then name the problem.
- Say why. A rule without its reason is hard to remember and easy to misapply. Give only reasons the sources support; never invent history.

## Sentences

- One claim per sentence. If a sentence needs "and" to join two claims, it is two sentences.
- The rule first, exceptions after, each in its own sentence or bullet:

  > A Job is retried up to three times. Exception: a Job that fails on malformed input is not retried.

- Aim for under 25 words. A longer sentence is fine when it is a single claim that cannot be split.
- At most one aside (a dash pair or a parenthesis) per sentence. Never nest them.
- Name who acts: "the Kernel accepts the Outcome", not "the Outcome is accepted", unless the actor really does not matter.

## Words

- **Plain words first.** "Saved state", not "persisted continuation"; "checks", not "validates admissibility". Use a precise term only when the plain word would be wrong.
- **One name per thing.** A defined term is never swapped for a synonym. If the page says *Execution*, it does not also say *run*, *job* or *task* for the same thing.
- **Defined terms are capitalized** (Execution, Activation, Outcome, Effect, Event) and are defined in plain words where they first appear on the page, or linked to their owner.
- **At most three new terms per section.** A section that needs more is two sections.
- **American spelling.**

## Remembering what was read

Readers forget. A page that is understood paragraph by paragraph can still blur by its end, and a reader who meets a term defined three pages ago should not have to go back for it.

- **Read first.** Every page opens with one line naming the pages it depends on, in order, or saying it has none. [Reading order](../README.md) shows the whole path.
- **A reminder, not a link alone.** When a page uses a term owned elsewhere, the first use carries a few words of reminder as well as the link: "the Outcome, the Runtime's proposed answer, …".
- **What to remember.** Every page ends with three to five bullets: the points a reader should carry to the next page. A section longer than about a screen ends with one sentence that says what it established.
- **Readable on the first pass.** If a paragraph needs a second reading, split it, reorder it, or add the missing step. Density is not precision.

## Structure

**Architecture page:**

1. *Read first*, then what this page covers and why it matters, in a short paragraph.
2. A first example: the weekly report, followed through this page's subject.
3. Terms: the term in bold, a one-sentence definition, then the explanation, and the main rules that make the idea work.
4. What this page does not cover, with links to the pages that do.
5. What to remember.
6. *Exact rules*: precedence orders, edge cases, crash windows and long rule tables, under a heading that tells the reader they can skip it on a first reading. Each exact rule still appears only once.

A first reader should be able to stop at *What to remember* and know every idea on the page. The *Exact rules* part is for the reader who needs the precise answer.

**Tell each story once.** A scenario, such as a takeover or a lost reply, is told in full on the page that owns it. Another page that needs it says what happened in one sentence and links there. Within one page, an idea is explained once; later sections refer back to it.

**Article:**

1. The problem, as something that goes wrong for someone.
2. The story that shows it.
3. The idea that fixes it.
4. What follows from that idea, including its limits.
5. What to remember, and where to read the exact rules.

Headings say what the section tells the reader ("Silence proves nothing"), or ask the question it answers ("When does a wait end?"). A heading never consists of a bare noun.

## Links

- Link a term the first time it appears in a section, not every time.
- The link text is the term itself, or a short description of the target. Never "here" or "see this".
- A sentence carries at most two links.

## Formatting

- Tables for comparisons and for rules with several cases.
- Code blocks for traces and sequences of events.
- Mermaid diagrams where a picture is clearer than a paragraph; GitHub renders them.
- Bold only for a term at its definition. Italics for a word used as a word.
- Open questions in the design use `<!-- OPEN(...) -->` markers, never TODO.

## Before and after

Before:

> The Kernel never answers that second question on its own. A scheduler lease expiring — the time-limited claim a process holds while it advances an Execution — or a host going quiet proves neither that the Runtime died nor that its last action failed, so the Kernel does not invent an answer either way. When the Driver cannot establish that continuing is safe, the Execution stays `RUNNING` but recovery-held, with its reason inspectable — such as "native job unreachable, replay not authorized" — rather than silently resumed or silently abandoned.

After:

> The Kernel never decides on its own that a Runtime is dead. Silence proves nothing. A worker advancing an Execution holds a *lease*: an exclusive claim on it that lasts a limited time. When a lease runs out or a host stops answering, the Runtime may still be running, and its last action may have succeeded.
>
> So when the Driver cannot show that continuing is safe, the Kernel holds the Execution. It stays `RUNNING`, marked as held, with a reason that anyone allowed to inspect it can read, such as "native job unreachable, replay not authorized". It is neither resumed nor abandoned until someone decides.

The facts are the same. The second version says one thing per sentence, explains *lease* where it is used, and gives the conclusion its own paragraph.

## Reviews

| Review | By | Question |
| --- | --- | --- |
| Accuracy | GPT-6.3 | Did any rule disappear, weaken or strengthen? Is any new claim unsupported? These findings block. |
| Fresh reader | Gemini 4 Neon | Reading as a newcomer: what can you now explain? Where did you get lost? Which word arrived before its explanation? |
| Reading experience | The owner | Can I follow every point without rereading or asking? |

Wording findings from the accuracy review are notes, not blockers. A page that goes three rounds on wording alone stops, and the owner settles it.
