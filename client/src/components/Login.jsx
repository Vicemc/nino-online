import React, { useState } from 'react'
import { supabase } from '../supabase.js'

// OAuth sign-in. Providers must also be enabled in the Supabase dashboard
// (Authentication > Providers) with their client id/secret.
async function signInWith(provider) {
  await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin },
  })
}

export function Login() {
  const [busy, setBusy] = useState('')

  async function handle(provider) {
    setBusy(provider)
    try { await signInWith(provider) }
    finally { setBusy('') }
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <img src="/icon.png" alt="Nino" className="login-icon" />
        <h1>Nino</h1>
        <p className="login-sub">Your personal anime feed tracker.</p>

        <div className="login-buttons">
          <button className="button login-btn" onClick={() => handle('google')} disabled={!!busy}>
            {busy === 'google' ? 'Redirecting…' : 'Continue with Google'}
          </button>
          <button className="button secondary login-btn" onClick={() => handle('twitter')} disabled={!!busy}>
            {busy === 'twitter' ? 'Redirecting…' : 'Continue with X / Twitter'}
          </button>
        </div>

        <p className="login-fineprint">
          We only store your anime list. Sign in is handled by your provider —
          we never see your password.
        </p>
      </div>
    </div>
  )
}
