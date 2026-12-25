-- What model calls cost. The Kernel never reads these tables. It asks spending.py whether a website has money left.
-- Money is a whole number of nano-dollars: a token at $1 per million costs 1,000 of them.

create table if not exists spending (   -- one row per Execution that has made a model call
  execution uuid primary key references execution,
  charged bigint not null default 0,
  written bigint not null default 0     -- tokens the model has written, its thinking included
);

create table if not exists website_day (  -- one row for each day on which a website's conversations made calls
  website text not null references website,
  day date not null,                    -- in UTC
  charged bigint not null default 0,
  primary key (website, day)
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
alter table model_call                  -- the row of website_day that the call counts for, if any
  add column if not exists website text,
  add column if not exists day date;
