// Data layer backed by Supabase (Postgres + Auth + Row Level Security).
// Every row is scoped to the signed-in user automatically by RLS policies,
// and we also stamp user_id on insert. The public `api` object keeps the same
// shape the UI already calls, so components barely changed.

import { supabase } from './supabase.js'
import { searchAnime, getAnimeById } from './anilist.js'

async function uid() {
  const { data } = await supabase.auth.getUser()
  const id = data?.user?.id
  if (!id) throw new Error('Not signed in')
  return id
}

function unwrap({ data, error }) {
  if (error) throw new Error(error.message || String(error))
  return data
}

// AniList sometimes hands genres back as an array; the DB stores jsonb.
// Normalize so the rest of the app always sees a real array.
function normGenres(g) {
  if (Array.isArray(g)) return g
  if (typeof g === 'string') { try { return JSON.parse(g) } catch { return [] } }
  return []
}

function mapAnime(row) {
  if (!row) return row
  return { ...row, genres: normGenres(row.genres) }
}

export const api = {
  // ── Auth helpers ──────────────────────────────────────────────────────────
  getMe: async () => {
    const { data } = await supabase.auth.getUser()
    return data?.user
      ? { authenticated: true, viewer: { id: data.user.id, name: data.user.user_metadata?.name || data.user.email } }
      : { authenticated: false }
  },

  // ── Queues ────────────────────────────────────────────────────────────────
  getQueues: async () =>
    unwrap(await supabase.from('queues').select('*').order('order_index').order('name')),

  createQueue: async d => {
    const user_id = await uid()
    return unwrap(await supabase.from('queues').insert({
      user_id,
      name: String(d.name || '').trim(),
      season: d.season || null,
      year: d.year ? Number(d.year) : null,
      order_index: Number(d.order_index ?? 0) || 0,
    }).select().single())
  },

  updateQueue: async (name, d) => {
    // Renaming a queue must also move the anime that point at it by name.
    const patch = {
      name: d.name != null ? String(d.name).trim() : undefined,
      season: 'season' in d ? (d.season || null) : undefined,
      year: 'year' in d ? (d.year ? Number(d.year) : null) : undefined,
      order_index: 'order_index' in d ? Number(d.order_index ?? 0) || 0 : undefined,
      updated_at: new Date().toISOString(),
    }
    const updated = unwrap(
      await supabase.from('queues').update(patch).eq('name', name).select().single()
    )
    if (patch.name && patch.name !== name) {
      unwrap(await supabase.from('anime').update({ queue: patch.name }).eq('queue', name))
    }
    return updated
  },

  deleteQueue: async (name, fallback) => {
    // Move anime out of the deleted queue first, then remove it.
    const target = fallback || 'Other'
    unwrap(await supabase.from('anime').update({ queue: target }).eq('queue', name))
    unwrap(await supabase.from('queues').delete().eq('name', name))
    return { ok: true }
  },

  // ── Anime ─────────────────────────────────────────────────────────────────
  getAnime: async () => {
    const rows = unwrap(
      await supabase.from('anime').select('*').order('status').order('queue').order('order_index').order('title')
    )
    return rows.map(mapAnime)
  },

  createAnime: async d => {
    const user_id = await uid()
    // AniList reports an airing status (FINISHED, RELEASING, NOT_YET_RELEASED…)
    // that has nothing to do with our user-facing tabs (WATCHING/PAUSED/…).
    // Only accept a status that the UI actually shows; otherwise default to
    // WATCHING so a freshly added anime never lands in an invisible bucket.
    const UI_STATUSES = ['WATCHING', 'PAUSED', 'COMPLETED', 'DROPPED']
    const status = UI_STATUSES.includes(d.status) ? d.status : 'WATCHING'
    const row = {
      user_id,
      anilist_id: d.anilist_id ? Number(d.anilist_id) : null,
      title: String(d.title || '').trim(),
      title_english: d.title_english || null,
      cover_image: d.cover_image || null,
      banner_image: d.banner_image || null,
      status,
      queue: d.queue || 'Other',
      progress: Number(d.progress ?? 0) || 0,
      order_index: Number(d.order_index ?? 0) || 0,
      total_episodes: d.total_episodes ? Number(d.total_episodes) : null,
      airing_day: d.airing_day || null,
      info_url: d.info_url || null,
      watch_url: d.watch_url || null,
      note: d.note || null,
      anilist_score: d.anilist_score != null ? Number(d.anilist_score) : null,
      genres: normGenres(d.genres),
      description: d.description || null,
      season: d.season || null,
      season_year: d.season_year ? Number(d.season_year) : null,
      format: d.format || null,
    }
    const { data, error } = await supabase.from('anime').insert(row).select().single()
    if (error) {
      // Postgres unique_violation on (user_id, anilist_id): the user already
      // has this AniList entry. Show a friendly message instead of the raw
      // "duplicate key value violates unique constraint…" error.
      if (error.code === '23505' || /duplicate key|unique constraint/i.test(error.message || '')) {
        throw new Error('Esse anime já está na sua lista.')
      }
      throw new Error(error.message || String(error))
    }
    return mapAnime(data)
  },

  updateAnime: async (id, d) => {
    const patch = { ...d, updated_at: new Date().toISOString() }
    delete patch.id
    delete patch.user_id
    if ('genres' in patch) patch.genres = normGenres(patch.genres)
    return mapAnime(unwrap(await supabase.from('anime').update(patch).eq('id', id).select().single()))
  },

  deleteAnime: async id => {
    unwrap(await supabase.from('anime').delete().eq('id', id))
    return { ok: true }
  },

  // Increment episode (or set to a specific number) + auto-complete.
  watchAnime: async (id, progress) => {
    const current = mapAnime(unwrap(await supabase.from('anime').select('*').eq('id', id).single()))
    const next = progress == null ? Number(current.progress || 0) + 1 : Number(progress)
    const max = current.total_episodes ? Number(current.total_episodes) : next
    const clamped = Math.max(Number(current.progress || 0), Math.min(next, max))
    const status = current.total_episodes && clamped >= Number(current.total_episodes)
      ? 'COMPLETED'
      : current.status
    return api.updateAnime(id, { progress: clamped, status })
  },

  setStatus: async (id, status) => api.updateAnime(id, { status }),

  // ── AniList (direct from the browser) ───────────────────────────────────────
  searchAnilist: q => searchAnime(q),
  getAnilistInfo: id => getAnimeById(id),

  // ── Tierlists ───────────────────────────────────────────────────────────────
  getTierlists: async () =>
    unwrap(await supabase.from('tierlists').select('*').order('created_at')),

  createTierlist: async name => {
    const user_id = await uid()
    return unwrap(await supabase.from('tierlists').insert({ user_id, name: String(name).trim() }).select().single())
  },

  renameTierlist: async (id, name) =>
    unwrap(await supabase.from('tierlists')
      .update({ name: String(name).trim(), updated_at: new Date().toISOString() })
      .eq('id', id).select().single()),

  deleteTierlist: async id => {
    unwrap(await supabase.from('tierlists').delete().eq('id', id))
    return { ok: true }
  },

  getTierlistEntries: async id =>
    unwrap(await supabase.from('tierlist_entries').select('*').eq('tierlist_id', id).order('tier').order('position')),

  saveTierlistEntries: async (id, entries) => {
    const user_id = await uid()
    // Replace-all semantics, matching the old server behavior.
    unwrap(await supabase.from('tierlist_entries').delete().eq('tierlist_id', id))
    const rows = (entries || [])
      .filter(e => e.tier && e.tier !== 'unranked')
      .map(e => ({ user_id, tierlist_id: id, anime_id: e.anime_id, tier: e.tier, position: e.position ?? 0 }))
    if (rows.length) unwrap(await supabase.from('tierlist_entries').insert(rows))
    unwrap(await supabase.from('tierlists').update({ updated_at: new Date().toISOString() }).eq('id', id))
    return { ok: true }
  },

  // ── Stats (computed client-side from the user's rows) ────────────────────────
  getStats: async () => {
    const [anime, queues] = await Promise.all([api.getAnime(), api.getQueues()])
    const totalAnimes = anime.length
    const totalEps = anime.reduce((s, a) => s + (Number(a.progress) || 0), 0)
    const horasAssistidas = Math.round(totalEps * 24 / 60)
    const concluidos = anime.filter(a => a.status === 'COMPLETED').length
    const porFila = queues.map(q => ({
      name: q.name, season: q.season, year: q.year, order_index: q.order_index,
      total: anime.filter(a => a.queue === q.name).length,
    }))
    const genreCount = {}
    for (const a of anime) for (const g of normGenres(a.genres)) genreCount[g] = (genreCount[g] || 0) + 1
    const topGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([genre, count]) => ({ genre, count }))
    const recentlyAdded = [...anime]
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 6)
    return { totalAnimes, totalEps, horasAssistidas, concluidos, porFila, topGenres, recentlyAdded }
  },

  // ── Backup ───────────────────────────────────────────────────────────────────
  exportBackup: async () => {
    const [anime, queues, tierlists, tierlist_entries] = await Promise.all([
      api.getAnime(), api.getQueues(), api.getTierlists(),
      unwrap(await supabase.from('tierlist_entries').select('*')),
    ])
    const blob = new Blob(
      [JSON.stringify({ version: 4, exportedAt: new Date().toISOString(), anime, queues, tierlists, tierlist_entries }, null, 2)],
      { type: 'application/json' }
    )
    return blob
  },

  importBackup: async data => {
    const user_id = await uid()
    // Wipe this user's data, then re-insert from the backup, remapping ids.
    await supabase.from('tierlist_entries').delete().eq('user_id', user_id)
    await supabase.from('tierlists').delete().eq('user_id', user_id)
    await supabase.from('anime').delete().eq('user_id', user_id)
    await supabase.from('queues').delete().eq('user_id', user_id)

    for (const q of (data.queues || [])) {
      await supabase.from('queues').insert({
        user_id, name: q.name, season: q.season, year: q.year, order_index: q.order_index ?? 0,
      })
    }

    // Remap old anime ids -> new ids so tierlist entries still line up.
    const idMap = {}
    for (const a of (data.anime || [])) {
      const created = unwrap(await supabase.from('anime').insert({
        user_id, anilist_id: a.anilist_id ?? null, title: a.title, title_english: a.title_english,
        cover_image: a.cover_image, banner_image: a.banner_image, status: a.status || 'WATCHING',
        queue: a.queue || 'Other', progress: a.progress || 0, order_index: a.order_index || 0,
        total_episodes: a.total_episodes, airing_day: a.airing_day, info_url: a.info_url,
        watch_url: a.watch_url, note: a.note, anilist_score: a.anilist_score,
        genres: normGenres(a.genres), description: a.description, season: a.season,
        season_year: a.season_year, format: a.format,
      }).select('id').single())
      if (a.id != null) idMap[a.id] = created.id
    }

    const tlMap = {}
    for (const t of (data.tierlists || [])) {
      const created = unwrap(await supabase.from('tierlists').insert({ user_id, name: t.name }).select('id').single())
      if (t.id != null) tlMap[t.id] = created.id
    }
    for (const e of (data.tierlist_entries || [])) {
      const tlId = tlMap[e.tierlist_id]
      const anId = idMap[e.anime_id]
      if (tlId && anId) {
        await supabase.from('tierlist_entries').insert({
          user_id, tierlist_id: tlId, anime_id: anId, tier: e.tier, position: e.position || 0,
        })
      }
    }
    return { ok: true, count: (data.anime || []).length }
  },

  // ── Sign out (used by the sidebar) ──────────────────────────────────────────
  signOut: () => supabase.auth.signOut(),
}
