// AniList GraphQL, called directly from the browser.
// AniList allows CORS, so we no longer need a server to proxy this.

const ANILIST_URL = 'https://graphql.anilist.co'

async function anilistQuery(query, variables = {}) {
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  return res.json()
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
  const json = await anilistQuery(query, { search })
  return (json.data?.Page?.media || []).map(mapMedia)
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
      }
    }
  `
  const json = await anilistQuery(query, { id: Number(id) })
  const m = json.data?.Media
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
  }
}

function mapMedia(m) {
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
