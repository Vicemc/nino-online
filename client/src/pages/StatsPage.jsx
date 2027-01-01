import React, { useState, useEffect } from 'react'
import { api } from '../api.js'
import { seasonLabel } from '../lib.js'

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
    } catch (err) {
      alert('Não foi possível exportar: ' + err.message)
    } finally { setExporting(false) }
  }

  async function doImport(e) {
    const file = e.target.files[0]
    if (!file) return
    setImporting(true)
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      if (!data.version || !Array.isArray(data.anime)) { alert('Esse arquivo não é um backup da Nino'); return }
      if (!confirm(`Importar ${data.anime.length} animes? Isso substitui todos os seus dados atuais.`)) return
      await api.importBackup(data)
      window.location.reload()
    } catch (err) {
      alert('Não foi possível importar: ' + err.message)
    } finally {
      setImporting(false)
      e.target.value = ''
    }
  }

  if (error) return <div className="error">{error}</div>
  if (!stats) return <div style={{ color: 'var(--muted)', padding: 40, textAlign: 'center' }}>Carregando…</div>

  const maxGenre = stats.topGenres[0]?.count || 1
  const totalAnimes = stats.totalAnimes || 1

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h1>Estatísticas</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={doExport} disabled={exporting} className="button ghost small-button">
            {exporting ? '...' : 'Exportar backup'}
          </button>
          <label className="button ghost small-button" style={{ cursor: 'pointer' }}>
            {importing ? '...' : 'Importar backup'}
            <input type="file" accept=".json" onChange={doImport} style={{ display: 'none' }} disabled={importing} />
          </label>
        </div>
      </div>

      {/* Stat cards */}
      <div className="stats-grid">
        <StatCard label="Animes" value={stats.totalAnimes} />
        <StatCard label="Episódios vistos" value={stats.totalEps} />
        <StatCard label="Horas assistidas" value={stats.horasAssistidas} sub="cerca de 24 min por ep." />
        <StatCard label="Completos" value={stats.concluidos} />
      </div>

      {/* Por fila */}
      {stats.porFila.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 14 }}>Por fila</h3>
          {stats.porFila.map(row => (
            <BarRow
              key={row.name}
              label={`${row.name}${row.season ? `, ${seasonLabel(row.season)}` : ''}${row.year ? ` ${row.year}` : ''}`}
              value={row.total}
              max={totalAnimes}
              color={'var(--hair)'}
              count={row.total}
            />
          ))}
        </div>
      )}

      {/* Genres */}
      {stats.topGenres.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 14 }}>Gêneros</h3>
          {stats.topGenres.map(({ genre, count }) => (
            <BarRow key={genre} label={genre} value={count} max={maxGenre} color="var(--hair)" />
          ))}
        </div>
      )}

      {/* Adicionados recentemente */}
      {stats.recentlyAdded.length > 0 && (
        <div>
          <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--muted)', marginBottom: 12 }}>Atividade recente</h3>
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
                    {new Date(a.updated_at).toLocaleDateString('pt-BR')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.totalAnimes === 0 && (
        <p style={{ color: 'var(--muted)', textAlign: 'center', padding: 40 }}>
          Nenhum anime ainda
        </p>
      )}
    </div>
  )
}
