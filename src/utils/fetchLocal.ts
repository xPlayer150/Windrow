/**
 * Fetches a file from public/. Returns null when it is absent.
 * Vite's dev server answers unknown paths with index.html, so an HTML
 * response is treated as missing too.
 */
export async function fetchLocalText(path: string, signal?: AbortSignal): Promise<string | null> {
  const response = await fetch(path, { signal })
  if (!response.ok) return null
  if ((response.headers.get('content-type') ?? '').includes('text/html')) return null
  return response.text()
}
