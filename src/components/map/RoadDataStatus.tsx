import { Download, Loader2 } from 'lucide-react'
import type { RoadNetworkState } from '../../hooks/useRoadNetwork'

/** Floating status for the road graph, with the action to load OSM data when none is cached. */
export function RoadDataStatus({ state, onFetchLive }: { state: RoadNetworkState; onFetchLive: () => void }) {
  const box = 'pointer-events-auto absolute left-14 top-3 z-[500] max-w-xs rounded-md border border-ice bg-white/95 px-3 py-2.5 text-xs shadow-sm'

  if (state.status === 'ready') {
    const { segments, nodes } = state.network
    const required = [...segments.values()].filter((s) => s.required).length
    return (
      <div className={box}>
        <p className="font-semibold text-navy">Road network · OpenStreetMap</p>
        <p className="mt-0.5 tabular-nums text-slate">
          {segments.size.toLocaleString()} segments, {nodes.size.toLocaleString()} intersections, {required.toLocaleString()} to clear
          {state.origin === 'cache' ? ' (cached file)' : ' (live)'}
        </p>
      </div>
    )
  }

  if (state.status === 'loading' || state.status === 'fetching') {
    return (
      <div className={`${box} flex items-center gap-2 text-slate`}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {state.status === 'loading' ? 'Checking for cached road data…' : 'Downloading roads from OpenStreetMap…'}
      </div>
    )
  }

  return (
    <div className={box}>
      <p className="font-semibold text-navy">Road network not loaded</p>
      <p className="mt-0.5 text-slate">
        {state.status === 'error' ? `Download failed: ${state.message}` : `No cached file at ${state.expectedPath}.`}
      </p>
      <button
        type="button"
        onClick={onFetchLive}
        className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md bg-navy px-2.5 font-medium text-white hover:bg-navy-deep"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Load roads from OpenStreetMap
      </button>
    </div>
  )
}
