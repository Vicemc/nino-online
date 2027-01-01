import React, { useMemo, useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from './Icon.jsx'
import { Modal, CloseButton } from './ui.jsx'
import { FIELDS, OPERATORS, SORTS, STATUS, smartItems } from '../lib.js'

const BLANK = { name: '', match_all: true, sort: 'recent', rules: [{ field: 'status', op: 'is', value: 'WATCHING' }] }

export function SmartQueueModal({ queue, onClose, onSaved, onDeleted }) {
  const { anime, queues, saveSmart, deleteSmart } = useNino()
  const [q, setQ] = useState(queue || BLANK)
  const [saving, setSaving] = useState(false)
  const genres = useMemo(() => [...new Set(anime.flatMap(a => a.genres))].sort(), [anime])
  const options = {
    status: Object.entries(STATUS),
    queue: queues.map(x => [x.name, x.name]),
    genre: genres.map(g => [g, g]),
  }
  const count = smartItems(q, anime).length
  const setRule = (i, patch) => setQ(c => ({ ...c, rules: c.rules.map((r, k) => k === i ? { ...r, ...patch } : r) }))
  const setField = (i, field) => {
    const kind = FIELDS[field].kind
    setRule(i, { field, op: Object.keys(OPERATORS[kind])[0], value: options[kind]?.[0]?.[0] ?? '' })
  }

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    const saved = await saveSmart(q)
    setSaving(false)
    if (saved) onSaved(saved)
  }

  return (
    <Modal title="Fila inteligente" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="row between"><h2>{queue ? 'Editar fila inteligente' : 'Nova fila inteligente'}</h2><CloseButton onClick={onClose} /></div>
        <label>Nome<input required autoFocus value={q.name} onChange={e => setQ({ ...q, name: e.target.value })} /></label>
        <label>Mostrar animes que seguem
          <select value={q.match_all ? 'all' : 'any'} onChange={e => setQ({ ...q, match_all: e.target.value === 'all' })}>
            <option value="all">todas as regras</option><option value="any">qualquer regra</option>
          </select>
        </label>
        {q.rules.map((r, i) => {
          const kind = FIELDS[r.field]?.kind || 'text'
          return (
            <div className="rule" key={i}>
              <select aria-label="Campo" value={r.field} onChange={e => setField(i, e.target.value)}>{Object.entries(FIELDS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</select>
              <select aria-label="Condição" value={r.op} onChange={e => setRule(i, { op: e.target.value })}>{Object.entries(OPERATORS[kind]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              {options[kind]
                ? <select aria-label="Valor" value={r.value} onChange={e => setRule(i, { value: e.target.value })}>{options[kind].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                : <input aria-label="Valor" required type={kind === 'number' ? 'number' : 'text'} step="any" value={r.value} onChange={e => setRule(i, { value: e.target.value })} />}
              <button type="button" className="icon-button" aria-label="Remover regra" onClick={() => setQ({ ...q, rules: q.rules.filter((_, k) => k !== i) })}><Icon name="x" /></button>
            </div>
          )
        })}
        <div><button type="button" className="button ghost small-button" onClick={() => setQ({ ...q, rules: [...q.rules, { field: 'my_score', op: 'gte', value: 8 }] })}><Icon name="plus" />Regra</button></div>
        <label>Ordenar por<select value={q.sort} onChange={e => setQ({ ...q, sort: e.target.value })}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <div className="row between">
          <b>{count} {count === 1 ? 'anime' : 'animes'}</b>
          <div className="row">
            {queue && <button type="button" className="button danger" onClick={async () => { if (confirm(`Excluir a fila inteligente "${queue.name}"?`)) { await deleteSmart(queue.id); onDeleted() } }}>Excluir</button>}
            <button className="button" disabled={saving}>Salvar</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
