-- What model calls cost. The Kernel never reads these tables.
-- Money is a whole number of nano-dollars: a token at $1 per million costs 1,000 of them.

create table if not exists spending (   -- one row per Execution that has made a model call
  execution uuid primary key references execution,
  charged bigint not null default 0,
  written bigint not null default 0     -- tokens the model has written, its thinking included
);

create table if not exists model_call (
  id uuid primary key,
  position bigint generated always as identity,
  execution uuid not null references execution,
  model text not null,
  charged bigint not null,              -- the most it can cost, until its real cost is known
  state text not null default 'sent' check (state in ('sent', 'answered', 'failed')),
  detail text,                          -- why it failed, for the people who run the deployment
  sent_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists model_call_of on model_call (execution, position);
