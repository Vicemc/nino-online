import React, { useState, useEffect } from 'react'
import { api } from '../api.js'

function StatCard({ label, value, sub, color }) {
  return (
    <div className="stat-card">
      <div className="stat-card-label">{label}</div>
      <div className="stat-card-value" style={{ color: color || 'var(--text)' }}>{value}</div>
      {sub && <div className="stat-card-sub">{sub}</div>}
    </div>
  )
}

function BarRow({ label, value, max, color, count }) {
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color || 'var(--primary)' }} />
      </div>
      <span className="bar-count">{count ?? value}</span>
    </div>
  )
}

export function StatsPage() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    api.getStats()
      .then(setStats)
      .catch(e => setError(String(e.message || e)))
  }, [])

  async function doExport() {
    setExporting(true)
    try {
      const blob = await api.exportBackup()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `nino-backup-${new Date().toISOString().slice(0,10)}.json`; a.click()
      URL.revokeObjectURL(url)
    } finally { setExporting(false) }
  }

  async function doImport(e) {
    const file = e.target.files[0]
    if (!file) return
    setImporting(true)
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      if (!data.version || !data.anime) { alert('Invalid backup file'); return }
      if (!confirm(`Import ${data.anime.length} anime? This will replace all your current data.`)) return
      await api.importBackup(data)
      window.location.reload()
    } catch (err) {
      alert('Import failed: ' + err.message)
    } finally {
      setImporting(false)
      e.target.value = ''
    }
  }

  if (error) return <div className="error">{error}</div>
  if (!stats) return <div style={{ color: 'var(--muted)', padding: 40, textAlign: 'center' }}>Loading stats...</div>

  const maxGenre = stats.topGenres[0]?.count || 1
  const totalAnimes = stats.totalAnimes || 1

  const QUEUE_COLORS = ['#6c7cff','#ff6b9d','#ff9f43','#4ecca3','#4d96ff','#8b5cf6']

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Statistics</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={doExport} disabled={exporting} className="button ghost small-button">
            {exporting ? '...' : '⬇ Export backup'}
          </button>
          <label className="button ghost small-button" style={{ cursor: 'pointer' }}>
            {importing ? '...' : '⬆ Import backup'}
            <input type="file" accept=".json" onChange={doImport} style={{ display: 'none' }} disabled={importing} />
          </label>
        </div>
      </div>

      {/* Stat cards */}
      <div className="stats-grid">
        <StatCard label="Total anime" value={stats.totalAnimes} color="var(--primary)" />
        <StatCard label="Episodes watched" value={stats.totalEps} sub="episodes" color="var(--accent2)" />
        <StatCard label="Hours watched" value={stats.horasAssistidas} sub="~24 min per ep" color="#ff9f43" />
        <StatCard label="Completed" value={stats.concluidos} color="var(--success)" />
      </div>

      {/* By queue */}
      {stats.porFila.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 14 }}>By queue</h3>
          {stats.porFila.map((row, i) => (
            <BarRow
              key={row.name}
              label={`${row.name}${row.season ? ` · ${row.season}` : ''}${row.year ? ` ${row.year}` : ''}`}
              value={row.total}
              max={totalAnimes}
              color={QUEUE_COLORS[i % QUEUE_COLORS.length]}
              count={row.total}
            />
          ))}
        </div>
      )}

      {/* Genres */}
      {stats.topGenres.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 14 }}>Top genres</h3>
          {stats.topGenres.map(({ genre, count }) => (
            <BarRow key={genre} label={genre} value={count} max={maxGenre} color="var(--primary)" />
          ))}
        </div>
      )}

      {/* Adicionados recentemente */}
      {stats.recentlyAdded.length > 0 && (
        <div>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 12 }}>Recently added</h3>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {stats.recentlyAdded.map(a => (
              <div key={a.id} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                background: 'var(--surface-2)', border: '1px solid var(--border)',
                borderRadius: 10, padding: '8px 12px',
              }}>
                {a.cover_image && <img src={a.cover_image} alt="" style={{ width: 28, height: 40, objectFit: 'cover', borderRadius: 4 }} />}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{a.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {new Date(a.updated_at).toLocaleDateString('en-US')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.totalAnimes === 0 && (
        <p style={{ color: 'var(--muted)', textAlign: 'center', padding: 40 }}>
          No anime tracked yet. Add some!
        </p>
      )}
    </div>
  )
}
