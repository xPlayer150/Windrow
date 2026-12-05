import { LogOut, Settings, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../authContext'
import { can, ROLE_LABEL } from '../permissions'
import { navigate } from '../router'
import { Avatar } from './Avatar'

/** Top-bar account menu: who is signed in, for which organization, and in what role. */
export function UserMenu() {
  const { profile, user, signOut, mode } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  if (!profile) return null
  const go = (to: string) => {
    setOpen(false)
    navigate(to)
  }

  return (
    <div ref={ref} className="relative border-l border-white/10 pl-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 text-left hover:bg-white/10"
      >
        <Avatar name={profile.fullName} email={user?.email} url={profile.avatarUrl} size={28} />
        <span className="hidden leading-tight 2xl:block">
          <span className="block max-w-[160px] truncate text-[13px] font-medium">{profile.fullName || profile.email}</span>
          <span className="block max-w-[160px] truncate text-[11px] text-white/60">{profile.organization.name}</span>
        </span>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-[1000] w-64 overflow-hidden rounded-md border border-ice bg-white text-navy shadow-lg">
          <div className="border-b border-ice px-3 py-3">
            <p className="truncate text-sm font-semibold">{profile.fullName || profile.email}</p>
            <p className="truncate text-xs text-slate">{profile.email}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs">
              <span className="rounded bg-frost px-1.5 py-0.5 font-medium">{ROLE_LABEL[profile.role]}</span>
              <span className="truncate text-slate">{profile.organization.name}</span>
            </p>
            {mode === 'demo' ? <p className="mt-1.5 text-[11px] font-medium text-amber-700">Demo mode: not secure</p> : null}
          </div>
          <button type="button" role="menuitem" onClick={() => go('/account')} className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-frost">
            <Settings className="h-4 w-4 text-slate" aria-hidden="true" /> Account settings
          </button>
          {can(profile.role, 'manage_team') ? (
            <button type="button" role="menuitem" onClick={() => go('/account?tab=team')} className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-frost">
              <Users className="h-4 w-4 text-slate" aria-hidden="true" /> Team and roles
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              setOpen(false)
              await signOut()
              navigate('/login?signed_out=1', { replace: true })
            }}
            className="flex w-full items-center gap-2 border-t border-ice px-3 py-2 text-sm hover:bg-frost"
          >
            <LogOut className="h-4 w-4 text-slate" aria-hidden="true" /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}
