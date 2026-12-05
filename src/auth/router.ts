import { useSyncExternalStore } from 'react'

/**
 * A minimal path router: the app has six screens, so a routing library isn't needed.
 * Vite's dev server and most static hosts serve index.html for unknown paths; for other
 * hosts, add a rewrite of all paths to /index.html.
 */
const EVENT = 'windrow:navigate'

function subscribe(fn: () => void) {
  window.addEventListener('popstate', fn)
  window.addEventListener(EVENT, fn)
  return () => {
    window.removeEventListener('popstate', fn)
    window.removeEventListener(EVENT, fn)
  }
}

const snapshot = () => window.location.pathname + window.location.search

export function useLocation(): { path: string; params: URLSearchParams } {
  const href = useSyncExternalStore(subscribe, snapshot, () => '/')
  const url = new URL(href, 'http://x')
  return { path: url.pathname.replace(/\/+$/, '') || '/', params: url.searchParams }
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === snapshot()) return
  if (opts.replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  window.dispatchEvent(new Event(EVENT))
}

/** Only same-site paths are allowed as a post-login destination. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/'
  return next
}
