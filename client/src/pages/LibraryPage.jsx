import React, { useMemo, useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from '../components/Icon.jsx'
import { AnimeCard } from '../components/AnimeCard.jsx'
import { Empty, Panel } from '../components/ui.jsx'
import { SORTS, STATUS, isActive, smartItems } from '../lib.js'

const trait = q => [q.season, q.year].filter(Boolean).join(' ')

// view: { queue } for one of the user's queues, { smart } for a smart queue, {} for everything.
export function LibraryPage({ view, onEditSmart, onManageQueues, onAddManual }) {
  const { anime, queues, smartQueues } = useNino()
  const [status, setStatus] = useState('WATCHING')
  const [text, setText] = useState('')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState('order')
  const smart = smartQueues.find(q => q.id === view.smart)
  const inStatus = (a, s) => s === 'ALL' || (s === 'WATCHING' ? isActive(a) : a.status === s)
  const scope = useMemo(() => view.queue ? anime.filter(a => a.queue === view.queue) : anime, [anime, view.queue])
  const genres = useMemo(() => [...new Set(anime.flatMap(a => a.genres))].sort(), [anime])

  let items = smart ? smartItems(smart, anime) : scope.filter(a => inStatus(a, status)).sort(SORTS[sort][1])
  if (genre) items = items.filter(a => a.genres.includes(genre))
  if (text) items = items.filter(a => `${a.title} ${a.title_english || ''} ${a.studio || ''}`.toLowerCase().includes(text.toLowerCase()))

  const grouped = !smart && !view.queue && status === 'WATCHING'
  const known = new Set(queues.map(q => q.name))

  return (
    <>
      <header className="topbar">
        <h1>{smart?.name || view.queue || 'Biblioteca'}</h1>
        <div className="topbar-actions">
          {smart && <button className="button ghost" onClick={() => onEditSmart(smart)}><Icon name="pencil" />Editar regras</button>}
          {!smart && <><button className="button ghost" onClick={onManageQueues}>Gerenciar filas</button><button className="button ghost" onClick={onAddManual}>Adicionar manualmente</button></>}
        </div>
      </header>
      {!smart && <nav className="status-nav" aria-label="Status">
        {[['ALL', 'Todos'], ...Object.entries(STATUS).filter(([k]) => k !== 'REPEATING')].map(([k, l]) => (
          <button key={k} className={`chip ${status === k ? 'active' : ''}`} aria-pressed={status === k} onClick={() => setStatus(k)}>{l} {scope.filter(a => inStatus(a, k)).length}</button>
        ))}
      </nav>}
      <div className="row filters">
        <input aria-label="Filtrar" placeholder="Filtrar" value={text} onChange={e => setText(e.target.value)} />
        <select aria-label="Gênero" value={genre} onChange={e => setGenre(e.target.value)}><option value="">Todos os gêneros</option>{genres.map(g => <option key={g}>{g}</option>)}</select>
        {!smart && <select aria-label="Ordenar por" value={sort} onChange={e => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>}
      </div>
      {!items.length && <Empty>Nada aqui</Empty>}
      {grouped
        ? queues.map((q, i) => {
          // Titles pointing at a queue that no longer exists go to the first one.
          const list = items.filter(a => a.queue === q.name || (i === 0 && !known.has(a.queue)))
          return list.length > 0 && <Panel key={q.id} title={q.name} aside={trait(q) || list.length}><div className="queue-list">{list.map(a => <AnimeCard key={a.id} item={a} />)}</div></Panel>
        })
        : <div className="library-grid">{items.map(a => <AnimeCard key={a.id} item={a} />)}</div>}
    </>
  )
}
