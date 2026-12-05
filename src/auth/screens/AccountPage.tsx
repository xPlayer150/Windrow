import { ArrowLeft, Copy, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { WindrowLogo } from '../../components/dashboard/WindrowMark'
import { formatInviteCode } from '../backend'
import { useAuth } from '../authContext'
import { can, ROLE_LABEL, ROLE_SUMMARY, ROLES } from '../permissions'
import { useLocation } from '../router'
import type { Profile, Role } from '../types'
import { hasErrors, newPasswordError, validateProfile } from '../validation'
import { DemoNotice, Field, FormMessage, Link, PasswordField, SubmitButton } from './AuthLayout'
import { Avatar } from './Avatar'
import { resizeAvatar } from './avatarImage'

type Tab = 'profile' | 'security' | 'team'

export function AccountPage() {
  const { profile } = useAuth()
  const { params } = useLocation()
  const isAdmin = can(profile?.role, 'manage_team')
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested === 'security' || (requested === 'team' && isAdmin) ? requested : 'profile'
  if (!profile) return null
  const tabs: { id: Tab; label: string }[] = [
    { id: 'profile', label: 'Profile' },
    { id: 'security', label: 'Password' },
    ...(isAdmin ? [{ id: 'team' as const, label: 'Team and roles' }] : []),
  ]

  return (
    <div className="min-h-full bg-snow">
      <header className="flex h-14 items-center gap-4 bg-navy-deep px-5 text-white">
        <Link to="/" className="flex items-center gap-1.5 rounded px-1.5 py-1 text-sm text-white/80 hover:bg-white/10 hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Operations
        </Link>
        <WindrowLogo className="h-[18px] w-auto" />
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <DemoNotice />
        <h1 className="text-[26px] font-semibold tracking-tight">Account settings</h1>
        <p className="mt-1 text-[15px] text-slate">
          {ROLE_LABEL[profile.role]} at {profile.organization.name}
        </p>
        <nav className="mt-6 flex gap-1 border-b border-ice" aria-label="Account sections">
          {tabs.map((t) => (
            <Link
              key={t.id}
              to={t.id === 'profile' ? '/account' : `/account?tab=${t.id}`}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t.id ? 'border-signal text-navy' : 'border-transparent text-slate hover:text-navy'}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="mt-8">{tab === 'profile' ? <ProfileTab profile={profile} /> : tab === 'security' ? <SecurityTab /> : <TeamTab me={profile} />}</div>
      </main>
    </div>
  )
}

function ProfileTab({ profile }: { profile: Profile }) {
  const { updateProfile } = useAuth()
  const [fullName, setFullName] = useState(profile.fullName)
  const [jobTitle, setJobTitle] = useState(profile.jobTitle)
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl)
  const [errors, setErrors] = useState<ReturnType<typeof validateProfile>>({})
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validateProfile({ fullName, jobTitle })
    setErrors(v)
    setMessage(null)
    if (hasErrors(v)) return
    setBusy(true)
    try {
      await updateProfile({ fullName, jobTitle, avatarUrl })
      setMessage({ tone: 'success', text: 'Profile saved.' })
    } catch (x) {
      setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not save the profile.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-8 md:grid-cols-[160px_1fr]">
      <div className="flex flex-col items-start gap-3">
        <Avatar name={fullName} email={profile.email} url={avatarUrl} size={96} />
        <label className="cursor-pointer text-sm font-medium text-signal hover:underline">
          {avatarUrl ? 'Change photo' : 'Upload photo'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setAvatarUrl(await resizeAvatar(f))
              } catch (x) {
                setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not use that image.' })
              }
            }}
          />
        </label>
        {avatarUrl ? (
          <button type="button" onClick={() => setAvatarUrl(null)} className="text-sm text-slate hover:text-navy">
            Use initials
          </button>
        ) : null}
      </div>
      <div className="space-y-4">
        {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
        <Field label="Full name" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} />
        <Field label="Job title" autoComplete="organization-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} error={errors.jobTitle} />
        <dl className="grid grid-cols-[140px_1fr] gap-y-2 rounded-md border border-ice bg-white px-4 py-3 text-sm">
          <dt className="text-slate">Email</dt>
          <dd>{profile.email}</dd>
          <dt className="text-slate">Organization</dt>
          <dd>{profile.organization.name}</dd>
          <dt className="text-slate">Role</dt>
          <dd>{ROLE_LABEL[profile.role]}</dd>
          <dt className="text-slate">Member since</dt>
          <dd>{new Date(profile.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' })}</dd>
        </dl>
        <div className="w-40">
          <SubmitButton busy={busy} busyLabel="Saving…">
            Save profile
          </SubmitButton>
        </div>
      </div>
    </form>
  )
}

function SecurityTab() {
  const { updatePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const p = newPasswordError(password)
    const errs = { password: p, confirm: !p && confirm !== password ? 'Passwords do not match.' : undefined }
    setErrors(errs)
    setMessage(null)
    if (errs.password || errs.confirm) return
    setBusy(true)
    try {
      await updatePassword(password)
      setPassword('')
      setConfirm('')
      setMessage({ tone: 'success', text: 'Password changed.' })
    } catch (x) {
      setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not change the password.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-sm space-y-4">
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." />
      <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
      <SubmitButton busy={busy} busyLabel="Saving…">
        Change password
      </SubmitButton>
    </form>
  )
}

function TeamTab({ me }: { me: Profile }) {
  const { backend, refreshProfile } = useAuth()
  const [members, setMembers] = useState<Profile[] | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const [version, setVersion] = useState(0)
  const load = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!backend) return
    let live = true
    Promise.all([backend.listMembers(), backend.getInviteCode()])
      .then(([m, c]) => {
        if (!live) return
        setMembers(m)
        setCode(c)
      })
      .catch((x) => {
        if (live) setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not load the team.' })
      })
    return () => {
      live = false
    }
  }, [backend, version])

  const changeRole = async (member: Profile, role: Role) => {
    if (!backend) return
    setMessage(null)
    try {
      await backend.setMemberRole(member.id, role)
      setMessage({ tone: 'success', text: `${member.fullName || member.email} is now ${ROLE_LABEL[role].toLowerCase()}.` })
      load()
      if (member.id === me.id) await refreshProfile()
    } catch (x) {
      setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not change the role.' })
    }
  }

  return (
    <div className="space-y-8">
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <section>
        <h2 className="text-[15px] font-semibold">Invite your team</h2>
        <p className="mt-1 text-sm text-slate">People who sign up with this code join {me.organization.name} as viewers. Change the code to stop it working.</p>
        <div className="mt-3 flex items-center gap-2">
          <code className="rounded-md border border-ice bg-white px-3 py-2 font-mono text-[15px] tracking-wider" aria-label="Invite code">
            {code ? formatInviteCode(code) : '…'}
          </code>
          <button
            type="button"
            disabled={!code}
            onClick={async () => {
              await navigator.clipboard?.writeText(formatInviteCode(code!))
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="flex h-9 items-center gap-1.5 rounded-md border border-ice px-3 text-sm hover:bg-frost"
          >
            <Copy className="h-4 w-4" aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!backend) return
              try {
                setCode(await backend.rotateInviteCode())
                setMessage({ tone: 'success', text: 'New invite code made. The old one no longer works.' })
              } catch (x) {
                setMessage({ tone: 'error', text: x instanceof Error ? x.message : 'Could not change the code.' })
              }
            }}
            className="flex h-9 items-center gap-1.5 rounded-md border border-ice px-3 text-sm hover:bg-frost"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> New code
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-[15px] font-semibold">Members and roles</h2>
        <ul className="mt-2 grid gap-1 text-xs text-slate">
          {ROLES.map((r) => (
            <li key={r}>
              <span className="font-medium text-navy">{ROLE_LABEL[r]}:</span> {ROLE_SUMMARY[r]}
            </li>
          ))}
        </ul>
        <table className="mt-4 w-full overflow-hidden rounded-md border border-ice bg-white text-sm">
          <thead className="bg-frost text-left text-xs text-slate">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Job title</th>
              <th className="px-3 py-2 font-medium">Joined</th>
              <th className="px-3 py-2 font-medium">Role</th>
            </tr>
          </thead>
          <tbody>
            {(members ?? []).map((m) => (
              <tr key={m.id} className="border-t border-ice">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={m.fullName} email={m.email} url={m.avatarUrl} size={26} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {m.fullName || m.email}
                        {m.id === me.id ? <span className="ml-1 text-xs font-normal text-slate">(you)</span> : null}
                      </div>
                      <div className="truncate text-xs text-slate">{m.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 text-slate">{m.jobTitle || '—'}</td>
                <td className="px-3 py-2 text-slate tabular-nums">{new Date(m.createdAt).toLocaleDateString()}</td>
                <td className="px-3 py-2">
                  <select
                    value={m.role}
                    onChange={(e) => void changeRole(m, e.target.value as Role)}
                    aria-label={`Role for ${m.fullName || m.email}`}
                    className="h-8 rounded-md border border-ice bg-white px-2 text-sm"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {members === null ? <p className="mt-2 text-sm text-slate">Loading…</p> : null}
      </section>
    </div>
  )
}
