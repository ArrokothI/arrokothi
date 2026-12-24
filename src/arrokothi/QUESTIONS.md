# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 3. How is a question to a person answered?

Needed for workflows.

Version 1 promises human input requests, and `blueprint.add_step` uses them, but the catalog has no function to list or answer one. `approval.decide` is for actions only.

Recommendation: build human input requests together with the workflow steps that use them, and add the function then.

## 7. What does a model call cost that never left?

Raised by `gateway/anthropic.py`, for [spending caps](../../docs/architecture/rules/requests.md#rules-for-spending-caps).

The rule keeps the full charge "when no answer arrives". Suppose the machine has lost its internet connection. Every attempt then fails before the provider sees anything. At full charge, about five attempts use up a cap of $0.50, and the conversation ends as `FAILED` after half a minute, although nothing was spent.

Recommendation: a call costs nothing if no connection to the provider was made, because it cannot have left. From the moment a connection exists, the full charge stays.

## 8. Is a help article enough to call an error answer free?

Raised by `gateway/anthropic.py`, for the same rules.

The rule asks whether "the provider's terms say that such an answer is not billed". Anthropic's contract is silent about it. Its help center says ["Failed requests aren't charged"](https://support.claude.com/en/articles/8977456), in the section on prepaid credits.

Recommendation: accept a statement on the provider's own site, recorded with its address and date next to the price list. If it is wrong, a conversation can cost more than its cap says, by the price of its failed calls.
