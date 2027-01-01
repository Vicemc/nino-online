-- ============================================================================
-- Dated progress log + all-or-nothing backup import.
-- Run once in Supabase: Dashboard > SQL Editor > New query. Safe to re-run.
-- Only adds things: no existing row is changed or removed.
-- ============================================================================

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

-- ── import_backup ───────────────────────────────────────────────────────────
-- Replaces the caller's data with a backup. A function call is one transaction:
-- if any row fails, or the connection drops, the old data is still there.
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
  anime_ids jsonb := '{}';
  list_ids  jsonb := '{}';
  total     integer := 0;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(data->'anime') is distinct from 'array' then
    raise exception 'Invalid backup: no anime list';
  end if;

  delete from tierlists where user_id = me;   -- cascades to tierlist_entries
  delete from anime     where user_id = me;   -- cascades to progress_log
  delete from queues    where user_id = me;

  for r in select * from jsonb_array_elements(coalesce(nullif(data->'queues', 'null'), '[]')) loop
    insert into queues (user_id, name, season, year, order_index)
    values (me, r->>'name', r->>'season', nullif(r->>'year', '')::integer,
            coalesce((r->>'order_index')::integer, 0));
  end loop;

  for r in select * from jsonb_array_elements(data->'anime') loop
    insert into anime (
      user_id, anilist_id, title, title_english, cover_image, banner_image, status, queue,
      progress, run, order_index, total_episodes, airing_day, info_url, watch_url, note,
      anilist_score, genres, description, season, season_year, format, updated_at)
    values (
      me, nullif(r->>'anilist_id', '')::integer, r->>'title', r->>'title_english',
      r->>'cover_image', r->>'banner_image',
      coalesce(r->>'status', 'WATCHING'), coalesce(r->>'queue', 'Other'),
      coalesce((r->>'progress')::integer, 0), coalesce((r->>'run')::integer, 1),
      coalesce((r->>'order_index')::integer, 0), nullif(r->>'total_episodes', '')::integer,
      r->>'airing_day', r->>'info_url', r->>'watch_url', r->>'note',
      nullif(r->>'anilist_score', '')::real,
      case when jsonb_typeof(r->'genres') = 'array' then r->'genres' else '[]' end,
      r->>'description', r->>'season', nullif(r->>'season_year', '')::integer, r->>'format',
      coalesce(nullif(r->>'updated_at', '')::timestamptz, now()))
    returning id into new_id;
    total := total + 1;
    if r->>'id' is not null then
      anime_ids := anime_ids || jsonb_build_object(r->>'id', new_id);
    end if;
  end loop;

  insert into progress_log (user_id, anime_id, episode, run, batch_size, logged_at)
  select me, (anime_ids->>(l->>'anime_id'))::uuid, (l->>'episode')::integer,
         coalesce((l->>'run')::integer, 1), coalesce((l->>'batch_size')::integer, 1),
         (l->>'logged_at')::timestamptz
  from jsonb_array_elements(coalesce(nullif(data->'progress_log', 'null'), '[]')) l
  where anime_ids ? (l->>'anime_id');

  for r in select * from jsonb_array_elements(coalesce(nullif(data->'tierlists', 'null'), '[]')) loop
    insert into tierlists (user_id, name) values (me, r->>'name') returning id into new_id;
    if r->>'id' is not null then
      list_ids := list_ids || jsonb_build_object(r->>'id', new_id);
    end if;
  end loop;

  insert into tierlist_entries (user_id, tierlist_id, anime_id, tier, position)
  select me, (list_ids->>(e->>'tierlist_id'))::uuid, (anime_ids->>(e->>'anime_id'))::uuid,
         e->>'tier', coalesce((e->>'position')::integer, 0)
  from jsonb_array_elements(coalesce(nullif(data->'tierlist_entries', 'null'), '[]')) e
  where list_ids ? (e->>'tierlist_id') and anime_ids ? (e->>'anime_id');

  return total;
end;
$$;

revoke execute on function public.import_backup(jsonb) from public, anon;
grant execute on function public.import_backup(jsonb) to authenticated;
