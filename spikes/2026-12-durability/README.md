# Durability spike, December 2026

Throwaway code that answered the [roadmap's three questions](../../docs/plan/roadmap.md#the-spike). The answers are in [the research note](../../docs/research/2026-12-durability-spike.md). Nothing here is meant to be reused as it is.

| File | What it is |
| --- | --- |
| `shared.py` | The agent, the email adapter and the kill points |
| `plain.py` | The lead-email path on plain Postgres |
| `on_dbos.py` | The same path on DBOS, with and without our own record of each send |
| `q1_resume.py` | Does a paused Pydantic AI run survive a kill? |
| `q2_dbos.py` | What else DBOS does: changed requests, cancelling, timers, upgrades, waiting |
| `q3_plain.py` | What the plain version refuses, and when it stops |
| `q4_messages.py` | Messages that arrive while the agent waits or works |
| `run_crashes.py` | Kills each version at every step and checks what the outside world saw |
| `fake_email/` | The fake email service, written by a different model family |
| `results/` | The last run of `run_crashes.py`, case by case |

## Run it

It needs Python 3.13 and Docker.

```bash
docker run -d --name arrokothi-spike-pg -e POSTGRES_PASSWORD=spike -p 127.0.0.1:54329:5432 postgres:17-alpine -c max_connections=300
```

```bash
uv venv -p 3.13 && uv pip install -r requirements.txt
```

```bash
.venv/bin/python q1_resume.py
```

```bash
.venv/bin/python q2_dbos.py
```

```bash
.venv/bin/python q3_plain.py
```

```bash
.venv/bin/python q4_messages.py
```

```bash
.venv/bin/python run_crashes.py plain
```

`run_crashes.py` also takes `dbos-step` and `dbos-guarded`. Each run takes under two minutes.
