import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AuthBackend, SessionUser } from './backend'
import { readAuthConfig, type AuthConfig } from './config'
import { AuthContext, type AuthState, type AuthStatus } from './authContext'
import { createBackend } from './createBackend'
import { AuthError, type Profile } from './types'




const notReady = () => Promise.reject(new AuthError('loading', 'Sign-in is still starting. Try again in a moment.'))

/** Holds the session and profile for the whole app. Restores the session on refresh. */
/** Read once: the environment can't change while the app runs. */
const ENV_CONFIG = readAuthConfig(import.meta.env)

export function AuthProvider({ children, config = ENV_CONFIG, backend: injected }: { children: ReactNode; config?: AuthConfig; backend?: AuthBackend }) {
  const [backend, setBackend] = useState<AuthBackend | null>(injected ?? null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<SessionUser | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recovering = useRef(false)

  useEffect(() => {
    if (injected) return
    let live = true
    createBackend(config)
      .then((b) => {
        if (live) setBackend(b)
      })
      .catch(() => {
        if (!live) return
        setError("Couldn't start sign-in.")
        setStatus('error')
      })
    return () => {
      live = false
    }
  }, [config, injected])

  const load = useCallback(
    async (b: AuthBackend, u: SessionUser | null) => {
      setUser(u)
      if (!u) {
        setProfile(null)
        setError(null)
        setStatus('signed_out')
        return
      }
      try {
        setProfile(await b.getProfile(u.id))
        setError(null)
      } catch (e) {
        setProfile(null)
        setError(e instanceof Error ? e.message : String(e))
      }
      setStatus(recovering.current ? 'recovery' : 'signed_in')
    },
    [],
  )

  useEffect(() => {
    if (!backend) return
    let live = true
    backend
      .getSession()
      .then((u) => {
        if (live) void load(backend, u)
      })
      .catch((e) => {
        if (!live) return
        setError(e instanceof Error ? e.message : String(e))
        setStatus('signed_out')
      })
    const off = backend.onChange((event, u) => {
      if (!live) return
      if (event === 'PASSWORD_RECOVERY') recovering.current = true
      if (event === 'SIGNED_OUT') recovering.current = false
      if (event === 'INITIAL_SESSION') return
      void load(backend, u)
    })
    return () => {
      live = false
      off()
    }
  }, [backend, load])

  const value = useMemo<AuthState>(() => {
    const b = backend
    return {
      status,
      mode: b?.mode ?? config.mode,
      demoReason: config.demoReason,
      user,
      profile,
      error,
      backend: b,
      signIn: (c) => (b ? b.signIn(c) : notReady()),
      signUp: (r) => (b ? b.signUp(r) : notReady()),
      signOut: async () => {
        if (!b) return
        recovering.current = false
        await b.signOut()
        await load(b, null)
      },
      requestPasswordReset: (email) => (b ? b.requestPasswordReset(email, `${window.location.origin}/reset-password`) : notReady()),
      verifyRecoveryToken: async (token) => {
        if (!b?.verifyRecoveryToken) throw new AuthError('unsupported', 'Open the link from your email to reset your password.')
        recovering.current = true
        await b.verifyRecoveryToken(token)
      },
      updatePassword: async (password) => {
        if (!b) return notReady()
        await b.updatePassword(password)
        recovering.current = false
        setStatus(user ? 'signed_in' : 'signed_out')
      },
      updateProfile: async (patch) => {
        if (!b || !user) return notReady()
        const p = await b.updateProfile(user.id, patch)
        setProfile(p)
        return p
      },
      refreshProfile: async () => {
        if (b) await load(b, user)
      },
    }
  }, [backend, status, user, profile, error, config, load])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
