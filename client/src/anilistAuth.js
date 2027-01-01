// AniList login (OAuth implicit grant). The token lives only in this browser.
// It lasts one year and AniList has no refresh token: after that, log in again.

const TOKEN_KEY = 'nino-anilist-token'
const PENDING_KEY = 'nino-anilist-pending'

export const anilistClientId = import.meta.env.VITE_ANILIST_CLIENT_ID || ''

export function startAnilistLogin() {
  sessionStorage.setItem(PENDING_KEY, '1')
  const q = new URLSearchParams({ client_id: anilistClientId, response_type: 'token' })
  window.location.href = `https://anilist.co/api/v2/oauth/authorize?${q}`
}

export function captureAnilistToken() {
  // Only accept a token this tab asked for. Otherwise a crafted link could
  // connect Nino to someone else's AniList account.
  const pending = sessionStorage.getItem(PENDING_KEY)
  if (!pending) return
  const p = new URLSearchParams(window.location.hash.slice(1))
  // Supabase's own callback always carries a refresh_token; AniList's never does.
  if (!p.get('access_token') || p.get('refresh_token')) return
  sessionStorage.removeItem(PENDING_KEY)
  const expires = Date.now() + (Number(p.get('expires_in')) || 31536000) * 1000
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: p.get('access_token'), expires }))
  window.history.replaceState(null, '', window.location.pathname)
}

export function getAnilistToken() {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY))
    return t && t.expires > Date.now() ? t.token : null
  } catch { return null }
}

export const forgetAnilistToken = () => localStorage.removeItem(TOKEN_KEY)
