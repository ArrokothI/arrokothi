# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 25. How does a builder see, and end, what stands on a website?

**The case.** A builder puts an agent on a website today. Next week they want to know which version runs there and what it costs, or they need the line for a new page. Or somebody uses the key for something else, and the builder wants it to stop working. The [catalog](../../docs/architecture/rules/catalog.md#factory-testing-delivering-observing) has `deploy.embed`, which returns the line once. It has nothing that lists the keys or ends one. Rule 1 allows nothing in the UI that is not in the catalog.

**Recommendation, which the code follows.**

- `deploy.list` returns the keys of all websites: the agent and the version that each one shows, its limits, its line, how many conversations it started, and what today cost.
- `deploy.end` refuses every request with one key from then on, also those of open conversations. The key stays in the record, because old conversations and their costs name it.
- `deploy.embed` takes the key of a website that shows this agent already. Then it changes the version or the limits, and what is left out stays. A key never goes over to another agent, because the rule ties it to one blueprint.

The next question gets number 26.
