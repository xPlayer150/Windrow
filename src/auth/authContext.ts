import { createContext, useContext } from 'react'
import type { AuthBackend, SessionUser } from './backend'
import type { AuthConfig } from './config'
import type { Credentials, Profile, ProfileUpdate, Registration, SignUpResult } from './types'

export type AuthStatus = 'loading' | 'signed_out' | 'signed_in' | 'recovery' | 'error'

export interface AuthState {
  status: AuthStatus
  mode: AuthConfig['mode']
  demoReason?: string
  user: SessionUser | null
  profile: Profile | null
  /** Set when the session is fine but the profile couldn't be loaded. */
  error: string | null
  backend: AuthBackend | null
  signIn: (c: Credentials) => Promise<void>
  signUp: (r: Registration) => Promise<SignUpResult>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<{ demoLink?: string }>
  verifyRecoveryToken: (token: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  updateProfile: (patch: ProfileUpdate) => Promise<Profile>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
