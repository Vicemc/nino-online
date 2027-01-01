import React, { useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from './Icon.jsx'
import { Modal, CloseButton, Cover, Empty, Note } from './ui.jsx'
import { EpisodeGrid, WatchButton } from './AnimeCard.jsx'
import { AnimeFormModal } from './AnimeFormModal.jsx'
import { AnilistInfoModal } from './AnilistInfoModal.jsx'
import { FranchiseEntry } from '../pages/FranchisesPage.jsx'
import { CRITERIA, STATUS, dayKey, formatDate, franchises, num, percent, progressText, remainingHours, seasonLabel, today } from '../lib.js'

const TABS = { progress: 'Progresso', score: 'Nota', diary: 'Diário', franchise: 'Franquia' }

// Only what changed: untouched fields must not count as activity.
function editPatch(item, form) {
  const p = Object.fromEntries(Object.entries(form).filter(([k, v]) => (v ?? '') !== (item[k] ?? '')))
  if (p.status === 'COMPLETED') p.finished_on = today()
  else if (p.status && item.status === 'COMPLETED') p.finished_on = null
  return p
}

export function ItemModal() {
  const { anime, queues, openItem, open, close, setStatus, patch, remove } = useNino()
  const [editing, setEditing] = useState(false)
  const [info, setInfo] = useState(false)
  const item = anime.find(a => a.id === openItem?.id)
  if (!item) return null
  const Tab = { progress: Progress, score: Score, diary: Diary, franchise: Franchise }[openItem.tab]

  return (
    <>
      <Modal title={item.title} onClose={close} wide>
        <div className="item-head">
          <Cover src={item.cover_image} title={item.title} />
          <div>
            <div className="row between top"><h2>{item.title}</h2><CloseButton onClick={close} /></div>
            <p className="muted">{[item.format, [seasonLabel(item.season), item.season_year].filter(Boolean).join(' '), item.studio].filter(Boolean).join(', ')}</p>
            <p className="genre-pills">{item.genres.map(g => <span key={g} className="genre-pill">{g}</span>)}</p>
            <div className="row">
              <WatchButton item={item} />
              <select aria-label="Status" value={item.status} onChange={e => setStatus(item.id, e.target.value)}>
                {Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <button className="button ghost" onClick={() => setEditing(true)}><Icon name="pencil" />Editar</button>
              {item.anilist_id && <button className="button ghost" onClick={() => setInfo(true)}>Ficha</button>}
              <button className="icon-button" aria-label="Excluir" onClick={() => remove(item.id)}><Icon name="trash-2" /></button>
            </div>
          </div>
        </div>
        <div className="tabs" role="tablist">
          {Object.entries(TABS).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={openItem.tab === k} className={openItem.tab === k ? 'on' : ''} onClick={() => open(item.id, k)}>{l}</button>
          ))}
        </div>
        <Tab key={item.id} item={item} />
      </Modal>
      {editing && <AnimeFormModal initialAnime={item} queues={queues} onClose={() => setEditing(false)} onSave={async d => { await patch(item.id, editPatch(item, d)); setEditing(false) }} />}
      {info && <AnilistInfoModal anime={item} queues={queues} onAdd={async () => {}} onClose={() => setInfo(false)} isAdded />}
    </>
  )
}

function Progress({ item }) {
  const { notes, log, setProgress } = useNino()
  const left = remainingHours(item)
  // The input is keyed by progress so it follows the dots and the watch button.
  const runs = {}
  for (const l of log) if (l.anime_id === item.id) {
    const d = dayKey(l.logged_at), r = runs[l.run] ??= { from: d, to: d, n: 0 }
    if (d < r.from) r.from = d
    if (d > r.to) r.to = d
    r.n++
  }
  return (
    <>
      <div className="row between">
        <p><b className="big-number">{item.progress || 0}</b> <span className="muted">{item.total_episodes ? `de ${item.total_episodes} episódios, ${percent(item)}%` : 'episódios'}{left > 0 && `, faltam ${num(Math.max(1, Math.round(left)))} h`}</span></p>
        <input key={item.progress} type="number" min="0" className="episode-input" aria-label="Ir para o episódio" defaultValue={item.progress || 0}
          onBlur={e => e.target.value !== '' && setProgress(item.id, Number(e.target.value))} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
      </div>
      <EpisodeGrid item={item} notes={notes.filter(n => n.anime_id === item.id)} max={200} />
      {(item.started_on || item.finished_on) && <p className="muted spaced">{item.started_on && `Início: ${formatDate(item.started_on)}`}{item.started_on && item.finished_on && '. '}{item.finished_on && `Fim: ${formatDate(item.finished_on)}`}</p>}
      {Object.keys(runs).length > 1 && Object.entries(runs).map(([run, r]) => (
        <p key={run} className="muted">{run}ª vez: {r.n} ep. entre {formatDate(r.from)} e {formatDate(r.to)}</p>
      ))}
    </>
  )
}

// Saves when the slider is released, not on every step of the drag.
function Slider({ label, value, min, step = 1, onSave }) {
  const [v, setV] = useState(value ?? min)
  const [shown, setShown] = useState(value)
  React.useEffect(() => { setV(value ?? min); setShown(value) }, [value, min])
  const commit = () => { if (shown != null && shown !== value) onSave(shown) }
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max="10" step={step} value={v}
        onChange={e => { setV(Number(e.target.value)); setShown(Number(e.target.value)) }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
      <b>{shown ? num(shown) : '–'}</b>
    </label>
  )
}

function Score({ item }) {
  const { patch } = useNino()
  const scores = item.scores || {}
  const setCriterion = (k, v) => {
    const next = { ...scores, [k]: v }
    const all = Object.values(next)
    patch(item.id, { scores: next, my_score: Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10 })
  }
  return (
    <div className="two-columns">
      <div>
        <p className="muted">Minha nota</p>
        <p className="huge-number">{item.my_score ? num(item.my_score) : '–'}</p>
        {/* Typing a final score directly replaces the one built from the criteria. */}
        <Slider label="Geral" value={item.my_score} min={0} step={0.5} onSave={v => patch(item.id, { my_score: v || null, scores: null })} />
        {item.anilist_score > 0 && <p className="muted spaced">Média no AniList: {num(item.anilist_score)}</p>}
      </div>
      <div>{Object.entries(CRITERIA).map(([k, l]) => <Slider key={k} label={l} value={scores[k]} min={1} onSave={v => setCriterion(k, v)} />)}</div>
    </div>
  )
}

function Diary({ item }) {
  const { notes, noteActions } = useNino()
  const empty = { episode: item.progress || 0, minute: '', body: '', spoiler: false }
  const [form, setForm] = useState(empty)
  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const mine = notes.filter(n => n.anime_id === item.id).sort((a, b) => b.episode - a.episode || new Date(b.created_at) - new Date(a.created_at))
  async function submit(e) {
    e.preventDefault()
    const saved = await noteActions.add({ ...form, body: form.body.trim(), episode: Number(form.episode) || 0, minute: form.minute.trim() || null, anime_id: item.id })
    if (saved) setForm(empty)
  }
  return (
    <>
      <form className="note-form" onSubmit={submit}>
        <textarea required aria-label="Anotação" placeholder="Anotação" value={form.body} onChange={e => upd('body', e.target.value)} />
        <div className="row">
          <label className="inline">Ep. <input type="number" min="0" value={form.episode} onChange={e => upd('episode', e.target.value)} /></label>
          <label className="inline">Minuto <input placeholder="12:30" value={form.minute} onChange={e => upd('minute', e.target.value)} /></label>
          <label className="inline"><input type="checkbox" checked={form.spoiler} onChange={e => upd('spoiler', e.target.checked)} />Spoiler</label>
          <button className="button push-right" disabled={!form.body.trim()}>Salvar</button>
        </div>
      </form>
      {mine.map(n => <Note key={n.id} note={n} showTitle={false} />)}
    </>
  )
}

function Franchise({ item }) {
  const { anime } = useNino()
  const group = franchises(anime).find(f => f.entries.some(e => e.item?.id === item.id))
  if (!group) return <Empty>Sem outras temporadas ligadas</Empty>
  return <div className="franchise-row">{group.entries.map(e => <FranchiseEntry key={e.id} entry={e} current={e.item?.id === item.id} queue={item.queue} />)}</div>
}
