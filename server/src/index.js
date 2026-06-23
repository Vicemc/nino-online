import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import {
  createAnime, createQueue, createTierlist, deleteAnime, deleteQueue, deleteTierlist,
  exportAll, getAnime, getStats, getTierlist, getTierlistEntries,
  importAll, listAnime, listQueues, listTierlists, normalizeStatus,
  renameTierlist, saveTierlistEntries, updateAnime, updateQueue, watchAnime
} from './db.js';
import { getAnimeById, searchAnime } from './anilist.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '20mb' }));

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ─── Health ──────────────────────────────────────────────────────────────────
app.get('/api/me', (req, res) => {
  res.json({ authenticated: true, offline: true, viewer: { id: 'local', name: process.env.LOCAL_USER_NAME || 'Nino' } });
});

// ─── Queues ──────────────────────────────────────────────────────────────────
app.get('/api/queues', (req, res) => res.json(listQueues()));

app.post('/api/queues', wrap(async (req, res) => {
  res.status(201).json(createQueue(req.body));
}));

app.patch('/api/queues/:name', wrap(async (req, res) => {
  const q = updateQueue(req.params.name, req.body);
  if (!q) return res.status(404).json({ error: 'queue_not_found' });
  res.json(q);
}));

app.delete('/api/queues/:name', wrap(async (req, res) => {
  const ok = deleteQueue(req.params.name, req.body?.fallback_queue);
  if (!ok) return res.status(404).json({ error: 'queue_not_found' });
  res.json({ ok: true });
}));

// ─── Anime CRUD ──────────────────────────────────────────────────────────────
app.get('/api/anime', (req, res) => {
  res.json(listAnime({ status: req.query.status }));
});

app.get('/api/anime/:id', (req, res) => {
  const a = getAnime(req.params.id);
  if (!a) return res.status(404).json({ error: 'anime_not_found' });
  res.json(a);
});

app.post('/api/anime', wrap(async (req, res) => {
  res.status(201).json(createAnime(req.body));
}));

app.patch('/api/anime/:id', wrap(async (req, res) => {
  const a = updateAnime(req.params.id, req.body);
  if (!a) return res.status(404).json({ error: 'anime_not_found' });
  res.json(a);
}));

app.put('/api/anime/:id', wrap(async (req, res) => {
  const a = updateAnime(req.params.id, req.body);
  if (!a) return res.status(404).json({ error: 'anime_not_found' });
  res.json(a);
}));

app.delete('/api/anime/:id', (req, res) => {
  const ok = deleteAnime(req.params.id);
  if (!ok) return res.status(404).json({ error: 'anime_not_found' });
  res.json({ ok: true });
});

// ─── Watch (increment episode + auto-complete) ────────────────────────────────
app.post('/api/anime/:id/watch', wrap(async (req, res) => {
  const a = watchAnime(req.params.id, req.body?.progress);
  if (!a) return res.status(404).json({ error: 'anime_not_found' });
  res.json(a);
}));

app.post('/api/anime/:id/status', wrap(async (req, res) => {
  const current = getAnime(req.params.id);
  if (!current) return res.status(404).json({ error: 'anime_not_found' });
  res.json(updateAnime(req.params.id, { ...current, status: normalizeStatus(req.body.status) }));
}));

// ─── AniList ──────────────────────────────────────────────────────────────────
app.get('/api/anilist/search', wrap(async (req, res) => {
  const q = req.query.q;
  if (!q || q.trim().length < 2) return res.json([]);
  res.json(await searchAnime(q));
}));

app.get('/api/anilist/:id', wrap(async (req, res) => {
  const data = await getAnimeById(req.params.id);
  if (!data) return res.status(404).json({ error: 'not_found' });
  res.json(data);
}));

// ─── Tierlists ────────────────────────────────────────────────────────────────
app.get('/api/tierlists', (req, res) => res.json(listTierlists()));

app.post('/api/tierlists', wrap(async (req, res) => {
  res.status(201).json(createTierlist(req.body.name));
}));

app.patch('/api/tierlists/:id', wrap(async (req, res) => {
  const t = renameTierlist(req.params.id, req.body.name);
  if (!t) return res.status(404).json({ error: 'tierlist_not_found' });
  res.json(t);
}));

app.delete('/api/tierlists/:id', (req, res) => {
  const ok = deleteTierlist(req.params.id);
  if (!ok) return res.status(404).json({ error: 'tierlist_not_found' });
  res.json({ ok: true });
});

app.get('/api/tierlists/:id/entries', (req, res) => {
  const t = getTierlist(req.params.id);
  if (!t) return res.status(404).json({ error: 'tierlist_not_found' });
  res.json(getTierlistEntries(req.params.id));
});

app.post('/api/tierlists/:id/entries', wrap(async (req, res) => {
  const t = getTierlist(req.params.id);
  if (!t) return res.status(404).json({ error: 'tierlist_not_found' });
  saveTierlistEntries(req.params.id, req.body.entries || []);
  res.json({ ok: true });
}));

// ─── Stats ────────────────────────────────────────────────────────────────────
app.get('/api/stats', (req, res) => res.json(getStats()));

// ─── Backup ───────────────────────────────────────────────────────────────────
app.get('/api/backup/export', (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="nino-backup.json"');
  res.json(exportAll());
});

app.post('/api/backup/import', wrap(async (req, res) => {
  if (!req.body?.version || !req.body?.anime) return res.status(400).json({ error: 'invalid_backup' });
  importAll(req.body);
  res.json({ ok: true, count: req.body.anime.length });
}));

// ─── Error handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  const msg = String(err.message || err);
  const status = ['required', 'exists', 'cannot_delete'].some(s => msg.includes(s)) ? 400 : 500;
  res.status(status).json({ error: 'internal_error', message: msg });
});

app.listen(PORT, () => {
  console.log(`\n  Nino v2 rodando em http://localhost:${PORT}\n`);
});
