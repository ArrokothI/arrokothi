# Writing style

This page is how ArrokothI's documents are written. Every writer and reviewer uses it, human or model. The [writing study](writing-guide.md) explains the reasons behind most of these rules. This page is the short version to apply.

## The test

A reader finishes a chapter able to explain its points, without rereading a sentence to untangle it and without asking anyone, or any AI, what a word means. Anthropic's engineering blog is the bar: hard ideas, plain words, and nothing the reader has to look up elsewhere to follow the argument.

## Who the reader is

An engineer who knows Python, has used LLMs and agent frameworks, and knows what a database transaction is. They are not a distributed-systems specialist. Words such as *idempotent*, *lease*, *fencing* or *at-least-once* get one plain sentence of explanation the first time a chapter uses them.

## Three kinds of document

| | Articles (`docs/articles/`) | Book chapters (`docs/architecture/`) | Rules pages (`docs/architecture/rules/`) |
| --- | --- | --- | --- |
| Purpose | Argue: why ArrokothI exists, how it compares, longer failure stories | Teach how ArrokothI works, in reading order | State each decision exactly: the order of checks, edge cases, refusals |
| Voice | "We", conversational, a story first | Neutral, present tense, following the example | Neutral, present tense, no story |
| Example | The lead-collection agent (S1) | [Week 37's report](example.md) | Only the smallest example that settles a case |
| Overlap | Allowed between articles | Not allowed: each name is taught once | Not allowed: each rule is stated once |
| If they disagree | The rules page wins | The rules page wins | |

None of them carries version or build status. What a version builds lives in the [roadmap](../plan/roadmap.md).

## Teaching the system as one book

The architecture is one book, *Introduction to ArrokothI*. Its [opening](../architecture/README.md) shows the whole system in one small example. Each part then opens one region of that picture, and each chapter opens one question within the part. Write the book as a textbook, not as a set of reference pages: a reader who stops at any chapter should still believe everything they have read so far.

- **One running example.** Every chapter follows week 37's report. [The running example](example.md) records its history. A chapter in Parts I and II reveals more of that history. A chapter in Parts III and IV changes exactly one fact, and says which.
- **Each name is taught once,** in the chapter where it is first needed. Later chapters use it with a link at its first use in that chapter, plus a few words of reminder: "the Outcome, the Runtime's proposed answer, …".
- **Visible behavior first, mechanism later.** A chapter may state a later chapter's result in plain words: "the Kernel checks permission before each attempt; chapter 5 explains how". It never uses a later chapter's vocabulary.
- **True at its depth.** A sentence may leave detail for later, but it may not leave out a condition that changes the answer. A promise to survive a restart says which storage survives; how that storage works can wait.
- **Tell each story once.** A scenario, such as a takeover or a lost reply, is told in full in the chapter that owns it. Another chapter that needs it says what happened in one sentence and links there.

## Chapters

A chapter answers one question. Its parts come in this order, and none of them needs a heading of its own unless it is long:

1. **The situation.** Pick up the report where the previous chapter left it, and change one thing. Two to four sentences.
2. **The names.** Introduce only the names the situation needs. Each gets one or two sentences: what kind of thing it is and what job it does, with the example right there. Bold the name at that one place.
3. **How they work together.** Follow the example in time order, as numbered steps, a trace or a diagram.
4. **What you can now predict.** Change one fact and show what changes.
5. **Easy to confuse.** At most three points, and only for mistakes a reader would actually make. Each is a quick example and a one-line comparison. This part is optional.
6. **A link to the exact rules.**

A chapter has no *Read first*, *What this page does not cover* or *What to remember* blocks. The part's opening says what each chapter needs, the chapter's last paragraph says what the reader can now do, and the book's picture reappears at each part's opening as the memory aid.

## Rules pages

A rules page states the exact decisions behind one or two chapters: the order of checks, precedence, crash windows, edge cases and refusals. It uses only names the book has taught, links back to the chapter that teaches each, and tells no story. A reader never needs a rules page to follow the book. Accuracy reviews compare rules pages against their sources for promises that were lost, weakened or strengthened.

## Paragraphs

- One idea per paragraph, stated in its first sentence. The rest of the paragraph supports it.
- A concrete case comes before the general rule. Show the email sent twice, then name the problem.
- Say why when the reason helps the reader remember the rule. Give only reasons the sources support; never invent history.
- Readable on the first pass. If a paragraph needs a second reading, split it, reorder it, or add the missing step. Density is not precision.

## Sentences

- One claim per sentence. If a sentence needs "and" to join two claims, it is two sentences.
- The rule first, exceptions after, each in its own sentence or bullet.
- Aim for under 25 words. A longer sentence is fine when it is a single claim that cannot be split.
- At most one aside (a dash pair or a parenthesis) per sentence. Never nest them.
- Name who acts: "the Kernel accepts the Outcome", not "the Outcome is accepted", unless the actor really does not matter.
- Say what a thing is. Avoid "X is not Y" sentences unless a reader would actually make that mistake; when they would, use the *Easy to confuse* part.

## Words

- **Plain words first.** "Saved state", not "persisted continuation"; "checks", not "validates admissibility". Use a precise term only when the plain word would be wrong.
- **No abstract placeholders.** Words such as *scope*, *boundary*, *envelope*, *coordinate*, *disposition* and *residue* do not appear in chapters. Say the thing they stand for: "from the same caller", "when the Kernel accepts it".
- **Name only what returns.** A thing the reader will not meet again stays in plain English and gets no name.
- **One name per thing.** A defined term is never swapped for a synonym. If a chapter says *Execution*, it does not also say *run*, *job* or *task* for the same thing.
- **Defined terms are capitalized** (Execution, Activation, Outcome, Effect, Event).
- **About six new names per chapter at most.** A chapter that needs more is two chapters.
- **American spelling.**

## Links

- Link a term the first time it appears in a chapter, not every time.
- The link text is the term itself, or a short description of the target. Never "here" or "see this".
- A sentence carries at most two links.

## Formatting

- Tables for comparisons and for rules with several cases.
- Code blocks for traces and sequences of events.
- Mermaid diagrams where a picture is clearer than a paragraph; GitHub renders them.
- Bold only for a term at its definition. Italics for a word used as a word.
- Open questions in the design use `<!-- OPEN(...) -->` markers, never TODO.

## Article structure

1. The problem, as something that goes wrong for someone.
2. The story that shows it.
3. The idea that fixes it.
4. What follows from that idea, including its limits.
5. What to remember, and where to read more.

Headings say what the section tells the reader ("Silence proves nothing"), or ask the question it answers ("When does a wait end?"). A heading never consists of a bare noun.

## Before and after

Before:

> A request key is an equality rule, scoped to the components that tell one request from another.

After:

> A request key is a name the caller chooses for one request. The Kernel treats a second request with the same key from the same caller as the same request.

The first version names the idea's category. The second says what happens, using the reader's example.

Before:

> The Kernel never answers that second question on its own. A scheduler lease expiring — the time-limited claim a process holds while it advances an Execution — or a host going quiet proves neither that the Runtime died nor that its last action failed, so the Kernel does not invent an answer either way.

After:

> The Kernel never decides on its own that a Runtime is dead. Silence proves nothing. A worker advancing an Execution holds a *lease*: an exclusive claim on it that lasts a limited time. When a lease runs out or a host stops answering, the Runtime may still be running, and its last action may have succeeded.

The facts are the same. The second version says one thing per sentence and explains *lease* where it is used.

## How a part is written

1. Write the part's opening and each chapter's question, situation and names first. Read them in sequence: they should already tell a coherent story.
2. Draft each chapter from the existing material, which is a source, not a template. Place each definition where it first becomes useful and each exact rule on its rules page. Preserve conditions, exceptions and open choices.
3. Check coverage: every rule in the source pages has a new home. Delete a source page only when every one of its rules has moved.

## Reviews

| Review | By | Question |
| --- | --- | --- |
| Accuracy | GPT-6.3 | Did any rule disappear, weaken or strengthen? Is any new claim unsupported? These findings block. |
| Fresh reader | Gemini 4 Neon | Draw the system from memory. Follow the report through the part. Predict what changes in a variation. Where did you first lose the thread? |
| Reading experience | The owner | Can I follow every point without rereading or asking? |

Wording findings from the accuracy review are notes, not blockers. If the fresh reader can do all three tasks, resist adding more explanation. A chapter that goes three rounds on wording alone stops, and the owner settles it.
