# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 29. Answers that the builder prepares

In the owner's first trial (2026-12-29), they asked for a choice for each question that a visitor can click: the agent answers it, or the builder writes the answer, or the builder writes it and the agent makes it fit the conversation. The catalog names such a prepared answer as [an example of a new function](../../docs/architecture/rules/catalog.md#starting-points). But the row of `blueprint.set_opening` still has only "a few questions to choose from".

What the code does now:

1. **A question can bring an answer.** It is a part of the version, and the agent is told all of them. If a visitor asks the same in other words, the agent gives this answer, in words that fit.
2. **An answer can be exact.** If such a question is the first message of a conversation, the answer goes out word for word, and no model is called. The program gives it in an ordinary Outcome, so it is on the record like any other message, and the next model call reads it as a part of the conversation. In every other case, the model is told to give it word for word. Only the first of these is a guarantee.
3. **The visitor's page gets the questions, and not the answers.** An answer is an output of the agent like any other.

**Recommendation:** accept all three. The row could say: "The builder can prepare the answer to a question. The agent gives it in words that fit, or word for word. A visitor who begins with a question that has an exact answer gets it without a model call." The default stays: no answer, so the agent writes it.

## 30. The wizard's later rounds

In the same trial, the owner missed a follow-up: the wizard asked what the description left out, and there was no place to answer. They want a conversation in several rounds.

The [catalog](../../docs/architecture/rules/catalog.md#recipes) now says that the model reads the draft too, and [rule 11](../../docs/architecture/rules/catalog.md#rules) that the person sees what a proposal would take out. The code does both. It also does this, which no rule says yet:

1. **It names sentences, and does not write the text again.** If the draft has instructions, the model says which of their sentences to change and which to add. The program does that, so every other word stays, also what the builder wrote by hand. The result has the old and the new sentences.
2. **It only adds details and tools.** To change or remove one, the builder uses the form.
3. **The builder's answers to its questions belong to the next run.** It reads the earlier questions as well, and does not ask them again.
4. **It does not read the first description again.** That would undo what the builder has corrected since.

Each round is a run of its own, with a request key and a cap of its own. Nothing is kept between them but the draft. The page holds the questions and answers until they are used.

This is not yet the loop of the [roadmap](../../docs/plan/roadmap.md), in which the builder tries the agent and says what it should have done instead. But it is the part of that loop which changes the draft.

**Recommendation:** accept all four, and add to the row: "If the draft has instructions, the model names the sentences to change and to add, and all others stay as they are. It also reads the builder's answers to what earlier runs asked."

The next question gets number 31.
