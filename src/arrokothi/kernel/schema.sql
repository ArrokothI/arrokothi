-- Everything the Kernel accepted. Every decision locks its Execution's row first,
-- so the decisions about one Execution have one order.
-- JSON is stored as text: jsonb would change the bytes.

create sequence accepted;           -- one order for whatever was accepted, in whichever table it is

create table operation (            -- a declared contract; never changes
  name text not null,
  version text not null,
  contract text not null,
  primary key (name, version)
);

create table definition (           -- a blueprint version, or the copy of a draft that a preview runs
  id text primary key,
  content text not null,            -- never changes
  published boolean not null default true  -- a draft's copy only runs in previews, until it is published
);

create table request (              -- the stored answer of every accepted request
  caller text not null,
  target text not null,
  key text not null,
  fingerprint text not null,
  answer text not null,
  accepted_at timestamptz not null default now(),
  primary key (caller, target, key)
);

create table execution (
  id uuid primary key,
  scope text not null,              -- with principal: the authority binding
  principal text not null,
  definition text not null references definition,
  runtime_contract text not null,
  state text not null check (state in ('READY', 'RUNNING', 'WAITING', 'COMPLETED', 'FAILED', 'CANCELLED')),
  progress text,
  progress_revision int not null default 0,
  wait uuid,                        -- the live wait while WAITING; the wait that just ended while READY
  deadline_at timestamptz,
  preview boolean not null default false,  -- from its creation on, for good: its actions are only simulated
  held text,                        -- why a RUNNING Execution goes no further
  result text,                      -- of complete, or the error of fail
  end_reason text,
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now()
);
create index execution_live on execution (state, changed_at) where state in ('READY', 'RUNNING', 'WAITING');

create table activation (
  id uuid primary key,
  execution uuid not null references execution,
  base_revision int not null,
  batch bigint[] not null,
  state text not null check (state in ('open', 'answered', 'cancelled')),
  fingerprint text,                 -- of the accepted Outcome
  answer text,
  created_at timestamptz not null default now()
);
create unique index one_open_activation on activation (execution) where state = 'open';

create table runtime_attempt (      -- who may answer an Activation; the newest one
  activation uuid not null references activation,
  number int not null,
  token_hash text not null,
  reason text not null,
  started_at timestamptz not null default now(),
  primary key (activation, number)
);

create table refused_outcome (
  activation uuid not null references activation,
  fingerprint text not null,
  code text not null,
  reason text not null,
  runtime_attempt int not null,
  content text not null,
  refused_at timestamptz not null default now(),
  primary key (activation, fingerprint)
);

create table wait (                 -- one registration; its id is the generation
  id uuid primary key,
  execution uuid not null references execution,
  activation uuid not null references activation,
  inputs text[] not null,
  actions uuid[] not null
);

create table action (               -- one logical action; its id is the Effect ID
  id uuid primary key,
  position bigint not null default nextval('accepted'),
  execution uuid not null references execution,
  activation uuid not null references activation,
  proposal_key text not null,
  operation text not null,
  version text not null,
  arguments text not null,
  request_hash text not null,       -- of the exact request a person is shown
  approver text,                    -- whose yes it needs; null if nobody's
  disposition text not null check (disposition in
    ('waiting for approval', 'open', 'refused', 'denied', 'withdrawn', 'cancelled', 'stopped')),
  reason text,
  certainty text not null default 'no attempt' check (certainty in  -- no attempt: none that may have run
    ('no attempt', 'may have run', 'success', 'failure', 'unknown')),
  disputed boolean not null default false,
  responsible text not null default 'execution' check (responsible in ('execution', 'abandoned')),
  created_at timestamptz not null default now(),
  unique (activation, proposal_key)
);
create index action_execution on action (execution);
create index action_open on action (position) where disposition in ('waiting for approval', 'open');

create table consent (              -- a person's one final decision about one action
  id uuid primary key,
  action uuid not null unique references action,
  approver text not null,
  approved boolean not null,
  request_hash text not null,
  policy text not null,
  decided_at timestamptz not null default now()
);

create table action_attempt (       -- recorded before anything is sent
  id uuid primary key,
  position bigint not null default nextval('accepted'),
  action uuid not null references action,
  worker uuid not null,             -- the only one that may send it
  adapter text not null,
  account text not null,
  payload text not null,
  permitted_by text not null,       -- the policy and consent decision
  certainty text not null default 'may have run' check (certainty in
    ('may have run', 'not started', 'success', 'failure', 'unknown')),
  admitted_at timestamptz not null default now()
);
create index action_attempt_action on action_attempt (action);

create table evidence (             -- appended, never changed
  position bigint primary key default nextval('accepted'),
  attempt uuid not null references action_attempt,
  key text not null,
  fingerprint text not null,
  reporter text not null,
  certainty text not null,
  result text,
  result_valid boolean,
  note text,
  accepted_at timestamptz not null default now(),
  unique (attempt, key)
);

create table event (
  position bigint primary key default nextval('accepted'),
  execution uuid not null references execution,
  source text not null check (source in ('input', 'kernel')),
  kind text not null,
  payload text not null,
  provenance text not null,
  action uuid references action,
  disposition text check (disposition in ('acknowledged', 'terminal')),
  accepted_at timestamptz not null default now()
);
create index event_open on event (execution, position) where disposition is null;

create table emission (
  position bigint primary key default nextval('accepted'),
  execution uuid not null references execution,
  activation uuid not null references activation,
  key text not null,
  kind text not null,
  payload text not null,
  accepted_at timestamptz not null default now(),
  unique (activation, key)
);
create index emission_execution on emission (execution, position);

create table history (              -- the Kernel's own decisions, in order
  position bigint primary key default nextval('accepted'),
  execution uuid not null references execution,
  what text not null,
  detail text not null,
  at timestamptz not null default now()
);
create index history_execution on history (execution, position);
