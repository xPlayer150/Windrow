import { ChevronDown, Download, Loader2 } from 'lucide-react'
import { useState } from 'react'
import type { RoadNetworkState } from '../../hooks/useRoadNetwork'
import type { RoadDataSource } from '../../types/geo'

const SOURCE_LABEL: Record<RoadDataSource, string> = {
  geojson: 'Local roads.geojson',
  city: 'City of Mississauga centrelines',
  openstreetmap: 'OpenStreetMap',
  sample: 'Sample data',
}

/** Floating status for the road graph, with a switch to live OpenStreetMap roads. */
export function RoadDataStatus({ state, onFetchLive }: { state: RoadNetworkState; onFetchLive: () => void }) {
  const [open, setOpen] = useState(false)
  const box = 'pointer-events-auto absolute left-14 top-3 z-[500] max-w-[min(20rem,calc(100%-11rem))] rounded-md border border-ice bg-white/95 px-3 py-2.5 text-xs shadow-sm'
  const button = 'mt-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium'

  if (state.status === 'loading') {
    return (
      <div className={`${box} flex items-center gap-2 text-slate`}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {state.step}
      </div>
    )
  }

  if (state.status === 'ready') {
    const { segments, nodes, source, skippedFeatures } = state.network
    let required = 0
    let km = 0
    for (const s of segments.values()) {
      if (s.required) {
        required++
        km += s.lengthMeters / 1000
      }
    }
    return (
      <div className={box}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-center gap-2 text-left font-semibold text-navy"
        >
          <span className="truncate">Road network · {SOURCE_LABEL[source]}</span>
          <ChevronDown className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
        </button>
        {open ? (
          <>
            <p className="mt-0.5 tabular-nums text-slate">
              {segments.size.toLocaleString()} segments, {nodes.size.toLocaleString()} nodes. {required.toLocaleString()} to clear ({km.toFixed(1)} km).
            </p>
            {skippedFeatures > 0 ? <p className="mt-0.5 text-amber-800">{skippedFeatures} features skipped: invalid geometry.</p> : null}
            {source !== 'openstreetmap' ? (
              <button type="button" onClick={onFetchLive} className={`${button} border border-ice text-navy hover:bg-frost`}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Use OpenStreetMap roads instead
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    )
  }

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
