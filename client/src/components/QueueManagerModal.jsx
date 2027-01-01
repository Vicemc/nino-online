import React, { useState } from 'react'
import { CloseButton, useEscape } from './ui.jsx'
import { seasonLabel } from '../lib.js'

const SEASONS = ['Winter', 'Spring', 'Summer', 'Fall']
const YEARS = Array.from({ length: 15 }, (_, i) => String(2025 + i))

function normalizeQueuePayload(form) {
  return {
    name: String(form.name || '').trim(),
    season: form.season || null,
    year: form.year === '' ? null : Number(form.year),
    order_index: Number(form.order_index) || 0,
  }
}

export function QueueManagerModal({ queues, onClose, onCreate, onUpdate, onDelete }) {
  const [newQueue, setNewQueue] = useState({ name: '', season: '', year: '', order_index: queues.length })
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(queues.map(q => [q.name, { ...q }]))
  )
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')
  useEscape(onClose)

  function updateDraft(originalName, field, value) {
    setDrafts(cur => ({ ...cur, [originalName]: { ...cur[originalName], [field]: value } }))
  }

  async function submitUpdate(e, originalName) {
    e.preventDefault()
    setSaving(originalName)
    try { await onUpdate(originalName, normalizeQueuePayload(drafts[originalName])) }
    catch (err) { setError(err.message) }
    finally { setSaving(null) }
  }

  async function submitNew(e) {
    e.preventDefault()
    setSaving('new')
    try {
      await onCreate(normalizeQueuePayload(newQueue))
      setNewQueue({ name: '', season: '', year: '', order_index: queues.length + 1 })
    } catch (err) { setError(err.message) }
    finally { setSaving(null) }
  }

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <section className="modal wide">
        <div>
          <div className="row between"><h2>Gerenciar filas</h2><CloseButton onClick={onClose} /></div>
          {error && <p className="error">{error}</p>}
        </div>

        <div className="queue-editor-list">
          {queues.map(queue => {
            const draft = drafts[queue.name] || queue
            return (
              <form
                key={queue.name}
                className="queue-editor-row"
                onSubmit={e => submitUpdate(e, queue.name)}
              >
                <label>
                  Nome
                  <input value={draft.name || ''} onChange={e => updateDraft(queue.name, 'name', e.target.value)} required />
                </label>
                <label>
                  Temporada
                  <select value={draft.season || ''} onChange={e => updateDraft(queue.name, 'season', e.target.value)}>
                    <option value="">Nenhuma</option>
                    {SEASONS.map(s => <option key={s} value={s}>{seasonLabel(s)}</option>)}
                  </select>
                </label>
                <label>
                  Ano
                  <select value={draft.year || ''} onChange={e => updateDraft(queue.name, 'year', e.target.value)}>
                    <option value="">Nenhum</option>
                    {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
                <label>
                  Ordem
                  <input type="number" value={draft.order_index ?? 0} onChange={e => updateDraft(queue.name, 'order_index', e.target.value)} />
                </label>
                <div className="queue-editor-actions">
                  <button className="button small-button" type="submit" disabled={saving === queue.name}>
                    {saving === queue.name ? '…' : 'Salvar'}
                  </button>
                  <button
                    className="button danger small-button"
                    type="button"
                    disabled={queues.length < 2}
                    onClick={() => {
                      if (!confirm(`Excluir a fila "${queue.name}"? Os animes dela vão para outra fila.`)) return
                      onDelete(queue.name).catch(err => setError(err.message))
                    }}
                  >Excluir</button>
                </div>
              </form>
            )
          })}
        </div>

        <form className="new-queue-form" onSubmit={submitNew}>
          <h3 style={{ fontSize: '1rem' }}>Nova fila</h3>
          <div className="queue-editor-row new">
            <label>
              Nome
              <input value={newQueue.name} onChange={e => setNewQueue(c => ({ ...c, name: e.target.value }))} required />
            </label>
            <label>
              Temporada
              <select value={newQueue.season} onChange={e => setNewQueue(c => ({ ...c, season: e.target.value }))}>
                <option value="">Nenhuma</option>
                {SEASONS.map(s => <option key={s} value={s}>{seasonLabel(s)}</option>)}
              </select>
            </label>
            <label>
              Ano
              <select value={newQueue.year} onChange={e => setNewQueue(c => ({ ...c, year: e.target.value }))}>
                <option value="">Nenhum</option>
                {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label>
              Ordem
              <input type="number" value={newQueue.order_index} onChange={e => setNewQueue(c => ({ ...c, order_index: e.target.value }))} />
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" onClick={onClose}>Fechar</button>
            <button className="button" type="submit" disabled={saving === 'new'}>
              {saving === 'new' ? '…' : 'Criar fila'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
