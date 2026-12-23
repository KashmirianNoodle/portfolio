-- Contact-form messages. Written by /api/contact and read by /api/dashboard,
-- both with the secret key. The public (anon) key can't read or write it.
-- Run once in the Supabase SQL editor. Safe to run more than once.

create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name       text not null,
  email      text not null,
  topic      text not null,
  body       text not null,
  visitor_id text,
  ip_hash    text,
  country    text,
  emailed    boolean not null default false,  -- did the Resend email go out
  read_at    timestamptz                      -- set when opened in the dashboard
);
create index if not exists messages_created_idx on public.messages (created_at desc);

alter table public.messages enable row level security;
revoke all on table public.messages from anon, authenticated;
