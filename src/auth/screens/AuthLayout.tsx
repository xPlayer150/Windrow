import { Eye, EyeOff, FlaskConical } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { WindrowLogo } from '../../components/dashboard/WindrowMark'
import { useAuth } from '../authContext'
import { navigate } from '../router'

/**
 * Sign-in screens: the operations map as a dark field on the left (abstract street grid,
 * plow routes drawn in brand sky), the form on the right. Stacks on narrow screens.
 */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-snow lg:flex-row">
      <aside className="relative overflow-hidden bg-navy-deep px-8 py-8 text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <StreetField />
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault()
            navigate('/')
          }}
          className="relative inline-block"
        >
          <WindrowLogo className="h-6 w-auto" />
        </a>
        <div className="relative mt-10 hidden max-w-md lg:block">
          <p className="text-[13px] font-medium uppercase tracking-[0.18em] text-brand-sky">Winter operations</p>
          <p className="mt-3 text-[34px] font-semibold leading-[1.15] tracking-tight">Every street cleared in the order that matters.</p>
          <p className="mt-4 text-[15px] leading-relaxed text-white/65">
            Priorities from roads, transit and essential services. Routes for every plow. Replanning the moment conditions change.
          </p>
        </div>
        <p className="relative mt-6 hidden text-xs text-white/40 lg:block">Planning aid for municipal winter maintenance.</p>
      </aside>
      <main className="flex flex-1 items-start justify-center px-6 py-10 lg:items-center lg:py-12">
        <div className="w-full max-w-[400px]">
          <DemoNotice />
          <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-[15px] text-slate">{subtitle}</p> : null}
          <div className="mt-7">{children}</div>
          {footer ? <div className="mt-8 border-t border-ice pt-5 text-sm text-slate">{footer}</div> : null}
        </div>
      </main>
    </div>
  )
}

/** Decorative: a faint street grid with three plow routes tracing across it. */
function StreetField() {
  const lines = Array.from({ length: 14 }, (_, i) => i * 60)
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" preserveAspectRatio="xMidYMid slice" viewBox="0 0 800 900" aria-hidden="true">
      <g stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1">
        {lines.map((x) => (
          <line key={`v${x}`} x1={x + 20} y1="0" x2={x - 40} y2="900" />
        ))}
        {lines.map((y) => (
          <line key={`h${y}`} x1="0" y1={y + 40} x2="800" y2={y + 10} />
        ))}
      </g>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3">
        <path className="windrow-route" d="M-20 610 L200 600 L196 480 L380 470 L376 350 L620 340 L616 220 L820 210" stroke="#62B9EE" />
        <path className="windrow-route windrow-route-2" d="M140 920 L150 720 L330 710 L320 590 L560 580 L552 460 L820 450" stroke="#62B9EE" strokeOpacity="0.55" />
        <path className="windrow-route windrow-route-3" d="M480 -20 L470 160 L260 170 L250 290 L60 300" stroke="#ffffff" strokeOpacity="0.35" />
      </g>
    </svg>
  )
}

export function DemoNotice() {
  const { mode, demoReason } = useAuth()
  if (mode !== 'demo') return null
  return (
    <div role="note" className="mb-6 flex gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>
        <span className="font-semibold">Demo mode.</span> {demoReason} Accounts are stored only in this browser and are not secure. Don't use a real password.
      </p>
    </div>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: ReactNode
}

export function Field({ label, error, hint, id, className, ...input }: FieldProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const describedBy = [error ? `${fieldId}-error` : null, hint ? `${fieldId}-hint` : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="mb-1.5 block text-[13px] font-medium text-navy">
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`h-10 w-full rounded-md border bg-white px-3 text-[15px] placeholder:text-steel focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20 ${error ? 'border-blocked' : 'border-ice'}`}
        {...input}
      />
      {hint && !error ? (
        <p id={`${fieldId}-hint`} className="mt-1 text-xs text-slate">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${fieldId}-error`} className="mt-1 text-xs font-medium text-blocked">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function PasswordField(props: Omit<FieldProps, 'type'>) {
  const [shown, setShown] = useState(false)
  const auto = useId()
  const id = props.id ?? auto
  return (
    <div className={`relative ${props.className ?? ''}`}>
      <Field {...props} id={id} className="" type={shown ? 'text' : 'password'} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        aria-controls={id}
        className="absolute right-1.5 top-[30px] rounded p-1.5 text-steel hover:text-navy"
      >
        {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  )
}

export function SubmitButton({ busy, children, busyLabel }: { busy: boolean; children: ReactNode; busyLabel: string }) {
  return (
    <button
      type="submit"
      disabled={busy}
      aria-busy={busy}
      className="flex h-10 w-full items-center justify-center rounded-md bg-navy-deep text-[15px] font-medium text-white transition-colors hover:bg-navy disabled:opacity-60"
    >
      {busy ? busyLabel : children}
    </button>
  )
}

export function FormMessage({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const cls =
    tone === 'error'
      ? 'border-blocked/30 bg-red-50 text-blocked'
      : tone === 'success'
        ? 'border-cleared/30 bg-emerald-50 text-cleared'
        : 'border-ice bg-frost text-navy'
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`mb-5 rounded-md border px-3 py-2.5 text-[13px] ${cls}`}>
      {children}
    </div>
  )
}

/** In-app link that uses the router. */
export function Link({ to, children, className = 'font-medium text-signal hover:underline' }: { to: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        navigate(to)
      }}
      className={className}
    >
      {children}
    </a>
  )
}
