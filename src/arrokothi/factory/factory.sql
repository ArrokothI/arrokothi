-- What builders make. Nothing here refers to the execution layer's tables, so the two can also live apart.

create table if not exists blueprint (
  id uuid primary key,
  name text not null,                   -- for people. It can change, and is no part of a version
  draft text not null,                  -- what the builder chose: the one copy that can change
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  archived_at timestamptz               -- since then it is not in the list, and no website can show it
);

create table if not exists blueprint_version (  -- never changes
  blueprint uuid not null references blueprint,
  number int not null check (number > 0),
  hash text not null,                   -- of the content
  content text not null,                -- the file that the execution layer runs
  draft text not null,                  -- what the builder had chosen
  published_by text not null,
  published_at timestamptz not null default now(),
  primary key (blueprint, number)
);
