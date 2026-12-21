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

-- Counts recent tries, to slow down password guessing. Old rows are deleted as new ones arrive.
create table if not exists attempts (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_key on attempts (key, at);
