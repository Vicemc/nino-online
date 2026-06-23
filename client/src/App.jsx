import React, { useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import { supabase } from './supabase.js'
import { Login } from './components/Login.jsx'
import { AnimeCard } from './components/AnimeCard.jsx'
import { AnimeFormModal } from './components/AnimeFormModal.jsx'
import { AnilistSearchModal } from './components/AnilistSearchModal.jsx'
import { QueueManagerModal } from './components/QueueManagerModal.jsx'
import { TierlistPage } from './pages/TierlistPage.jsx'
import { StatsPage } from './pages/StatsPage.jsx'

const STATUS_TABS = [
  { value: 'WATCHING', label: 'Watching'  },
  { value: 'PAUSED',   label: 'Paused'    },
  { value: 'COMPLETED',label: 'Completed' },
  { value: 'DROPPED',  label: 'Dropped'   },
]
const STATUS_LABELS = Object.fromEntries(STATUS_TABS.map(t => [t.value, t.label]))

const NAV = [
  { id: 'watch', label: 'Anime',      icon: '※' },
  { id: 'tier',  label: 'Tier List',  icon: '★'  },
  { id: 'stats', label: 'Statistics', icon: '◈'  },
]

function formatQueueTrait(queue) {
  const parts = [queue.season, queue.year].filter(Boolean)
  return parts.length ? parts.join(' • ') : null
}

export default function App() {
  const [page, setPage] = useState('watch')
  const [anime, setAnime] = useState([])
  const [queues, setQueues] = useState([])
  const [selectedQueue, setSelectedQueue] = useState('All')
  const [activeStatus, setActiveStatus] = useState('WATCHING')
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  const [session, setSession] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)

  const [showSearch, setShowSearch] = useState(false)
  const [showManualForm, setShowManualForm] = useState(false)
  const [showQueueManager, setShowQueueManager] = useState(false)

  // Track the auth session and react to sign-in / sign-out.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthChecked(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  async function load() {
    setError('')
    try {
      const [animeData, queueData] = await Promise.all([api.getAnime(), api.getQueues()])
      setAnime(animeData)
      setQueues(queueData)
    } catch (e) { setError(String(e.message || e)) }
  }

  // Load data only once we have a signed-in user.
  useEffect(() => {
    if (!session) { setReady(false); return }
    load().finally(() => setReady(true))
  }, [session])

  async function handleSignOut() {
    await api.signOut()
    setAnime([]); setQueues([]); setReady(false)
  }

  const watchingByQueue = useMemo(() => {
    const map = Object.fromEntries(queues.map(q => [q.name, []]))
    for (const item of anime.filter(a => a.status === 'WATCHING')) {
      const qName = map[item.queue] !== undefined ? item.queue : queues[0]?.name
      if (qName) map[qName].push(item)
    }
    for (const q of Object.keys(map))
      map[q].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0) || a.title.localeCompare(b.title))
    return map
  }, [anime, queues])

  const statusItems = useMemo(() =>
    anime
      .filter(a => a.status === activeStatus)
      .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0) || a.title.localeCompare(b.title))
  , [anime, activeStatus])

  async function createQueue(payload) { await api.createQueue(payload); await load() }
  async function updateQueue(name, payload) {
    await api.updateQueue(name, payload)
    if (selectedQueue === name && payload.name !== name) setSelectedQueue(payload.name)
    await load()
  }
  async function deleteQueue(name) {
    await api.deleteQueue(name, 'Other')
    if (selectedQueue === name) setSelectedQueue('All')
    await load()
  }
  async function addFromAnilist(data) { await api.createAnime(data); await load() }
  async function addManual(payload) { await api.createAnime(payload); setShowManualForm(false); await load() }

  // Wait until we know whether the user is signed in.
  if (!authChecked) return (
    <div className="app-shell">
      <main className="main-content"><p className="muted">Loading…</p></main>
    </div>
  )

  // Not signed in → show the login screen.
  if (!session) return <Login />

  if (!ready) return (
    <div className="app-shell">
      <aside className="sidebar"><div className="sidebar-logo">Nino</div></aside>
      <main className="main-content"><p className="muted">Loading…</p></main>
    </div>
  )

  const visibleQueues = queues.filter(q => selectedQueue === 'All' || selectedQueue === q.name)

  return (
    <div className="app-shell">
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <img src="/icon.png" alt="Nino" className="sidebar-icon" />
          <span>Nino</span>
        </div>

        <nav className="sidebar-nav">
          {NAV.map(n => (
            <button
              key={n.id}
              className={`sidebar-item ${page === n.id ? 'active' : ''}`}
              onClick={() => setPage(n.id)}
            >
              <span className="sidebar-item-icon">{n.icon}</span>
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-user">
            {session.user.user_metadata?.name || session.user.email}
          </span>
          <button className="button ghost small-button" onClick={handleSignOut}>Sign out</button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main className="main-content">
        {/* Banner only on Animes page */}
        {page === 'watch' && (
          <img className="app-banner" src="/banner.png" alt="Banner" />
        )}

        {/* Page header */}
        <header className="topbar">
          <div>
            <h1>{NAV.find(n => n.id === page)?.label}</h1>
            {page === 'watch' && <p>Your main companion for keeping up with anime~</p>}
          </div>
          {page === 'watch' && (
            <div className="topbar-actions">
              <button className="button secondary" onClick={() => setShowQueueManager(true)}>Manage queues</button>
              <button className="button secondary" onClick={() => setShowManualForm(true)}>Add manually</button>
              <button className="button" onClick={() => setShowSearch(true)}>🔍 Search AniList</button>
            </div>
          )}
        </header>

        {error && <pre className="error">{error}</pre>}

        {/* ── Tier & Stats ── */}
        {page === 'tier'  && <TierlistPage />}
        {page === 'stats' && <StatsPage />}

        {/* ── Animes ── */}
        {page === 'watch' && (
          <>
            {/* Status tabs */}
            <nav className="status-nav">
              {STATUS_TABS.map(tab => (
                <button
                  key={tab.value}
                  className={activeStatus === tab.value ? 'chip active' : 'chip'}
                  onClick={() => setActiveStatus(tab.value)}
                >{tab.label}</button>
              ))}
            </nav>

            {activeStatus === 'WATCHING' ? (
              <>
                {/* Queue filters */}
                <div className="filters">
                  <button
                    className={selectedQueue === 'All' ? 'chip active' : 'chip'}
                    onClick={() => setSelectedQueue('All')}
                  >All</button>
                  {queues.map(q => (
                    <button
                      key={q.name}
                      className={selectedQueue === q.name ? 'chip active' : 'chip'}
                      onClick={() => setSelectedQueue(q.name)}
                      title={formatQueueTrait(q) || q.name}
                    >{q.name}</button>
                  ))}
                </div>

                {/* Queue panels */}
                <div className="queue-grid">
                  {visibleQueues.map(queue => (
                    <section className="panel queue-panel" key={queue.name}>
                      <div className="queue-title-row">
                        <div>
                          <h2>{queue.name}</h2>
                          {formatQueueTrait(queue) && <p className="queue-trait">{formatQueueTrait(queue)}</p>}
                        </div>
                        <span className="muted">{watchingByQueue[queue.name]?.length || 0} anime(s)</span>
                      </div>
                      {!watchingByQueue[queue.name]?.length && (
                        <p className="muted" style={{ fontSize: '0.85rem' }}>Nothing here.</p>
                      )}
                      <div className="queue-list">
                        {(watchingByQueue[queue.name] || []).map(item => (
                          <AnimeCard key={item.id} item={item} compact queues={queues} onRefresh={load} />
                        ))}
                      </div>
                    </section>
                  ))}
                  {visibleQueues.length === 0 && (
                    <div style={{ textAlign: 'center', color: 'var(--muted)', padding: '60px 0' }}>
                      <div style={{ fontSize: 40, marginBottom: 12 }}>🎌</div>
                      <p>No queues to show.</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <section className="panel library-panel">
                <div className="queue-title-row">
                  <h2>{STATUS_LABELS[activeStatus]}</h2>
                  <span className="muted">{statusItems.length} anime(s)</span>
                </div>
                {!statusItems.length && <p className="muted" style={{ fontSize: '0.85rem' }}>Nothing here.</p>}
                <div className="library-grid">
                  {statusItems.map(item => (
                    <AnimeCard key={item.id} item={item} queues={queues} onRefresh={load} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* ── Modals ── */}
      {showSearch     && <AnilistSearchModal queues={queues} onAdd={addFromAnilist} onClose={() => setShowSearch(false)} />}
      {showManualForm && <AnimeFormModal initialAnime={null} queues={queues} onClose={() => setShowManualForm(false)} onSave={addManual} />}
      {showQueueManager && <QueueManagerModal queues={queues} onClose={() => setShowQueueManager(false)} onCreate={createQueue} onUpdate={updateQueue} onDelete={deleteQueue} />}
    </div>
  )
}
