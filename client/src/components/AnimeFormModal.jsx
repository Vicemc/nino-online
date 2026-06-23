import React, { useState } from 'react'

const STATUS_TABS = [
  { value: 'WATCHING', label: 'Watching' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DROPPED', label: 'Dropped' },
]

const WEEK_DAYS = [
  'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Irregular / No fixed day'
]

function toForm(anime, queues) {
  const defaultQueue = queues.find(q => q.name === 'Other')?.name || queues[0]?.name || 'Other'
  if (!anime) return {
    title: '', cover_image: '', progress: 0, total_episodes: '',
    airing_day: '', note: '', status: 'WATCHING', queue: defaultQueue,
    order_index: 0, info_url: '', watch_url: ''
  }
  return {
    title: anime.title || '',
    cover_image: anime.cover_image || '',
    progress: anime.progress ?? 0,
    total_episodes: anime.total_episodes ?? '',
    airing_day: anime.airing_day || '',
    note: anime.note || '',
    status: anime.status || 'WATCHING',
    queue: anime.queue || defaultQueue,
    order_index: anime.order_index ?? 0,
    info_url: anime.info_url || '',
    watch_url: anime.watch_url || '',
  }
}

export function AnimeFormModal({ initialAnime, queues, onClose, onSave }) {
  const [form, setForm] = useState(() => toForm(initialAnime, queues))
  const [saving, setSaving] = useState(false)
  const isEditing = Boolean(initialAnime?.id)

  const upd = (f, v) => setForm(cur => ({ ...cur, [f]: v }))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave({
        ...form,
        progress: Number(form.progress) || 0,
        total_episodes: form.total_episodes === '' ? null : Number(form.total_episodes),
        order_index: Number(form.order_index) || 0,
      })
    } finally { setSaving(false) }
  }

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div>
          <h2>{isEditing ? 'Edit anime' : 'Add anime manually'}</h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4 }}>
            Everything is saved to your account. To add via AniList, use the "Search AniList" button.
          </p>
        </div>

        <label>
          Title *
          <input value={form.title} onChange={e => upd('title', e.target.value)} required placeholder="e.g. Naruto" />
        </label>

        <label>
          Image (URL)
          <input value={form.cover_image} onChange={e => upd('cover_image', e.target.value)} placeholder="https://..." />
        </label>

        <div className="form-grid-2">
          <label>
            Episodes watched
            <input type="number" min="0" value={form.progress} onChange={e => upd('progress', e.target.value)} />
          </label>
          <label>
            Total episodes
            <input type="number" min="0" value={form.total_episodes} onChange={e => upd('total_episodes', e.target.value)} placeholder="?" />
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Airing day
            <select value={form.airing_day} onChange={e => upd('airing_day', e.target.value)}>
              <option value="">Not set</option>
              {WEEK_DAYS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label>
            Status
            <select value={form.status} onChange={e => upd('status', e.target.value)}>
              {STATUS_TABS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Queue
            <select value={form.queue} onChange={e => upd('queue', e.target.value)}>
              {queues.map(q => <option key={q.name} value={q.name}>{q.name}</option>)}
            </select>
          </label>
          <label>
            Order
            <input type="number" min="0" value={form.order_index} onChange={e => upd('order_index', e.target.value)} />
          </label>
        </div>

        <label>
          Personal note
          <input value={form.note} onChange={e => upd('note', e.target.value)} placeholder="e.g. hyped, good, continue later..." />
        </label>

        <label>
          Info link (AniList etc.)
          <input value={form.info_url} onChange={e => upd('info_url', e.target.value)} placeholder="https://anilist.co/anime/..." />
        </label>

        <label>
          Watch link
          <input value={form.watch_url} onChange={e => upd('watch_url', e.target.value)} placeholder="Crunchyroll, Netflix, Prime..." />
        </label>

        <div className="modal-actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </div>
  )
}
