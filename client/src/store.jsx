import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import { pushEntry } from './sync.js'
import { getDetails } from './anilist.js'
import { STARTER_SMART_QUEUES, progressPatch, statusPatch } from './lib.js'

const Store = createContext(null)
export const useNino = () => useContext(Store)

const DEFAULT_SETTINGS = {
  theme: 'coral', blurSpoilers: true, sync: true, goal: 20,
  widgets: ['continue', 'streak', 'goal', 'today', 'lastNote', 'pick'],
  shelves: ['active', 'next', 'planning'],
}

export function NinoProvider({ children }) {
  const [anime, setAnime] = useState([])
  const [queues, setQueues] = useState([])
  const [notes, setNotes] = useState([])
  const [smartQueues, setSmartQueues] = useState([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [log, setLog] = useState([])
  const [toast, setToast] = useState(null)
  const [openItem, setOpenItem] = useState(null)   // { id, tab }

  // Handlers read the latest rows from here, so two quick clicks on "+1" count
  // as two episodes even before the first answer comes back.
  const rows = useRef([])
  const put = useCallback(next => { rows.current = next; setAnime(next) }, [])
  const timer = useRef()

  const notify = useCallback((message, undo) => {
    clearTimeout(timer.current)
    setToast({ message, undo })
    timer.current = setTimeout(() => setToast(null), undo ? 6000 : 5000)
  }, [])

  const load = useCallback(async () => {
    const [a, q, n, s, conf, l] = await Promise.all([
      api.getAnime(), api.getQueues(), api.getNotes(), api.getSmartQueues(), api.getSettings(), api.getProgressLog(),
    ])
    put(a); setQueues(q); setNotes(n); setLog(l)
    const merged = { ...DEFAULT_SETTINGS, ...conf }
    setSettings(merged)
    if (!conf.seeded) {
      // First visit to v4: start with a few smart queues, once.
      const made = s.length ? s : await Promise.all(STARTER_SMART_QUEUES.map((x, i) => api.saveSmartQueue({ ...x, order_index: i })))
      setSmartQueues(made)
      setSettings({ ...merged, seeded: true })
      await api.saveSettings({ ...conf, seeded: true })
    } else setSmartQueues(s)
  }, [put])

  const refreshLog = id => api.getProgressLogOf(id)
    .then(mine => setLog(all => [...all.filter(l => l.anime_id !== id), ...mine]))
    .catch(() => {})

  // Shows the change at once, saves it, and puts the old row back if that fails.
  const patchAnime = useCallback(async (id, patch) => {
    const before = rows.current.find(a => a.id === id)
    if (!before || !Object.keys(patch).length) return
    put(rows.current.map(a => a.id === id ? { ...a, ...patch } : a))
    try {
      const saved = await api.updateAnime(id, patch)
      if ('progress' in patch) refreshLog(id)
      if (settings.sync && ['progress', 'status', 'my_score'].some(k => k in patch)) {
        pushEntry(rows.current.find(a => a.id === id), e => notify(`Não foi para o AniList: ${e.message}`))
      }
      return saved
    } catch (e) {
      const old = Object.fromEntries(Object.keys(patch).map(k => [k, before[k]]))
      put(rows.current.map(a => a.id === id ? { ...a, ...old } : a))
      notify(`Não foi possível salvar: ${e.message}`)
    }
  }, [settings.sync, notify, put])

  const change = useCallback((id, patch, message) => {
    const before = rows.current.find(a => a.id === id)
    const old = Object.fromEntries(Object.keys(patch).map(k => [k, before[k] ?? null]))
    notify(message, () => { setToast(null); patchAnime(id, old) })
    return patchAnime(id, patch)
  }, [patchAnime, notify])

  const actions = useMemo(() => {
    const row = id => rows.current.find(a => a.id === id)
    return {
      setProgress(id, n) {
        const a = row(id), patch = progressPatch(a, n)
        if (patch.progress === a.progress && !patch.status) return
        return change(id, patch, patch.status === 'COMPLETED' ? `${a.title}: completo` : `${a.title}: ep. ${patch.progress}`)
      },
      setStatus(id, status) {
        const a = row(id)
        if (a.status === status) return
        if (status === 'REPEATING') {
          // Not undoable: the database opens a new run.
          if (confirm(`Rever "${a.title}" desde o episódio 1? O registro da vez anterior fica guardado.`)) return patchAnime(id, statusPatch(a, status))
          return
        }
        return change(id, statusPatch(a, status), `${a.title} mudou de status`)
      },
      patch: patchAnime,
      async add(data) {
        const created = await api.createAnime({ queue: queues[0]?.name, ...data })
        put([...rows.current, created])
        if (settings.sync) pushEntry(created, e => notify(`Não foi para o AniList: ${e.message}`))
        return created
      },
      async addById(anilistId, status = 'PLANNING', queue) {
        try {
          const info = await api.getAnilistInfo(anilistId)
          if (!info) throw new Error('Não encontrado no AniList')
          const created = await actions.add({ ...info, status, ...(queue && { queue }) })
          notify(`${created.title} na lista`)
        } catch (e) { notify(e.message) }
      },
      async remove(id) {
        const a = row(id)
        if (!confirm(`Excluir "${a.title}"? As anotações e o registro de episódios vão junto.`)) return
        try {
          await api.deleteAnime(id)
          put(rows.current.filter(x => x.id !== id))
          setNotes(ns => ns.filter(n => n.anime_id !== id))
          setLog(ls => ls.filter(l => l.anime_id !== id))
          setOpenItem(null)
        } catch (e) { notify(`Não foi possível excluir: ${e.message}`) }
      },
    }
  }, [change, patchAnime, notify, put, queues, settings.sync])

  const wrap = fn => async (...args) => {
    try { return await fn(...args) } catch (e) { notify(`Não foi possível salvar: ${e.message}`) }
  }

  const noteActions = {
    add: wrap(async d => { const n = await api.createNote(d); setNotes(ns => [...ns, n]); return n }),
    update: wrap(async (id, patch) => { const n = await api.updateNote(id, patch); setNotes(ns => ns.map(x => x.id === id ? n : x)) }),
    remove: wrap(async id => {
      if (!confirm('Excluir esta anotação?')) return
      await api.deleteNote(id); setNotes(ns => ns.filter(n => n.id !== id))
    }),
  }

  const saveSmart = wrap(async q => {
    const saved = await api.saveSmartQueue({ order_index: smartQueues.length, ...q })
    setSmartQueues(list => q.id ? list.map(x => x.id === q.id ? saved : x) : [...list, saved])
    return saved
  })
  const deleteSmart = wrap(async id => {
    await api.deleteSmartQueue(id)
    setSmartQueues(list => list.filter(q => q.id !== id))
  })

  const saveSettings = patch => {
    const next = { ...settings, ...patch }
    setSettings(next)
    api.saveSettings(next).catch(e => notify(`Não foi possível salvar: ${e.message}`))
  }

  // Titles added before v4 have no studio or franchise yet.
  const fetchDetails = useCallback(async () => {
    const missing = rows.current.filter(a => a.anilist_id && a.relations == null)
    if (!missing.length) return
    const details = await getDetails(missing.map(a => a.anilist_id))
    await Promise.all(missing.map(async a => {
      const patch = { studio: a.studio, relations: [], ...details[a.anilist_id] }
      await api.updateAnime(a.id, patch)
      put(rows.current.map(x => x.id === a.id ? { ...x, ...patch } : x))
    }))
  }, [put])

  const value = {
    anime, queues, notes, smartQueues, settings, log, toast, openItem,
    load, notify, setToast, fetchDetails, saveSettings, saveSmart, deleteSmart, noteActions, ...actions,
    open: (id, tab = 'progress') => setOpenItem({ id, tab }), close: () => setOpenItem(null),
  }
  return <Store.Provider value={value}>{children}</Store.Provider>
}
