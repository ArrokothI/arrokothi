# Spike: what keeps an agent's work across a crash

Run on 2026-12-22, with Pydantic AI 2.83.0, DBOS 3.9.0 and Postgres 17. The code is in [`spikes/2026-12-durability`](../../spikes/2026-12-durability/README.md). It answers the three questions in the [roadmap](../plan/roadmap.md#the-spike).

**Recommendation:** use Pydantic AI for the agent loop. Build the execution layer on plain database transactions, without DBOS.

## The test

A visitor leaves contact details. The agent proposes one email to the business. A person approves it, the email is sent, and the agent finishes. The path was built three times:

- **Plain:** our own tables and a small loop on Postgres.
- **DBOS, ordinary step:** the Execution is a DBOS workflow, and sending is one of its steps.
- **DBOS with our own record:** the same, but our own table records each send before it happens.

Each version was killed with `kill -9` at every step, restarted, and checked against a fake email service that keeps its own list of what was sent. Each case ran with three kinds of email service: one that ignores a repeat with the same key, one that can only be asked what it sent, and one that can do neither. Further cases drop the reply, delay it, send late, return an error, or start three workers at once, as a deploy might.

| Version | Cases | Emails sent more than once | Other problems |
| --- | --- | --- | --- |
| Plain | 66 | 0 | 0 |
| DBOS, ordinary step | 54 | **6 cases**, up to three emails | 0 |
| DBOS with our own record | 54 | 0 | 0 |

The plain version has 12 more cases because it has three kill points inside our own transactions, which the DBOS versions do not have, and one of them is reached twice. When nobody could know whether the email went out, the plain version and the guarded one said "unknown". Neither guessed.

## 1. Does a paused Pydantic AI run survive a kill?

**Yes.** The agent stops at a tool whose result comes from outside. Its conversation is saved, the process is killed, and a new process continues from the database.

- The model is shown the same messages as in a run that was never killed. The paused call is not made again.
- A local tool that ran beside the paused call does not run again.
- A conversation saved by version 2.0.0 continues under 2.83.0, and the other way round.
- A result under a wrong ID, or for only one of two open calls, is refused with a clear error.

What the build has to respect:

- **Save the conversation as text, not as `jsonb`.** Postgres reorders the keys inside `jsonb`, so the bytes change.
- **Close the open call before passing on a new message.** Pydantic AI refuses new input while a call has no result. A provisional result, "Not sent. It waits for a person's yes", closes the call. After that the agent reads messages as usual, and the final result reaches it later as new input. Given a correction, the scripted agent took the email back and proposed a new one in one reply. Given "thanks!", it answered and left the email waiting (`q4_messages.py`).
- **A run can stop early for a message.** It can stop between two model calls, or drop the call that is under way. Saved and continued with the message as new input, it repeated none of its searches (`q4_messages.py`).
- **Turn off its update check.** By default it checks for a newer version over the network, daily. `PYDANTIC_AI_NO_VERSION_CHECK=1` stops that.

## 2. Which promises can DBOS carry?

| Promise | DBOS | Evidence |
| --- | --- | --- |
| A repeated create request makes one Execution | Yes | The same workflow ID gives the same workflow |
| A repeat with changed content is refused | **No** | It is accepted without an error, and the change is dropped |
| Work continues after a crash | Yes | Every kill |
| An action is never sent twice | **No** | A step that was running when the process died runs again. The email went out twice |
| One worker at a time during a deploy | **No**, with one executor ID for all processes | Three workers sent three emails |
| Waiting for days | Yes, at a price | Each waiting workflow holds a thread: 300 waiting, 299 more threads. Releasing the thread (`suspend=True`) needs its proprietary Enterprise edition |
| Timers | Yes | A 3-second wait survived a kill and ended on time |
| Cancelling | Yes, while waiting | The approval that arrived later did nothing |
| Work goes on after an upgrade | Not by default | A new application version does not pick up workflows of the old one. DBOS has settings for this, which were not tested |

So the promise that matters most to ArrokothI, never sending twice, needs our own record either way. So do the approval, the evidence and the check for a changed request. DBOS would keep a second record of the same work, in 15 tables of its own.

## 3. Can the conversation and the Outcome commit together?

**Yes, in one ordinary transaction.** The conversation, the handled input, the proposed action and the next state are saved together. A kill in the middle leaves none of them, and the work runs again. No separate checkpoint store is needed.

DBOS can take part in such a transaction too: a row of ours and a DBOS dispatch committed together, and rolled back together. So choosing plain transactions now does not rule DBOS out later, for example as a queue for many workers.

## What the plain version still has to gain

The spike's `plain.py` is about 180 lines. These parts were not built or tested:

- deadlines and cancelling;
- SQLite, which version 1 also promises. It needs its own form of the queries that lock rows;
- several workers sharing the work, which version 1 does not need.

## Which rules this tested

The plain version is a small build of the core rules. The kills and seven direct checks (`q3_plain.py`) tested these:

| Rule | What was tried | Result |
| --- | --- | --- |
| [Creating an Execution](../architecture/rules/requests.md#creating-an-execution) and [repeated requests](../architecture/rules/requests.md#answering-a-repeated-request) | The same request twice, then with changed content | One Execution. The changed request is refused |
| [All of an Outcome or none of it](../architecture/rules/exchange.md#all-of-it-or-none-of-it) | A kill in the middle of the transaction | Nothing was saved, and the work ran again |
| [The attempt token](../architecture/rules/exchange.md#rules-for-the-attempt-token) | A replaced attempt answers late. The current one answers twice | The late answer is refused. The repeat adds nothing |
| [Exact consent](../architecture/rules/authority.md#binding-exact-consent) | A yes to something else, and a request changed after it was shown | Neither is sent |
| [Admission](../architecture/rules/effects.md#admitting-an-action-attempt) and [reconciliation](../architecture/rules/effects.md#reconciling-an-unknown-result) | Kills before, during and after the send, and four kinds of bad reply | Never two emails. "Unknown" where nobody could know |
| [The limit on re-runs](../architecture/rules/recovery.md#deciding-permission-before-replacing-work) | A process that dies every time | Held, with the reason, after the first run and three re-runs |
| [A tool call through the Kernel](../architecture/rules/drivers.md#rules-for-a-tool-call-that-goes-through-the-kernel) | A Pydantic AI run paused at the call, killed and resumed | It continues with the result |

These rules come from seven of the thirteen rules pages, and only from parts of them. Nothing here tests children, output, inspection, retention, cancelling, isolation, the website widget or spending caps.

**Where the spike did less than the rules ask.** The build must not copy these:

- When a send stayed unknown, the agent was not told. The rules give it [a result Event](../architecture/rules/effects.md#settling-an-action-attempt) in that case too.
- When a provider honors keys, the spike sent again under the old attempt. The rules want [a fresh admission and a new attempt](../architecture/rules/effects.md#retrying-an-action).
- It stored "held" as a state. In the rules, a held Execution stays `RUNNING`, with a reason.

**What the rules still have to settle.** The build needs both:

- **Which Event ends a wait on an Effect.** The rules [leave this open](../architecture/rules/waits.md#what-a-wait-may-name), but the lead-email path cannot finish without it. The spike let the action's result end the wait.
- **What happens to a message that arrives while an action waits for approval.** The rules say how to withdraw an action, but not how an agent withdraws its own action in an Outcome.

## Licenses

| Package | License | Needed by |
| --- | --- | --- |
| pydantic-ai-slim 2.83.0 | MIT | Both |
| asyncpg 0.32.0 | Apache-2.0 | Plain |
| dbos 3.9.0 | MIT. Some features need `dbos-enterprise`, which is proprietary | DBOS only |
| psycopg 3.3.10 | LGPL-3.0-only | DBOS only |

The other packages that pydantic-ai-slim installs declare MIT, BSD, ISC, Apache-2.0 or PSF licenses. Without DBOS, no LGPL package is needed. This is a reading of what each package declares, not legal advice.

## Limits of this spike

- The model was scripted. No real provider was called.
- Only our processes were killed, never Postgres or the machine.
- DBOS was used in its default, threaded form, with one executor ID. Its async form was not tested.
- The fake email service was written by a different model family. The checks in `run_crashes.py` were written by the same one as the code they test. They did catch the duplicates in the ordinary DBOS version.
