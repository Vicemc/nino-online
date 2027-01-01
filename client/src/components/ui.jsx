import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.jsx'
import { useNino } from '../store.jsx'
import { percent, progressText, relativeDay } from '../lib.js'

// Inner dialogs open on top of outer ones: Esc closes only the last.
const stack = []

export function useEscape(onClose) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const me = {}
    stack.push(me)
    const onKey = e => { if (e.key === 'Escape' && stack.at(-1) === me) close.current() }
    document.addEventListener('keydown', onKey)
    return () => { stack.splice(stack.indexOf(me), 1); document.removeEventListener('keydown', onKey) }
  }, [])
}

export function Modal({ title, onClose, wide, children }) {
  useEscape(onClose)
  const box = useRef(null)
  useEffect(() => {
    const returnTo = document.activeElement
    if (!box.current.contains(document.activeElement)) box.current.focus()
    return () => returnTo?.focus?.()
  }, [])
  return (
    <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section ref={box} tabIndex={-1} className={`modal ${wide ? 'wide' : 'narrow'}`} role="dialog" aria-modal="true" aria-label={title}>{children}</section>
    </div>
  )
}

export const CloseButton = ({ onClick }) => <button className="icon-button" type="button" aria-label="Fechar" onClick={onClick}><Icon name="x" /></button>

export const Cover = ({ src, title }) => src
  ? <img className="cover" src={src} alt="" loading="lazy" />
  : <span className="cover cover-empty">{title}</span>

export const Panel = ({ title, aside, children }) => (
  <section className="panel">
    <div className="queue-title-row"><h2>{title}</h2>{aside && <span className="muted">{aside}</span>}</div>
    {children}
  </section>
)

export const Empty = ({ children }) => <p className="empty">{children}</p>

export const Bar = ({ value, label }) => (
  <div className="bar" role="img" aria-label={label || `${value}%`}><i style={{ width: `${Math.min(100, value)}%` }} /></div>
)

export function ListRow({ item, sub, children }) {
  const { open } = useNino()
  return (
    <div className="list-row">
      <button className="list-main" onClick={() => open(item.id)}>
        <Cover src={item.cover_image} title="" />
        <span><b>{item.title}</b><span className="muted">{sub ?? progressText(item)}</span></span>
      </button>
      {children}
    </div>
  )
}

export function Spoiler({ hidden, children }) {
  const [shown, setShown] = useState(false)
  if (!hidden || shown) return <p className="note-body">{children}</p>
  return (
    <button className="spoiler" onClick={() => setShown(true)} aria-label="Mostrar spoiler">
      <span aria-hidden="true">{children}</span>
    </button>
  )
}

export function Note({ note, showTitle = true }) {
  const { anime, settings, noteActions, open } = useNino()
  const item = anime.find(a => a.id === note.anime_id)
  if (!item) return null
  return (
    <article className="note">
      {showTitle && <Cover src={item.cover_image} title="" />}
      <div>
        <Spoiler hidden={note.spoiler && settings.blurSpoilers}>{note.body}</Spoiler>
        <p className="muted note-meta">
          {showTitle && <><button className="link" onClick={() => open(item.id, 'diary')}>{item.title}</button>, </>}
          ep. {note.episode}{note.minute && `, ${note.minute}`}, {relativeDay(note.created_at)}
        </p>
      </div>
      <button className={`icon-button ${note.favorite ? 'on' : ''}`} aria-pressed={note.favorite} aria-label="Favorita" onClick={() => noteActions.update(note.id, { favorite: !note.favorite })}><Icon name="star" /></button>
      <button className="icon-button" aria-label="Excluir anotação" onClick={() => noteActions.remove(note.id)}><Icon name="trash-2" /></button>
    </article>
  )
}

export function Toast() {
  const { toast } = useNino()
  return (
    <div className="toast-area" role="status">
      {toast && <div className="toast"><span>{toast.message}</span>
        {toast.undo && <button className="button ghost small-button" onClick={toast.undo}><Icon name="undo-2" />Desfazer</button>}</div>}
    </div>
  )
}

export const CoverProgress = ({ item }) => item.total_episodes && item.progress
  ? <span className="cover-progress" style={{ width: `${percent(item)}%` }} /> : null
