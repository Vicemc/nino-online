import React, { useState } from 'react'
import { useNino } from '../store.jsx'
import { api } from '../api.js'
import { mapMedia } from '../anilist.js'
import { anilistClientId, forgetAnilistToken, getAnilistToken, startAnilistLogin } from '../anilistAuth.js'
import { compareWithAnilist, overwriteEntry, pushMany } from '../sync.js'
import { Panel } from '../components/ui.jsx'
import { STATUS, num } from '../lib.js'

const THEMES = { coral: 'Coral', menta: 'Menta', violeta: 'Violeta' }
const FIELD = { status: 'Status', progress: 'Episódio', my_score: 'Nota' }
const show = (k, v) => k === 'status' ? STATUS[v] || 'Sem status' : v == null ? 'Sem nota' : num(v)

export function SettingsPage() {
  const { settings, saveSettings } = useNino()
  return (
    <>
      <header className="topbar"><h1>Ajustes</h1></header>
      <AnilistPanel />
      <Panel title="Aparência">
        <div className="list-row"><span className="grow">Cor</span><div className="segmented">{Object.entries(THEMES).map(([k, l]) => <button key={k} className={settings.theme === k ? 'on' : ''} aria-pressed={settings.theme === k} onClick={() => saveSettings({ theme: k })}>{l}</button>)}</div></div>
        <div className="list-row"><label className="inline grow"><input type="checkbox" checked={settings.blurSpoilers} onChange={e => saveSettings({ blurSpoilers: e.target.checked })} />Borrar anotações com spoiler</label></div>
      </Panel>
    </>
  )
}

function AnilistPanel() {
  const { anime, queues, settings, saveSettings, patch, load, notify } = useNino()
  const [connected, setConnected] = useState(() => Boolean(getAnilistToken()))
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState('')

  async function task(label, fn) {
    setBusy(label)
    try { await fn() } catch (e) { notify(e.message) } finally { setBusy(''); setConnected(Boolean(getAnilistToken())) }
  }
  const compare = () => task('Comparando…', async () => setResult(await compareWithAnilist(anime)))
  const without = (key, id) => setResult(r => ({ ...r, [key]: r[key].filter(x => (x.item || x).id !== id) }))

  async function keepNino(d) {
    await task('Enviando…', async () => { await overwriteEntry({ ...d.item, ...d.mine }); without('differences', d.item.id) })
  }
  async function keepAnilist(d) {
    await task('Salvando…', async () => {
      const p = Object.fromEntries(d.fields.filter(k => k !== 'status' || d.theirs.status).map(k => [k, d.theirs[k]]))
      if (d.fields.includes('my_score')) p.scores = null
      if (p.status === 'COMPLETED') p.finished_on = d.dates.finished_on || d.item.finished_on || null
      if (await patch(d.item.id, p)) without('differences', d.item.id)
    })
  }
  const importAll = () => task('Importando…', async () => {
    let done = 0
    try {
      for (const { media, entry } of result.onlyAnilist) {
        setBusy(`Importando ${done + 1} de ${result.onlyAnilist.length}…`)
        await api.createAnime({ ...mapMedia(media), ...entry, queue: queues[0]?.name })
        done++
      }
      notify(`${done} ${done === 1 ? 'anime importado' : 'animes importados'}`)
    } finally {
      setResult(r => ({ ...r, onlyAnilist: r.onlyAnilist.slice(done) }))
      await load()
    }
  })
  const sendAll = () => task('Enviando…', async () => {
    const list = result.onlyNino
    let sent = 0
    try { await pushMany(list, n => { sent = n; setBusy(`Enviando ${n} de ${list.length}…`) }) }
    finally { setResult(r => ({ ...r, onlyNino: list.slice(sent) })) }
  })

  if (!anilistClientId) return <Panel title="AniList"><p className="muted">Falta configurar VITE_ANILIST_CLIENT_ID. O passo a passo está no README.</p></Panel>
  if (!connected) return <Panel title="AniList"><button className="button" onClick={startAnilistLogin}>Conectar ao AniList</button></Panel>

  const n = result && result.differences.length + result.onlyAnilist.length + result.onlyNino.length
  return (
    <Panel title="AniList" aside={result?.viewer.name}>
      <div className="list-row"><label className="inline grow"><input type="checkbox" checked={settings.sync} onChange={e => saveSettings({ sync: e.target.checked })} />Enviar cada mudança de status, episódio e nota</label></div>
      <div className="row spaced">
        <button className="button" disabled={!!busy} onClick={compare}>Comparar com o AniList</button>
        <button className="button ghost" disabled={!!busy} onClick={() => { forgetAnilistToken(); setConnected(false); setResult(null) }}>Desconectar</button>
        {busy && <span className="muted" role="status">{busy}</span>}
      </div>
      {result && !n && <p className="muted">Tudo igual nos dois</p>}
      {result?.onlyAnilist.length > 0 && <div className="list-row"><span className="grow">{result.onlyAnilist.length} só no AniList</span><button className="button secondary small-button" disabled={!!busy} onClick={importAll}>Trazer para a Nino</button></div>}
      {result?.onlyNino.length > 0 && <div className="list-row"><span className="grow">{result.onlyNino.length} só na Nino</span><button className="button secondary small-button" disabled={!!busy} onClick={sendAll}>Enviar para o AniList</button></div>}
      {result?.differences.map(d => (
        <div className="list-row wrap" key={d.item.id}>
          <b className="grow">{d.item.title}</b>
          <button className="choice" disabled={!!busy} onClick={() => keepNino(d)}><b>Manter Nino</b>{d.fields.map(k => <span key={k}>{FIELD[k]}: {show(k, d.mine[k])}</span>)}</button>
          <button className="choice" disabled={!!busy} onClick={() => keepAnilist(d)}><b>Usar AniList</b>{d.fields.map(k => <span key={k}>{FIELD[k]}: {show(k, d.theirs[k])}</span>)}</button>
        </div>
      ))}
    </Panel>
  )
}
