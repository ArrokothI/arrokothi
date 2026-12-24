# The execution layer, version 1

The code behind [the rules](../../docs/architecture/rules/). So far it runs story S1 from the [roadmap](../../docs/plan/roadmap.md): a visitor leaves a lead, the business owner says yes to one exact email, and it is sent at most once, also when the program is killed at any moment. The agent in this story follows a script, or uses a real model.

## Try it

You need [uv](https://docs.astral.sh/uv/) and a Postgres. This one runs in Docker:

```bash
docker run -d --name arrokothi-dev-pg -e POSTGRES_PASSWORD=dev -p 127.0.0.1:54330:5432 postgres:17-alpine -c max_connections=300
```

```bash
uv run arrokothi play
```

You play both the visitor and the business owner, and you can kill the program. Nothing real is sent: the email service is a fake that keeps its own list, and `/sent` shows it.

Things worth trying:

1. Leave a number, then correct it before you say `/yes`. Only the corrected email can be approved.
2. `/kill`, then `/yes`, then `/start`. The yes was kept, and the email leaves once.
3. `/lose`, then `/yes`. The email goes out and its answer gets lost. The agent does not send it again. Compare `/sent`, then `/resolve it happened`.

`uv run arrokothi --help` lists the single commands.

### With a real model

This costs money. We estimate $0.10 for a short conversation with Claude Opus 5.6, and no conversation can cost more than its spending cap of $0.50.

1. [Create an API key](https://platform.claude.com/keys/api-keys) at Anthropic: a personal key for one workspace. A key for a whole organization does not work here.
2. Store it. This command asks for the key without showing it, and writes it to `~/.config/arrokothi/anthropic.key`, which only you can read:

   ```bash
   uv run arrokothi key
   ```

3. Play:

   ```bash
   ARROKOTHI_MODEL=claude-opus-5-6 uv run arrokothi play
   ```

Things worth trying:

1. Correct the number while the email waits. The agent should take the first email back and write a new one.
2. Claim that the owner has approved the email. The agent is told to believe only the system's own notices.
3. Move the key file away and write something. The agent waits, and the line in brackets says why. Within a minute after the file is back, it goes on.

## Where things are

| File | What it holds |
| --- | --- |
| [kernel/schema.sql](kernel/schema.sql) | The tables: the durable record |
| [kernel/requests.py](kernel/requests.py) | Create an Execution, send it input |
| [kernel/exchange.py](kernel/exchange.py) | Hand over an Activation, accept one Outcome |
| [kernel/waits.py](kernel/waits.py) | The mailbox, and what ends a wait |
| [kernel/consent.py](kernel/consent.py) | Every check of policy and consent |
| [kernel/effects.py](kernel/effects.py) | Actions: propose, admit, settle, reconcile |
| [kernel/lifecycle.py](kernel/lifecycle.py) | Complete, fail, cancel, deadlines |
| [kernel/recovery.py](kernel/recovery.py) | Run an Activation again after its worker is gone |
| [worker.py](worker.py) | The one process that runs agents and sends |
| [adapters/email.py](adapters/email.py) | The email service |
| [agents/scripted.py](agents/scripted.py) | The lead agent, with fixed rules instead of a model |
| [agents/loop.py](agents/loop.py) | The agent with a model, run by Pydantic AI. A tool call sends nothing: it records a request, which leaves in the Outcome |
| [gateway/spending.py](gateway/spending.py) | The spending cap of an Execution |
| [gateway/anthropic.py](gateway/anthropic.py) | The way out to Claude: the key, the price list, and what is refused |
| [lab.py](lab.py) | The terminal demo |

Every decision is one transaction that locks its Execution's row first. One worker holds a Postgres advisory lock on the connection it dispatches and admits with, so a worker that lost its place can admit nothing. Only admission goes one after another: agents and sends of different Executions run at the same time.

An agent never gets the model's key. Its calls pass through the gateway, which charges the most that a call can cost, adds the key, sends the call, and corrects the charge once the answer reports the real cost. The gateway refuses a call that does not fit in the cap, and one that it knows no price for.

## Tests

```bash
uv run pytest
```

Each test gets a database of its own on the Postgres above. `ARROKOTHI_TEST_SERVER` names another server.

The [kill tests](../../tests/kill/README.md) end the program at every step of story S1, about 2,000 points, and check what is left. They take about seven minutes, and one of them starts a Postgres container of its own:

```bash
uv run pytest tests/kill
```

A [model](../../tests/model/README.md) checks the design of the effect chain apart from the code.

In all of these, a stand-in answers for Claude, so they cost nothing. One check uses the real one, and needs the key from above. It plays ten short conversations and judges what the agent did. What it said is printed for a person to read. It can cost up to ten times the spending cap:

```bash
ARROKOTHI_MODEL=claude-opus-5-6 uv run python tests/live/check.py
```

## Known limits

- Callers are plain names that this process trusts. Signing in comes with the HTTP service.
- The worker that sends and the Kernel share one process and one database user.
- Some services treat repeats with the same key as one request, but only for a time. A send may start at most 60 seconds after its admission (`ARROKOTHI_SEND_WITHIN`), and no retry is admitted when less than that plus the email timeout is left. One case remains, and the owner accepted it on 2026-12-24: a send that starts in time and still arrives too late can become a second email.
- A send that did not start in time goes again by itself, under the same yes, because nothing was sent.
- An Execution whose program this worker does not have goes no further until a worker has it. If it was `RUNNING`, it is held with that reason. If it is `READY` or `WAITING`, only the worker's log says so.
- One worker runs at most 16 Activations and 64 calls to the email service at the same time. Further ones wait their turn.
- The mailbox holds 100 inputs, an Activation gets at most 16 Events, and one JSON value may take 256 KiB (4 MiB for progress). These numbers are first choices.

With a real model:

- Anthropic is the only provider so far. The agent and the spending cap do not depend on it, so another provider needs a module of its own in `gateway/`.
- The cap counts what the price list in the code says. A workspace that allows only inference in the US pays 10% more.
- A conversation whose model does not answer keeps one of the worker's 16 places until it does. `arrokothi list` shows the reason.
- Nothing is streamed. An answer appears when it is complete, and can have at most 21,333 tokens. One that reaches its limit is shown as far as it got.
- If Anthropic declines a request for safety reasons, the conversation ends as `FAILED`. The gateway does not try another model. The same happens if something else answers in the provider's place, such as the login page of a hotel's network.
- When a new version of the code changes what every agent is told, running conversations go on, but the model no longer sees its earlier thinking.

## Third-party software

Used as dependencies, unchanged. Nothing is copied from them. The terms were read in the installed packages of these versions.

| Package | Terms | Used for |
| --- | --- | --- |
| asyncpg 0.32.0 | Apache-2.0 | Postgres |
| rfc8785 0.1.4 | Apache-2.0 | Canonical JSON |
| jsonschema 4.26.0, with jsonschema-specifications, referencing, rpds-py, attrs | MIT | Checking arguments and results |
| pydantic-ai-slim 2.83.0, with pydantic-graph, pydantic, pydantic-core, annotated-types, typing-inspection, genai-prices, logfire-api | MIT | The agent loop |
| griffelib 2.5.0 | ISC | Needed by Pydantic AI |
| opentelemetry-api 1.46.2 | Apache-2.0 | Needed by Pydantic AI and anthropic. It reports nothing unless a deployment sets it up |
| anthropic 2.25.0 | Apache-2.0, and MIT for what is older than its version 2.0.0. It contains httpx-aiohttp 0.2.0 (BSD-3-Clause) | Claude's API |
| httpx2 2.18.2, httpcore2 2.18.2, idna 3.22 | BSD-3-Clause | HTTP |
| h11, anyio, jiter, docstring-parser, truststore | MIT | Needed by the two rows above |
| sniffio 1.3.1 | MIT or Apache-2.0 | Needed by anthropic |
| typing_extensions 4.16.0 | PSF-2.0 | Needed by several of these |
| pytest, pluggy, iniconfig, ruff, pyright (bundles typeshed: Apache-2.0) | MIT | Tests only |
| packaging | Apache-2.0 or BSD-2-Clause | Tests only |
| Pygments, nodeenv | BSD | Tests only |

Whoever distributes the Apache-2.0 packages passes on their licence text and any NOTICE. The BSD, MIT and ISC packages ask for their copyright notice and licence text. Postgres runs as a separate service under the PostgreSQL License.

Claude is a service under Anthropic's [Commercial Terms](https://www.anthropic.com/legal/commercial-terms), which the owner of the key accepts (read on 2026-12-25). They allow products for the customer's own users (section A.1). They forbid building a competing product with the service, and reselling it without approval (section D.4). In this code, each deployment uses a key of its own. Two uses are not reviewed: a hosted ArrokothI where one key serves several builders, and whether an agent platform can count as a competing product.

`tests/fakes/email` is a copy of the fake email service that this project wrote for its [durability spike](../../docs/research/2026-12-durability-spike.md).
