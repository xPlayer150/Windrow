import { Download, Loader2 } from 'lucide-react'
import type { RoadNetworkState } from '../../hooks/useRoadNetwork'

/** Floating status for the road graph while it loads, or a fallback to OpenStreetMap if it fails. */
export function RoadDataStatus({ state, onFetchLive }: { state: RoadNetworkState; onFetchLive: () => void }) {
  const box =
    'pointer-events-auto absolute left-14 top-3 z-[500] max-w-[min(20rem,calc(100%-11rem))] rounded-md border border-ice bg-white/95 px-3 py-2.5 text-xs shadow-sm'
  const button = 'mt-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium'

  if (state.status === 'loading') {
    return (
      <div className={`${box} flex items-center gap-2 text-slate`}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {state.step}
      </div>
    )
  }

  // Once roads load the box goes away; it only shows while loading or on failure.
  if (state.status === 'ready') return null

  return (
    <div className={box}>
      <p className="font-semibold text-navy">Road network not loaded</p>
      <p className="mt-0.5 text-slate">{state.message}</p>
      <button type="button" onClick={onFetchLive} className={`${button} bg-navy text-white hover:bg-navy-deep`}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Load roads from OpenStreetMap
      </button>
    </div>
  )
}
