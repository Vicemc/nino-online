import React, { useMemo, useState } from 'react'
import { useNino } from '../store.jsx'
import { Icon } from '../components/Icon.jsx'
import { AnimeCard, WatchButton } from '../components/AnimeCard.jsx'
import { Bar, Cover, Empty, ListRow, Panel, Spoiler } from '../components/ui.jsx'
import { FranchiseEntry } from './FranchisesPage.jsx'
import { SORTS, dayKey, daysAgo, daysSince, franchises, isActive, num, percent, progressText, relativeDay, remainingHours, smartItems, streak } from '../lib.js'

const Widget = ({ icon, title, wide, children }) => (
  <section className={`widget ${wide ? 'wide' : ''}`}>{title && <h2><Icon name={icon} />{title}</h2>}{children}</section>
)

function Continue() {
  const { anime, notes, settings, open } = useNino()
  const item = anime.filter(isActive).sort(SORTS.recent[1])[0]
  if (!item) return <Widget wide icon="play" title="Continuar"><Empty>Nada em andamento</Empty></Widget>
  const note = notes.filter(n => n.anime_id === item.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0]
  const left = remainingHours(item)
  return (
    <Widget wide>
      <div className="hero">
        <button onClick={() => open(item.id)} aria-label={item.title}><Cover src={item.cover_image} title={item.title} /></button>
        <div>
          <h2>{item.title}</h2>
          <p className="muted">{progressText(item)}, {relativeDay(item.updated_at)}{left > 0 && `, faltam ${num(Math.max(1, Math.round(left)))} h`}</p>
          {item.total_episodes > 0 && <Bar value={percent(item)} />}
          {note && !(note.spoiler && settings.blurSpoilers) && <p className="quote">{note.body}</p>}
          <WatchButton item={item} />
        </div>
      </div>
    </Widget>
  )
}

function Streak() {
  const { log } = useNino()
  const s = useMemo(() => streak(log), [log])
  return (
    <Widget icon="flame" title="Sequência">
      <p><b className="huge-number">{s.current}</b> {s.current === 1 ? 'dia' : 'dias'}</p>
      <div className="week">{[6, 5, 4, 3, 2, 1, 0].map(n => {
        const d = daysAgo(n)
        return <span key={n} className={s.days.has(dayKey(d)) ? 'on' : ''}>{'DSTQQSS'[d.getDay()]}</span>
      })}</div>
      <p className="muted push-down">Recorde: {s.best} {s.best === 1 ? 'dia' : 'dias'}</p>
    </Widget>
  )
}

function Goal() {
  const { anime, settings, saveSettings } = useNino()
  const year = new Date().getFullYear()
  const done = anime.filter(a => a.status === 'COMPLETED' && a.finished_on?.startsWith(String(year))).length
  const share = Math.min(1, done / settings.goal)
  return (
    <Widget icon="target" title={`Meta de ${year}`}>
      <div className="row">
        <svg className="ring" viewBox="0 0 100 100" role="img" aria-label={`${done} de ${settings.goal}`}>
          <circle cx="50" cy="50" r="42" /><circle cx="50" cy="50" r="42" className="ring-fill" strokeDasharray={`${share * 264} 264`} />
          <text x="50" y="60" textAnchor="middle">{done}</text>
        </svg>
        <label className="inline">de <input key={settings.goal} type="number" min="1" defaultValue={settings.goal} onBlur={e => { const n = Number(e.target.value); if (n >= 1 && n !== settings.goal) saveSettings({ goal: n }) }} /></label>
      </div>
      <p className="muted push-down">{done >= settings.goal ? 'Meta batida' : `Faltam ${settings.goal - done}`}</p>
    </Widget>
  )
}

function Today() {
  const { anime } = useNino()
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long' })
  const items = anime.filter(a => isActive(a) && a.airing_day === day)
  return <Widget icon="calendar-days" title="Hoje">{items.slice(0, 4).map(a => <ListRow key={a.id} item={a} sub={`próximo: ep. ${(a.progress || 0) + 1}`} />)}{!items.length && <Empty>Nada marcado para hoje</Empty>}</Widget>
}

function LastNote() {
  const { anime, notes, settings, open } = useNino()
  const note = [...notes].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).find(n => { const a = anime.find(x => x.id === n.anime_id); return a && isActive(a) })
  return (
    <Widget icon="notebook-pen" title="Onde paramos">
      {note ? <><Spoiler key={note.id} hidden={note.spoiler && settings.blurSpoilers}>{note.body}</Spoiler>
        <button className="link muted push-down" onClick={() => open(note.anime_id, 'diary')}>{anime.find(a => a.id === note.anime_id).title}, ep. {note.episode}</button></> : <Empty>Sem anotações</Empty>}
    </Widget>
  )
}

function Pick() {
  const { anime, setStatus } = useNino()
  const pool = anime.filter(a => a.status === 'PLANNING')
  const [id, setId] = useState(null)
  const item = pool.find(a => a.id === id) || pool[0]
  const other = () => { const rest = pool.filter(a => a.id !== item.id); setId(rest[Math.floor(Math.random() * rest.length)].id) }
  return (
    <Widget icon="shuffle" title="Escolhe por mim">
      {item ? <><ListRow item={item} sub={item.total_episodes ? `${item.total_episodes} ep., ${num(Math.round(remainingHours(item)))} h` : ''} />
        <div className="row push-down"><button className="button secondary small-button" onClick={() => setStatus(item.id, 'WATCHING')}>Começar</button>
          {pool.length > 1 && <button className="button ghost small-button" onClick={other}>Outro</button>}</div></> : <Empty>A lista "Quero ver" está vazia</Empty>}
    </Widget>
  )
}

const WIDGETS = { continue: ['Continuar', Continue], streak: ['Sequência', Streak], goal: ['Meta do ano', Goal], today: ['Hoje', Today], lastNote: ['Onde paramos', LastNote], pick: ['Escolhe por mim', Pick] }

export function DashboardPage() {
  const { anime, smartQueues, settings, saveSettings } = useNino()
  const [arranging, setArranging] = useState(false)
  const shelves = useMemo(() => ({
    active: ['Continuar assistindo', anime.filter(isActive).sort(SORTS.recent[1]).map(a => <AnimeCard key={a.id} item={a} />)],
    next: ['Próximo na franquia', franchises(anime).filter(f => f.next).map(f => <FranchiseEntry key={f.key} entry={f.next} queue={f.entries.find(e => e.item)?.item.queue} />)],
    planning: ['Quero ver', anime.filter(a => a.status === 'PLANNING').map(a => <AnimeCard key={a.id} item={a} />)],
    ...Object.fromEntries(smartQueues.map(q => [q.id, [q.name, smartItems(q, anime).map(a => <AnimeCard key={a.id} item={a} />)]])),
  }), [anime, smartQueues])

  if (arranging) return (
    <>
      <header className="topbar"><h1>Organizar painel</h1><button className="button" onClick={() => setArranging(false)}>Pronto</button></header>
      <div className="two-columns">
        <Arrange title="Cartões" all={Object.entries(WIDGETS).map(([k, [l]]) => [k, l])} value={settings.widgets} onChange={widgets => saveSettings({ widgets })} />
        <Arrange title="Prateleiras" all={Object.entries(shelves).map(([k, [l]]) => [k, l])} value={settings.shelves} onChange={v => saveSettings({ shelves: v })} />
      </div>
    </>
  )
  return (
    <>
      <img className="app-banner" src="/banner.png" alt="" />
      <header className="topbar"><h1>Painel</h1><button className="button ghost" onClick={() => setArranging(true)}>Organizar</button></header>
      <div className="widgets">{settings.widgets.filter(k => WIDGETS[k]).map(k => { const W = WIDGETS[k][1]; return <W key={k} /> })}</div>
      {settings.shelves.filter(k => shelves[k]?.[1].length).map(k => <Panel key={k} title={shelves[k][0]} aside={shelves[k][1].length}><div className="queue-list">{shelves[k][1]}</div></Panel>)}
    </>
  )
}

function Arrange({ title, all, value, onChange }) {
  const labels = Object.fromEntries(all)
  const on = value.filter(k => labels[k])
  const move = (k, d) => { const a = [...on], i = a.indexOf(k); [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a) }
  return (
    <Panel title={title}>
      {[...on, ...all.map(([k]) => k).filter(k => !on.includes(k))].map(k => {
        const i = on.indexOf(k)
        return (
          <div className="list-row" key={k}>
            <label className="inline grow"><input type="checkbox" checked={i >= 0} onChange={e => onChange(e.target.checked ? [...on, k] : on.filter(x => x !== k))} />{labels[k]}</label>
            {i > 0 && <button className="icon-button" aria-label={`Subir ${labels[k]}`} onClick={() => move(k, -1)}><Icon name="chevron-up" /></button>}
            {i >= 0 && i < on.length - 1 && <button className="icon-button" aria-label={`Descer ${labels[k]}`} onClick={() => move(k, 1)}><Icon name="chevron-down" /></button>}
          </div>
        )
      })}
    </Panel>
  )
}
