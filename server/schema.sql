-- Safe to run again: every statement only adds what is missing.
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  recovery_hash text not null,
  state jsonb,
  state_rev integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions (user_id);
create index if not exists sessions_expires on sessions (expires_at);

create table if not exists events (
  id bigint generated always as identity primary key,
  user_id uuid not null references users(id) on delete cascade,
  client_id uuid not null default gen_random_uuid(),
  at timestamptz not null,
  received_at timestamptz not null default now(),
  type text not null,
  data jsonb not null default '{}'::jsonb,
  unique (user_id, client_id)
);
create index if not exists events_user_time on events (user_id, at desc, id desc);
create index if not exists events_user_received on events (user_id, received_at desc);
create index if not exists events_user_type_time on events (user_id, type, at desc, id desc);
create index if not exists events_user_legacy_answer on events (user_id, at desc, id desc) where type = 'answer' and not (data ? 'signal');

-- Counts recent tries, to slow down password guessing. Old rows are deleted as new ones arrive.
create table if not exists attempts (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_key on attempts (key, at);
create index if not exists attempts_at on attempts (at);

-- What the 20 California practice tests ask about. Filled from bank/ by server/seed.ts.
create table if not exists bank_topics (
  id text primary key,
  sort integer not null,
  name text not null,
  blurb text not null
);
create table if not exists bank_facts (
  id text primary key,
  topic_id text not null references bank_topics(id) on delete cascade,
  sort integer not null,
  say text not null,
  -- Every place the tests ask about it, as 'test.question'.
  asked_in text[] not null,
  see jsonb,
  note text,
  extra boolean not null default false
);
create index if not exists bank_facts_topic on bank_facts (topic_id, sort);
create table if not exists bank_questions (
  id text primary key,
  fact_id text not null references bank_facts(id) on delete cascade,
  sort integer not null,
  kind text not null,
  prompt text not null,
  body jsonb not null
);
create index if not exists bank_questions_fact on bank_questions (fact_id, sort);
-- One row: which version of bank/ the tables hold.
create table if not exists bank_meta (
  only_row boolean primary key default true check (only_row),
  version text not null,
  updated_at timestamptz not null default now()
);

-- One row for every answer, with what the app measured while the question was on screen and what its models thought.
-- Each time the app is opened is a visit, also in a second tab, and each visit numbers its own answers: 1, 2, 3.
create table if not exists answer_signals (
  user_id uuid not null references users(id) on delete cascade,
  visit uuid not null,
  seq integer not null,
  -- How often the browser completed this row, with the reading time for example. An older version never replaces a newer one.
  edit integer not null default 0,
  -- Goes up when the learner starts over.
  epoch integer not null,
  at timestamptz not null,
  received_at timestamptz not null default now(),
  -- What was asked, and where in the app.
  about text not null,
  q text not null,
  kind text not null,
  topic text not null,
  place text not null,
  chars integer not null,
  hard boolean not null,
  -- The rule was shown shortly before, and how many seconds before.
  taught boolean not null,
  shown_s integer,
  -- The other rules on the revision card before it, which get no question.
  card_rules text[],
  -- The answer.
  ok boolean not null,
  given text not null,
  guessed boolean not null,
  -- How it was answered. Empty when the learner turned this off.
  ms integer,
  first_ms integer,
  switches integer,
  looks integer,
  away_ms integer,
  idle_ms integer,
  scrolls integer,
  input text,
  dwell_ms integer,
  replays integer,
  handbook integer,
  screen text,
  -- When: local time of day, day of the week from Sunday (0), place in the sitting, seconds since it was last asked.
  hour real not null,
  weekday smallint not null,
  pos integer not null,
  gap_s integer,
  -- What each model said before the answer: the chance of a right one.
  p real,
  p_memory real,
  p_skill real,
  p_regression real,
  p_network real,
  -- The chance that the learner knows it: before, given the answer, and after the explanation.
  known_before real,
  known_given real,
  known_after real,
  pace real,
  gain real,
  -- What the coach did, when it picked the question.
  move text,
  trial boolean,
  reward real,
  move_values real[],
  trace jsonb,
  primary key (user_id, visit, seq)
);
alter table answer_signals add column if not exists card_rules text[];
create index if not exists answer_signals_time on answer_signals (user_id, epoch, at);
create index if not exists answer_signals_user_received on answer_signals (user_id, received_at desc);
create index if not exists answer_signals_user_at on answer_signals (user_id, at, visit, seq);
create index if not exists answer_signals_catchup on answer_signals (user_id, epoch, visit, seq) include (at);

-- The latest state of each learner's models, so another device can carry on without starting from zero.
create table if not exists learner_models (
  user_id uuid primary key references users(id) on delete cascade,
  epoch integer not null default 0,
  version text not null default '',
  answers integer not null default 0,
  -- The highest answer number it has learned from, per visit.
  seen jsonb not null default '{}'::jsonb,
  data jsonb,
  -- When the learner last erased everything. Nothing from before then is used again.
  since timestamptz,
  updated_at timestamptz not null default now()
);
