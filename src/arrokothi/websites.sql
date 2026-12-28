-- Publishable keys. A row is never deleted: old conversations and their costs name it.
-- Money is a whole number of nano-dollars, as in gateway/spending.sql.

create table if not exists website (
  key text primary key,                 -- no secret: it stands in the website's code
  scope text not null,                  -- where its conversations are created
  sites text[] not null,                -- the websites that may show the chat, such as https://www.example.com
  definition text not null references definition,  -- the blueprint version that new conversations start with
  an_hour int not null check (an_hour > 0),        -- new conversations
  a_minute int not null check (a_minute > 0),      -- messages and decisions, in one conversation
  day_cap bigint not null check (day_cap > 0),     -- for a day's model calls. Then no new conversations start
  hard_stop bigint not null check (hard_stop >= day_cap),  -- and then no more calls are made
  message text not null,                -- what a visitor reads when the chat cannot go on
  patience int not null default 30 check (patience > 0),  -- seconds without an answer, until the visitor reads it
  secret bytea not null,                -- makes the visitor tokens
  created_at timestamptz not null default now(),
  ended_at timestamptz                  -- since then every request with this key is refused
);
