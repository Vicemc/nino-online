// AniList GraphQL, called directly from the browser.
// AniList allows CORS, so we no longer need a server to proxy this.

const ANILIST_URL = 'https://graphql.anilist.co'

export async function anilistQuery(query, variables = {}, token) {
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ query, variables }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.errors?.length) {
    const message = res.status === 429
      ? 'O AniList pediu para esperar um minuto antes de tentar de novo.'
      : json.errors?.[0]?.message || `O AniList respondeu com erro ${res.status}`
    throw Object.assign(new Error(message), { status: res.status })
  }
  return json.data
}

export async function searchAnime(search) {
  const query = `
    query ($search: String) {
      Page(perPage: 12) {
        media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
          id
          title { romaji english }
          episodes status
          coverImage { large medium }
          bannerImage
          averageScore
          genres
          description(asHtml: false)
          season seasonYear
          format
          siteUrl
          nextAiringEpisode { episode airingAt }
        }
      }
    }
  `
  const data = await anilistQuery(query, { search })
  return (data?.Page?.media || []).map(mapMedia)
}

export async function getAnimeById(id) {
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        title { romaji english native }
        episodes status
        coverImage { large medium }
        bannerImage
        averageScore meanScore
        genres tags { name }
        description(asHtml: false)
        season seasonYear startDate { year month day }
        format source
        studios { nodes { name isAnimationStudio } }
        staff { edges { role node { name { full } } } }
        siteUrl
        nextAiringEpisode { episode airingAt }
        trailer { id site }
        duration
        popularity favourites
        ${RELATIONS}
      }
    }
  `
  const data = await anilistQuery(query, { id: Number(id) })
  const m = data?.Media
  if (!m) return null
  return {
    ...mapMedia(m),
    title_native: m.title?.native,
    mean_score: m.meanScore,
    tags: (m.tags || []).map(t => t.name).slice(0, 10),
    studios: (m.studios?.nodes || []).filter(s => s.isAnimationStudio).map(s => s.name),
    source: m.source,
    duration: m.duration,
    popularity: m.popularity,
    favourites: m.favourites,
    start_date: m.startDate,
    staff: (m.staff?.edges || []).slice(0, 6).map(e => ({ role: e.role, name: e.node?.name?.full })),
    trailer: m.trailer,
    studio: mapStudio(m),
    relations: mapRelations(m),
  }
}

const RELATIONS = `relations { edges {
  relationType(version: 2)
  node { id type format episodes seasonYear title { romaji } coverImage { large } }
} }`

const mapStudio = m => (m.studios?.nodes || []).filter(s => s.isAnimationStudio).map(s => s.name).join(', ') || null

// Only what ties seasons of the same story together.
const SAME_STORY = ['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY']
const mapRelations = m => (m.relations?.edges || [])
  .filter(e => e.node?.type === 'ANIME' && SAME_STORY.includes(e.relationType))
  .map(({ relationType, node: n }) => ({
    id: n.id, type: relationType, title: n.title?.romaji, format: n.format,
    total_episodes: n.episodes, season_year: n.seasonYear, cover_image: n.coverImage?.large,
  }))

// Studio and relations for titles added before Nino stored them. 50 per request.
export async function getDetails(ids) {
  const out = {}
  for (let i = 0; i < ids.length; i += 50) {
    const data = await anilistQuery(`
      query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) {
        id studios { nodes { name isAnimationStudio } } ${RELATIONS}
      } } }`, { ids: ids.slice(i, i + 50) })
    for (const m of data?.Page?.media || []) out[m.id] = { studio: mapStudio(m), relations: mapRelations(m) }
  }
  return out
}

export function mapMedia(m) {
  return {
    anilist_id: m.id,
    title: m.title?.romaji || '',
    title_english: m.title?.english || m.title?.romaji || '',
    total_episodes: m.episodes || 0,
    cover_image: m.coverImage?.large || m.coverImage?.medium || '',
    banner_image: m.bannerImage || '',
    anilist_score: m.averageScore ? m.averageScore / 10 : null,
    genres: m.genres || [],
    description: (m.description || '').replace(/<[^>]+>/g, '').slice(0, 800),
    status: m.status,
    season: m.season,
    season_year: m.seasonYear,
    format: m.format,
    info_url: m.siteUrl || `https://anilist.co/anime/${m.id}`,
    next_airing: m.nextAiringEpisode,
  }
}
