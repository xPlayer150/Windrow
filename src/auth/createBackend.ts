import type { AuthBackend } from './backend'
import type { AuthConfig } from './config'
import { DemoAuthBackend } from './demoBackend'

export async function createBackend(config: AuthConfig, storage: Storage = window.localStorage): Promise<AuthBackend> {
  if (config.mode === 'supabase') {
    const [{ createClient }, { SupabaseAuthBackend }] = await Promise.all([import('@supabase/supabase-js'), import('./supabaseBackend')])
    const client = createClient(config.url!, config.publicKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'windrow.auth' },
    })
    return new SupabaseAuthBackend(client)
  }
  return new DemoAuthBackend(storage)
}
