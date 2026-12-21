-- Closes the `visitors` table to the public (anon) key.
-- After this, only the server (secret key, via /api/visit and /api/dashboard) can
-- read or write visitor rows, so IPs can't be read and rows can't be deleted from
-- the browser. Safe to run more than once.

alter table public.visitors enable row level security;

-- Remove every existing policy on the table (they granted the public key access).
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'visitors' loop
    execute format('drop policy %I on public.visitors', p.policyname);
  end loop;
end $$;

revoke all on table public.visitors from anon, authenticated;

-- Tiny function the GitHub keep-alive workflow can call with the public key.
-- It touches the database (so the project counts as active) but reveals nothing.
create or replace function public.ping()
returns integer
language sql
stable
as $$ select 1 $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated, service_role;
