// Two-way sync with the user's AniList list.
// Nino → AniList: each change is sent as it happens.
// AniList → Nino: compared on request; differences are shown and the user picks.

import { anilistQuery } from './anilist.js'
import { getAnilistToken, forgetAnilistToken } from './anilistAuth.js'

const TO_ANILIST = {
  WATCHING: 'CURRENT', PLANNING: 'PLANNING', PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED', DROPPED: 'DROPPED', REPEATING: 'REPEATING',
}
const FROM_ANILIST = Object.fromEntries(Object.entries(TO_ANILIST).map(([a, b]) => [b, a]))

// AniList has no "skimmed" status, so those entries stay only in Nino.
export const isSyncable = a => Boolean(a.anilist_id && TO_ANILIST[a.status])

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function authed(query, variables) {
  const token = getAnilistToken()
  if (!token) throw new Error('AniList desconectado')
  try {
    return await anilistQuery(query, variables, token)
  } catch (e) {
    if (e.status === 401 || /invalid token/i.test(e.message)) {
      forgetAnilistToken()
      throw new Error('O acesso ao AniList expirou. Conecte de novo em Ajustes.')
    }
    throw e
  }
}

export const getViewer = async () => (await authed('query { Viewer { id name } }')).Viewer

const fuzzy = d => {
  if (!d) return undefined
  const [year, month, day] = d.split('-').map(Number)
  return { year, month, day }
}

// Edits made in a burst (several +1 clicks) become a single request per title.
const waiting = new Map()
let chain = Promise.resolve()

export function pushEntry(item, onError) {
  if (!isSyncable(item) || !getAnilistToken()) return
  clearTimeout(waiting.get(item.id))
  waiting.set(item.id, setTimeout(() => {
    waiting.delete(item.id)
    chain = chain.then(() => saveEntry(item)).catch(onError)
  }, 1500))
}

// exact: the user chose Nino's version, so "no score" clears AniList's too.
function saveEntry(a, exact = false) {
  return authed(`
    mutation ($mediaId: Int, $status: MediaListStatus, $progress: Int, $scoreRaw: Int,
              $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput) {
      SaveMediaListEntry(mediaId: $mediaId, status: $status, progress: $progress, scoreRaw: $scoreRaw,
                         startedAt: $startedAt, completedAt: $completedAt) { id }
    }`, {
    mediaId: a.anilist_id,
    status: TO_ANILIST[a.status],
    progress: a.progress || 0,
    // undefined is left out of the request, so AniList keeps what it has.
    scoreRaw: a.my_score ? Math.round(a.my_score * 10) : exact ? 0 : undefined,
    startedAt: fuzzy(a.started_on),
    completedAt: a.status === 'COMPLETED' ? fuzzy(a.finished_on) : undefined,
  })
}

export const overwriteEntry = a => saveEntry(a, true)

// AniList allows about 30 requests a minute at the moment: one every 2.2 s.
export async function pushMany(items, onProgress) {
  for (let i = 0; i < items.length; i++) {
    if (i) await sleep(2200)
    await saveEntry(items[i])
    onProgress(i + 1)
  }
}

const isoDate = d => d?.year && d.month && d.day
  ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : null

export async function compareWithAnilist(anime) {
  const viewer = await getViewer()
  const { MediaListCollection } = await authed(`
    query ($userId: Int) {
      MediaListCollection(userId: $userId, type: ANIME) {
        lists { entries {
          mediaId status progress score(format: POINT_10_DECIMAL)
          startedAt { year month day } completedAt { year month day }
          media {
            id title { romaji english } episodes status coverImage { large medium } bannerImage
            averageScore genres season seasonYear format siteUrl
          }
        } }
      }
    }`, { userId: viewer.id })

  // The same entry can be in several custom lists.
  const remote = new Map()
  for (const l of MediaListCollection?.lists || []) for (const e of l.entries) remote.set(e.mediaId, e)

  const differences = [], onlyNino = []
  for (const a of anime.filter(a => a.anilist_id)) {
    const e = remote.get(a.anilist_id)
    remote.delete(a.anilist_id)
    if (!isSyncable(a)) continue
    if (!e) { onlyNino.push(a); continue }
    const theirs = { status: FROM_ANILIST[e.status], progress: e.progress || 0, my_score: e.score || null }
    const mine = { status: a.status, progress: a.progress || 0, my_score: a.my_score ? Number(a.my_score) : null }
    const fields = Object.keys(mine).filter(k => mine[k] !== theirs[k])
    if (fields.length) differences.push({ item: a, fields, mine, theirs, dates: { started_on: isoDate(e.startedAt), finished_on: isoDate(e.completedAt) } })
  }
  const onlyAnilist = [...remote.values()].map(e => ({
    media: e.media,
    entry: {
      status: FROM_ANILIST[e.status] || 'PLANNING', progress: e.progress || 0, my_score: e.score || null,
      started_on: isoDate(e.startedAt), finished_on: isoDate(e.completedAt),
    },
  }))
  return { viewer, differences, onlyNino, onlyAnilist }
}
