import React, { useState } from 'react'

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

  function updateDraft(originalName, field, value) {
    setDrafts(cur => ({ ...cur, [originalName]: { ...cur[originalName], [field]: value } }))
  }

  async function submitUpdate(e, originalName) {
    e.preventDefault()
    setSaving(originalName)
    try { await onUpdate(originalName, normalizeQueuePayload(drafts[originalName])) }
    catch (err) { alert(err.message || 'Failed to save') }
    finally { setSaving(null) }
  }

  async function submitNew(e) {
    e.preventDefault()
    setSaving('new')
    try {
      await onCreate(normalizeQueuePayload(newQueue))
      setNewQueue({ name: '', season: '', year: '', order_index: queues.length + 1 })
    } catch (err) { alert(err.message || 'Failed to create') }
    finally { setSaving(null) }
  }

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
      <section className="modal wide">
        <div>
          <h2>Manage queues</h2>
          <p className="muted" style={{ fontSize: '0.83rem', marginTop: 4 }}>
            Renaming a queue also moves its anime to the new name.
          </p>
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
                <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
                  Name
                  <input value={draft.name || ''} onChange={e => updateDraft(queue.name, 'name', e.target.value)} required />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
                  Season
                  <select value={draft.season || ''} onChange={e => updateDraft(queue.name, 'season', e.target.value)}>
                    <option value="">No season</option>
                    {SEASONS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
                  Year
                  <select value={draft.year || ''} onChange={e => updateDraft(queue.name, 'year', e.target.value)}>
                    <option value="">No year</option>
                    {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
                  Order
                  <input type="number" value={draft.order_index ?? 0} onChange={e => updateDraft(queue.name, 'order_index', e.target.value)} />
                </label>
                <div className="queue-editor-actions">
                  <button className="button small-button" type="submit" disabled={saving === queue.name}>
                    {saving === queue.name ? '...' : 'Save'}
                  </button>
                  <button
                    className="button danger small-button"
                    type="button"
                    onClick={() => {
                      if (!confirm(`Delete the "${queue.name}" queue? Its anime will be moved to another queue.`)) return
                      onDelete(queue.name)
                    }}
                  >Delete</button>
                </div>
              </form>
            )
          })}
        </div>

        <form className="new-queue-form" onSubmit={submitNew}>
          <h3 style={{ fontSize: '1rem' }}>Add queue</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 0.7fr', gap: 12 }}>
            <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
              Name *
              <input value={newQueue.name} onChange={e => setNewQueue(c => ({ ...c, name: e.target.value }))} required placeholder="e.g. Saturday" />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
              Season
              <select value={newQueue.season} onChange={e => setNewQueue(c => ({ ...c, season: e.target.value }))}>
                <option value="">No season</option>
                {SEASONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
              Year
              <select value={newQueue.year} onChange={e => setNewQueue(c => ({ ...c, year: e.target.value }))}>
                <option value="">No year</option>
                {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: '0.82rem', color: '#c6d0e6' }}>
              Order
              <input type="number" value={newQueue.order_index} onChange={e => setNewQueue(c => ({ ...c, order_index: e.target.value }))} />
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" onClick={onClose}>Close</button>
            <button className="button" type="submit" disabled={saving === 'new'}>
              {saving === 'new' ? '...' : 'Add queue'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
