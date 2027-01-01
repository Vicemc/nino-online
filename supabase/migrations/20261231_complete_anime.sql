-- ============================================================================
-- Nino v4: own score, diary, smart queues, franchises and settings.
-- Run AFTER 20261228_progress_log_and_safe_backup.sql. Safe to re-run.
-- Only adds things: no existing row is changed or removed.
-- ============================================================================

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
