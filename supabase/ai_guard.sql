-- Durable rate limits for /api/chat, shared by every server instance.
-- Run once in the Supabase SQL editor. Only the server (service_role key) can use it.

create table if not exists public.ai_usage (
  bucket     text primary key,          -- 'm:<iphash>:<minute>' | 'd:<iphash>:<day>' | 'g:<day>'
  count      integer     not null default 0,
  expires_at timestamptz not null
);
create index if not exists ai_usage_expires_idx on public.ai_usage (expires_at);

-- RLS on with no policies: the public anon key can neither read nor write this table.
alter table public.ai_usage enable row level security;

create or replace function public.ai_take(p_ip text, p_per_min int, p_per_day int, p_global_day int)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  now_ts timestamptz := now();
  day_key text := to_char(now_ts at time zone 'utc', 'YYYYMMDD');
  m int; d int; g int;
begin
  -- opportunistic cleanup of expired buckets
  delete from ai_usage where bucket in (select bucket from ai_usage where expires_at < now_ts limit 200);

  insert into ai_usage as u (bucket, count, expires_at)
    values ('g:' || day_key, 1, now_ts + interval '2 days')
    on conflict (bucket) do update set count = u.count + 1
    returning count into g;
  if g > p_global_day then return 'global'; end if;

  insert into ai_usage as u (bucket, count, expires_at)
    values ('d:' || p_ip || ':' || day_key, 1, now_ts + interval '2 days')
    on conflict (bucket) do update set count = u.count + 1
    returning count into d;
  if d > p_per_day then return 'day'; end if;

  insert into ai_usage as u (bucket, count, expires_at)
    values ('m:' || p_ip || ':' || to_char(now_ts at time zone 'utc', 'YYYYMMDDHH24MI'), 1, now_ts + interval '5 minutes')
    on conflict (bucket) do update set count = u.count + 1
    returning count into m;
  if m > p_per_min then return 'minute'; end if;

  return 'ok';
end;
$$;

revoke all on function public.ai_take(text, int, int, int) from public, anon, authenticated;
grant execute on function public.ai_take(text, int, int, int) to service_role;
