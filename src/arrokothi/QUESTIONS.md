# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 11. How does the person who runs a deployment sign in?

**The case.** The web service starts, and the business owner opens the inbox in a browser. The rules say that trusted ingress authenticates the caller ([establishing who is asking](../../docs/architecture/rules/authority.md#establishing-who-is-asking)), and they give website visitors a key and a token. No page says how the owner or the builder signs in.

**Recommendation, which the owner accepted on 2026-12-25 with the plan of milestone 3.** A private link, as in Jupyter, with no accounts and no passwords. The program makes a random key, keeps it in a file that only its user can read, and prints a link that ends in it. Whoever has the link is the one caller, the business owner. The service answers only on the computer that it runs on.

**What speaks against it.** Whoever has the link can act as the owner. An open page sends the key to whatever answers on its port, so a program that takes the port of a stopped service learns it. Signing every request would prevent that, and is not worth it for a page on one's own computer. A second person needs a key of their own, and a service on a network needs encryption and a real sign-in. Both can come later without a change to the functions, because [service/door.py](service/door.py) is the only file that knows how a person signs in.

**What is still open.** Where the rule goes, and its wording.

## 12. What does `execution.stream` carry in version 1?

**The case.** The [catalog](../../docs/architecture/rules/catalog.md#execution-layer-level-2) says that it "streams output and progress as it happens. Streamed text is not accepted state". Shown word by word, the start of an answer would be visible before the provider stops it for safety reasons. Today nothing of such an answer is shown.

**Recommendation, which the owner accepted on 2026-12-25 with the plan of milestone 3.** For now it carries accepted output and progress, not single words. Words can follow with the agent that answers questions (S3), whose answers are longer.

**What is still open.** The catalog lists the function as part of version 1 without this difference.

## 13. How does the inbox find the actions whose result is unknown?

**The case.** An email went out during a crash three weeks ago, and nobody knows whether it arrived. The owner can settle it with `effect.resolve_unknown`, but first has to find it. `approval.list` shows only what waits for a yes. `execution.list` selects by blueprint, state or time, and by then a hundred newer conversations stand before this one.

**Recommendation, which the code follows.** `execution.list` also takes `unknown`: only Executions with an action whose result is unknown and that still answer for it. No new function is needed.

The next question gets number 14.
