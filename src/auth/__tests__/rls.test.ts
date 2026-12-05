// @vitest-environment node
/// <reference types="node" />
/**
 * Runs the real Supabase migration on PGlite (PostgreSQL compiled to WebAssembly) and checks
 * the row level security as the `authenticated` role. Supabase's own `auth` schema is stubbed
 * with the two pieces the migration uses: auth.users and auth.uid(). This tests the SQL, not a
 * live Supabase project.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const migration = readFileSync(fileURLToPath(new URL('../../../supabase/migrations/20261205000000_auth_profiles.sql', import.meta.url)), 'utf8')

const AUTH_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb,
    created_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`

let db: PGlite

async function signUp(email: string, meta: Record<string, string>): Promise<string> {
  const r = await db.query<{ id: string }>('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, JSON.stringify(meta)])
  return r.rows[0].id
}

/** Runs `fn` as a signed-in user, the way PostgREST does for a Supabase JWT. */
async function as<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`)
  try {
    return await fn()
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
  }
}

const rows = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows

let adminA: string
let viewerA: string
let adminB: string
let codeA: string

beforeAll(async () => {
  db = new PGlite()
  await db.exec(AUTH_STUB)
  await db.exec(migration)
  adminA = await signUp('admin@a.ca', { full_name: 'Ada Admin', job_title: 'Roads manager', organization_name: 'City A' })
  codeA = (await rows('select invite_code from public.organizations where name = $1', ['City A']))[0].invite_code as string
  viewerA = await signUp('vic@a.ca', { full_name: 'Vic Viewer', invite_code: `${codeA.slice(0, 4)}-${codeA.slice(4)}` })
  adminB = await signUp('bea@b.ca', { full_name: 'Bea B', organization_name: 'Town B' })
}, 30000)

describe('Supabase migration (PGlite)', () => {
  it('sign-up trigger: naming an organization creates it with the user as admin; an invite code joins as viewer', async () => {
    const p = await rows('select email, full_name, role, (select name from public.organizations o where o.id = organization_id) as org from public.profiles order by email')
    expect(p).toEqual([
      { email: 'admin@a.ca', full_name: 'Ada Admin', role: 'admin', org: 'City A' },
      { email: 'bea@b.ca', full_name: 'Bea B', role: 'admin', org: 'Town B' },
      { email: 'vic@a.ca', full_name: 'Vic Viewer', role: 'viewer', org: 'City A' },
    ])
  })

  it('sign-up fails with a wrong invite code or no organization', async () => {
    await expect(signUp('x@x.ca', { full_name: 'X', invite_code: 'ZZZZ-ZZZZ' })).rejects.toThrow(/Invalid invite code/)
    await expect(signUp('y@y.ca', { full_name: 'Y' })).rejects.toThrow(/organization name or invite code/)
  })

  it('organization separation: members see only their own organization and its people', async () => {
    const seenByA = await as(viewerA, () => rows('select email from public.profiles order by email'))
    expect(seenByA.map((r) => r.email)).toEqual(['admin@a.ca', 'vic@a.ca'])
    const seenByB = await as(adminB, () => rows('select email from public.profiles'))
    expect(seenByB.map((r) => r.email)).toEqual(['bea@b.ca'])
    const orgs = await as(adminB, () => rows('select name from public.organizations'))
    expect(orgs.map((r) => r.name)).toEqual(['Town B'])
  })

  it('anonymous visitors see nothing', async () => {
    await db.exec('set role anon')
    try {
      await expect(db.query('select * from public.profiles')).rejects.toThrow(/permission denied/)
    } finally {
      await db.exec('reset role')
    }
  })

  it('users edit their own name and title, not someone else’s', async () => {
    await as(viewerA, () => db.query("update public.profiles set full_name = 'Victoria Viewer', job_title = 'Dispatcher' where id = $1", [viewerA]))
    const changed = await as(adminA, () => db.query("update public.profiles set full_name = 'Hacked' where id = $1", [viewerA]))
    expect(changed.affectedRows).toBe(0)
    const v = await rows('select full_name, job_title from public.profiles where id = $1', [viewerA])
    expect(v[0]).toEqual({ full_name: 'Victoria Viewer', job_title: 'Dispatcher' })
  })

  it('users cannot raise their own role or move organization', async () => {
    await expect(as(viewerA, () => db.query("update public.profiles set role = 'admin' where id = $1", [viewerA]))).rejects.toThrow(/permission denied/)
    const orgB = (await rows("select id from public.organizations where name = 'Town B'"))[0].id
    await expect(as(viewerA, () => db.query('update public.profiles set organization_id = $1 where id = $2', [orgB, viewerA]))).rejects.toThrow(/permission denied/)
  })

  it('invite codes are hidden from non-admins and from direct reads', async () => {
    await expect(as(viewerA, () => rows('select invite_code from public.organizations'))).rejects.toThrow(/permission denied/)
    await expect(as(viewerA, () => rows('select public.get_invite_code()'))).rejects.toThrow(/Only an administrator/)
    const code = await as(adminA, () => rows('select public.get_invite_code() as c'))
    expect(code[0].c).toBe(codeA)
    const rotated = await as(adminA, () => rows('select public.rotate_invite_code() as c'))
    expect(rotated[0].c).not.toBe(codeA)
  })

  it('role changes: only an admin of the same organization, and never removing the last admin', async () => {
    await expect(as(viewerA, () => db.query("select public.set_member_role($1, 'coordinator')", [viewerA]))).rejects.toThrow(/Only an administrator/)
    await expect(as(adminB, () => db.query("select public.set_member_role($1, 'admin')", [viewerA]))).rejects.toThrow(/not in your organization/)
    await expect(as(adminA, () => db.query("select public.set_member_role($1, 'viewer')", [adminA]))).rejects.toThrow(/at least one administrator/)
    await as(adminA, () => db.query("select public.set_member_role($1, 'coordinator')", [viewerA]))
    expect((await rows('select role from public.profiles where id = $1', [viewerA]))[0].role).toBe('coordinator')
  })
})
