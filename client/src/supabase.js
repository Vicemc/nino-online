import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  // Clear console message if the env vars were not configured.
  console.error(
    'Missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. ' +
    'Create a client/.env.local file with them (see client/.env.example).'
  )
}

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
