# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 15. How does a builder find, rename and correct a blueprint?

**The case.** A builder makes an agent today and wants to go on with it tomorrow. Or the wizard proposed the wrong tool, and the builder wants it gone. The [catalog](../../docs/architecture/rules/catalog.md#factory-building-blueprints-level-3) has no function that lists the blueprints, opens one, renames one, or removes a tool from a draft. Rule 1 allows nothing in the UI that is not in the catalog.

**Recommendation.** Four small functions: `blueprint.list`, `blueprint.open`, `blueprint.rename` and `blueprint.remove_tool`. A second `blueprint.add_tool` for the same operation replaces the first one. No code needs them yet. The factory's first version will.

## 16. How does a lead without an email leave the inbox?

**The case.** A visitor leaves a name and a number, and no email goes out: the model forgot it, somebody said no, or the send failed. The [inbox](../../docs/architecture/rules/catalog.md#recipes) then shows what the agent collected. The owner calls the visitor. Nothing in the catalog lets the owner say that this is done, so the entry would stay forever. `execution.cancel` is no answer. It ends the conversation, and the entry would still be true.

**Recommendation, which the code follows.** One more function of the execution layer, `execution.set_aside`: a person has seen to what the agent collected. It names the fields that the person saw, so it is refused if the agent has collected newer ones since. The Kernel records who said so and when. Nothing else changes, and the conversation goes on. If the fields change later, the entry comes back. The function needs a power of its own, like the others that people use.

## 17. What if a visitor corrects something after the email went out?

**The case.** An email with Zoë's number goes out. Then Zoë writes that the number was wrong. The agent saves the new number, but it forgets the second email, or the limit on how often is reached. The inbox stays empty. The [rule](../../docs/architecture/rules/runtime-patterns.md#rules-for-the-fields-an-agent-collects) lists only conversations with no action that is known to have happened, and here one did happen. So the owner calls the wrong number.

**Recommendation.** Also list a conversation whose fields changed after the agent had requested the last action that is known to have happened. "Done" takes it out, as in question 16. The cost is an entry now and then for a change that does not matter. The code does not do this yet. It follows the rule as it stands.

The next question gets number 18.
