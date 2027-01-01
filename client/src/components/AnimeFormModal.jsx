import React, { useState } from 'react'

import { STATUS, WEEK_DAYS } from '../lib.js'
import { useEscape } from './ui.jsx'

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
  const [error, setError] = useState('')
  useEscape(onClose)
  const isEditing = Boolean(initialAnime?.id)

  const upd = (f, v) => setForm(cur => ({ ...cur, [f]: v }))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({
        ...form,
        progress: Number(form.progress) || 0,
        total_episodes: form.total_episodes === '' ? null : Number(form.total_episodes),
        order_index: Number(form.order_index) || 0,
      })
    } catch (err) { setError(err.message) } finally { setSaving(false) }
  }

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div>
          <h2>{isEditing ? 'Editar anime' : 'Adicionar manualmente'}</h2>
        </div>

        {error && <p className="error">{error}</p>}

        <label>
          Título
          <input value={form.title} onChange={e => upd('title', e.target.value)} required placeholder="Ex.: Naruto" />
        </label>

        <label>
          Capa (link da imagem)
          <input value={form.cover_image} onChange={e => upd('cover_image', e.target.value)} placeholder="https://..." />
        </label>

        <div className="form-grid-2">
          <label>
            Episódios vistos
            <input type="number" min="0" value={form.progress} onChange={e => upd('progress', e.target.value)} />
          </label>
          <label>
            Total de episódios
            <input type="number" min="0" value={form.total_episodes} onChange={e => upd('total_episodes', e.target.value)} placeholder="?" />
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Dia da semana
            <select value={form.airing_day} onChange={e => upd('airing_day', e.target.value)}>
              <option value="">Nenhum</option>
              {Object.entries(WEEK_DAYS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>
            Status
            <select value={form.status} onChange={e => upd('status', e.target.value)}>
              {Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>

        <div className="form-grid-2">
          <label>
            Fila
            <select value={form.queue} onChange={e => upd('queue', e.target.value)}>
              {queues.map(q => <option key={q.name} value={q.name}>{q.name}</option>)}
            </select>
          </label>
          <label>
            Ordem
            <input type="number" min="0" value={form.order_index} onChange={e => upd('order_index', e.target.value)} />
          </label>
        </div>

        <label>
          Observação
          <input value={form.note} onChange={e => upd('note', e.target.value)} />
        </label>

        <label>
          Link da ficha
          <input value={form.info_url} onChange={e => upd('info_url', e.target.value)} placeholder="https://anilist.co/anime/..." />
        </label>

        <label>
          Onde assistir (link)
          <input value={form.watch_url} onChange={e => upd('watch_url', e.target.value)} placeholder="https://..." />
        </label>

        <div className="modal-actions">
          <button type="button" onClick={onClose}>Cancelar</button>
          <button className="button" type="submit" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}
