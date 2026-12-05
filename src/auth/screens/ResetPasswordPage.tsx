import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../authContext'
import { navigate, useLocation } from '../router'
import { newPasswordError } from '../validation'
import { AuthLayout, FormMessage, Link, PasswordField, SubmitButton } from './AuthLayout'

/**
 * Reached from the reset email. Supabase reads the recovery token from the URL itself and
 * reports PASSWORD_RECOVERY; demo mode passes ?demo_token=.
 */
export function ResetPasswordPage() {
  const { status, verifyRecoveryToken, updatePassword, signOut, mode } = useAuth()
  const { params } = useLocation()
  const token = params.get('demo_token')
  const [linkError, setLinkError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tried = useRef(false)

  useEffect(() => {
    if (!token || tried.current) return
    tried.current = true
    verifyRecoveryToken(token)
      .then(() => navigate('/reset-password', { replace: true }))
      .catch((e) => setLinkError(e instanceof Error ? e.message : 'This link is not valid.'))
  }, [token, verifyRecoveryToken])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const p = newPasswordError(password)
    const errs = { password: p, confirm: !p && confirm !== password ? 'Passwords do not match.' : undefined }
    setErrors(errs)
    setFormError(null)
    if (errs.password || errs.confirm) return
    setBusy(true)
    try {
      await updatePassword(password)
      await signOut()
      navigate('/login?reset=1', { replace: true })
    } catch (x) {
      setFormError(x instanceof Error ? x.message : 'Could not update the password.')
    } finally {
      setBusy(false)
    }
  }

  const waiting = status === 'loading' || (token && !linkError)
  const invalid = linkError || (!waiting && status !== 'recovery')

  return (
    <AuthLayout title="Choose a new password" footer={<Link to="/login">Back to sign in</Link>}>
      {waiting ? (
        <p className="text-[15px] text-slate" role="status">
          Checking your link…
        </p>
      ) : invalid ? (
        <>
          <FormMessage tone="error">
            {linkError ??
              (mode === 'supabase' ? 'This reset link is invalid or has expired. Links work once, for one hour, in the browser where you requested them.' : 'Open the reset link to continue.')}
          </FormMessage>
          <Link to="/forgot-password">Request a new link</Link>
        </>
      ) : (
        <>
          {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
          <form onSubmit={submit} noValidate className="space-y-4">
            <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 8 characters, with a letter and a number." autoFocus />
            <PasswordField label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
            <SubmitButton busy={busy} busyLabel="Saving…">
              Save new password
            </SubmitButton>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
