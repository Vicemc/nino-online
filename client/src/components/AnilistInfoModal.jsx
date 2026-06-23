import React, { useState, useEffect } from 'react'
import { api } from '../api.js'

export function AnilistInfoModal({ anime: initial, queues, onAdd, onClose, isAdded }) {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [selectedQueue, setSelectedQueue] = useState(queues[0]?.name || '')

  useEffect(() => {
    api.getAnilistInfo(initial.anilist_id)
      .then(setInfo)
      .catch(() => setInfo(initial))
      .finally(() => setLoading(false))
  }, [initial.anilist_id])

  const data = info || initial

  function parseGenres(g) {
    if (Array.isArray(g)) return g
    try { return JSON.parse(g || '[]') } catch { return [] }
  }

  async function handleAdd() {
    setAdding(true)
    try { await onAdd({ ...data, queue: selectedQueue }) }
    catch (e) { alert(e.message) }
    finally { setAdding(false) }
  }

  const genres = parseGenres(data.genres)
  const tags = info?.tags || []
  const studios = info?.studios || []

  return (
    <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()} style={{ zIndex: 200 }}>
      <div className="modal wide" style={{ padding: 0, gap: 0 }}>
        {/* Banner */}
        {data.banner_image && (
          <img src={data.banner_image} alt="" className="info-banner" />
        )}

        <div style={{ padding: '20px 24px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div className="info-meta">
              {data.cover_image && <img src={data.cover_image} alt="" className="info-cover" />}
              <div className="info-meta-text">
                <h3 style={{ fontSize: '1.15rem', marginBottom: 4 }}>{data.title}</h3>
                {data.title_english && data.title_english !== data.title && (
                  <p style={{ color: 'var(--muted)', fontSize: '0.83rem', marginBottom: 6 }}>{data.title_english}</p>
                )}
                {info?.title_native && (
                  <p style={{ color: 'var(--muted)', fontSize: '0.78rem', marginBottom: 8 }}>{info.title_native}</p>
                )}
                <div className="info-tags">
                  {data.format && <span className="info-tag">{data.format}</span>}
                  {data.season && data.season_year && <span className="info-tag">{data.season} {data.season_year}</span>}
                  {data.status && <span className="info-tag">{data.status}</span>}
                  {data.total_episodes > 0 && <span className="info-tag">{data.total_episodes} eps</span>}
                  {info?.duration && <span className="info-tag">{info.duration} min/ep</span>}
                </div>
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: 20, flexShrink: 0 }}>✕</button>
          </div>

          {/* Stats */}
          <div className="info-stats">
            <div className="info-stat">
              <div className="info-stat-val" style={{ color: 'var(--warn)' }}>
                {data.anilist_score ? Number(data.anilist_score).toFixed(1) : '—'}
              </div>
              <div className="info-stat-label">AniList score</div>
            </div>
            <div className="info-stat">
              <div className="info-stat-val">{info?.popularity?.toLocaleString() || '—'}</div>
              <div className="info-stat-label">Popularity</div>
            </div>
            <div className="info-stat">
              <div className="info-stat-val">{info?.favourites?.toLocaleString() || '—'}</div>
              <div className="info-stat-label">Favorites</div>
            </div>
          </div>

          {/* Studios */}
          {studios.length > 0 && (
            <div>
              <div className="section-title">Studio</div>
              <p style={{ fontSize: '0.85rem' }}>{studios.join(', ')}</p>
            </div>
          )}

          {/* Description */}
          {data.description && (
            <div>
              <div className="section-title">Synopsis</div>
              <p className="info-description">{data.description}</p>
            </div>
          )}

          {/* Genres */}
          {genres.length > 0 && (
            <div>
              <div className="section-title">Genres</div>
              <div className="info-tags">
                {genres.map(g => <span key={g} className="info-tag">{g}</span>)}
              </div>
            </div>
          )}

          {/* Tags */}
          {tags.length > 0 && (
            <div>
              <div className="section-title">Tags</div>
              <div className="info-tags">
                {tags.slice(0, 12).map(t => (
                  <span key={t} style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 99, background: 'var(--surface-3)', color: 'var(--muted)' }}>{t}</span>
                ))}
              </div>
            </div>
          )}

          {/* Staff */}
          {info?.staff?.length > 0 && (
            <div>
              <div className="section-title">Staff</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px' }}>
                {info.staff.map((s, i) => (
                  <span key={i} style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    <span style={{ color: 'var(--text)' }}>{s.name}</span> — {s.role}
                  </span>
                ))}
              </div>
            </div>
          )}

          {loading && <p style={{ color: 'var(--muted)', fontSize: '0.83rem' }}>Loading details...</p>}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
            <select value={selectedQueue} onChange={e => setSelectedQueue(e.target.value)} style={{ minWidth: 140 }}>
              {queues.map(qu => <option key={qu.name} value={qu.name}>{qu.name}</option>)}
            </select>
            <button
              className={`button ${isAdded ? 'success' : ''}`}
              onClick={handleAdd}
              disabled={adding || isAdded}
            >
              {adding ? 'Adding...' : isAdded ? '✓ Already added' : '+ Add to queue'}
            </button>
            {data.info_url && (
              <a href={data.info_url} target="_blank" rel="noreferrer" className="button ghost small-button">
                View on AniList ↗
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
