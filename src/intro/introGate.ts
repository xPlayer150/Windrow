/**
 * The opening animation plays every time the app opens while nobody is signed in.
 * `?nointro` and a reduced-motion preference skip it.
 */
export function shouldPlayIntro(): boolean {
  try {
    const params = new URLSearchParams(window.location.search)
    if (params.has('nointro')) return false
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
