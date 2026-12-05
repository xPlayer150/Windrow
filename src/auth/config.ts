import type { AuthMode } from './types'

export interface AuthConfig {
  mode: AuthMode
  /** Set only in Supabase mode. */
  url?: string
  /** Supabase publishable (sb_publishable_…) or legacy anon key. Public by design: it ships in the browser bundle. */
  publicKey?: string
  /** Why demo mode is on, for the banner. */
  demoReason?: string
}

type Env = Record<string, string | undefined>

/**
 * Supabase mode when VITE_SUPABASE_URL and a public key are set; otherwise demo mode.
 * VITE_AUTH_MODE=demo forces demo mode even when Supabase is configured.
 *
 * Only public values belong here. A service-role or secret key must never be put in a
 * VITE_ variable: Vite copies every VITE_ value into the JavaScript sent to browsers.
 */
export function readAuthConfig(env: Env): AuthConfig {
  const url = env.VITE_SUPABASE_URL?.trim()
  const publicKey = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY)?.trim()
  if (env.VITE_AUTH_MODE?.trim() === 'demo') return { mode: 'demo', demoReason: 'VITE_AUTH_MODE is set to demo.' }
  if (!url || !publicKey) return { mode: 'demo', demoReason: 'Supabase is not configured.' }
  if (publicKey.startsWith('sb_secret_') || looksLikeServiceRole(publicKey)) {
    // Refuse to run with a private key in the browser.
    return { mode: 'demo', demoReason: 'The Supabase key in the environment is a secret key. Use the publishable (or anon) key.' }
  }
  return { mode: 'supabase', url, publicKey }
}

/** Legacy JWT keys carry their role in the payload. */
function looksLikeServiceRole(key: string): boolean {
  const part = key.split('.')[1]
  if (!part) return false
  try {
    return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'
  } catch {
    return false
  }
}
