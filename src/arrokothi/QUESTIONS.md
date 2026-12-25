# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 3. How is a question to a person answered?

Needed for workflows.

Version 1 promises human input requests, and `blueprint.add_step` uses them, but the catalog has no function to list or answer one. `approval.decide` is for actions only.

Recommendation: build human input requests together with the workflow steps that use them, and add the function then.

## 7. What does a model call cost that never left?

Raised by `gateway/base.py`, for [spending caps](../../docs/architecture/rules/requests.md#rules-for-spending-caps).

The rule keeps the full charge "when no answer arrives". Suppose the machine has lost its internet connection. Every attempt then fails before the provider sees anything. At full charge, about five attempts use up a cap of $0.50, and the conversation ends as `FAILED` after half a minute, although nothing was spent.

Recommendation: a call costs nothing if no connection to the provider was made, because it cannot have left. From the moment a connection exists, the full charge stays.

## 8. Is a help article enough to call an error answer free?

Raised by `gateway/prices.py`, for the same rules.

The rule asks whether "the provider's terms say that such an answer is not billed". Anthropic's contract is silent about it. Its help center says ["Failed requests aren't charged"](https://support.claude.com/en/articles/8977456), in the section on prepaid credits. Google says it in the [documentation of its API](https://aistudio.google.com/docs/billing), with a table that lists errors as "Not billed".

Recommendation: accept a statement on the provider's own site, recorded with its address and date next to the price list. If it is wrong, a conversation can cost more than its cap says, by the price of its failed calls.

## 9. What does an agent do with a garbled answer?

Raised by `agents/loop.py`, for a [failing model call](../../docs/architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call).

A model sometimes writes a tool call that its provider cannot read. Gemini then answers with status 200, the reason `MALFORMED_FUNCTION_CALL`, and nothing else. Claude has a similar ending. Taken as it is, such an answer means that the agent has nothing to say, and the visitor's request is lost without a trace. The rule knows calls that may work later, and calls that would fail every time. This one is neither: the same call can work the second time, but it may never work.

Recommendation: throw the answer away and repeat the call with the usual pauses, at most three times in a row. Then propose `fail` with the reason.
