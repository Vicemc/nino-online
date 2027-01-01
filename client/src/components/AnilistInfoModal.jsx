import React, { useState, useEffect } from 'react'
import { api } from '../api.js'
import { num, seasonLabel } from '../lib.js'
import { CloseButton, useEscape } from './ui.jsx'

const AIRING = { FINISHED: 'Encerrado', RELEASING: 'Em exibição', NOT_YET_RELEASED: 'Ainda não lançado', CANCELLED: 'Cancelado', HIATUS: 'Em hiato' }

export function AnilistInfoModal({ anime: initial, queues, onAdd, onClose, isAdded }) {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [selectedQueue, setSelectedQueue] = useState(queues[0]?.name || '')

  useEscape(onClose)

  useEffect(() => {
    api.getAnilistInfo(initial.anilist_id)
      .then(i => setInfo(i || initial))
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
    await onAdd({ ...data, queue: selectedQueue })
    setAdding(false)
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
                  {data.season && data.season_year && <span className="info-tag">{seasonLabel(data.season)} {data.season_year}</span>}
                  {AIRING[info?.status] && <span className="info-tag">{AIRING[info.status]}</span>}
                  {data.total_episodes > 0 && <span className="info-tag">{data.total_episodes} ep.</span>}
                  {info?.duration && <span className="info-tag">{info.duration} min por ep.</span>}
                </div>
              </div>
            </div>
            <CloseButton onClick={onClose} />
          </div>

          {/* Stats */}
          <div className="info-stats">
            <div className="info-stat">
              <div className="info-stat-val" style={{ color: 'var(--hair)' }}>
                {data.anilist_score ? num(data.anilist_score) : '–'}
              </div>
              <div className="info-stat-label">Nota AniList</div>
            </div>
            <div className="info-stat">
              <div className="info-stat-val">{info?.popularity?.toLocaleString('pt-BR') || '–'}</div>
              <div className="info-stat-label">Popularidade</div>
            </div>
            <div className="info-stat">
              <div className="info-stat-val">{info?.favourites?.toLocaleString('pt-BR') || '–'}</div>
              <div className="info-stat-label">Favoritos</div>
            </div>
          </div>

          {/* Studios */}
          {studios.length > 0 && (
            <div>
              <div className="section-title">Estúdio</div>
              <p style={{ fontSize: '0.85rem' }}>{studios.join(', ')}</p>
            </div>
          )}

          {/* Description */}
          {data.description && (
            <div>
              <div className="section-title">Sinopse</div>
              <p className="info-description">{data.description}</p>
            </div>
          )}

          {/* Genres */}
          {genres.length > 0 && (
            <div>
              <div className="section-title">Gêneros</div>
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
              <div className="section-title">Equipe</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px' }}>
                {info.staff.map((s, i) => (
                  <span key={i} style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    <span style={{ color: 'var(--text)' }}>{s.name}</span>, {s.role}
                  </span>
                ))}
              </div>
            </div>
          )}

          {loading && <p style={{ color: 'var(--muted)', fontSize: '0.83rem' }}>Carregando…</p>}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
            {!isAdded && <>
              <select aria-label="Fila" value={selectedQueue} onChange={e => setSelectedQueue(e.target.value)} style={{ minWidth: 140 }}>
                {queues.map(qu => <option key={qu.name} value={qu.name}>{qu.name}</option>)}
              </select>
              <button
                className="button"
                onClick={handleAdd}
                disabled={adding}
              >
                {adding ? 'Adicionando…' : 'Adicionar'}
              </button>
            </>}
            {data.info_url && (
              <a href={data.info_url} target="_blank" rel="noreferrer" className="button ghost small-button">
                Ver no AniList
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
