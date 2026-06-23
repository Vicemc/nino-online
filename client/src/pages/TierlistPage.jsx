import React, { useState, useEffect } from 'react'
import { api } from '../api.js'

const DEFAULT_TIERS = [
  { id: 'S', color: '#ff6b9d', bg: 'rgba(255,107,157,0.12)' },
  { id: 'A', color: '#ff9f43', bg: 'rgba(255,159,67,0.12)' },
  { id: 'B', color: '#ffd93d', bg: 'rgba(255,217,61,0.10)' },
  { id: 'C', color: '#6bcb77', bg: 'rgba(107,203,119,0.10)' },
  { id: 'D', color: '#4d96ff', bg: 'rgba(77,150,255,0.10)' },
  { id: 'F', color: '#8b8fa8', bg: 'rgba(139,143,168,0.07)' },
]

export function TierlistPage() {
  const [tierlists, setTierlists] = useState([])
  const [activeTierlistId, setActiveTierlistId] = useState(null)
  const [allAnimes, setAllAnimes] = useState([])
  const [tierMap, setTierMap] = useState({}) // animeId -> tier
  const [draggedId, setDraggedId] = useState(null)
  const [dragOver, setDragOver] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [newName, setNewName] = useState('')
  const [showNewForm, setShowNewForm] = useState(false)
  const [renaming, setRenaming] = useState(null)
  const [renameVal, setRenameVal] = useState('')

  useEffect(() => { loadAll() }, [])
  useEffect(() => {
    if (activeTierlistId) loadEntries(activeTierlistId)
  }, [activeTierlistId])

  async function loadAll() {
    const [lists, animes] = await Promise.all([api.getTierlists(), api.getAnime()])
    setTierlists(lists)
    setAllAnimes(animes)
    if (lists.length > 0 && !activeTierlistId) setActiveTierlistId(lists[0].id)
  }

  async function loadEntries(id) {
    const entries = await api.getTierlistEntries(id)
    const map = {}
    for (const e of entries) map[e.anime_id] = e.tier
    setTierMap(map)
  }

  async function createTierlist() {
    if (!newName.trim()) return
    const t = await api.createTierlist(newName.trim())
    setTierlists(prev => [...prev, t])
    setActiveTierlistId(t.id)
    setTierMap({})
    setNewName('')
    setShowNewForm(false)
  }

  async function renameTierlist() {
    if (!renameVal.trim()) return
    await api.renameTierlist(renaming, renameVal.trim())
    setTierlists(prev => prev.map(t => t.id === renaming ? { ...t, name: renameVal.trim() } : t))
    setRenaming(null)
  }

  async function deleteTierlist(id) {
    if (!confirm('Delete this tier list?')) return
    await api.deleteTierlist(id)
    const remaining = tierlists.filter(t => t.id !== id)
    setTierlists(remaining)
    if (activeTierlistId === id) {
      setActiveTierlistId(remaining[0]?.id || null)
      setTierMap({})
    }
  }

  async function handleSave() {
    if (!activeTierlistId) return
    setSaving(true)
    try {
      const entries = Object.entries(tierMap).map(([anime_id, tier], i) => ({
        anime_id, tier, position: i
      }))
      await api.saveTierlistEntries(activeTierlistId, entries)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally { setSaving(false) }
  }

  function getAnimesInTier(tierId) {
    return allAnimes.filter(a => tierMap[a.id] === tierId)
  }
  function getUnranked() {
    return allAnimes.filter(a => !tierMap[a.id])
  }

  function handleDragStart(animeId) { setDraggedId(animeId) }
  function handleDragOver(e, zone) { e.preventDefault(); setDragOver(zone) }
  function handleDragLeave() { setDragOver(null) }
  function handleDrop(e, tierId) {
    e.preventDefault()
    if (!draggedId) return
    if (tierId === 'unranked') {
      setTierMap(prev => { const n = { ...prev }; delete n[draggedId]; return n })
    } else {
      setTierMap(prev => ({ ...prev, [draggedId]: tierId }))
    }
    setDraggedId(null)
    setDragOver(null)
  }

  const Chip = ({ anime, inTier }) => (
    <div
      className={`tier-chip ${draggedId === anime.id ? 'dragging' : ''}`}
      draggable
      onDragStart={() => handleDragStart(anime.id)}
      title={anime.title}
    >
      {anime.cover_image
        ? <img src={anime.cover_image} alt="" />
        : <div className="tier-chip-placeholder">🎌</div>
      }
      <span className="tier-chip-title">{anime.title}</span>
      {inTier && (
        <button
          className="tier-remove"
          onClick={e => { e.stopPropagation(); setTierMap(prev => { const n = { ...prev }; delete n[anime.id]; return n }) }}
        >✕</button>
      )}
    </div>
  )

  const activeTierlist = tierlists.find(t => t.id === activeTierlistId)

  return (
    <div>
      {/* Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700, marginRight: 4 }}>Tier Lists</h2>
        <div className="tierlist-selector">
          {tierlists.map(t => (
            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              {renaming === t.id ? (
                <input
                  value={renameVal}
                  onChange={e => setRenameVal(e.target.value)}
                  onBlur={renameTierlist}
                  onKeyDown={e => e.key === 'Enter' && renameTierlist()}
                  autoFocus
                  style={{ width: 120, padding: '5px 8px', fontSize: 13 }}
                />
              ) : (
                <button
                  className={`chip ${activeTierlistId === t.id ? 'active' : ''}`}
                  onClick={() => setActiveTierlistId(t.id)}
                  onDoubleClick={() => { setRenaming(t.id); setRenameVal(t.name) }}
                  title="Double-click to rename"
                >{t.name}</button>
              )}
              <button
                onClick={() => deleteTierlist(t.id)}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: 12, padding: '0 2px', cursor: 'pointer' }}
                title="Delete"
              >✕</button>
            </div>
          ))}
        </div>

        {showNewForm ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && createTierlist()}
              placeholder="List name..."
              autoFocus
              style={{ width: 150, padding: '7px 10px', fontSize: 13 }}
            />
            <button className="button small-button" onClick={createTierlist}>Create</button>
            <button className="button ghost small-button" onClick={() => setShowNewForm(false)}>✕</button>
          </div>
        ) : (
          <button className="button ghost small-button" onClick={() => setShowNewForm(true)}>+ New list</button>
        )}

        {activeTierlist && (
          <button
            className={`button small-button ${saved ? 'success' : ''}`}
            onClick={handleSave}
            disabled={saving}
            style={{ marginLeft: 'auto' }}
          >
            {saving ? 'Saving...' : saved ? '✓ Saved!' : 'Save'}
          </button>
        )}
      </div>

      {!activeTierlist && (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--muted)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>★</div>
          <p>Create a tier list to get started</p>
        </div>
      )}

      {activeTierlist && (
        <>
          <p style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 16 }}>
            Drag anime to rank them • Double-click a list name to rename it
          </p>

          {DEFAULT_TIERS.map(tier => {
            const tierAnimes = getAnimesInTier(tier.id)
            const isOver = dragOver === tier.id
            return (
              <div
                key={tier.id}
                className={`tier-row ${isOver ? 'drag-over' : ''}`}
                onDragOver={e => handleDragOver(e, tier.id)}
                onDrop={e => handleDrop(e, tier.id)}
                onDragLeave={handleDragLeave}
              >
                <div className="tier-label" style={{ background: tier.bg, color: tier.color }}>
                  {tier.id}
                </div>
                <div className="tier-content">
                  {tierAnimes.map(a => <Chip key={a.id} anime={a} inTier />)}
                  {tierAnimes.length === 0 && (
                    <span className="tier-placeholder">{isOver ? 'Drop here' : 'Drag here'}</span>
                  )}
                </div>
              </div>
            )
          })}

          {/* Unranked pool */}
          <div
            className={`tierlist-unranked ${dragOver === 'unranked' ? 'drag-over' : ''}`}
            onDragOver={e => handleDragOver(e, 'unranked')}
            onDrop={e => handleDrop(e, 'unranked')}
            onDragLeave={handleDragLeave}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Unranked
              </span>
              <span style={{ background: 'var(--surface-3)', borderRadius: 99, padding: '1px 8px', fontSize: 11, color: 'var(--muted)' }}>
                {getUnranked().length}
              </span>
            </div>
            <div className="unranked-grid">
              {getUnranked().map(a => <Chip key={a.id} anime={a} inTier={false} />)}
              {getUnranked().length === 0 && (
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                  {allAnimes.length === 0
                    ? 'Add anime to your queues first'
                    : 'All ranked! ✓'}
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
