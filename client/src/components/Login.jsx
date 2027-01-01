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
        <p className="login-sub">Seu acompanhamento de animes.</p>

        <div className="login-buttons">
          <button className="button login-btn" onClick={() => handle('google')} disabled={!!busy}>
            {busy === 'google' ? 'Abrindo…' : 'Entrar com Google'}
          </button>
        </div>

      </div>
    </div>
  )
}
