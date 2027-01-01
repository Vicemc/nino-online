import React, { useState, useEffect, useRef } from 'react'
import { api } from '../api.js'
import { num, seasonLabel } from '../lib.js'
import { AnilistInfoModal } from './AnilistInfoModal.jsx'
import { CloseButton, useEscape } from './ui.jsx'

export function AnilistSearchModal({ queues, onAdd, onClose }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedQueue, setSelectedQueue] = useState(queues[0]?.name || '')
  const [adding, setAdding] = useState(null)
  const [added, setAdded] = useState(new Set())
  const [infoAnime, setInfoAnime] = useState(null)
  const [status, setStatus] = useState('WATCHING')
  const [error, setError] = useState('')
  useEscape(onClose)
  const timer = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  useEffect(() => {
    clearTimeout(timer.current)
    if (q.length < 2) { setResults([]); return }
    timer.current = setTimeout(async () => {
      setLoading(true)
      setError('')
      try { setResults(await api.searchAnilist(q)) }
      catch (e) { setResults([]); setError(e.message) }
      finally { setLoading(false) }
    }, 380)
    return () => clearTimeout(timer.current)
  }, [q])

  async function handleAdd(anime) {
    setAdding(anime.anilist_id)
    try {
      await onAdd({ ...anime, status, queue: anime.queue || selectedQueue || queues[0]?.name })
      setAdded(prev => new Set([...prev, anime.anilist_id]))
    } catch (e) {
      setError(e.message)
    } finally { setAdding(null) }
  }

  function parseGenres(g) {
    if (Array.isArray(g)) return g.slice(0, 3)
    try { return JSON.parse(g || '[]').slice(0, 3) } catch { return [] }
  }

  return (
    <>
      <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && onClose()}>
        <div className="modal wide" style={{ display: 'flex', flexDirection: 'column', gap: 0, padding: 0 }}>
          {/* Header */}
          <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                ref={inputRef}
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Buscar no AniList"
                aria-label="Buscar no AniList"
                style={{ flex: '1 1 200px', fontSize: 16 }}
              />
              <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>
                <option value="WATCHING">Assistindo</option>
                <option value="PLANNING">Quero ver</option>
              </select>
              <select aria-label="Fila" value={selectedQueue} onChange={e => setSelectedQueue(e.target.value)} style={{ minWidth: 130 }}>
                {queues.map(qu => <option key={qu.name} value={qu.name}>{qu.name}</option>)}
              </select>
              <CloseButton onClick={onClose} />
            </div>
          </div>

          {/* Results */}
          <div style={{ overflowY: 'auto', flex: 1, maxHeight: '70vh' }}>
            {error && <p className="error" style={{ margin: 16 }}>{error}</p>}
            {loading && <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>Buscando…</div>}
            {!loading && !error && q.length >= 2 && results.length === 0 && (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>Nenhum resultado para "{q}"</div>
            )}
            {results.map(anime => {
              const isAdded = added.has(anime.anilist_id)
              const isAdding = adding === anime.anilist_id
              return (
                <div key={anime.anilist_id} className="search-result-item" style={{ padding: '10px 20px' }}>
                  {anime.cover_image
                    ? <img src={anime.cover_image} alt="" />
                    : <div style={{ width: 44, height: 62, background: 'var(--surface-3)', borderRadius: 6, flexShrink: 0 }}/>
                  }
                  <div className="search-result-info">
                    <h4>{anime.title}</h4>
                    {anime.title_english && anime.title_english !== anime.title && (
                      <p style={{ color: 'var(--muted)', fontSize: '0.76rem', marginBottom: 2 }}>{anime.title_english}</p>
                    )}
                    <p>
                      {anime.total_episodes > 0 && <span style={{ marginRight: 8 }}>{anime.total_episodes} ep.</span>}
                      {anime.anilist_score > 0 && <span style={{ color: 'var(--hair)', marginRight: 8 }}>{num(anime.anilist_score)}</span>}
                      {anime.season_year && <span style={{ color: 'var(--muted)' }}>{seasonLabel(anime.season)} {anime.season_year}</span>}
                    </p>
                    <div className="genre-pills">
                      {parseGenres(anime.genres).map(g => <span key={g} className="genre-pill">{g}</span>)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      className="button ghost small-button"
                      onClick={() => setInfoAnime(anime)}
                    >Ficha</button>
                    <button
                      className={`button small-button ${isAdded ? 'success' : ''}`}
                      onClick={() => !isAdded && handleAdd(anime)}
                      disabled={isAdding || isAdded}
                    >
                      {isAdding ? '...' : isAdded ? 'Adicionado' : 'Adicionar'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {infoAnime && (
        <AnilistInfoModal
          anime={infoAnime}
          queues={queues}
          onAdd={handleAdd}
          onClose={() => setInfoAnime(null)}
          isAdded={added.has(infoAnime.anilist_id)}
        />
      )}
    </>
  )
}
