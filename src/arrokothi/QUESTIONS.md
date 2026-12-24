# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 3. How is a question to a person answered?

Needed for workflows.

Version 1 promises human input requests, and `blueprint.add_step` uses them, but the catalog has no function to list or answer one. `approval.decide` is for actions only.

Recommendation: build human input requests together with the workflow steps that use them, and add the function then.

## 4. Can a frozen worker outlive the service's promise?

Needed for services that treat a repeat with the same key as one request.

Case: the service keeps keys for 24 hours. A worker records an action attempt and freezes before the send. The next worker marks the result unknown and tries again with the same key, and that email is sent. After 25 hours the first worker wakes up and sends. The service has forgotten the key, so a second email goes out. [Effects](../../docs/architecture/rules/effects.md) asks for deduplication within its window. It does not say that an earlier attempt must be unable to arrive after the window.

Without such a promise the case cannot happen: the Kernel admits one action attempt and never another.

Recommendation: accept it as a known limit in version 1, and say so in the rule. A worker that sleeps longer than the window, exactly between recording and sending, is very rare. Later, the send can carry a time after which the adapter refuses to start it.

## 5. What does the agent loop do about a model error that repeating does not fix?

Needed for the agent with a real model.

There are two kinds:

- **A person can fix it outside the chat.** The model key expires on a Friday evening, or the account runs out of money. Every chat that gets a message sees this error until somebody renews the key.
- **The request itself is wrong.** The provider calls it invalid or too large. The same request gets the same answer every time.

Recommendation:

- First kind: treat it like an outage, but go straight to the longest pause, and write the reason in the worker's log. `fail` would end every chat that got a message that weekend.
- Second kind: propose `fail` with the reason, as for a spending limit. An email that waits for a yes stays open, and the application can go on in a new Execution.
- An error that fits neither: treat it as the second kind, so it is seen at once. Providers mix the two. Anthropic, for example, [answers 400](https://platform.claude.com/docs/en/api/errors) both for an invalid request and for a spend limit the customer set.

## 6. What does a model call cost that only got an error back?

Needed for the spending cap.

Case: the provider answers "overloaded" and names no cost. The [spending rules](../../docs/architecture/rules/requests.md#rules-for-spending-caps) keep the full charge when no cost is ever reported. With a cap of $1 and calls that can cost at most $0.05, twenty such answers use up the cap, and the agent fails. With pauses of up to a minute, that is about twenty minutes of an outage it was meant to outlast.

Recommendation: an error answer that arrives before any output counts as a report that the call cost nothing, if that provider's terms say it does not bill such answers. No answer at all, or an answer that breaks off, keeps the full charge. The deployment's price list says which providers this holds for. I have not checked any provider's terms yet.
