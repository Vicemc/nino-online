// Shared vocabulary and pure rules. No network and no React here.

export const STATUS = {
  WATCHING: 'Assistindo', PLANNING: 'Quero ver', PAUSED: 'Pausado', REPEATING: 'Revendo',
  COMPLETED: 'Completo', SKIMMED: 'Vi por cima', DROPPED: 'Abandonado',
}
export const ACTIVE = ['WATCHING', 'REPEATING']
export const isActive = a => ACTIVE.includes(a.status)

export const CRITERIA = {
  characters: 'Personagens', setting: 'Ambientação', story: 'Enredo', pacing: 'Ritmo',
  animation: 'Animação', sound: 'Som', enjoyment: 'Curtição',
}

// Stored in English since v1; only the label is translated.
export const WEEK_DAYS = {
  Sunday: 'Domingo', Monday: 'Segunda', Tuesday: 'Terça', Wednesday: 'Quarta', Thursday: 'Quinta',
  Friday: 'Sexta', Saturday: 'Sábado', 'Irregular / No fixed day': 'Irregular',
}
export const SEASONS = { WINTER: 'Inverno', SPRING: 'Primavera', SUMMER: 'Verão', FALL: 'Outono' }
export const seasonLabel = s => SEASONS[String(s || '').toUpperCase()] || s || ''

// ── Dates (local, never UTC: an episode at 22h belongs to today) ─────────────
export const dayKey = d => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
export const today = () => dayKey(Date.now())
export const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d }
export const daysSince = date => {
  const d = typeof date === 'string' && date.length === 10 ? new Date(`${date}T12:00:00`) : new Date(date)
  return Math.round((new Date(`${today()}T12:00:00`) - new Date(`${dayKey(d)}T12:00:00`)) / 864e5)
}
export const relativeDay = date => {
  const n = daysSince(date)
  if (n <= 0) return 'hoje'
  if (n === 1) return 'ontem'
  if (n < 60) return `há ${n} dias`
  if (n < 365) return `há ${Math.round(n / 30)} meses`
  return n < 730 ? 'há 1 ano' : `há ${Math.floor(n / 365)} anos`
}
export const formatDate = d => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })

// ── Numbers ──────────────────────────────────────────────────────────────────
const MINUTES_PER_EPISODE = 24
export const num = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
export const percent = a => a.total_episodes ? Math.round((a.progress || 0) / a.total_episodes * 100) : 0
export const remainingHours = a => a.total_episodes ? (a.total_episodes - (a.progress || 0)) * MINUTES_PER_EPISODE / 60 : null
export const progressText = a => `${a.progress || 0}${a.total_episodes ? ` / ${a.total_episodes}` : ''} ep.`

// ── Progress rules ───────────────────────────────────────────────────────────
// Everything that must change together when the episode count changes.
export function progressPatch(a, target) {
  const total = a.total_episodes || null
  const n = Math.max(0, total ? Math.min(target, total) : target)
  const patch = { progress: n }
  if (n > 0 && !a.progress && !a.started_on) patch.started_on = today()
  if (total && n >= total) {
    patch.status = 'COMPLETED'
    if (a.status !== 'COMPLETED') patch.finished_on = today()
  } else if (a.status === 'COMPLETED') {
    patch.status = 'WATCHING'
    patch.finished_on = null
  } else if (n > (a.progress || 0) && !isActive(a)) {
    patch.status = 'WATCHING'
  }
  return patch
}

export function statusPatch(a, status) {
  if (status === 'COMPLETED') {
    return a.total_episodes ? { ...progressPatch(a, a.total_episodes), status } : { status, finished_on: today() }
  }
  // The database keeps the previous run when a finished title goes back to zero.
  if (status === 'REPEATING') return { status, progress: 0, started_on: today(), finished_on: null }
  return a.status === 'COMPLETED' ? { status, finished_on: null } : { status }
}

// ── Sorting ──────────────────────────────────────────────────────────────────
export const SORTS = {
  order: ['Ordem da fila', (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0) || a.title.localeCompare(b.title)],
  recent: ['Atividade recente', (a, b) => new Date(b.updated_at) - new Date(a.updated_at)],
  stalled: ['Mais tempo parado', (a, b) => new Date(a.updated_at) - new Date(b.updated_at)],
  title: ['Título', (a, b) => a.title.localeCompare(b.title)],
  my_score: ['Minha nota', (a, b) => (b.my_score || 0) - (a.my_score || 0)],
  anilist: ['Nota AniList', (a, b) => (b.anilist_score || 0) - (a.anilist_score || 0)],
  progress: ['Progresso', (a, b) => percent(b) - percent(a)],
  year: ['Ano', (a, b) => (b.season_year || 0) - (a.season_year || 0)],
}

// ── Smart queues ─────────────────────────────────────────────────────────────
// kind decides the operators and the value input. `get` returning null means
// "unknown", which never matches a number rule.
export const FIELDS = {
  status: { label: 'Status', kind: 'status', get: a => a.status },
  my_score: { label: 'Minha nota', kind: 'number', get: a => a.my_score },
  anilist_score: { label: 'Nota AniList', kind: 'number', get: a => a.anilist_score },
  genre: { label: 'Gênero', kind: 'genre', get: a => a.genres || [] },
  percent: { label: 'Progresso (%)', kind: 'number', get: a => a.total_episodes ? percent(a) : null },
  hours_left: { label: 'Horas restantes', kind: 'number', get: remainingHours },
  idle: { label: 'Dias parado', kind: 'number', get: a => daysSince(a.updated_at) },
  total: { label: 'Total de episódios', kind: 'number', get: a => a.total_episodes },
  year: { label: 'Ano', kind: 'number', get: a => a.season_year },
  studio: { label: 'Estúdio', kind: 'text', get: a => a.studio || '' },
  queue: { label: 'Fila', kind: 'queue', get: a => a.queue },
}
const IS = { is: 'é', not: 'não é' }
const HAS = { has: 'contém', hasnt: 'não contém' }
export const OPERATORS = {
  number: { gte: 'no mínimo', lte: 'no máximo', is: 'é' },
  status: IS, queue: IS, genre: HAS, text: HAS,
}

export function matchesRule(a, { field, op, value }) {
  const f = FIELDS[field]
  if (!f) return false
  const v = f.get(a)
  if (f.kind === 'number') {
    if (v == null || value === '' || value == null) return false
    const n = Number(value)
    return op === 'gte' ? v >= n : op === 'lte' ? v <= n : Number(v) === n
  }
  const want = String(value ?? '').toLowerCase()
  const has = Array.isArray(v)
    ? v.some(x => x.toLowerCase() === want)
    : f.kind === 'text' ? v.toLowerCase().includes(want) : String(v).toLowerCase() === want
  return op === 'not' || op === 'hasnt' ? !has : has
}

export function smartItems(q, anime) {
  const test = a => q.match_all ? q.rules.every(r => matchesRule(a, r)) : q.rules.some(r => matchesRule(a, r))
  return anime.filter(a => !q.rules.length || test(a)).sort((SORTS[q.sort] || SORTS.recent)[1])
}

export const STARTER_SMART_QUEUES = [
  { name: 'Quase no fim', match_all: true, sort: 'progress', rules: [{ field: 'percent', op: 'gte', value: 60 }, { field: 'status', op: 'is', value: 'WATCHING' }] },
  { name: 'Paradas há 30 dias', match_all: true, sort: 'stalled', rules: [{ field: 'idle', op: 'gte', value: 30 }, { field: 'status', op: 'is', value: 'WATCHING' }] },
  { name: 'Maratona de fim de semana', match_all: true, sort: 'anilist', rules: [{ field: 'status', op: 'is', value: 'PLANNING' }, { field: 'hours_left', op: 'lte', value: 11 }] },
]

// ── Franchises ───────────────────────────────────────────────────────────────
// Groups the library by AniList relations. Seasons that are related to something
// in the library but are not in it show up as missing.
export function franchises(anime) {
  const nodes = new Map()
  for (const a of anime) if (a.anilist_id) nodes.set(a.anilist_id, { id: a.anilist_id, item: a, title: a.title, season_year: a.season_year, format: a.format, total_episodes: a.total_episodes, cover_image: a.cover_image })
  const links = []
  for (const a of anime) for (const r of a.anilist_id ? a.relations || [] : []) {
    if (!nodes.has(r.id)) nodes.set(r.id, { ...r, item: null })
    links.push([a.anilist_id, r.id])
  }
  const root = new Map([...nodes.keys()].map(k => [k, k]))
  const find = k => { while (root.get(k) !== k) k = root.get(k); return k }
  for (const [a, b] of links) root.set(find(a), find(b))
  const groups = new Map()
  for (const n of nodes.values()) {
    const k = find(n.id)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(n)
  }
  return [...groups.values()].filter(g => g.length > 1).map(g => {
    // Unannounced entries have no year: they go last.
    const entries = g.sort((a, b) => (a.season_year || 9999) - (b.season_year || 9999) || a.id - b.id)
    const main = entries.find(e => e.item) || entries[0]
    return {
      key: main.id, name: main.title, entries,
      done: entries.filter(e => e.item?.status === 'COMPLETED').length,
      missing: entries.filter(e => !e.item).length,
      next: nextInFranchise(entries),
    }
  }).sort((a, b) => a.name.localeCompare(b.name))
}

// The first TV season/movie after the last finished one, if it isn't started yet.
function nextInFranchise(entries) {
  const last = entries.findLastIndex(e => e.item?.status === 'COMPLETED')
  if (last < 0) return null
  const e = entries.slice(last + 1).find(e => e.season_year && !['SPECIAL', 'MUSIC', 'OVA'].includes(e.format))
  return e && (!e.item || e.item.status === 'PLANNING') ? e : null
}

// ── Streak ───────────────────────────────────────────────────────────────────
export function streak(log) {
  const days = new Set(log.map(l => dayKey(l.logged_at)))
  let current = 0
  // Today without an episode yet does not break the streak.
  for (let i = days.has(today()) ? 0 : 1; days.has(dayKey(daysAgo(i))); i++) current++
  let best = 0, run = 0, previous = null
  for (const d of [...days].sort()) {
    run = previous && Math.round((new Date(`${d}T12:00:00`) - new Date(`${previous}T12:00:00`)) / 864e5) === 1 ? run + 1 : 1
    best = Math.max(best, run)
    previous = d
  }
  return { current, best, days }
}
