# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 15. How does a builder find, rename and correct a blueprint?

**The case.** A builder makes an agent today and wants to go on with it tomorrow. Or the wizard proposed the wrong tool, and the builder wants it gone. The [catalog](../../docs/architecture/rules/catalog.md#factory-building-blueprints-level-3) has no function that lists the blueprints, opens one, renames one, or removes a tool from a draft. Rule 1 allows nothing in the UI that is not in the catalog.

**Recommendation, which the code follows.** Four small functions: `blueprint.list`, `blueprint.open`, `blueprint.rename` and `blueprint.remove_tool`. A second `blueprint.add_tool` for the same operation replaces the first one.

## 16. How does a lead without an email leave the inbox?

**The case.** A visitor leaves a name and a number, and no email goes out: the model forgot it, somebody said no, or the send failed. The [inbox](../../docs/architecture/rules/catalog.md#recipes) then shows what the agent collected. The owner calls the visitor. Nothing in the catalog lets the owner say that this is done, so the entry would stay forever. `execution.cancel` is no answer. It ends the conversation, and the entry would still be true.

**Recommendation, which the code follows.** One more function of the execution layer, `execution.set_aside`: a person has seen to what the agent collected. It names the fields that the person saw, so it is refused if the agent has collected newer ones since. The Kernel records who said so and when. Nothing else changes, and the conversation goes on. If the fields change later, the entry comes back. The function needs a power of its own, like the others that people use.

## 17. What if a visitor corrects something after the email went out?

**The case.** An email with Zoë's number goes out. Then Zoë writes that the number was wrong. The agent saves the new number, but it forgets the second email, or the limit on how often is reached. The inbox stays empty. The [rule](../../docs/architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects) lists only conversations with no action that is known to have happened, and here one did happen. So the owner calls the wrong number.

**Recommendation.** Also list a conversation whose fields changed after the agent had requested the last action that is known to have happened. "Done" takes it out, as in question 16. The cost is an entry now and then for a change that does not matter. The code does not do this yet. It follows the rule as it stands.

## 18. What does a chat show before the visitor writes?

**The case.** A website chat opens with a greeting and a few questions to click on. Two chats that were built before ArrokothI have both. Custom GPTs have such questions too ([survey](../../docs/research/2026-12-function-survey.md#2-aggregations-observed)). The catalog has no place for them. Without one, the website shows a greeting that the agent does not know, and the agent greets the visitor again.

**Recommendation, which the code follows.** One more function, `blueprint.set_opening`: a greeting, and up to four questions. Both belong to the version, so they are tried and published together with everything else. The agent is told what the greeting said. A question that the visitor clicks on is sent as if the visitor had written it.

## 19. How does a builder see what there is to choose from?

**The case.** A form needs the models, the tools with their arguments, and who can approve. A builder's own assistant needs the same. [Rule 1](../../docs/architecture/rules/catalog.md) allows nothing in the UI that is not in the catalog.

**Recommendation, which the code follows.** One function that only reads, `workspace.inspect`. It also returns what a new draft begins with.

## 20. Who sets what one conversation may cost?

**The case.** [Chapter 18](../../docs/architecture/18-building-a-blueprint.md#a-program-and-its-limits) calls spending a limit of the blueprint, and the card shows it. In the catalog, it is only a default of `deploy.embed`. But a preview needs the limit before anything is deployed. And a card can only show what belongs to the version.

**Recommendation, which the code follows.** `blueprint.set_spending_cap` sets it, and $0.10 stays the default. The caps for a day stay with `deploy.embed`, because they belong to the website's key.

## 21. How does a preview simulate an action?

**The case.** In a preview, [outside actions are simulated](../../docs/architecture/rules/catalog.md#factory-testing-delivering-observing). The rules do not say which part of the system does that, who says yes in the place of a visitor who does not exist, and whether the inbox shows previews.

**Recommendation, which the code follows.**

- An Execution is a preview from its creation on, and stays one.
- The Kernel answers its actions itself, at the moment when it would admit them. All the usual checks come first. So no worker ever gets such an action, and no setting of a worker can send it.
- The answer is a success, with a simple value of the promised form. The record says that it was simulated.
- Whoever runs the preview decides in everybody's place. The exact request says that it is simulated, so this yes never covers a real action.
- The inbox and the lists leave previews out.

Two things are missing: real sends in a preview, which the catalog has as a choice, and other simulated answers, such as a failure.

## 22. What does an agent hear when a service says no?

**The case.** A visitor wants an appointment at 10:00. The appointment book answers that this hour is taken. Nothing was booked, so the adapter reports a definite failure. The agent hears that it was not done, but not why. The reason stands only in the adapter's note, which is for people. So the agent cannot say that the hour is taken, and offer another one.

**Recommendation.** Let an adapter report the service's own answer with a failure too, as it does with a success. The agent would read it as content that the service wrote, never as an instruction. The note stays internal. Tools of MCP servers will need this as well, because such a server explains a failed call in a text for the model. No code does this yet.

## 23. What is different about a tool that only reads or calculates?

**The case.** A visitor asks how much material a wall of 24 by 9 feet needs, 10 inches thick. The right answer is 5.1 m³. In a trial on 2026-12-28 with a made-up shop, Gemini 3.5 Flash-Lite worked it out itself. Under one prompt it said "roughly 5 to 6 m³", and under another one "roughly 1.7 to 1.8". A tool that calculates would get the sum right, as long as the model hands it the right numbers. But a contract cannot say that its operation only calculates. So such a tool needs a yes by default, and stands on the card among the outside actions. And once it has worked, the inbox believes that the visitor's details were passed on, because an action is [known to have happened](../../docs/architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects).

**Recommendation.** The contract says whether an operation acts outside, or only reads or calculates. One that only reads or calculates needs no yes by default, has a line of its own on the card, and passes nothing on. No such tool exists yet, and no code does this.

## 24. What does a visitor see while the model gives no answer?

**The case.** The model's provider is down for an hour. The agent [repeats the call](../../docs/architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call), and the owner's page says that the model gives no answer. But the visitor reads "The assistant is writing…" for the whole hour. An older website chat had a prepared answer for this case, and gave it at once.

**Recommendation.** After about half a minute without an answer, the window shows a message that the builder wrote, such as a phone number, and goes on waiting. For limits that refuse something, [`deploy.embed`](../../docs/architecture/rules/catalog.md#factory-testing-delivering-observing) already has such a message, and one text can serve both. No code does this yet.

The next question gets number 25.
