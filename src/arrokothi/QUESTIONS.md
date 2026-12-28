# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 25. How does a builder see, and end, what stands on a website?

**The case.** A builder puts an agent on a website today. Next week they want to know which version runs there and what it costs, or they need the line for a new page. Or somebody uses the key for something else, and the builder wants it to stop working. The [catalog](../../docs/architecture/rules/catalog.md#factory-testing-delivering-observing) has `deploy.embed`, which returns the line once. It has nothing that lists the keys or ends one. Rule 1 allows nothing in the UI that is not in the catalog.

**Recommendation, which the code follows.**

- `deploy.list` returns the keys of all websites: the agent and the version that each one shows, its limits, its line, how many conversations it started, and what today cost.
- `deploy.end` refuses every request with one key from then on, also those of open conversations. The key stays in the record, because old conversations and their costs name it.
- `deploy.embed` takes the key of a website that shows this agent already. Then it changes the version or the limits, and what is left out stays. A key never goes over to another agent, because the rule ties it to one blueprint.

## 26. Which functions of the factory need a request key?

**The case.** [Answering a repeated request](../../docs/architecture/rules/requests.md#answering-a-repeated-request) says that every request that changes state carries a request key. `blueprint.create`, `test.chat` and `deploy.embed` do, because each makes something new. The functions that set one part of a draft carry none, and neither does `blueprint.publish`, which names the content by its hash. Two things follow, both rare:

- Ann sets the instructions, and the answer gets lost. Ben changes them. Ann's program repeats her request, and Ben's text is gone.
- Ann publishes, and the answer gets lost. Ben changes the draft. Ann's repeat is refused, although her version is there. The refusal says which version it is.

**Recommendation, which the code follows.** Leave it like this, and let the catalog say that a request key belongs to what makes something new. A repeat of the others sets the same again, or is told what became of the first try. Ben's text would also be gone if Ann had just pressed the button after him.

## 27. How does an agent leave the list?

**The case.** Somebody tries the form with three made-up agents, and then builds the real one. The three stay in the list for good. The catalog has `blueprint.list`, and nothing that takes one out of it.

**Recommendation.** `blueprint.archive` takes an agent out of the list, and brings it back when asked to. `blueprint.list` shows the archived ones only on request. Nothing is deleted, because conversations and their costs name the versions. It is refused while a website shows the agent, so nobody takes a chat off a website by tidying up. The code has none of this yet.

The next question gets number 28.
