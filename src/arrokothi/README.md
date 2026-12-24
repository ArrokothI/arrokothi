# The execution layer, version 1

The code behind [the rules](../../docs/architecture/rules/). So far it runs story S1 from the [roadmap](../../docs/plan/roadmap.md) with a scripted agent: a visitor leaves a lead, the business owner says yes to one exact email, and it is sent at most once, also when the program is killed at any moment.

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
| [lab.py](lab.py) | The terminal demo |

Every decision is one transaction that locks its Execution's row first. One worker holds a Postgres advisory lock on the connection it dispatches and admits with, so a worker that lost its place can admit nothing. Only admission goes one after another: agents and sends of different Executions run at the same time.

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

## Known limits

- Callers are plain names that this process trusts. Signing in comes with the HTTP service.
- The worker that sends and the Kernel share one process and one database user.
- Some services treat repeats with the same key as one request, but only for a time. A send may start at most 60 seconds after its admission (`ARROKOTHI_SEND_WITHIN`), and no retry is admitted when less than that plus the email timeout is left. One case remains, and the owner accepted it on 2026-12-24: a send that starts in time and still arrives too late can become a second email.
- A send that did not start in time goes again by itself, under the same yes, because nothing was sent.
- An Execution whose program this worker does not have goes no further until a worker has it. If it was `RUNNING`, it is held with that reason. If it is `READY` or `WAITING`, only the worker's log says so.
- One worker runs at most 16 Activations and 64 calls to the email service at the same time. Further ones wait their turn.
- The mailbox holds 100 inputs, an Activation gets at most 16 Events, and one JSON value may take 256 KiB (4 MiB for progress). These numbers are first choices.

## Third-party software

Used as dependencies, unchanged. Nothing is copied from them. The terms were read in the installed packages of these versions.

| Package | Terms | Used for |
| --- | --- | --- |
| asyncpg 0.32.0 | Apache-2.0 | Postgres |
| rfc8785 0.1.4 | Apache-2.0 | Canonical JSON |
| jsonschema 4.26.0, with jsonschema-specifications, referencing, rpds-py, attrs | MIT | Checking arguments and results |
| pytest, pluggy, iniconfig, ruff, pyright (bundles typeshed: Apache-2.0) | MIT | Tests only |
| packaging | Apache-2.0 or BSD-2-Clause | Tests only |
| Pygments, nodeenv | BSD | Tests only |
| typing_extensions | PSF-2.0 | Tests only |

Whoever distributes the Apache-2.0 packages passes on their licence text and any NOTICE. Postgres runs as a separate service under the PostgreSQL License.

`tests/fakes/email` is a copy of the fake email service that this project wrote for its [durability spike](../../docs/research/2026-12-durability-spike.md).
