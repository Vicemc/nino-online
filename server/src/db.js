import Database from 'better-sqlite3';

export const db = new Database(process.env.DB_PATH || 'nino.db');
db.pragma('journal_mode = WAL');

export const now = () => Math.floor(Date.now() / 1000);

const DEFAULT_QUEUES = [
  { name: 'Akiofeira', season: null, year: null, order_index: 0 },
  { name: 'Emiliafeira', season: null, year: null, order_index: 1 },
  { name: 'Outros', season: null, year: null, order_index: 2 }
];

export const STATUSES = ['WATCHING', 'PAUSED', 'COMPLETED', 'DROPPED'];
export const SEASONS = ['Inverno', 'Primavera', 'Verão', 'Outono'];

function columnExists(table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some(r => r.name === column);
}
function addColumnIfMissing(table, column, definition) {
  if (!columnExists(table, column)) {
    db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS anime (
    anilist_id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    title_english TEXT,
    cover_image TEXT,
    banner_image TEXT,
    status TEXT NOT NULL DEFAULT 'WATCHING',
    queue TEXT NOT NULL DEFAULT 'Outros',
    progress INTEGER NOT NULL DEFAULT 0,
    order_index INTEGER NOT NULL DEFAULT 0,
    total_episodes INTEGER,
    airing_day TEXT,
    info_url TEXT,
    watch_url TEXT,
    note TEXT,
    anilist_score REAL,
    genres TEXT DEFAULT '[]',
    description TEXT,
    season TEXT,
    season_year INTEGER,
    format TEXT,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS queues (
    name TEXT PRIMARY KEY,
    season TEXT,
    year INTEGER,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tierlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tierlist_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tierlist_id INTEGER NOT NULL,
    anime_id INTEGER NOT NULL,
    tier TEXT NOT NULL DEFAULT 'unranked',
    position INTEGER DEFAULT 0,
    FOREIGN KEY (tierlist_id) REFERENCES tierlists(id) ON DELETE CASCADE,
    FOREIGN KEY (anime_id) REFERENCES anime(anilist_id) ON DELETE CASCADE,
    UNIQUE(tierlist_id, anime_id)
  );
`);

// Migrate columns that might not exist on older DBs
addColumnIfMissing('anime', 'title_english', 'TEXT');
addColumnIfMissing('anime', 'banner_image', 'TEXT');
addColumnIfMissing('anime', 'anilist_score', 'REAL');
addColumnIfMissing('anime', 'genres', "TEXT DEFAULT '[]'");
addColumnIfMissing('anime', 'description', 'TEXT');
addColumnIfMissing('anime', 'season', 'TEXT');
addColumnIfMissing('anime', 'season_year', 'INTEGER');
addColumnIfMissing('anime', 'format', 'TEXT');
addColumnIfMissing('anime', 'queue', "TEXT NOT NULL DEFAULT 'Outros'");
addColumnIfMissing('anime', 'progress', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('anime', 'order_index', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('anime', 'total_episodes', 'INTEGER');
addColumnIfMissing('anime', 'airing_day', 'TEXT');
addColumnIfMissing('anime', 'info_url', 'TEXT');
addColumnIfMissing('anime', 'watch_url', 'TEXT');
addColumnIfMissing('anime', 'note', 'TEXT');

seedDefaultQueues();
importExistingAnimeQueues();

// Status migration from old builds
try {
  db.prepare("UPDATE anime SET status = 'WATCHING' WHERE status = 'CURRENT'").run();
} catch {}

function seedDefaultQueues() {
  const count = db.prepare('SELECT COUNT(*) AS count FROM queues').get().count;
  if (count > 0) return;
  const insert = db.prepare(`
    INSERT INTO queues (name, season, year, order_index, created_at, updated_at)
    VALUES (@name, @season, @year, @order_index, @created_at, @updated_at)
  `);
  const timestamp = now();
  for (const queue of DEFAULT_QUEUES) {
    insert.run({ ...queue, created_at: timestamp, updated_at: timestamp });
  }
}

function importExistingAnimeQueues() {
  const existingQueues = new Set(listQueues().map(q => q.name));
  const animeQueues = db.prepare(`SELECT DISTINCT queue FROM anime WHERE queue IS NOT NULL AND TRIM(queue) != ''`).all();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO queues (name, season, year, order_index, created_at, updated_at)
    VALUES (@name, NULL, NULL, @order_index, @created_at, @updated_at)
  `);
  let nextIndex = existingQueues.size;
  const timestamp = now();
  for (const row of animeQueues) {
    const name = String(row.queue || '').trim();
    if (!name || existingQueues.has(name)) continue;
    insert.run({ name, order_index: nextIndex++, created_at: timestamp, updated_at: timestamp });
    existingQueues.add(name);
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function normalizeStatus(status) {
  const n = String(status || 'WATCHING').toUpperCase();
  return STATUSES.includes(n) ? n : 'WATCHING';
}

export function normalizeQueue(queue) {
  const name = String(queue || '').trim();
  if (!name) return getDefaultQueueName();
  const exists = db.prepare('SELECT 1 FROM queues WHERE name = ?').get(name);
  return exists ? name : getDefaultQueueName();
}

export function getDefaultQueueName() {
  const outros = db.prepare('SELECT name FROM queues WHERE name = ?').get('Outros');
  if (outros) return 'Outros';
  const first = db.prepare('SELECT name FROM queues ORDER BY order_index, name LIMIT 1').get();
  return first?.name || 'Outros';
}

function nullableString(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

// ─── Queues ───────────────────────────────────────────────────────────────────

export function listQueues() {
  return db.prepare('SELECT * FROM queues ORDER BY order_index, name').all();
}

export function getQueue(name) {
  return db.prepare('SELECT * FROM queues WHERE name = ?').get(String(name || '').trim());
}

export function createQueue(payload) {
  const data = sanitizeQueuePayload(payload);
  if (!data.name) throw new Error('queue_name_required');
  if (getQueue(data.name)) throw new Error('queue_already_exists');
  const timestamp = now();
  db.prepare(`
    INSERT INTO queues (name, season, year, order_index, created_at, updated_at)
    VALUES (@name, @season, @year, @order_index, @created_at, @updated_at)
  `).run({ ...data, created_at: timestamp, updated_at: timestamp });
  return getQueue(data.name);
}

export function updateQueue(name, payload) {
  const current = getQueue(name);
  if (!current) return null;
  const data = sanitizeQueuePayload({ ...current, ...payload });
  if (!data.name) throw new Error('queue_name_required');
  if (data.name !== current.name && getQueue(data.name)) throw new Error('queue_already_exists');
  db.transaction(() => {
    db.prepare(`
      UPDATE queues SET name=@name, season=@season, year=@year, order_index=@order_index, updated_at=@updated_at
      WHERE name=@old_name
    `).run({ ...data, old_name: current.name, updated_at: now() });
    if (data.name !== current.name) {
      db.prepare('UPDATE anime SET queue=? WHERE queue=?').run(data.name, current.name);
    }
  })();
  return getQueue(data.name);
}

export function deleteQueue(name, fallbackQueueName) {
  const current = getQueue(name);
  if (!current) return false;
  const remaining = listQueues().filter(q => q.name !== current.name);
  if (remaining.length === 0) throw new Error('cannot_delete_last_queue');
  const fallback = remaining.find(q => q.name === fallbackQueueName)?.name
    || remaining.find(q => q.name === 'Outros')?.name
    || remaining[0].name;
  db.transaction(() => {
    db.prepare('UPDATE anime SET queue=? WHERE queue=?').run(fallback, current.name);
    db.prepare('DELETE FROM queues WHERE name=?').run(current.name);
  })();
  return true;
}

function sanitizeQueuePayload(payload) {
  const rawSeason = nullableString(payload.season);
  const year = payload.year === '' || payload.year == null ? null : Number(payload.year);
  return {
    name: String(payload.name || '').trim(),
    season: rawSeason && SEASONS.includes(rawSeason) ? rawSeason : null,
    year: year && year >= 2020 ? year : null,
    order_index: Number(payload.order_index ?? 0) || 0
  };
}

// ─── Anime ────────────────────────────────────────────────────────────────────

export function listAnime({ status } = {}) {
  if (status) {
    return db.prepare('SELECT * FROM anime WHERE status=? ORDER BY queue, order_index, title').all(normalizeStatus(status));
  }
  return db.prepare('SELECT * FROM anime ORDER BY status, queue, order_index, title').all();
}

export function getAnime(id) {
  return db.prepare('SELECT * FROM anime WHERE anilist_id=?').get(Number(id));
}

export function createAnime(payload) {
  const data = sanitizeAnimePayload(payload);
  if (!data.title) throw new Error('title_required');

  // If anilist_id provided (from AniList search), use it; otherwise let SQLite autoincrement via rowid trick
  const anilistId = payload.anilist_id ? Number(payload.anilist_id) : null;

  if (anilistId) {
    // Check if already exists
    const existing = getAnime(anilistId);
    if (existing) throw new Error('anime_already_exists');
    db.prepare(`
      INSERT INTO anime (anilist_id, title, title_english, cover_image, banner_image, status, queue, progress,
        order_index, total_episodes, airing_day, info_url, watch_url, note,
        anilist_score, genres, description, season, season_year, format, updated_at)
      VALUES (@anilist_id, @title, @title_english, @cover_image, @banner_image, @status, @queue, @progress,
        @order_index, @total_episodes, @airing_day, @info_url, @watch_url, @note,
        @anilist_score, @genres, @description, @season, @season_year, @format, @updated_at)
    `).run({ ...data, anilist_id: anilistId, updated_at: now() });
    return getAnime(anilistId);
  } else {
    // Manual entry: use a large negative number range to avoid collision with real AniList IDs
    const result = db.prepare(`
      INSERT INTO anime (title, title_english, cover_image, banner_image, status, queue, progress,
        order_index, total_episodes, airing_day, info_url, watch_url, note,
        anilist_score, genres, description, season, season_year, format, updated_at)
      VALUES (@title, @title_english, @cover_image, @banner_image, @status, @queue, @progress,
        @order_index, @total_episodes, @airing_day, @info_url, @watch_url, @note,
        @anilist_score, @genres, @description, @season, @season_year, @format, @updated_at)
    `).run({ ...data, updated_at: now() });
    return getAnime(result.lastInsertRowid);
  }
}

export function updateAnime(id, payload) {
  const current = getAnime(id);
  if (!current) return null;
  const data = sanitizeAnimePayload({ ...current, ...payload });
  db.prepare(`
    UPDATE anime SET
      title=@title, title_english=@title_english, cover_image=@cover_image, banner_image=@banner_image,
      status=@status, queue=@queue, progress=@progress, order_index=@order_index,
      total_episodes=@total_episodes, airing_day=@airing_day, info_url=@info_url,
      watch_url=@watch_url, note=@note, anilist_score=@anilist_score, genres=@genres,
      description=@description, season=@season, season_year=@season_year, format=@format,
      updated_at=@updated_at
    WHERE anilist_id=@id
  `).run({ ...data, id: Number(id), updated_at: now() });
  return getAnime(id);
}

export function deleteAnime(id) {
  return db.prepare('DELETE FROM anime WHERE anilist_id=?').run(Number(id)).changes > 0;
}

export function watchAnime(id, requestedProgress) {
  const current = getAnime(id);
  if (!current) return null;
  const nextProgress = requestedProgress == null
    ? Number(current.progress || 0) + 1
    : Number(requestedProgress);
  const maxProgress = current.total_episodes ? Number(current.total_episodes) : nextProgress;
  const progress = Math.max(Number(current.progress || 0), Math.min(nextProgress, maxProgress));
  const status = current.total_episodes && progress >= Number(current.total_episodes)
    ? 'COMPLETED'
    : normalizeStatus(current.status);
  return updateAnime(id, { ...current, progress, status });
}

export function sanitizeAnimePayload(payload) {
  const progress = Math.max(0, Number(payload.progress ?? 0) || 0);
  const rawTotal = payload.total_episodes === '' || payload.total_episodes == null
    ? null : Math.max(0, Number(payload.total_episodes) || 0);
  return {
    title: String(payload.title || '').trim(),
    title_english: nullableString(payload.title_english),
    cover_image: nullableString(payload.cover_image),
    banner_image: nullableString(payload.banner_image),
    status: normalizeStatus(payload.status),
    queue: normalizeQueue(payload.queue),
    progress,
    order_index: Number(payload.order_index ?? 0) || 0,
    total_episodes: rawTotal,
    airing_day: nullableString(payload.airing_day),
    info_url: nullableString(payload.info_url),
    watch_url: nullableString(payload.watch_url),
    note: nullableString(payload.note),
    anilist_score: payload.anilist_score != null ? Number(payload.anilist_score) || null : null,
    genres: payload.genres || '[]',
    description: nullableString(payload.description),
    season: nullableString(payload.season),
    season_year: payload.season_year ? Number(payload.season_year) || null : null,
    format: nullableString(payload.format),
  };
}

// ─── Tierlists ────────────────────────────────────────────────────────────────

export function listTierlists() {
  return db.prepare('SELECT * FROM tierlists ORDER BY created_at').all();
}

export function getTierlist(id) {
  return db.prepare('SELECT * FROM tierlists WHERE id=?').get(Number(id));
}

export function createTierlist(name) {
  if (!name?.trim()) throw new Error('tierlist_name_required');
  const timestamp = now();
  const result = db.prepare(
    'INSERT INTO tierlists (name, created_at, updated_at) VALUES (?, ?, ?)'
  ).run(name.trim(), timestamp, timestamp);
  return getTierlist(result.lastInsertRowid);
}

export function renameTierlist(id, name) {
  if (!name?.trim()) throw new Error('tierlist_name_required');
  db.prepare('UPDATE tierlists SET name=?, updated_at=? WHERE id=?').run(name.trim(), now(), Number(id));
  return getTierlist(id);
}

export function deleteTierlist(id) {
  db.prepare('DELETE FROM tierlist_entries WHERE tierlist_id=?').run(Number(id));
  return db.prepare('DELETE FROM tierlists WHERE id=?').run(Number(id)).changes > 0;
}

export function getTierlistEntries(tierlistId) {
  return db.prepare(`
    SELECT te.*, a.title, a.title_english, a.cover_image, a.anilist_score, a.genres, a.total_episodes, a.progress
    FROM tierlist_entries te
    JOIN anime a ON a.anilist_id = te.anime_id
    WHERE te.tierlist_id=?
    ORDER BY te.tier, te.position
  `).all(Number(tierlistId));
}

export function saveTierlistEntries(tierlistId, entries) {
  // entries = [{anime_id, tier, position}]
  const upsert = db.prepare(`
    INSERT INTO tierlist_entries (tierlist_id, anime_id, tier, position)
    VALUES (@tierlist_id, @anime_id, @tier, @position)
    ON CONFLICT(tierlist_id, anime_id) DO UPDATE SET tier=excluded.tier, position=excluded.position
  `);
  const deleteEntry = db.prepare('DELETE FROM tierlist_entries WHERE tierlist_id=? AND anime_id=?');

  db.transaction(() => {
    // Delete all existing for this tierlist then re-insert
    db.prepare('DELETE FROM tierlist_entries WHERE tierlist_id=?').run(Number(tierlistId));
    for (const e of entries) {
      if (e.tier && e.tier !== 'unranked') {
        upsert.run({ tierlist_id: Number(tierlistId), anime_id: Number(e.anime_id), tier: e.tier, position: e.position ?? 0 });
      }
    }
    db.prepare('UPDATE tierlists SET updated_at=? WHERE id=?').run(now(), Number(tierlistId));
  })();
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export function getStats() {
  const totalAnimes = db.prepare('SELECT COUNT(*) as n FROM anime').get().n;
  const totalEps = db.prepare('SELECT SUM(progress) as n FROM anime').get().n || 0;
  const horasAssistidas = Math.round(totalEps * 24 / 60);
  const concluidos = db.prepare("SELECT COUNT(*) as n FROM anime WHERE status='COMPLETED'").get().n;

  const porFila = db.prepare(`
    SELECT q.name, q.season, q.year, q.order_index, COUNT(a.anilist_id) as total
    FROM queues q LEFT JOIN anime a ON a.queue=q.name
    GROUP BY q.name ORDER BY q.order_index
  `).all();

  const genresRaw = db.prepare("SELECT genres FROM anime WHERE genres IS NOT NULL AND genres != '[]'").all();
  const genreCount = {};
  for (const row of genresRaw) {
    try { for (const g of JSON.parse(row.genres)) genreCount[g] = (genreCount[g] || 0) + 1; } catch {}
  }
  const topGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([genre, count]) => ({ genre, count }));

  const recentlyAdded = db.prepare(
    'SELECT anilist_id, title, cover_image, updated_at FROM anime ORDER BY updated_at DESC LIMIT 6'
  ).all();

  return { totalAnimes, totalEps, horasAssistidas, concluidos, porFila, topGenres, recentlyAdded };
}

// ─── Backup ───────────────────────────────────────────────────────────────────

export function exportAll() {
  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    anime: db.prepare('SELECT * FROM anime').all(),
    queues: db.prepare('SELECT * FROM queues').all(),
    tierlists: db.prepare('SELECT * FROM tierlists').all(),
    tierlist_entries: db.prepare('SELECT * FROM tierlist_entries').all(),
  };
}

export function importAll({ anime, queues, tierlists, tierlist_entries }) {
  db.transaction(() => {
    db.prepare('DELETE FROM tierlist_entries').run();
    db.prepare('DELETE FROM tierlists').run();
    db.prepare('DELETE FROM anime').run();
    db.prepare('DELETE FROM queues').run();

    const ts = now();
    for (const q of (queues || [])) {
      db.prepare(`INSERT OR REPLACE INTO queues (name, season, year, order_index, created_at, updated_at) VALUES (?,?,?,?,?,?)`)
        .run(q.name, q.season, q.year, q.order_index, q.created_at || ts, q.updated_at || ts);
    }
    for (const a of (anime || [])) {
      db.prepare(`INSERT OR REPLACE INTO anime (anilist_id, title, title_english, cover_image, banner_image, status, queue, progress, order_index, total_episodes, airing_day, info_url, watch_url, note, anilist_score, genres, description, season, season_year, format, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(a.anilist_id, a.title, a.title_english, a.cover_image, a.banner_image, a.status||'WATCHING', a.queue||'Outros', a.progress||0, a.order_index||0, a.total_episodes, a.airing_day, a.info_url, a.watch_url, a.note, a.anilist_score, a.genres||'[]', a.description, a.season, a.season_year, a.format, a.updated_at||ts);
    }
    for (const t of (tierlists || [])) {
      db.prepare('INSERT OR REPLACE INTO tierlists (id, name, created_at, updated_at) VALUES (?,?,?,?)')
        .run(t.id, t.name, t.created_at||ts, t.updated_at||ts);
    }
    for (const e of (tierlist_entries || [])) {
      db.prepare('INSERT OR IGNORE INTO tierlist_entries (tierlist_id, anime_id, tier, position) VALUES (?,?,?,?)')
        .run(e.tierlist_id, e.anime_id, e.tier, e.position||0);
    }
  })();
}
