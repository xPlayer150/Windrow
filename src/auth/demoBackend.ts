import { normalizeInviteCode, type AuthBackend, type AuthEvent, type SessionUser } from './backend'
import { AuthError, type Credentials, type Profile, type ProfileUpdate, type Registration, type Role, type SignUpResult } from './types'

/**
 * DEMO MODE. Not secure, and not presented as such.
 *
 * Accounts live in this browser's localStorage. Passwords are salted and hashed with SHA-256
 * so they aren't stored as typed, but anyone with access to the browser can read or edit the
 * data, and nothing is checked by a server. It exists so judges can explore Windrow without a
 * Supabase project. Use Supabase mode for real accounts.
 */

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface DemoUser {
  id: string
  email: string
  salt: string
  hash: string
  fullName: string
  jobTitle: string
  avatarUrl: string | null
  role: Role
  orgId: string
  createdAt: string
}

interface DemoOrg {
  id: string
  name: string
  inviteCode: string
}

interface DemoDb {
  version: 1
  users: DemoUser[]
  orgs: DemoOrg[]
  /** Reset token to user id and expiry (ms). */
  resets: Record<string, { userId: string; expires: number }>
}

const DB_KEY = 'windrow.demo.auth.v1'
const SESSION_KEY = 'windrow.demo.session.v1'

/** Sample accounts so judges can try every role. Shown on the sign-in screen in demo mode only. */
export const DEMO_PASSWORD = 'Windrow2026'
export const DEMO_ACCOUNTS: { email: string; role: Role; fullName: string; jobTitle: string }[] = [
  { email: 'admin@demo.windrow.app', role: 'admin', fullName: 'Morgan Reyes', jobTitle: 'Manager, Winter Maintenance' },
  { email: 'coordinator@demo.windrow.app', role: 'coordinator', fullName: 'Sam Patel', jobTitle: 'Winter Operations Coordinator' },
  { email: 'viewer@demo.windrow.app', role: 'viewer', fullName: 'Jordan Lee', jobTitle: 'Council Liaison' },
]
const DEMO_ORG = { id: 'org-demo', name: 'City of Mississauga (demo)' }

const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('')
const inviteCode = () => rand(4).toUpperCase()

async function hashPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

const invalid = () => new AuthError('invalid_credentials', "That email and password don't match an account.")

export class DemoAuthBackend implements AuthBackend {
  readonly mode = 'demo' as const
  private listeners = new Set<(event: AuthEvent, user: SessionUser | null) => void>()
  private ready: Promise<void>

  private readonly store: KeyValueStore
  private readonly now: () => number

  constructor(store: KeyValueStore, now: () => number = () => Date.now()) {
    this.store = store
    this.now = now
    this.ready = this.seed()
  }

  private read(): DemoDb {
    try {
      const raw = this.store.getItem(DB_KEY)
      if (raw) return JSON.parse(raw) as DemoDb
    } catch {
      /* corrupt demo data: start again */
    }
    return { version: 1, users: [], orgs: [], resets: {} }
  }

  private write(db: DemoDb) {
    this.store.setItem(DB_KEY, JSON.stringify(db))
  }

  private async seed() {
    const db = this.read()
    if (db.orgs.some((o) => o.id === DEMO_ORG.id)) return
    db.orgs.push({ ...DEMO_ORG, inviteCode: inviteCode() })
    for (const a of DEMO_ACCOUNTS) {
      const salt = rand(8)
      db.users.push({
        id: `user-${a.role}`,
        email: a.email,
        salt,
        hash: await hashPassword(DEMO_PASSWORD, salt),
        fullName: a.fullName,
        jobTitle: a.jobTitle,
        avatarUrl: null,
        role: a.role,
        orgId: DEMO_ORG.id,
        createdAt: new Date(this.now()).toISOString(),
      })
    }
    this.write(db)
  }

  private currentUserId(): string | null {
    return this.store.getItem(SESSION_KEY)
  }

  private me(db = this.read()): DemoUser {
    const id = this.currentUserId()
    const u = id ? db.users.find((x) => x.id === id) : undefined
    if (!u) throw new AuthError('not_signed_in', 'Your session has ended. Sign in again.')
    return u
  }

  private emit(event: AuthEvent, user: SessionUser | null) {
    for (const l of this.listeners) l(event, user)
  }

  private toProfile(u: DemoUser, db: DemoDb): Profile {
    const org = db.orgs.find((o) => o.id === u.orgId)!
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      jobTitle: u.jobTitle,
      avatarUrl: u.avatarUrl,
      role: u.role,
      organization: { id: org.id, name: org.name },
      createdAt: u.createdAt,
    }
  }

  async getSession(): Promise<SessionUser | null> {
    await this.ready
    const id = this.currentUserId()
    const u = id ? this.read().users.find((x) => x.id === id) : undefined
    if (!u) {
      if (id) this.store.removeItem(SESSION_KEY)
      return null
    }
    return { id: u.id, email: u.email }
  }

  onChange(listener: (event: AuthEvent, user: SessionUser | null) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async signIn({ email, password }: Credentials): Promise<void> {
    await this.ready
    const u = this.read().users.find((x) => x.email === email.trim().toLowerCase())
    if (!u || (await hashPassword(password, u.salt)) !== u.hash) throw invalid()
    this.store.setItem(SESSION_KEY, u.id)
    this.emit('SIGNED_IN', { id: u.id, email: u.email })
  }

  async signUp(r: Registration): Promise<SignUpResult> {
    await this.ready
    const db = this.read()
    const email = r.email.trim().toLowerCase()
    if (db.users.some((u) => u.email === email)) throw new AuthError('email_taken', 'An account with this email already exists. Sign in instead.')
    let org: DemoOrg | undefined
    let role: Role
    if (r.inviteCode) {
      org = db.orgs.find((o) => o.inviteCode === normalizeInviteCode(r.inviteCode!))
      if (!org) throw new AuthError('invalid_invite', "That invite code isn't valid. Ask your administrator for a current one.")
      role = 'viewer'
    } else {
      org = { id: `org-${rand(6)}`, name: (r.organizationName ?? '').trim(), inviteCode: inviteCode() }
      db.orgs.push(org)
      role = 'admin'
    }
    const salt = rand(8)
    const user: DemoUser = {
      id: `user-${rand(8)}`,
      email,
      salt,
      hash: await hashPassword(r.password, salt),
      fullName: r.fullName.trim(),
      jobTitle: r.jobTitle.trim(),
      avatarUrl: null,
      role,
      orgId: org.id,
      createdAt: new Date(this.now()).toISOString(),
    }
    db.users.push(user)
    this.write(db)
    this.store.setItem(SESSION_KEY, user.id)
    this.emit('SIGNED_IN', { id: user.id, email })
    return { status: 'signed_in' }
  }

  async signOut(): Promise<void> {
    this.store.removeItem(SESSION_KEY)
    this.emit('SIGNED_OUT', null)
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<{ demoLink?: string }> {
    await this.ready
    const db = this.read()
    const u = db.users.find((x) => x.email === email.trim().toLowerCase())
    // Like Supabase, don't reveal whether an account exists.
    if (!u) return {}
    const token = rand(16)
    db.resets[token] = { userId: u.id, expires: this.now() + 60 * 60 * 1000 }
    this.write(db)
    return { demoLink: `${redirectTo}?demo_token=${token}` }
  }

  async verifyRecoveryToken(token: string): Promise<void> {
    const db = this.read()
    const r = db.resets[token]
    if (!r || r.expires < this.now()) throw new AuthError('link_expired', 'This reset link has expired or was already used. Request a new one.')
    delete db.resets[token]
    this.write(db)
    this.store.setItem(SESSION_KEY, r.userId)
    const u = db.users.find((x) => x.id === r.userId)!
    this.emit('PASSWORD_RECOVERY', { id: u.id, email: u.email })
  }

  async updatePassword(password: string): Promise<void> {
    const db = this.read()
    const u = this.me(db)
    u.salt = rand(8)
    u.hash = await hashPassword(password, u.salt)
    this.write(db)
    this.emit('USER_UPDATED', { id: u.id, email: u.email })
  }

  async getProfile(userId: string): Promise<Profile> {
    const db = this.read()
    const me = this.me(db)
    const u = db.users.find((x) => x.id === userId && x.orgId === me.orgId)
    if (!u) throw new AuthError('not_found', 'Profile not found.')
    return this.toProfile(u, db)
  }

  async updateProfile(userId: string, patch: ProfileUpdate): Promise<Profile> {
    const db = this.read()
    const me = this.me(db)
    if (me.id !== userId) throw new AuthError('forbidden', 'You can only edit your own profile.')
    if (patch.fullName !== undefined) me.fullName = patch.fullName.trim()
    if (patch.jobTitle !== undefined) me.jobTitle = patch.jobTitle.trim()
    if (patch.avatarUrl !== undefined) me.avatarUrl = patch.avatarUrl
    this.write(db)
    return this.toProfile(me, db)
  }

  async listMembers(): Promise<Profile[]> {
    const db = this.read()
    const me = this.me(db)
    return db.users.filter((u) => u.orgId === me.orgId).map((u) => this.toProfile(u, db))
  }

  async setMemberRole(memberId: string, role: Role): Promise<void> {
    const db = this.read()
    const me = this.me(db)
    if (me.role !== 'admin') throw new AuthError('forbidden', 'Only an administrator can change roles.')
    const target = db.users.find((u) => u.id === memberId)
    if (!target || target.orgId !== me.orgId) throw new AuthError('forbidden', 'That person is not in your organization.')
    const admins = db.users.filter((u) => u.orgId === me.orgId && u.role === 'admin').length
    if (target.role === 'admin' && role !== 'admin' && admins <= 1) throw new AuthError('last_admin', 'An organization needs at least one administrator.')
    target.role = role
    this.write(db)
  }

  async getInviteCode(): Promise<string> {
    const db = this.read()
    const me = this.me(db)
    if (me.role !== 'admin') throw new AuthError('forbidden', 'Only an administrator can see the invite code.')
    return db.orgs.find((o) => o.id === me.orgId)!.inviteCode
  }

  async rotateInviteCode(): Promise<string> {
    const db = this.read()
    const me = this.me(db)
    if (me.role !== 'admin') throw new AuthError('forbidden', 'Only an administrator can change the invite code.')
    const org = db.orgs.find((o) => o.id === me.orgId)!
    org.inviteCode = inviteCode()
    this.write(db)
    return org.inviteCode
  }
}
