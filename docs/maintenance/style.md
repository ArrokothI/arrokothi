# Writing style

This page is how ArrokothI's documents are written. Every writer and reviewer uses it, human or model. The [writing study](writing-guide.md) explains the reasons behind most of these rules. This page is the short version to apply.

## The test

A reader finishes a chapter able to explain its points, without rereading a sentence to untangle it and without asking anyone, or any AI, what a word means. Anthropic's engineering blog is the bar: hard ideas, plain words, and nothing the reader has to look up elsewhere to follow the argument.

## Who the reader is

An engineer who knows Python, has used LLMs and agent frameworks, and knows what a database transaction is. They are not a distributed-systems specialist. Words such as *idempotent*, *lease*, *fencing* or *at-least-once* get one plain sentence of explanation the first time a chapter uses them.

## Two kinds of document

| | Book chapters (`docs/architecture/`) | Rules pages (`docs/architecture/rules/`) |
| --- | --- | --- |
| Purpose | Teach how ArrokothI works, in reading order | State each decision exactly: the order of checks, edge cases, refusals |
| Voice | Neutral, present tense, following the example | Neutral, present tense, no story |
| Example | [Week 37's report](example.md) | Only the smallest example that settles a case |
| Overlap | Not allowed: each name is taught once | Not allowed: each rule is stated once |
| If they disagree | The rules page wins | |

The [glossary](../architecture/glossary.md) repeats each name in one line. When a chapter changes what a name means, its line changes too.

Neither carries version or build status. What a version builds lives in the [roadmap](../plan/roadmap.md).

## Teaching the system as one book

The architecture is one book, *Introduction to ArrokothI*. Its [opening](../architecture/README.md) shows the whole system in one small example. Each part then opens one region of that picture, and each chapter opens one question within the part. Write the book as a textbook, not as a set of reference pages: a reader who stops at any chapter should still believe everything they have read so far.

- **One running example.** Every chapter follows week 37's report. [The running example](example.md) records its history. A chapter in Parts I and II reveals more of that history. A chapter in Parts III and IV changes exactly one fact, and says which. Before saying what week 37 repeats, reads, writes or keeps, check every chapter that adds to what the agent does. A chapter that gives it a folder changes what a crash can repeat.
- **Each name is taught once,** in the chapter where it is first needed. Later chapters use it with a link at its first use in that chapter, plus a few words of reminder: "the Outcome, the Runtime's proposed answer, …".
- **Visible behavior first, mechanism later.** A chapter may state a later chapter's result in plain words: "the Kernel checks permission before each attempt; chapter 5 explains how". It never uses a later chapter's vocabulary.
- **True at its depth.** A sentence may leave detail for later, but it may not leave out a condition that changes the answer. A promise that something is decided once says while the record is kept; how long it is kept can wait.
- **Tell each story once.** A scenario, such as a takeover or a lost reply, is told in full in the chapter that owns it. Another chapter that needs it says what happened in one sentence and links there.

## Chapters

A chapter answers one question. Its parts come in this order, and none of them needs a heading of its own unless it is long:

1. **The situation.** Pick up the report where the previous chapter left it, and change one thing. Two to four sentences.
2. **The names.** Introduce only the names the situation needs. Each gets one or two sentences: what kind of thing it is and what job it does, with the example right there. Bold the name at that one place.
3. **How they work together.** Follow the example in time order, as numbered steps, a trace or a diagram.
4. **What you can now predict.** Change one fact and show what changes. Make the change concrete enough that the reader sees what it could break: "the new tool replaces last week's page", not "its arguments mean something slightly different". The changed story must be possible at that point: check which state the Execution is in, and which Activation could act, before writing what the agent does next.
5. **Easy to confuse.** At most three points, and only for mistakes a reader would actually make. Each is a quick example and a one-line comparison. This part is optional.
6. **A link to the exact rules.**

A chapter has no *Read first*, *What this page does not cover* or *What to remember* blocks. The part's opening says what each chapter needs, the chapter's last paragraph says what the reader can now do, and the book's picture reappears at each part's opening as the memory aid.

### Simplify by leaving out, never by widening

A chapter may leave a rule out. It may not state a rule more broadly than its rules page does. A teaching sentence that drops a condition the answer depends on is a false claim, however clear it reads.

- A sentence about how ArrokothI behaves must hold in every case the rules allow. *Every*, *always*, *never*, *all*, *the same*, *until* and *everything* are claims about every case. Check each one against the rules page.
- If a statement holds only in week 37, say it about week 37: "week 37's revisions are numbered 1, 2, 3", not "the Kernel gives new progress the next number".
- A state, a lease and a silence say what the Kernel or a clock knows. They never say what the agent is doing. "Week 37 is `WAITING`" does not mean "the agent has stopped".
- If a condition changes the answer, keep it in a short clause ("while the Kernel still keeps that record"). Otherwise leave the statement out.
- A clock reaching a deadline is not yet a decision. Say what the Kernel does once the deadline has passed, not what happens at that minute.
- Every decision the Kernel accepts is in durable storage, so it survives a restart. What may not survive is the Runtime's own unsaved work; say which one a sentence means.
- Keep the force of each verb. *May* stays *may*: a permission is not a duty. "Grants no view" is not "sees nothing": the absence of a grant is not a prohibition, since another permission may allow it. A hash is not a guarantee that different content always differs.
- Where the rules leave a choice open (the deployment publishes it, the Driver's contract declares it, the application decides), the chapter says that it is open, or says which choice week 37's deployment made. It never tells one choice as what always happens, and never adds an order among choices that the rules leave unordered.
- When a chapter covers more than one situation, it names them first, says what holds in all of them, and then takes each in turn. When two things can each fail, it also says what happens when both do.
- When two parts act on their own, such as the Kernel and a worker, check every order in which their steps can fall, not only the ideal one. The rules page lists them all. The chapter tells the ones a reader would ask about.
- Describe recovery from what the Kernel's record shows. The writer knows which process died and where the Outcome went; the Kernel does not. A rule that needs that knowledge cannot be built.
- Introduce a term at the step that first needs it. A chapter opens with a list of terms only when the whole chapter uses every one of them.
- Introduce a mechanism with its purpose: what goes wrong without it.
- On a rules page, two ways that have the same effect carry the same conditions.
- A chapter's answer to its own question never depends on a later chapter. A later chapter may own a condition the story assumes ("suppose it has"), but the step states the plain rule the reader needs now.
- A chapter mentions a mechanism only if the reader needs it, and then shows how it fits what the chapter describes. A mechanism that seems to contradict a step (a token the Kernel never stores, yet sends again) is explained in the same place, never hedged with "for example".
- A security claim names every condition it rests on. "The publication service needs a key, and the agent holds none, so it cannot publish directly", not "the agent holds no keys, so it cannot act outside". "Hard to guess" is not "cannot be obtained".
- **In a story, *because* and *so* join only what the rules force.** What a model does, and whether a test passes, is a fact of the story: "every scenario still passes, and none of them looks for an email", not "every scenario passes, because none of them looks for an email".
- **A chapter explains the idea, not the screens.** What a thing is, why it exists and what follows from it belong in the chapter. Which button does what, what a screen shows, which default is filled in and the names of functions belong in the [catalog](../architecture/rules/catalog.md) or in the UI itself. If a sentence would change when a screen is redesigned, it does not belong in a chapter.

### Names arrive before they are used

- A chapter uses only names the reader already has: from the opening, an earlier chapter, or an earlier sentence of the same chapter. A word is defined before the first sentence that relies on it.
- A later chapter's topic is mentioned only where the current story needs it, never as a preview.
- A later idea that must be mentioned gets plain words and a chapter link, not its name: "whoever the Kernel currently allows to answer A1", not "the worker holding the lease".
- A new fact of the running example, such as a time, a deadline or another Execution, enters at the step where it happens. It never enters in a recap or a list of examples.
- *Easy to confuse* compares only things the reader already has.

### Each thing is taught once

- A chapter does not re-define a name an earlier chapter taught. It links the name at first use, with no gloss.
- The situation recaps the story in at most one sentence.
- Each fact of the running example is taught in one place. Later chapters use it without retelling it.

## Rules pages

A rules page states the exact decisions behind one or two chapters: the order of checks, precedence, crash windows, edge cases and refusals. It uses only names the book has taught, links back to the chapter that teaches each, and tells no story. A reader never needs a rules page to follow the book. Accuracy reviews compare rules pages against their sources for promises that were lost, weakened or strengthened.

- **Move rules; do not restate them.** Splitting sentences, reordering them and turning prose into tables or steps are all fine. Every qualifier stays: which caller (one that can see the work, or one that may send to it), which kind of thing (pre-declared, Kernel-mediated) and which deployment (storage that survives a restart). A shorter sentence that drops one is a changed rule. So is a list whose *and* became *or*: evidence checked against "the adapter, the provider, the account and the original attempt" is not evidence checked against "the provider or account".
- **A shorter rule keeps every allowed way, and every exception.** Where a source accepts an idempotent create or a query, naming only the query forbids the other. Where it says a check is not enough by itself, "it prevents nothing" is a different claim. Check each *only*, *must*, *any* and *nothing* against the source.
- **Withdrawing a pattern does not withdraw its safety rules.** Before a section is dropped, ask of each rule in it: would this still matter to someone who never uses the pattern? If it would, the rule moves to a rules page. A cache design can go; "revoked content never enters a new request because it was cached" stays.
- **An ordered procedure lists every outcome at its step.** A refusal, a conflict or an expired record that a reader following the steps would meet belongs in that step, not in a paragraph after the list.
- **A limit names the check that applies it.** "When the cap is reached" is not a rule yet. Say which step checks the limit, what amount counts and from when, what is refused, and what happens to work already under way, waiting, or repeated after a crash.
- **A list of what someone supplies says who makes each part true.** An operation's contract looked like five things the Kernel checks. Two of them rest on the developer alone.
- **What a rule acts on has a source.** Several pages acted on the expiry of a yes, and no page said who sets one. Name who sets it, or say under *Open choices* that nobody has decided.
- **A rule about a state names the state, not some ways into it.** "Withdrawn or has expired" left out an action closed by a cancellation. Write *closed*, and give the ways as examples.
- **An *only* survives every other section.** "Only through reconciliation" was wrong, because another section of the same page accepts a late answer.
- **A promise names what enforces it.** For each thing a card, a table or a chapter says that something *cannot* do, find the step that refuses it. If no step does, add one or take the promise back.
- **A rule about a group uses a defined term.** "An agent built in the factory" left out workflows, and "a published version" left out previews. Define the group once, with what falls outside it, and use that term in every rule.
- **A way in lists everything it allows.** For each kind of key or token, one list says which powers it gives, over what, and with which limits. Every function that uses this way in has its power on the list.
- **Every rule has a home on a rules page.** A chapter may teach a rule, but it is never the rule's only home. A rule whose page is not written yet goes on the nearest existing rules page.
- **Examples come from the running example.** An example keeps every specific of its source: "new draft objects that nothing reads until accepted" is not "new objects in a store". A widened example is a widened rule. An example that uses week 37 matches [the running example](example.md) exactly, or names the chapter whose variation it comes from. An example outside week 37 uses plain labels (E, P, child C), not week 37's names. The old architecture pages used other examples, such as `report-17`; never copy them.
- **Say the thing, not the word.** Where a source discussed what a word means, as in "three meanings of *scope*", name each thing instead and drop the discussion.

### How a rules page is laid out

A rules page is read to look something up, so every page has the same layout. It is organized by the decisions the Kernel makes, never as a list of concepts.

1. **One opening sentence:** which chapters the page serves, and which decisions it covers.
2. **Terms.** A short table of the words only the rules need, one line each. Nothing is defined in the middle of a procedure. A new word inside a definition gets a row of its own. A word whose details are not decided yet says so in its row.
3. **One section per decision,** such as creating an Execution, accepting input or accepting an Outcome, in the order the running example meets them. Each section has the same parts, in this order:
   - *When it applies:* one sentence.
   - *What the Kernel checks, in order:* numbered steps, with every outcome at its step. With one check or none, the heading is *What the Kernel checks* and there are no numbers, so nobody looks for a second step.
   - *What it commits:* the facts recorded together in that one decision.
   - *Cases:* a table of situation and answer, for the cases the steps do not make obvious.
   - *Open choices:* what this decision leaves to an implementation, in plain words. "None" if nothing is.
4. **"Rules for …" sections,** after the decisions, for duties that are not a decision of the Kernel, such as what a Driver, a deployment or a Runtime has to do. Plain bullets or tables, with no steps. The section, or the start of the page, says who keeps these rules. If nothing that ArrokothI promises depends on them, they are advice. The heading then says *Good practice for …*, and the first paragraph says that ArrokothI does not enforce it.
5. **At a glance.** A closing table, situation to answer, for the whole page. Each row says no more and no less than its section; check the rows again whenever a section changes.

The [function catalog](../architecture/rules/catalog.md) is a list of functions, so it has tables instead of this layout.

A rule appears on exactly one rules page. Another page that needs it links to it.

## Paragraphs

- One idea per paragraph, stated in its first sentence. The rest of the paragraph supports it.
- A concrete case comes before the general rule. Show the email sent twice, then name the problem.
- Say why when the reason helps the reader remember the rule. Give only reasons the sources support; never invent history.
- In a chapter, a list of conditions says who needs each one, or what goes wrong without it. A bare list has to be memorized.
- An example that imagines a broken part says first what the working design does, and then which part is broken. Otherwise the reader takes the fault for the design.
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
- **No idioms.** Many readers did not grow up with English. "Mark as done", not "tick off"; "deal with", not "see to"; "look for no reason", not "look for nothing".
- **A verb names its object.** "The Kernel refuses the mark", not "the Kernel refuses". The same holds for *since*, *then* and *it*: the reader must not have to guess what they point to.
- **No abstract placeholders.** Words such as *scope*, *boundary*, *envelope*, *coordinate*, *disposition* and *residue* do not appear in chapters. Say the thing they stand for: "from the same caller", "when the Kernel accepts it".
- **Name only what returns.** A thing the reader will not meet again stays in plain English and gets no name.
- **One name per thing.** A defined term is never swapped for a synonym. If a chapter says *Execution*, it does not also say *run*, *job* or *task* for the same thing. Before naming a thing, search the earlier chapters: it may already have a name.
- **One thing per name.** A word given to one thing is not used for another. *Revision* is the Kernel's numbering of accepted progress; anything a publisher releases, such as a Definition or a Runtime contract, has a *version*.
- **An event of the story keeps its verb.** In the running example, *publish* is what happens to the report. A sentence about anything else names its object, as in "publishes v4 of the blueprint", or takes another verb: the team *brings a new version of a tool into use*. "The team publishes `publish_report` version 3" reads as if the report went out.
- **Keep numbered things apart.** Drafts, revisions, Activations, blueprint versions and operation versions can all be number 3 at once. Where a passage compares two versions of one thing, call them *the old tool* and *the new one*, and keep numbers for the rest.
- **A defined word keeps its meaning.** Once *wait*, *ready*, *running*, *handled* or another everyday word is a defined term, do not use it in its everyday sense where a reader could take it for the term. "The Kernel hands A1 to the Driver and is free for other work", not "the Kernel hands A1 to the Driver and stops waiting".
- **A term applies only to its own kind of thing.** States belong to Executions: "while week 37 is `RUNNING` in A3", not "while A3 is `RUNNING`".
- **Name the permission.** Inspecting an Execution, reading its output, sending it input, cancelling it and approving its actions are separate permissions. Never let one stand for another, as in "those allowed to inspect it can read its drafts".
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
- An open question is stated in the text, where the reader needs it. Never in a hidden comment, and never as TODO.

## Headings

Headings say what the section tells the reader ("Silence proves nothing"), or ask the question it answers ("When does a wait end?"). A heading never consists of a bare noun.

## Before and after

Before:

> A request key is an equality rule, scoped to the components that tell one request from another.

After:

> A request key is a name the caller chooses for one request. If the report application sends week 37's create request again under `week-37`, the Kernel recognizes the repeat and answers with week 37 instead of creating a second report.

The first version names the idea's category. The second says what happens, using the reader's example. It says it about week 37, because the general rule has conditions this sentence does not carry.

Before:

> Each time the Kernel accepts new progress, it gives it the next number.

After:

> Each time the Kernel accepts new progress, it gives it a new revision. Week 37's revisions are numbered 1, 2 and 3.

The first version turns the example's numbering into a rule the Kernel does not promise. The second keeps the rule as wide as it is, and the example as concrete as it is.

Before:

> The Kernel never answers that second question on its own. A scheduler lease expiring — the time-limited claim a process holds while it advances an Execution — or a host going quiet proves neither that the Runtime died nor that its last action failed, so the Kernel does not invent an answer either way.

After:

> The Kernel never decides on its own that a Runtime is dead. Silence proves nothing. A worker advancing an Execution holds a *lease*: an exclusive claim on it that lasts a limited time. When a lease runs out or a host stops answering, the Runtime may still be running, and its last action may have succeeded.

The facts are the same. The second version says one thing per sentence and explains *lease* where it is used.

## How a part is written

1. Write the part's opening and each chapter's question, situation and names first. Read them in sequence: they should already tell a coherent story.
2. Draft each chapter from the existing material, which is a source, not a template. Place each definition where it first becomes useful and each exact rule on its rules page. Preserve conditions, exceptions and open choices.
3. Check coverage in both directions. Every rule in the source pages has a home on a rules page. Everything the coverage map says a chapter teaches, the chapter does teach. Delete a source page only when every one of its rules has moved.
4. Before review, sweep each draft against this sheet: words that claim every case, names used before they are taught, names glossed again, and example values against [the running example](example.md).
5. When this sheet gains a rule, check the outlines not yet written against it before their part starts. An outline written before the rule can carry the mistake into the chapter.
6. When a decision withdraws or changes something, search every page for each word that carries it, including Terms and At a glance tables, and change only what the decision names. Then search for the idea in other words: "the Runtime cannot go on" says what `WAITING` was once thought to mean, without naming it. A rule that sits next to a withdrawn one in the same sentence stays.

## Reviews

| Review | By | Question |
| --- | --- | --- |
| Accuracy | GPT-6.3 | Did any rule disappear, weaken or strengthen? Is any new claim unsupported? These findings block. |
| Fresh reader | Gemini 4 Neon | Draw the system from memory. Follow the report through the part. Predict what changes in a variation. Where did you first lose the thread? |
| Reading experience | The owner | Can I follow every point without rereading or asking? |

Wording findings from the accuracy review are notes, not blockers. If the fresh reader can do all three tasks, resist adding more explanation. A chapter that goes three rounds on wording alone stops, and the owner settles it.
