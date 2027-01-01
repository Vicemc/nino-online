import React, { useEffect, useState } from 'react'
import { api } from './api.js'
import { supabase } from './supabase.js'
import { NinoProvider, useNino } from './store.jsx'
import { isActive, smartItems } from './lib.js'
import { Login } from './components/Login.jsx'
import { Icon } from './components/Icon.jsx'
import { ItemModal } from './components/ItemModal.jsx'
import { Toast } from './components/ui.jsx'
import { AnimeFormModal } from './components/AnimeFormModal.jsx'
import { AnilistSearchModal } from './components/AnilistSearchModal.jsx'
import { QueueManagerModal } from './components/QueueManagerModal.jsx'
import { SmartQueueModal } from './components/SmartQueueModal.jsx'
import { DashboardPage } from './pages/DashboardPage.jsx'
import { LibraryPage } from './pages/LibraryPage.jsx'
import { FranchisesPage } from './pages/FranchisesPage.jsx'
import { DiaryPage } from './pages/DiaryPage.jsx'
import { TierlistPage } from './pages/TierlistPage.jsx'
import { StatsPage } from './pages/StatsPage.jsx'
import { SettingsPage } from './pages/SettingsPage.jsx'

const NAV = [
  { id: 'home',       label: 'Painel',       icon: 'layout-dashboard', Page: DashboardPage },
  { id: 'library',    label: 'Biblioteca',   icon: 'library',          Page: LibraryPage },
  { id: 'franchises', label: 'Franquias',    icon: 'git-branch',       Page: FranchisesPage },
  { id: 'diary',      label: 'Diário',       icon: 'notebook-pen',     Page: DiaryPage },
  { id: 'tier',       label: 'Tier list',    icon: 'star',             Page: TierlistPage },
  { id: 'stats',      label: 'Estatísticas', icon: 'chart-column',     Page: StatsPage },
  { id: 'settings',   label: 'Ajustes',      icon: 'settings',         Page: SettingsPage },
]

export default function App() {
  const [session, setSession] = useState(undefined)   // undefined = still checking

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <p className="loading">Carregando…</p>
  if (!session) return <Login />
  // Keyed by user: signing in as someone else starts from a clean store.
  return <NinoProvider key={session.user.id}><Shell user={session.user} /></NinoProvider>
}

function Shell({ user }) {
  const { anime, queues, smartQueues, settings, load, add } = useNino()
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [page, setPage] = useState('home')
  const [view, setView] = useState({})        // which queue the library shows
  const [dialog, setDialog] = useState(null)  // { name, ...props }
  const [menu, setMenu] = useState(false)

  const start = () => {
    setState('loading')
    load().then(() => setState('ok'), e => {
      // Missing table or column: the site is newer than the database.
      const old = /schema cache|does not exist|could not find/i.test(e.message)
      setError(old ? `O banco está desatualizado. Rode os arquivos de supabase/migrations no Supabase. (${e.message})` : e.message)
      setState('error')
    })
  }
  useEffect(start, [load])
  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])

  const go = (id, v = {}) => { setPage(id); setView(v); setMenu(false); document.querySelector('.main-content')?.scrollTo(0, 0) }
  const closeDialog = () => setDialog(null)

  // Queues change the name stored in each anime, so reload both.
  const queueAction = fn => async (...args) => { await fn(...args); await load() }

  if (state === 'loading') return <p className="loading">Carregando…</p>
  if (state === 'error') return (
    <div className="loading"><p className="error">{error}</p><div className="row"><button className="button" onClick={start}>Tentar de novo</button><button className="button ghost" onClick={api.signOut}>Sair</button></div></div>
  )

  const { Page } = NAV.find(n => n.id === page)
  const item = (key, active, onClick, icon, label, count) => (
    <button key={key} className={`sidebar-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <Icon name={icon} /><span>{label}</span>{count != null && <em>{count}</em>}
    </button>
  )

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="sidebar-logo"><img src="/icon.png" alt="" className="sidebar-icon" /><span>Nino</span></div>
        <nav className="sidebar-nav" aria-label="Principal">
          {NAV.map(n => item(n.id, page === n.id && !view.queue && !view.smart, () => go(n.id), n.icon, n.label))}
          <div className="sidebar-heading">Filas</div>
          {queues.map(q => item(q.id, view.queue === q.name, () => go('library', { queue: q.name }), 'list', q.name, anime.filter(a => a.queue === q.name && isActive(a)).length))}
          <div className="sidebar-heading">Filas inteligentes
            <button className="icon-button" aria-label="Nova fila inteligente" onClick={() => setDialog({ name: 'smart' })}><Icon name="plus" /></button></div>
          {smartQueues.map(q => item(q.id, view.smart === q.id, () => go('library', { smart: q.id }), 'filter', q.name, smartItems(q, anime).length))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-user">{user.user_metadata?.name || user.email}</span>
          <button className="button small-button" onClick={api.signOut}>Sair</button>
        </div>
      </aside>
      {menu && <button className="sidebar-veil" aria-label="Fechar menu" onClick={() => setMenu(false)} />}

      <main className="main-content">
        <div className="app-bar">
          <button className="icon-button menu-button" aria-label="Abrir menu" onClick={() => setMenu(true)}><Icon name="menu" /></button>
          <button className="button push-right" onClick={() => setDialog({ name: 'search' })}><Icon name="search" />Buscar no AniList</button>
        </div>
        <Page
          key={`${page}-${view.queue || ''}-${view.smart || ''}`}
          view={view}
          onEditSmart={queue => setDialog({ name: 'smart', queue })}
          onManageQueues={() => setDialog({ name: 'queues' })}
          onAddManual={() => setDialog({ name: 'manual' })}
        />
      </main>

      <ItemModal />
      {dialog?.name === 'search' && <AnilistSearchModal queues={queues} onAdd={add} onClose={closeDialog} />}
      {dialog?.name === 'manual' && <AnimeFormModal initialAnime={null} queues={queues} onClose={closeDialog} onSave={async d => { await add(d); closeDialog() }} />}
      {dialog?.name === 'queues' && <QueueManagerModal key={queues.map(q => q.id + q.name).join()} queues={queues} onClose={closeDialog}
        onCreate={queueAction(api.createQueue)} onUpdate={queueAction(api.updateQueue)}
        onDelete={queueAction(name => api.deleteQueue(name, queues.find(q => q.name !== name).name))} />}
      {dialog?.name === 'smart' && <SmartQueueModal queue={dialog.queue} onClose={closeDialog}
        onSaved={q => { closeDialog(); go('library', { smart: q.id }) }} onDeleted={() => { closeDialog(); go('library') }} />}
      <Toast />
    </div>
  )
}
