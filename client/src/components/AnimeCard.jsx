import React from 'react'
import { useNino } from '../store.jsx'
import { Icon } from './Icon.jsx'
import { Cover, CoverProgress } from './ui.jsx'
import { num, progressText } from '../lib.js'

// "crunchyroll.com/x" without https:// would open a page inside Nino.
function watchUrl(item, ep) {
  const url = (item.watch_url || '').trim()
  if (!url) return `https://www.google.com/search?q=${encodeURIComponent(`${item.title} episode ${ep}`)}`
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

// A real link, not window.open: ad blockers silently cancel window.open.
export function WatchButton({ item, className = '' }) {
  const { setProgress } = useNino()
  const next = (item.progress || 0) + 1
  if (item.total_episodes && item.progress >= item.total_episodes) return null
  return (
    <a
      className={`button ${className}`}
      href={watchUrl(item, next)}
      target="_blank"
      rel="noopener noreferrer"
      // Wait for the browser to follow the link: saving right away would already
      // change the address to the following episode.
      onClick={() => setTimeout(() => setProgress(item.id, next), 0)}
    ><Icon name="play" />Assistir ep. {next}</a>
  )
}

export function EpisodeGrid({ item, notes = [], max = 80 }) {
  const { setProgress } = useNino()
  const watched = item.progress || 0
  const total = item.total_episodes || watched + 3
  // Long series: show the stretch around the current episode.
  const from = total > max ? Math.max(0, Math.min(total - max, watched - Math.round(max * 0.75))) : 0
  const noted = new Set(notes.map(n => n.episode))
  return (
    <div className="ep-grid">
      {from > 0 && <span className="muted">{from} +</span>}
      {Array.from({ length: Math.min(max, total - from) }, (_, i) => from + i + 1).map(n => (
        <button
          key={n}
          className={`ep-dot ${n <= watched ? 'watched' : ''} ${noted.has(n) ? 'noted' : ''}`}
          title={`Ep. ${n}${noted.has(n) ? ', com anotação' : ''}`}
          aria-label={`Episódio ${n}`}
          // Clicking the last watched one unmarks it.
          onClick={() => setProgress(item.id, n === watched ? n - 1 : n)}
        />
      ))}
    </div>
  )
}

export function AnimeCard({ item }) {
  const { open } = useNino()
  return (
    <article className="anime-card">
      <button className="cover-button" onClick={() => open(item.id)} aria-label={item.title}>
        <Cover src={item.cover_image} title={item.title} />
        {item.my_score > 0 && <span className="score-badge">{num(item.my_score)}</span>}
        <CoverProgress item={item} />
      </button>
      <h3>{item.title}</h3>
      <p className="muted">{progressText(item)}{item.status === 'REPEATING' && ', revendo'}</p>
      {item.note && <p className="note-line">{item.note}</p>}
      {item.status !== 'DROPPED' && <WatchButton item={item} className="secondary watch-button" />}
    </article>
  )
}
