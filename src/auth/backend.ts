import type { Credentials, Profile, ProfileUpdate, Registration, Role, SignUpResult } from './types'

export interface SessionUser {
  id: string
  email: string
}

export type AuthEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'PASSWORD_RECOVERY' | 'USER_UPDATED' | 'TOKEN_REFRESHED' | 'INITIAL_SESSION'

/** What the app needs from an auth provider. Supabase and demo mode both implement it. */
export interface AuthBackend {
  readonly mode: 'supabase' | 'demo'
  getSession(): Promise<SessionUser | null>
  onChange(listener: (event: AuthEvent, user: SessionUser | null) => void): () => void
  signIn(credentials: Credentials): Promise<void>
  signUp(registration: Registration): Promise<SignUpResult>
  signOut(): Promise<void>
  /** Sends a reset link. Demo mode can't send email, so it returns the link to show on screen. */
  requestPasswordReset(email: string, redirectTo: string): Promise<{ demoLink?: string }>
  /** Demo mode only: opens a recovery session from a link token. Supabase does this from the URL itself. */
  verifyRecoveryToken?(token: string): Promise<void>
  updatePassword(password: string): Promise<void>
  getProfile(userId: string): Promise<Profile>
  updateProfile(userId: string, patch: ProfileUpdate): Promise<Profile>
  /** Profiles in the caller's organization only. */
  listMembers(): Promise<Profile[]>
  setMemberRole(memberId: string, role: Role): Promise<void>
  getInviteCode(): Promise<string>
  rotateInviteCode(): Promise<string>
}

/** "ABCD1234" to "ABCD-1234". */
export const formatInviteCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code)
export const normalizeInviteCode = (code: string) => code.trim().toUpperCase().replace(/-/g, '')
