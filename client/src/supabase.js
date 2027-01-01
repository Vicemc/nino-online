import { createClient } from '@supabase/supabase-js'
import { captureAnilistToken } from './anilistAuth.js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  // Clear console message if the env vars were not configured.
  console.error(
    'Missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. ' +
    'Create a client/.env.local file with them (see client/.env.example).'
  )
}

// AniList also comes back with #access_token=… in the address. Take it before
// Supabase sees it, or detectSessionInUrl would treat it as a broken login.
captureAnilistToken()

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
