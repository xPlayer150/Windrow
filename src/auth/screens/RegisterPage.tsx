import { MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../authContext'
import { navigate, safeNext, useLocation } from '../router'
import { hasErrors, validateRegistration, type FieldErrors, type RegistrationField } from '../validation'
import { AuthLayout, Field, FormMessage, Link, PasswordField, SubmitButton } from './AuthLayout'

export function RegisterPage() {
  const { signUp } = useAuth()
  const { params } = useLocation()
  const [joining, setJoining] = useState(Boolean(params.get('invite')))
  const [v, setV] = useState({
    fullName: '',
    email: '',
    jobTitle: '',
    organizationName: '',
    inviteCode: params.get('invite') ?? '',
    password: '',
    confirm: '',
  })
  const [errors, setErrors] = useState<FieldErrors<RegistrationField>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs = validateRegistration({ ...v, joining })
    setErrors(errs)
    setFormError(null)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      const r = await signUp({
        fullName: v.fullName,
        email: v.email,
        password: v.password,
        jobTitle: v.jobTitle,
        ...(joining ? { inviteCode: v.inviteCode } : { organizationName: v.organizationName }),
      })
      if (r.status === 'confirm_email') setSentTo(r.email)
      else navigate(safeNext(params.get('next')), { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign-up failed.')
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" footer={<Link to="/login">Back to sign in</Link>}>
        <div className="flex gap-3 rounded-md border border-ice bg-white p-4 text-[15px]">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" />
          <p>
            We sent a confirmation link to <strong>{sentTo}</strong>. Open it to activate your account, then sign in.
          </p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your account" subtitle="Plan and run winter operations with your team." footer={<>Already have an account? <Link to="/login">Sign in</Link></>}>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" autoComplete="name" value={v.fullName} onChange={set('fullName')} error={errors.fullName} autoFocus />
        <Field label="Work email" type="email" autoComplete="email" value={v.email} onChange={set('email')} error={errors.email} />
        <Field label="Job title" autoComplete="organization-title" value={v.jobTitle} onChange={set('jobTitle')} error={errors.jobTitle} hint="Optional" />

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Organization</legend>
          <div role="radiogroup" className="mb-3 grid grid-cols-2 gap-1 rounded-md bg-frost p-1 text-[13px]">
            {[
              { value: false, label: 'Create new' },
              { value: true, label: 'Join with invite code' },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                role="radio"
                aria-checked={joining === o.value}
                onClick={() => setJoining(o.value)}
                className={`rounded px-2 py-1.5 font-medium ${joining === o.value ? 'bg-white text-navy shadow-sm' : 'text-slate hover:text-navy'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {joining ? (
            <Field
              label="Invite code"
              value={v.inviteCode}
              onChange={set('inviteCode')}
              error={errors.inviteCode}
              placeholder="ABCD-1234"
              autoCapitalize="characters"
              hint="From your Windrow administrator. You'll join as a viewer; they can change your role."
            />
          ) : (
            <Field
              label="Organization or municipality"
              autoComplete="organization"
              value={v.organizationName}
              onChange={set('organizationName')}
              error={errors.organizationName}
              placeholder="City of Mississauga"
              hint="You'll be its first administrator."
            />
          )}
        </fieldset>

        <PasswordField label="Password" autoComplete="new-password" value={v.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with a letter and a number." />
        <PasswordField label="Confirm password" autoComplete="new-password" value={v.confirm} onChange={set('confirm')} error={errors.confirm} />
        <SubmitButton busy={busy} busyLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthLayout>
  )
}
