-- Rachunki: schema Supabase (tabela sesji + RLS).
-- Wykonaj w SQL Editorze dashboardu Supabase (albo przez psql).

create table if not exists public.sessions (
  id bigint generated always as identity primary key,
  -- Stabilne ID nadawane lokalnie — klucz idempotentnej synchronizacji
  -- (upsert po client_id, brak duplikatów przy wielokrotnym logowaniu).
  client_id text,
  user_id uuid not null references auth.users(id) on delete cascade,
  date timestamptz not null,
  set_name text not null,
  config jsonb not null default '{}'::jsonb,
  length int not null,
  total int not null,
  correct int not null,
  first_try int not null,
  avg_time_ms int not null,
  best_time_ms int not null,
  total_time_ms int not null,
  results jsonb not null default '[]'::jsonb,
  synced_from_local boolean not null default false
);

-- Unikalny indeks po client_id — wymagany dla upsert z onConflict.
-- (Postgres ignoruje NULL-e w unikalnych indeksach, więc rekordy bez
-- client_id nigdy nie powinny trafić do tej tabeli.)
create unique index if not exists sessions_client_id_idx on public.sessions (client_id);

alter table public.sessions enable row level security;

drop policy if exists sessions_own on public.sessions;
create policy sessions_own on public.sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists sessions_user_date_idx on public.sessions (user_id, date desc);
