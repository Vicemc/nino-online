import React, { useEffect, useMemo, useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from '../components/Icon.jsx'
import { Bar, Cover, Empty, Panel } from '../components/ui.jsx'
import { STATUS, franchises, isActive, percent } from '../lib.js'

export function FranchiseEntry({ entry, current, queue }) {
  const { open, addById } = useNino()
  const [adding, setAdding] = useState(false)
  const { item } = entry
  const cover = <Cover src={entry.cover_image} title={entry.title} />
  return (
    <article className={`franchise-entry ${item ? '' : 'missing'}`}>
      {item ? <button className="cover-button" onClick={() => open(item.id)} aria-label={entry.title}>{cover}</button> : cover}
      {item && <Bar value={item.status === 'COMPLETED' ? 100 : percent(item)} />}
      <h3>{entry.title}</h3>
      <p className="muted">{[entry.format, entry.season_year].filter(Boolean).join(', ')}</p>
      {item ? <p className="muted">{current ? 'Este título' : STATUS[item.status]}</p>
        : <button className="button secondary small-button" disabled={adding} onClick={async () => { setAdding(true); await addById(entry.id, 'PLANNING', queue); setAdding(false) }}><Icon name="plus" />Quero ver</button>}
    </article>
  )
}

const FILTERS = {
  all: ['Todas', () => true],
  active: ['Em andamento', f => f.entries.some(e => e.item && isActive(e.item))],
  missing: ['Com lacunas', f => f.missing > 0],
  done: ['Completas', f => f.done === f.entries.length],
}

export function FranchisesPage() {
  const { anime, fetchDetails } = useNino()
  const [filter, setFilter] = useState('all')
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const run = () => { setState('loading'); fetchDetails().then(() => setState('ok'), e => { setError(e.message); setState('error') }) }
  useEffect(run, [fetchDetails])
  const all = useMemo(() => franchises(anime), [anime])
  const list = all.filter(FILTERS[filter][1])
  return (
    <>
      <header className="topbar"><h1>Franquias</h1></header>
      <nav className="status-nav" aria-label="Filtro">{Object.entries(FILTERS).map(([k, [l, test]]) => <button key={k} className={`chip ${filter === k ? 'active' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l} {all.filter(test).length}</button>)}</nav>
      {state === 'loading' && <p className="muted">Buscando temporadas no AniList…</p>}
      {state === 'error' && <div className="error row between"><span>{error}</span><button className="button ghost small-button" onClick={run}>Tentar de novo</button></div>}
      {list.map(f => (
        <Panel key={f.key} title={f.name} aside={`${f.done} de ${f.entries.length}${f.missing ? `, ${f.missing > 1 ? 'faltam' : 'falta'} ${f.missing}` : ''}`}>
          <div className="franchise-row">{f.entries.map(e => <FranchiseEntry key={e.id} entry={e} queue={f.entries.find(x => x.item).item.queue} />)}</div>
        </Panel>
      ))}
      {state === 'ok' && !list.length && <Empty>Nenhuma franquia aqui</Empty>}
    </>
  )
}
