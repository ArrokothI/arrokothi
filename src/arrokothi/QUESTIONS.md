# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules.

## 1. When does a chat end?

Needed for the agent with a real model.

Case: the email was sent, the agent said so, and the visitor writes "thanks" an hour later. If the agent completed, that message is refused. If it never completes, every good conversation ends as `CANCELLED` at its deadline. The scripted agent completes as soon as the email is sent.

Recommendation: it completes after a quiet period with nothing outstanding. That needs a wait deadline, which the roadmap puts under "Later". Its rules are already in [waits.md](../../docs/architecture/rules/waits.md).

## 2. What does the agent loop do while the model provider is down?

Needed for the agent with a real model.

Case: the provider answers 503 for ten minutes. `fail` would lose the lead.

Recommendation: keep trying inside the same Activation, with growing pauses, until the Execution deadline.

## 3. How is a question to a person answered?

Needed for workflows.

Version 1 promises human input requests, and `blueprint.add_step` uses them, but the catalog has no function to list or answer one. `approval.decide` is for actions only.

Recommendation: build human input requests together with the workflow steps that use them, and add the function then.

## 4. Can a frozen worker outlive the service's promise?

Needed for services that treat a repeat with the same key as one request.

Case: the service keeps keys for 24 hours. A worker records an action attempt and freezes before the send. The next worker marks the result unknown and tries again with the same key, and that email is sent. After 25 hours the first worker wakes up and sends. The service has forgotten the key, so a second email goes out. [Effects](../../docs/architecture/rules/effects.md) asks for deduplication within its window. It does not say that an earlier attempt must be unable to arrive after the window.

Without such a promise the case cannot happen: the Kernel admits one action attempt and never another.

Recommendation: accept it as a known limit in version 1, and say so in the rule. A worker that sleeps longer than the window, exactly between recording and sending, is very rare. Later, the send can carry a time after which the adapter refuses to start it.
