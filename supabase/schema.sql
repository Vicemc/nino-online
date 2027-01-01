-- ============================================================================
-- Nino — Supabase schema
-- Run this once in your Supabase project: Dashboard > SQL Editor > New query.
-- It creates all tables, indexes, and Row Level Security (RLS) policies so that
-- every user can only ever read/write their OWN rows.
-- ============================================================================

-- ── queues ──────────────────────────────────────────────────────────────────
create table if not exists public.queues (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  season      text,
  year        integer,
  order_index integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- ── anime ───────────────────────────────────────────────────────────────────
create table if not exists public.anime (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  anilist_id     integer,                       -- null for manual entries
  title          text not null,
  title_english  text,
  cover_image    text,
  banner_image   text,
  status         text not null default 'WATCHING',
  queue          text not null default 'Other',
  progress       integer not null default 0,
  order_index    integer not null default 0,
  total_episodes integer,
  airing_day     text,
  info_url       text,
  watch_url      text,
  note           text,
  anilist_score  real,
  genres         jsonb not null default '[]'::jsonb,
  description    text,
  season         text,
  season_year    integer,
  format         text,
  updated_at     timestamptz not null default now(),
  -- A user cannot add the same AniList entry twice (manual entries have null id).
  unique (user_id, anilist_id)
);

-- ── tierlists ───────────────────────────────────────────────────────────────
create table if not exists public.tierlists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

-- ── tierlist_entries ────────────────────────────────────────────────────────
create table if not exists public.tierlist_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  tierlist_id uuid not null references public.tierlists(id) on delete cascade,
  anime_id    uuid not null references public.anime(id) on delete cascade,
  tier        text not null default 'unranked',
  position    integer not null default 0,
  unique (tierlist_id, anime_id)
);

-- ── indexes ─────────────────────────────────────────────────────────────────
create index if not exists idx_anime_user            on public.anime(user_id);
create index if not exists idx_queues_user           on public.queues(user_id);
create index if not exists idx_tierlists_user        on public.tierlists(user_id);
create index if not exists idx_tl_entries_user       on public.tierlist_entries(user_id);
create index if not exists idx_tl_entries_tierlist   on public.tierlist_entries(tierlist_id);

-- ── Row Level Security ──────────────────────────────────────────────────────
-- Enable RLS on every table, then allow each authenticated user to operate only
-- on rows where user_id = their own auth uid.
alter table public.queues           enable row level security;
alter table public.anime            enable row level security;
alter table public.tierlists        enable row level security;
alter table public.tierlist_entries enable row level security;

-- queues
drop policy if exists "queues are private" on public.queues;
create policy "queues are private" on public.queues
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- anime
drop policy if exists "anime is private" on public.anime;
create policy "anime is private" on public.anime
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- tierlists
drop policy if exists "tierlists are private" on public.tierlists;
create policy "tierlists are private" on public.tierlists
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- tierlist_entries
drop policy if exists "tierlist entries are private" on public.tierlist_entries;
create policy "tierlist entries are private" on public.tierlist_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── Seed default queues for every new user ──────────────────────────────────
-- When a user signs up (row inserted into auth.users), give them starter queues.
create or replace function public.seed_default_queues()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.queues (user_id, name, order_index)
  values
    (new.id, 'Watching',  0),
    (new.id, 'Up Next',   1),
    (new.id, 'Other',     2);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.seed_default_queues();

-- ── progress_log ────────────────────────────────────────────────────────────
-- One row per episode marked as watched, with the moment it was marked.
alter table public.anime add column if not exists run integer not null default 1;

create table if not exists public.progress_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  anime_id   uuid not null references public.anime(id) on delete cascade,
  episode    integer not null,
  run        integer not null default 1,        -- 1 = first watch, 2 = first rewatch…
  batch_size integer not null default 1,        -- episodes marked in the same action
  logged_at  timestamptz not null default now(),
  unique (anime_id, run, episode)
);
create index if not exists idx_progress_log_user on public.progress_log(user_id, logged_at);

alter table public.progress_log enable row level security;
drop policy if exists "progress log is private" on public.progress_log;
create policy "progress log is private" on public.progress_log
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A trigger, so every way of changing progress is logged (watch button, episode
-- dots, edit form) and the count and its history can never disagree.
create or replace function public.log_progress()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.progress > old.progress then
    insert into progress_log (user_id, anime_id, episode, run, batch_size)
    select new.user_id, new.id, ep, new.run, new.progress - old.progress
    from generate_series(old.progress + 1, new.progress) ep
    on conflict (anime_id, run, episode) do nothing;
  elsif new.progress = 0 and (old.status = 'COMPLETED' or old.progress >= old.total_episodes) then
    -- Back to zero after finishing is a rewatch: keep the previous run.
    new.run := old.run + 1;
  else
    -- Going back is a correction: those episodes were not watched.
    delete from progress_log
    where anime_id = new.id and run = new.run and episode > new.progress;
  end if;
  return new;
end;
$$;

drop trigger if exists on_anime_progress on public.anime;
create trigger on_anime_progress
  before update of progress on public.anime
  for each row when (new.progress is distinct from old.progress)
  execute function public.log_progress();

-- ── anime: new columns ──────────────────────────────────────────────────────
-- status also accepts PLANNING, REPEATING and SKIMMED (it is free text).
alter table public.anime add column if not exists my_score    numeric(3,1);
alter table public.anime add column if not exists scores      jsonb;   -- detailed score, per criterion
alter table public.anime add column if not exists started_on  date;
alter table public.anime add column if not exists finished_on date;
alter table public.anime add column if not exists studio      text;
alter table public.anime add column if not exists relations   jsonb;   -- null = not fetched from AniList yet

-- ── notes (diary) ───────────────────────────────────────────────────────────
create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  anime_id   uuid not null references public.anime(id) on delete cascade,
  episode    integer not null default 0,
  minute     text,
  body       text not null,
  spoiler    boolean not null default false,
  favorite   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notes_user  on public.notes(user_id, created_at);
create index if not exists idx_notes_anime on public.notes(anime_id);

-- ── smart_queues ────────────────────────────────────────────────────────────
create table if not exists public.smart_queues (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  match_all   boolean not null default true,
  rules       jsonb not null default '[]'::jsonb,   -- [{field, op, value}]
  sort        text not null default 'recent',
  order_index integer not null default 0
);
create index if not exists idx_smart_queues_user on public.smart_queues(user_id);

-- ── user_settings ───────────────────────────────────────────────────────────
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data    jsonb not null default '{}'::jsonb
);

alter table public.notes         enable row level security;
alter table public.smart_queues  enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "notes are private" on public.notes;
create policy "notes are private" on public.notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "smart queues are private" on public.smart_queues;
create policy "smart queues are private" on public.smart_queues
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "settings are private" on public.user_settings;
create policy "settings are private" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── import_backup ───────────────────────────────────────────────────────────
-- Same contract as before (one transaction, all or nothing), now covering the
-- new tables. Backups from older versions still import.
create or replace function public.import_backup(data jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  me        uuid := auth.uid();
  r         jsonb;
  new_id    uuid;
  blank     anime;
  anime_ids jsonb := '{}';
  list_ids  jsonb := '{}';
  total     integer := 0;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(data->'anime') is distinct from 'array' then
    raise exception 'Invalid backup: no anime list';
  end if;
  -- Missing or null lists (older backups) count as empty.
  data := '{"queues":[],"progress_log":[],"tierlists":[],"tierlist_entries":[],"notes":[],"smart_queues":[],"user_settings":[]}'::jsonb
          || jsonb_strip_nulls(data - 'anime') || jsonb_build_object('anime', data->'anime');

  delete from tierlists     where user_id = me;   -- cascades to tierlist_entries
  delete from anime         where user_id = me;   -- cascades to progress_log and notes
  delete from queues        where user_id = me;
  delete from smart_queues  where user_id = me;
  delete from user_settings where user_id = me;

  for r in select * from jsonb_array_elements(data->'queues') loop
    insert into queues (user_id, name, season, year, order_index)
    values (me, r->>'name', r->>'season', nullif(r->>'year', '')::integer,
            coalesce((r->>'order_index')::integer, 0));
  end loop;

  -- Column defaults for whatever an older backup does not carry.
  blank.user_id := me;  blank.status := 'WATCHING';  blank.queue := 'Other';
  blank.progress := 0;  blank.run := 1;  blank.order_index := 0;
  blank.genres := '[]';  blank.updated_at := now();

  for r in select * from jsonb_array_elements(data->'anime') loop
    new_id := gen_random_uuid();
    insert into anime select (jsonb_populate_record(blank,
      coalesce((select jsonb_object_agg(key, value) from jsonb_each(r)
                where value not in ('null', '""')), '{}')
      || jsonb_build_object(
           'id', new_id, 'user_id', me,
           'genres', case when jsonb_typeof(r->'genres') = 'array' then r->'genres' else '[]' end)
    )).*;
    total := total + 1;
    if r->>'id' is not null then
      anime_ids := anime_ids || jsonb_build_object(r->>'id', new_id);
    end if;
  end loop;

  insert into progress_log (user_id, anime_id, episode, run, batch_size, logged_at)
  select me, (anime_ids->>(l->>'anime_id'))::uuid, (l->>'episode')::integer,
         coalesce((l->>'run')::integer, 1), coalesce((l->>'batch_size')::integer, 1),
         (l->>'logged_at')::timestamptz
  from jsonb_array_elements(data->'progress_log') l
  where anime_ids ? (l->>'anime_id');

  insert into notes (user_id, anime_id, episode, minute, body, spoiler, favorite, created_at)
  select me, (anime_ids->>(n->>'anime_id'))::uuid, coalesce((n->>'episode')::integer, 0),
         n->>'minute', n->>'body', coalesce((n->>'spoiler')::boolean, false),
         coalesce((n->>'favorite')::boolean, false), coalesce((n->>'created_at')::timestamptz, now())
  from jsonb_array_elements(data->'notes') n
  where anime_ids ? (n->>'anime_id');

  insert into smart_queues (user_id, name, match_all, rules, sort, order_index)
  select me, s->>'name', coalesce((s->>'match_all')::boolean, true), coalesce(s->'rules', '[]'),
         coalesce(s->>'sort', 'recent'), coalesce((s->>'order_index')::integer, 0)
  from jsonb_array_elements(data->'smart_queues') s;

  insert into user_settings (user_id, data)
  select me, coalesce(s->'data', '{}') from jsonb_array_elements(data->'user_settings') s limit 1;

  for r in select * from jsonb_array_elements(data->'tierlists') loop
    insert into tierlists (user_id, name) values (me, r->>'name') returning id into new_id;
    if r->>'id' is not null then
      list_ids := list_ids || jsonb_build_object(r->>'id', new_id);
    end if;
  end loop;

  insert into tierlist_entries (user_id, tierlist_id, anime_id, tier, position)
  select me, (list_ids->>(e->>'tierlist_id'))::uuid, (anime_ids->>(e->>'anime_id'))::uuid,
         e->>'tier', coalesce((e->>'position')::integer, 0)
  from jsonb_array_elements(data->'tierlist_entries') e
  where list_ids ? (e->>'tierlist_id') and anime_ids ? (e->>'anime_id');

  return total;
end;
$$;

revoke execute on function public.import_backup(jsonb) from public, anon;
grant execute on function public.import_backup(jsonb) to authenticated;
