import React, { useState } from 'react'
import { api } from '../api.js'
import { AnilistInfoModal } from './AnilistInfoModal.jsx'
import { AnimeFormModal } from './AnimeFormModal.jsx'

const STATUS_LABELS = { WATCHING: 'Watching', PAUSED: 'Paused', COMPLETED: 'Completed', DROPPED: 'Dropped' }

function EpisodeGrid({ total, watched, onUpdate }) {
  if (!total) return (
    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
      {watched > 0 ? `${watched} ep(s)` : '? eps'}
    </span>
  )
  const show = Math.min(total, 80)
  return (
    <div className="ep-grid">
      {Array.from({ length: show }).map((_, i) => (
        <div
          key={i}
          className={`ep-dot ${i < watched ? 'watched' : 'unwatched'}`}
          title={`Ep ${i + 1}${i < watched ? ' ✓' : ''}`}
          onClick={() => onUpdate(i < watched ? i : i + 1)}
        />
      ))}
      {total > 80 && <span style={{ fontSize: 10, color: 'var(--muted)' }}>+{total - 80}</span>}
      <span className="ep-count">{watched}/{total}</span>
    </div>
  )
}

export function AnimeCard({ item, compact = false, queues, onRefresh }) {
  const [showInfo, setShowInfo] = useState(false)
  const [showEdit, setShowEdit] = useState(false)

  const nextEp = (Number(item.progress) || 0) + 1
  const progressText = `${item.progress || 0}${item.total_episodes ? ` / ${item.total_episodes}` : ' / ?'}`

  function getWatchUrl() {
    if (item.watch_url) return item.watch_url
    return `https://www.google.com/search?q=${encodeURIComponent(`${item.title} episode ${nextEp}`)}`
  }

  async function handleWatch() {
    window.open(getWatchUrl(), '_blank', 'noopener,noreferrer')
    await api.watchAnime(item.id)
    onRefresh()
  }

  async function handleEpUpdate(n) {
    await api.watchAnime(item.id, n)
    onRefresh()
  }

  async function handleStatusChange(status) {
    await api.setStatus(item.id, status)
    onRefresh()
  }

  async function handleDelete() {
    if (!confirm(`Delete "${item.title}"?`)) return
    await api.deleteAnime(item.id)
    onRefresh()
  }

  const anilistLike = {
    anilist_id: item.anilist_id,
    title: item.title,
    title_english: item.title_english,
    cover_image: item.cover_image,
    banner_image: item.banner_image,
    anilist_score: item.anilist_score,
    genres: item.genres,
    description: item.description,
    season: item.season,
    season_year: item.season_year,
    format: item.format,
    total_episodes: item.total_episodes,
    status: item.status,
    info_url: item.info_url,
  }

  return (
    <>
      <article className={compact ? 'anime-card compact' : 'anime-card'}>
        {/* Cover */}
        {item.cover_image
          ? <img src={item.cover_image} alt="" />
          : <div className="cover-placeholder">🎌</div>
        }

        <div className="anime-card-body">
          <div className="anime-card-main">
            <h3>{item.title}</h3>
            <p className="progress-counter">{progressText} watched</p>
            {item.airing_day && <p className="muted" style={{ fontSize: '0.75rem' }}>Airs: {item.airing_day}</p>}
            {item.status === 'WATCHING' && <p className="muted" style={{ fontSize: '0.75rem' }}>Next: ep. {nextEp}</p>}
            {item.note && <p className="note-line">{item.note}</p>}
          </div>

          {/* Episode grid */}
          <EpisodeGrid
            total={item.total_episodes}
            watched={item.progress || 0}
            onUpdate={handleEpUpdate}
          />

          {/* Actions */}
          <div className="anime-card-actions">
            <button className="button watch-button" onClick={handleWatch}>
              ▶ Watch ep. {nextEp}
            </button>
            <button
              className="button secondary small-button"
              onClick={() => setShowInfo(true)}
              disabled={!item.info_url && !item.anilist_id}
            >Info</button>
            <button className="button secondary small-button" onClick={() => setShowEdit(true)}>Edit</button>
            <button className="button danger small-button" onClick={handleDelete}>Delete</button>
          </div>

          {/* Meta */}
          <div className="anime-card-meta">
            <span className="status-pill">{STATUS_LABELS[item.status] || item.status}</span>
            <span className="queue-pill">{item.queue}</span>
          </div>

          <select
            className="status-select"
            value={item.status}
            onChange={e => handleStatusChange(e.target.value)}
          >
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </article>

      {showInfo && item.anilist_id && (
        <AnilistInfoModal
          anime={anilistLike}
          queues={queues || []}
          onAdd={async () => {}}
          onClose={() => setShowInfo(false)}
          isAdded={true}
        />
      )}

      {showEdit && (
        <AnimeFormModal
          initialAnime={item}
          queues={queues || []}
          onClose={() => setShowEdit(false)}
          onSave={async (payload) => {
            await api.updateAnime(item.id, payload)
            setShowEdit(false)
            onRefresh()
          }}
        />
      )}
    </>
  )
}
