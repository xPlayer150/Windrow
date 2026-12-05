import { useState, type FormEvent } from 'react'
import { useAuth } from '../authContext'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../demoBackend'
import { ROLE_LABEL } from '../permissions'
import { navigate, safeNext, useLocation } from '../router'
import { hasErrors, validateLogin } from '../validation'
import { AuthLayout, Field, FormMessage, Link, PasswordField, SubmitButton } from './AuthLayout'

export function LoginPage() {
  const { signIn, mode } = useAuth()
  const { params } = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<ReturnType<typeof validateLogin>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const next = safeNext(params.get('next'))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const v = validateLogin({ email, password })
    setErrors(v)
    setFormError(null)
    if (hasErrors(v)) return
    setBusy(true)
    try {
      await signIn({ email, password })
      navigate(next, { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back to Windrow."
      footer={
        <>
          New to Windrow? <Link to={`/register${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link>
        </>
      }
    >
      {params.get('signed_out') ? <FormMessage tone="info">You've signed out.</FormMessage> : null}
      {params.get('reset') ? <FormMessage tone="success">Password updated. Sign in with your new password.</FormMessage> : null}
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoFocus />
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-medium text-signal hover:underline">
            Forgot password?
          </Link>
        </div>
        <SubmitButton busy={busy} busyLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
      {mode === 'demo' ? (
        <div className="mt-6 rounded-md border border-ice bg-white p-3">
          <p className="text-[13px] font-medium">Demo accounts</p>
          <p className="mt-0.5 text-xs text-slate">
            Password for each: <code className="rounded bg-frost px-1">{DEMO_PASSWORD}</code>
          </p>
          <ul className="mt-2 space-y-1">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(a.email)
                    setPassword(DEMO_PASSWORD)
                    setErrors({})
                  }}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[13px] hover:bg-frost"
                >
                  <span>{a.email}</span>
                  <span className="text-xs text-slate">{ROLE_LABEL[a.role]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </AuthLayout>
  )
}
