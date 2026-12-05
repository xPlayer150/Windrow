import { useState, type FormEvent } from 'react'
import { useAuth } from '../authContext'
import { emailError } from '../validation'
import { AuthLayout, Field, FormMessage, Link, SubmitButton } from './AuthLayout'

export function ForgotPasswordPage() {
  const { requestPasswordReset, mode } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ demoLink?: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const err = emailError(email)
    setError(err)
    setFormError(null)
    if (err) return
    setBusy(true)
    try {
      setDone(await requestPasswordReset(email))
    } catch (x) {
      setFormError(x instanceof Error ? x.message : 'Could not send the link.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to choose a new one." footer={<Link to="/login">Back to sign in</Link>}>
      {done ? (
        <>
          <FormMessage tone="success">If an account exists for {email.trim()}, a reset link is on its way. It expires in one hour.</FormMessage>
          {mode === 'demo' ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900">
              {done.demoLink ? (
                <>
                  Demo mode can't send email. In production this link arrives by email:{' '}
                  <a className="break-all font-medium underline" href={done.demoLink}>
                    open the reset link
                  </a>
                  .
                </>
              ) : (
                'Demo mode found no account with that email, so no link was made.'
              )}
            </div>
          ) : null}
        </>
      ) : (
        <>
          {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoFocus />
            <SubmitButton busy={busy} busyLabel="Sending…">
              Send reset link
            </SubmitButton>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
