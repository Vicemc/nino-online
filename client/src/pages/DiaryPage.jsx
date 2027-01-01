import React, { useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from '../components/Icon.jsx'
import { Empty, Note } from '../components/ui.jsx'

export function DiaryPage() {
  const { anime, notes } = useNino()
  const [text, setText] = useState('')
  const [favorites, setFavorites] = useState(false)
  const title = n => anime.find(a => a.id === n.anime_id)?.title || ''
  const list = notes
    .filter(n => (!favorites || n.favorite) && `${n.body} ${title(n)}`.toLowerCase().includes(text.toLowerCase()))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  return (
    <>
      <header className="topbar"><h1>Diário</h1>
        <div className="topbar-actions">
          <input aria-label="Buscar nas anotações" placeholder="Buscar nas anotações" value={text} onChange={e => setText(e.target.value)} />
          <button className={`chip ${favorites ? 'active' : ''}`} aria-pressed={favorites} onClick={() => setFavorites(!favorites)}><Icon name="star" />Favoritas</button>
        </div>
      </header>
      {list.map(n => <Note key={n.id} note={n} />)}
      {!list.length && <Empty>{notes.length ? 'Nenhuma anotação encontrada' : 'As anotações que você fizer nos animes aparecem aqui'}</Empty>}
    </>
  )
}
