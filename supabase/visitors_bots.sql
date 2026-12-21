-- Bot visits are kept, but labelled, so the dashboard can show them apart from people.
alter table public.visitors add column if not exists is_bot boolean not null default false;
alter table public.visitors add column if not exists bot text; -- what gave it away, e.g. "Googlebot", "headless browser"
create index if not exists visitors_is_bot_idx on public.visitors (is_bot);
