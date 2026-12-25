Every case runs twice: with Claude's API and with Gemini's. `-k claude` or `-k gemini` picks one.

| Case | Allowed end states after recovery |
| --- | --- |
| [Every model call](../../docs/architecture/rules/requests.md#rules-for-spending-caps) | The ledger bill never exceeds the charge. The charge never exceeds the lifetime cap. Each attempt reserves its maximum before sending. Reported usage replaces that amount. A crash before correction leaves the maximum. No key appears in stored rows, output or logs. |
| [Worker killed at any step](../../docs/architecture/rules/recovery.md#reconstructing-what-a-crash-interrupted) | One Execution retains each visitor message once, in order. Recovery repeats unanswered work from accepted progress with the same batch. An accepted request never doubles. |
| Lead and [tool continuation](../../docs/architecture/rules/drivers.md#rules-for-a-tool-call-that-goes-through-the-kernel) | Missing information leads to a question. A complete lead waits for one approval. Each continued tool call has a matching result. A provisional answer permits new input and settles nothing. |
| [Correction before approval](../../docs/architecture/rules/effects.md#withdrawing-an-action) | The first request closes without a send. One corrected request waits for its own yes. A late yes to the original is refused. |
| [Yes, send and closing words](README.md) | Only the exact approved email can leave, once. Before admission recovery can proceed normally. An interrupted admission or send with no service guarantee can leave zero or one email and an unresolved result. A confirmed normal send leaves one email and the agent can finish. |
| [Lost connection, late answer or truncated body](../../docs/architecture/rules/runtime-patterns.md#rules-for-a-failing-model-call) | Keep the full charge. Retry in the same Activation while running, with backoff, until success, cancellation or a cap refusal. A killed worker can repeat the interrupted turn. |
| [429, 500 or 529](https://platform.claude.com/docs/en/api/errors) | A temporary failure follows the same retry rule. A recognized [unbilled error](https://support.claude.com/en/articles/8977456) costs zero after correction, following the [rules for spending caps](../../docs/architecture/rules/requests.md#rules-for-spending-caps). |
| 401 | Stay RUNNING with a visible reason and retry at the longest pause until repaired, cancelled or refused by a limit. The same unbilled error rule applies. |
| HTML 502 after billing | Bad Gateway can clear. Retry as for a temporary 5xx. HTML gives no evidence that the provider waived the charge. Keep the full amount. |
| Invalid request or unclassifiable error | FAILED with the reason if the failure commits. No new action. A crash before acceptance permits another attempt. |
| Cap before the email request | FAILED with the limit as reason. The refused call adds no charge and reaches no provider. No email request or send. |
| Cap while waiting for a yes | The request still waits. A yes can send it once. A refused closing call leaves FAILED with the limit as reason and the send on record. |
| Yes during correction | If withdrawal wins there is no original send. If admission wins the original may go out once. Either way the replacement needs its own approval. |
| Cancellation during an outage | CANCELLED. Queued messages get terminal dispositions. No further admission or restart of the conversation. An outstanding bill survives. |
