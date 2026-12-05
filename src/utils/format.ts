/** "45 min" or "3 h 05 min". */
export function formatDuration(min: number): string {
  if (!Number.isFinite(min)) return '—'
  const m = Math.round(min)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

export const formatKm = (meters: number) => `${(meters / 1000).toFixed(1)} km`

export const formatPct = (x: number) => `${Math.round(x * 100)}%`

/** Simulated clock as "T+0:42" (hours:minutes) — labelled T+ so it is never read as wall-clock time. */
export function formatSimClock(min: number): string {
  const m = Math.floor(min)
  return `T+${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}
