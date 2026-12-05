import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import App from './App'
import { useAuth } from './auth/authContext'
import { navigate, safeNext, useLocation } from './auth/router'
import { AccountPage } from './auth/screens/AccountPage'
import { AuthLayout, FormMessage } from './auth/screens/AuthLayout'
import { ForgotPasswordPage } from './auth/screens/ForgotPasswordPage'
import { LoginPage } from './auth/screens/LoginPage'
import { RegisterPage } from './auth/screens/RegisterPage'
import { ResetPasswordPage } from './auth/screens/ResetPasswordPage'
import { WindrowMark } from './components/dashboard/WindrowMark'
import { shouldPlayIntro } from './intro/introGate'

// three.js is only needed for the intro, so it loads in its own chunk.
const SnowplowIntro = lazy(() => import('./intro/SnowplowIntro'))

const PUBLIC_ONLY = new Set(['/login', '/register', '/forgot-password'])

function Redirect({ to }: { to: string }) {
  useEffect(() => navigate(to, { replace: true }), [to])
  return null
}

function Splash() {
  return (
    <div className="flex h-full items-center justify-center bg-navy-deep" role="status" aria-label="Loading Windrow">
      <WindrowMark className="h-10 w-auto animate-pulse" />
    </div>
  )
}

/**
 * Routes. Signed-out visitors only reach the sign-in screens; everything else redirects to
 * /login and comes back afterwards (?next=). Signed-in users skip the sign-in screens.
 */
export function Root(): ReactNode {
  const { status } = useAuth()
  const [intro, setIntro] = useState(shouldPlayIntro)
  const endIntro = useCallback(() => setIntro(false), [])
  // Before sign-in only: a returning, signed-in user goes straight to work.
  const showIntro = intro && status !== 'signed_in' && status !== 'loading'
  return (
    <>
      <Routes />
      {showIntro ? (
        <Suspense fallback={<div className="fixed inset-0 z-[2000] bg-navy-deep" />}>
          <SnowplowIntro onDone={endIntro} />
        </Suspense>
      ) : null}
    </>
  )
}

function Routes(): ReactNode {
  const { status, profile, error, signOut } = useAuth()
  const { path, params } = useLocation()

  if (status === 'loading') return <Splash />
  if (path === '/reset-password') return <ResetPasswordPage />
  if (status === 'recovery') return <Redirect to="/reset-password" />

  const signedIn = status === 'signed_in'
  if (PUBLIC_ONLY.has(path)) {
    if (signedIn) return <Redirect to={safeNext(params.get('next'))} />
    if (path === '/register') return <RegisterPage />
    if (path === '/forgot-password') return <ForgotPasswordPage />
    return <LoginPage />
  }

  if (!signedIn) {
    const here = path + (params.toString() ? `?${params}` : '')
    return <Redirect to={here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`} />
  }

  if (!profile) {
    return (
      <AuthLayout title="Profile unavailable">
        <FormMessage tone="error">{error ?? 'Your profile could not be loaded.'}</FormMessage>
        <button type="button" onClick={() => void signOut().then(() => navigate('/login', { replace: true }))} className="text-sm font-medium text-signal hover:underline">
          Sign out
        </button>
      </AuthLayout>
    )
  }

  if (path === '/account') return <AccountPage />
  if (path === '/') return <App />
  return <Redirect to="/" />
}
