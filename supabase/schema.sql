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
