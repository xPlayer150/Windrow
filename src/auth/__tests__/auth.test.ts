import { describe, expect, it, vi } from 'vitest'
import { readAuthConfig } from '../config'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DemoAuthBackend, type KeyValueStore } from '../demoBackend'
import { can, ROLES } from '../permissions'
import { safeNext } from '../router'
import { friendlyError, SupabaseAuthBackend } from '../supabaseBackend'
import { emailError, initials, newPasswordError, validateLogin, validateRegistration } from '../validation'

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
  removeItem = (k: string) => void this.data.delete(k)
}

const reg = (over: Partial<Parameters<DemoAuthBackend['signUp']>[0]> = {}) => ({
  fullName: 'Aaron Example',
  email: 'aaron@city.ca',
  password: 'Plowing123',
  jobTitle: 'Supervisor',
  organizationName: 'Town of Example',
  ...over,
})

describe('form validation', () => {
  it('checks email and password rules', () => {
    expect(emailError('')).toMatch(/Enter your email/)
    expect(emailError('nope')).toMatch(/valid email/)
    expect(emailError('a@b.ca')).toBeUndefined()
    expect(newPasswordError('short1')).toMatch(/8 characters/)
    expect(newPasswordError('longbutnodigits')).toMatch(/letter and one number/)
    expect(newPasswordError('Plowing123')).toBeUndefined()
    expect(validateLogin({ email: '', password: '' })).toEqual({ email: 'Enter your email address.', password: 'Enter your password.' })
  })

  it('checks registration fields, including organization or invite code', () => {
    const base = { ...reg(), confirm: 'Plowing123', joining: false }
    expect(validateRegistration(base)).toEqual({})
    expect(validateRegistration({ ...base, confirm: 'x' }).confirm).toBe('Passwords do not match.')
    expect(validateRegistration({ ...base, organizationName: '' }).organizationName).toMatch(/organization/)
    expect(validateRegistration({ ...base, joining: true, inviteCode: 'bad' }).inviteCode).toMatch(/invite code/)
    expect(validateRegistration({ ...base, joining: true, inviteCode: 'abcd-1234' }).inviteCode).toBeUndefined()
    expect(validateRegistration({ ...base, fullName: ' ' }).fullName).toBeDefined()
  })

  it('makes initials', () => {
    expect(initials('Aaron Q Example')).toBe('AE')
    expect(initials('Cher')).toBe('CH')
    expect(initials('', 'zed@x.ca')).toBe('ZE')
  })

  it('only allows same-site redirects after sign-in', () => {
    expect(safeNext('/account')).toBe('/account')
    expect(safeNext('https://evil.example')).toBe('/')
    expect(safeNext('//evil.example')).toBe('/')
    expect(safeNext(null)).toBe('/')
  })
})

describe('auth configuration', () => {
  it('uses Supabase only when both URL and public key are set', () => {
    expect(readAuthConfig({}).mode).toBe('demo')
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co' }).mode).toBe('demo')
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc' })).toMatchObject({ mode: 'supabase', publicKey: 'sb_publishable_abc' })
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'eyJ.e30.x' }).mode).toBe('supabase')
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_ANON_KEY: 'k', VITE_AUTH_MODE: 'demo' }).mode).toBe('demo')
  })

  it('refuses secret and service-role keys in the browser', () => {
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_123' }).mode).toBe('demo')
    const serviceRole = `x.${btoa(JSON.stringify({ role: 'service_role' }))}.y`
    expect(readAuthConfig({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_ANON_KEY: serviceRole })).toMatchObject({ mode: 'demo', demoReason: expect.stringMatching(/secret key/) })
  })
})

describe('role permissions', () => {
  it('grants each role the right controls', () => {
    expect(ROLES.filter((r) => can(r, 'edit_setup'))).toEqual(['admin', 'coordinator'])
    expect(ROLES.filter((r) => can(r, 'manage_incidents'))).toEqual(['admin', 'coordinator'])
    expect(ROLES.filter((r) => can(r, 'manage_team'))).toEqual(['admin'])
    expect(ROLES.every((r) => can(r, 'view_operations') && can(r, 'run_simulation') && can(r, 'export_maps'))).toBe(true)
    expect(can(null, 'view_operations')).toBe(false)
  })
})

describe('demo auth backend (localStorage, not secure)', () => {
  it('registers a new organization with the user as admin, and signs in', async () => {
    const b = new DemoAuthBackend(new MemoryStore())
    expect(await b.signUp(reg())).toEqual({ status: 'signed_in' })
    const s = await b.getSession()
    const p = await b.getProfile(s!.id)
    expect(p).toMatchObject({ email: 'aaron@city.ca', fullName: 'Aaron Example', role: 'admin', organization: { name: 'Town of Example' } })
    await expect(b.signUp(reg())).rejects.toThrow(/already exists/)
  })

  it('signs in with the right password and rejects the wrong one', async () => {
    const b = new DemoAuthBackend(new MemoryStore())
    await b.signIn({ email: DEMO_ACCOUNTS[1].email, password: DEMO_PASSWORD })
    expect((await b.getSession())?.email).toBe(DEMO_ACCOUNTS[1].email)
    await expect(b.signIn({ email: DEMO_ACCOUNTS[1].email, password: 'wrong-pass1' })).rejects.toMatchObject({ code: 'invalid_credentials' })
    await expect(b.signIn({ email: 'nobody@x.ca', password: DEMO_PASSWORD })).rejects.toMatchObject({ code: 'invalid_credentials' })
  })

  it('does not store passwords as typed', async () => {
    const store = new MemoryStore()
    const b = new DemoAuthBackend(store)
    await b.signUp(reg())
    expect([...store.data.values()].join('')).not.toContain('Plowing123')
  })

  it('keeps the session across a reload, and signs out', async () => {
    const store = new MemoryStore()
    const b = new DemoAuthBackend(store)
    await b.signIn({ email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD })
    const reloaded = new DemoAuthBackend(store)
    expect((await reloaded.getSession())?.email).toBe(DEMO_ACCOUNTS[0].email)
    const events: string[] = []
    reloaded.onChange((e) => events.push(e))
    await reloaded.signOut()
    expect(await reloaded.getSession()).toBeNull()
    expect(events).toEqual(['SIGNED_OUT'])
  })

  it('password recovery: one-time link, then the new password works and the old one does not', async () => {
    let now = 1_000_000
    const b = new DemoAuthBackend(new MemoryStore(), () => now)
    await b.signUp(reg())
    await b.signOut()
    expect(await b.requestPasswordReset('missing@x.ca', 'http://app/reset-password')).toEqual({})
    const { demoLink } = await b.requestPasswordReset('aaron@city.ca', 'http://app/reset-password')
    const token = new URL(demoLink!).searchParams.get('demo_token')!
    await b.verifyRecoveryToken(token)
    await b.updatePassword('NewSnow2027')
    await expect(b.verifyRecoveryToken(token)).rejects.toThrow(/expired or was already used/)
    await b.signOut()
    await expect(b.signIn({ email: 'aaron@city.ca', password: 'Plowing123' })).rejects.toThrow()
    await b.signIn({ email: 'aaron@city.ca', password: 'NewSnow2027' })
    // Expired links are refused.
    const late = await b.requestPasswordReset('aaron@city.ca', 'http://app/reset-password')
    now += 61 * 60 * 1000
    await expect(b.verifyRecoveryToken(new URL(late.demoLink!).searchParams.get('demo_token')!)).rejects.toThrow(/expired/)
  })

  it('updates only the signed-in user’s own profile', async () => {
    const b = new DemoAuthBackend(new MemoryStore())
    await b.signIn({ email: DEMO_ACCOUNTS[2].email, password: DEMO_PASSWORD })
    const me = (await b.getSession())!.id
    const p = await b.updateProfile(me, { fullName: 'Jordan L.', jobTitle: 'Liaison', avatarUrl: 'data:image/jpeg;base64,xx' })
    expect(p).toMatchObject({ fullName: 'Jordan L.', jobTitle: 'Liaison', avatarUrl: 'data:image/jpeg;base64,xx', role: 'viewer' })
    await expect(b.updateProfile('user-admin', { fullName: 'Hacked' })).rejects.toThrow(/only edit your own/)
  })

  it('keeps organizations apart: members, profiles and invite codes', async () => {
    const store = new MemoryStore()
    const b = new DemoAuthBackend(store)
    await b.signUp(reg({ email: 'boss@b.ca', organizationName: 'Town B' }))
    expect((await b.listMembers()).map((m) => m.email)).toEqual(['boss@b.ca'])
    await expect(b.getProfile('user-admin')).rejects.toThrow(/not found/)
    await expect(b.setMemberRole('user-viewer', 'admin')).rejects.toThrow(/not in your organization/)
    await b.signOut()
    await b.signIn({ email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD })
    expect((await b.listMembers()).map((m) => m.email).sort()).toEqual(DEMO_ACCOUNTS.map((a) => a.email).sort())
  })

  it('invite codes join an organization as viewer; only admins manage roles; the last admin stays', async () => {
    const b = new DemoAuthBackend(new MemoryStore())
    await b.signIn({ email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD })
    const code = await b.getInviteCode()
    await b.signOut()
    await expect(b.signUp(reg({ email: 'new@city.ca', organizationName: undefined, inviteCode: 'ZZZZ-ZZZZ' }))).rejects.toThrow(/invite code isn't valid/)
    await b.signUp(reg({ email: 'new@city.ca', organizationName: undefined, inviteCode: `${code.slice(0, 4)}-${code.slice(4)}` }))
    const me = await b.getProfile((await b.getSession())!.id)
    expect(me).toMatchObject({ role: 'viewer', organization: { name: 'City of Mississauga (demo)' } })
    await expect(b.setMemberRole(me.id, 'admin')).rejects.toThrow(/Only an administrator/)
    await expect(b.getInviteCode()).rejects.toThrow(/Only an administrator/)
    await b.signOut()
    await b.signIn({ email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD })
    await b.setMemberRole(me.id, 'coordinator')
    expect((await b.listMembers()).find((m) => m.id === me.id)?.role).toBe('coordinator')
    await expect(b.setMemberRole('user-admin', 'viewer')).rejects.toThrow(/at least one administrator/)
    const rotated = await b.rotateInviteCode()
    expect(rotated).not.toBe(code)
  })
})

/** A stand-in for the Supabase client: records calls, returns canned answers. Not a live project. */
function mockClient(answers: Record<string, unknown> = {}) {
  const calls: { fn: string; args: unknown[] }[] = []
  const rec = (fn: string, ret: unknown) => (...args: unknown[]) => {
    calls.push({ fn, args })
    return Promise.resolve(ret)
  }
  const query = {
    select: () => query,
    eq: () => query,
    order: () => Promise.resolve(answers.list ?? { data: [], error: null }),
    update: (row: unknown) => {
      calls.push({ fn: 'update', args: [row] })
      return query
    },
    single: () => Promise.resolve(answers.single ?? { data: null, error: { message: 'none' } }),
  }
  const client = {
    auth: {
      getSession: rec('getSession', answers.getSession ?? { data: { session: null }, error: null }),
      signInWithPassword: rec('signInWithPassword', answers.signIn ?? { data: {}, error: null }),
      signUp: rec('signUp', answers.signUp ?? { data: { session: null, user: { id: 'u1' } }, error: null }),
      signOut: rec('signOut', { error: null }),
      resetPasswordForEmail: rec('resetPasswordForEmail', { data: {}, error: null }),
      updateUser: rec('updateUser', { data: {}, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: (table: string) => {
      calls.push({ fn: 'from', args: [table] })
      return query
    },
    rpc: rec('rpc', answers.rpc ?? { data: 'ABCD1234', error: null }),
  }
  return { client, calls }
}

describe('Supabase auth backend (mocked client)', () => {
  it('maps Supabase errors to clear messages', () => {
    expect(friendlyError({ message: 'Invalid login credentials', code: 'invalid_credentials' }).message).toBe("That email and password don't match an account.")
    expect(friendlyError({ message: 'Email not confirmed' }).code).toBe('email_not_confirmed')
    expect(friendlyError({ message: 'Database error saving new user' }).message).toMatch(/invite code/)
    expect(friendlyError({ message: 'x', status: 429 }).code).toBe('rate_limited')
    expect(friendlyError({ message: 'Failed to fetch' }).code).toBe('network')
  })

  it('signs in and surfaces invalid credentials', async () => {
    const ok = mockClient()
    await new SupabaseAuthBackend(ok.client as never).signIn({ email: ' a@b.ca ', password: 'pw' })
    expect(ok.calls[0]).toEqual({ fn: 'signInWithPassword', args: [{ email: 'a@b.ca', password: 'pw' }] })
    const bad = mockClient({ signIn: { data: {}, error: { message: 'Invalid login credentials', code: 'invalid_credentials' } } })
    await expect(new SupabaseAuthBackend(bad.client as never).signIn({ email: 'a@b.ca', password: 'x' })).rejects.toMatchObject({ code: 'invalid_credentials' })
  })

  it('sends registration details as sign-up metadata and reports email confirmation', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://ops.example' } })
    const m = mockClient()
    const r = await new SupabaseAuthBackend(m.client as never).signUp({ ...reg(), inviteCode: 'abcd-1234', organizationName: undefined })
    expect(r).toEqual({ status: 'confirm_email', email: 'aaron@city.ca' })
    expect(m.calls[0].args[0]).toEqual({
      email: 'aaron@city.ca',
      password: 'Plowing123',
      options: { emailRedirectTo: 'https://ops.example/login', data: { full_name: 'Aaron Example', job_title: 'Supervisor', invite_code: 'ABCD1234' } },
    })
    const withSession = mockClient({ signUp: { data: { session: { user: { id: 'u' } } }, error: null } })
    expect(await new SupabaseAuthBackend(withSession.client as never).signUp(reg())).toEqual({ status: 'signed_in' })
    vi.unstubAllGlobals()
  })

  it('maps profile rows and changes roles through the database function', async () => {
    const row = { id: 'u1', email: 'a@b.ca', full_name: 'A B', job_title: 'T', avatar_url: null, role: 'coordinator', created_at: '2026-12-01T00:00:00Z', organization: { id: 'o1', name: 'City' } }
    const m = mockClient({ single: { data: row, error: null } })
    const b = new SupabaseAuthBackend(m.client as never)
    expect(await b.getProfile('u1')).toEqual({ id: 'u1', email: 'a@b.ca', fullName: 'A B', jobTitle: 'T', avatarUrl: null, role: 'coordinator', organization: { id: 'o1', name: 'City' }, createdAt: '2026-12-01T00:00:00Z' })
    await b.updateProfile('u1', { fullName: ' New ', jobTitle: 'X' })
    const upd = m.calls.find((c) => c.fn === 'update')!.args[0] as Record<string, unknown>
    expect(upd).toMatchObject({ full_name: 'New', job_title: 'X' })
    expect(upd).not.toHaveProperty('role')
    await b.setMemberRole('u2', 'viewer')
    expect(m.calls.find((c) => c.fn === 'rpc')!.args).toEqual(['set_member_role', { member_id: 'u2', new_role: 'viewer' }])
  })

  it('requests a reset link that returns to /reset-password', async () => {
    const m = mockClient()
    await new SupabaseAuthBackend(m.client as never).requestPasswordReset('a@b.ca', 'https://ops.example/reset-password')
    expect(m.calls[0]).toEqual({ fn: 'resetPasswordForEmail', args: ['a@b.ca', { redirectTo: 'https://ops.example/reset-password' }] })
  })
})
