import type { SupabaseClient } from '@supabase/supabase-js'
import type { AuthBackend, AuthEvent, SessionUser } from './backend'
import { normalizeInviteCode } from './backend'
import { AuthError, type Credentials, type Profile, type ProfileUpdate, type Registration, type Role, type SignUpResult } from './types'

const PROFILE_COLUMNS = 'id, email, full_name, job_title, avatar_url, role, created_at, organization:organizations(id, name)'

interface ProfileRow {
  id: string
  email: string
  full_name: string
  job_title: string
  avatar_url: string | null
  role: Role
  created_at: string
  organization: { id: string; name: string } | { id: string; name: string }[] | null
}

function toProfile(r: ProfileRow): Profile {
  const org = Array.isArray(r.organization) ? r.organization[0] : r.organization
  return {
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    jobTitle: r.job_title,
    avatarUrl: r.avatar_url,
    role: r.role,
    organization: { id: org?.id ?? '', name: org?.name ?? '' },
    createdAt: r.created_at,
  }
}

/** Turns Supabase errors into messages a coordinator can act on. */
export function friendlyError(e: { message?: string; code?: string; status?: number } | null | undefined): AuthError {
  const msg = e?.message ?? ''
  const code = e?.code ?? ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return new AuthError('invalid_credentials', "That email and password don't match an account.")
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return new AuthError('email_not_confirmed', 'Confirm your email first. Check your inbox for the link.')
  if (code === 'user_already_exists' || /already registered/i.test(msg)) return new AuthError('email_taken', 'An account with this email already exists. Sign in instead.')
  if (code === 'weak_password' || /password should/i.test(msg)) return new AuthError('weak_password', msg || 'Choose a stronger password.')
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || e?.status === 429) return new AuthError('rate_limited', 'Too many attempts. Wait a minute and try again.')
  if (/database error saving new user/i.test(msg)) return new AuthError('signup_failed', "We couldn't create the account. Check the invite code, or the organization name, and try again.")
  if (/Only an administrator|not in your organization|at least one administrator/.test(msg)) return new AuthError('forbidden', msg)
  if (/fetch|network/i.test(msg)) return new AuthError('network', "Can't reach the sign-in service. Check your connection and try again.")
  return new AuthError('unknown', msg || 'Something went wrong. Try again.')
}

const userOf = (u: { id: string; email?: string } | null | undefined): SessionUser | null => (u ? { id: u.id, email: u.email ?? '' } : null)

export class SupabaseAuthBackend implements AuthBackend {
  readonly mode = 'supabase' as const

  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async getSession(): Promise<SessionUser | null> {
    const { data, error } = await this.client.auth.getSession()
    if (error) throw friendlyError(error)
    return userOf(data.session?.user)
  }

  onChange(listener: (event: AuthEvent, user: SessionUser | null) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      // Supabase advises against awaiting its own calls inside this callback; defer.
      setTimeout(() => listener(event as AuthEvent, userOf(session?.user)), 0)
    })
    return () => data.subscription.unsubscribe()
  }

  async signIn({ email, password }: Credentials): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw friendlyError(error)
  }

  async signUp(r: Registration): Promise<SignUpResult> {
    const { data, error } = await this.client.auth.signUp({
      email: r.email.trim(),
      password: r.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        // Read once by the handle_new_user trigger; never used for permissions.
        data: {
          full_name: r.fullName.trim(),
          job_title: r.jobTitle.trim(),
          ...(r.inviteCode ? { invite_code: normalizeInviteCode(r.inviteCode) } : { organization_name: (r.organizationName ?? '').trim() }),
        },
      },
    })
    if (error) throw friendlyError(error)
    // With email confirmation on, Supabase returns no session (also for an existing email, so it doesn't leak which emails exist).
    return data.session ? { status: 'signed_in' } : { status: 'confirm_email', email: r.email.trim() }
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut()
    if (error) throw friendlyError(error)
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<{ demoLink?: string }> {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), { redirectTo })
    if (error) throw friendlyError(error)
    return {}
  }

  async updatePassword(password: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({ password })
    if (error) throw friendlyError(error)
  }

  async getProfile(userId: string): Promise<Profile> {
    const { data, error } = await this.client.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).single()
    if (error) throw new AuthError('profile_missing', "Your account has no Windrow profile yet. Ask an administrator, or check that the database migration was run.")
    return toProfile(data as unknown as ProfileRow)
  }

  async updateProfile(userId: string, patch: ProfileUpdate): Promise<Profile> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (patch.fullName !== undefined) row.full_name = patch.fullName.trim()
    if (patch.jobTitle !== undefined) row.job_title = patch.jobTitle.trim()
    if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl
    const { data, error } = await this.client.from('profiles').update(row).eq('id', userId).select(PROFILE_COLUMNS).single()
    if (error) throw friendlyError(error)
    return toProfile(data as unknown as ProfileRow)
  }

  async listMembers(): Promise<Profile[]> {
    // Row level security limits this to the caller's organization.
    const { data, error } = await this.client.from('profiles').select(PROFILE_COLUMNS).order('created_at')
    if (error) throw friendlyError(error)
    return (data as unknown as ProfileRow[]).map(toProfile)
  }

  async setMemberRole(memberId: string, role: Role): Promise<void> {
    const { error } = await this.client.rpc('set_member_role', { member_id: memberId, new_role: role })
    if (error) throw friendlyError(error)
  }

  async getInviteCode(): Promise<string> {
    const { data, error } = await this.client.rpc('get_invite_code')
    if (error) throw friendlyError(error)
    return data as string
  }

  async rotateInviteCode(): Promise<string> {
    const { data, error } = await this.client.rpc('rotate_invite_code')
    if (error) throw friendlyError(error)
    return data as string
  }
}
