import { Layers } from 'lucide-react'
import { useState } from 'react'
import { BASEMAPS, type BasemapId } from './mapStyle'

export type OverlayId = 'serviceArea' | 'roads' | 'closedRoads' | 'depots' | 'vehicles' | 'busStops' | 'facilities'

const OVERLAYS: { id: OverlayId; label: string }[] = [
  { id: 'serviceArea', label: 'Service area' },
  { id: 'roads', label: 'Road network' },
  { id: 'closedRoads', label: 'Closed roads' },
  { id: 'depots', label: 'Depots' },
  { id: 'vehicles', label: 'Snowplows' },
  { id: 'busStops', label: 'Transit stops (MiWay)' },
  { id: 'facilities', label: 'Hospitals, schools, services' },
]

interface LayerPanelProps {
  basemap: BasemapId
  onBasemapChange: (id: BasemapId) => void
  visible: Record<OverlayId, boolean>
  onToggle: (id: OverlayId) => void
  /** Overlays with nothing loaded yet, shown with a hint instead of hidden. */
  empty: Partial<Record<OverlayId, string>>
}

/** Map style and overlay visibility. Opens by default so the toggles are easy to find. */
export function LayerPanel({ basemap, onBasemapChange, visible, onToggle, empty }: LayerPanelProps) {
  const [open, setOpen] = useState(true)

  return (
    <div className="absolute right-3 top-3 z-[500] w-60 rounded-md border border-ice bg-white/95 text-xs text-navy shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 font-semibold"
      >
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        Map layers
        <span className="ml-auto font-normal text-slate">{open ? 'Hide' : 'Show'}</span>
      </button>

      {open ? (
        <div className="border-t border-ice px-3 pb-3 pt-2">
          <fieldset>
            <legend className="mb-1.5 text-slate">Map style</legend>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-frost p-0.5">
              {BASEMAPS.map((b) => (
                <label
                  key={b.id}
                  className={`cursor-pointer rounded px-1 py-1 text-center font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-signal ${
                    basemap === b.id ? 'bg-white text-navy shadow-sm' : 'text-slate hover:text-navy'
                  }`}
                >
                  <input type="radio" name="basemap" value={b.id} checked={basemap === b.id} onChange={() => onBasemapChange(b.id)} className="sr-only" />
                  {b.label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-3">
            <legend className="mb-1 text-slate">Show on map</legend>
            <ul className="space-y-1">
              {OVERLAYS.map((o) => (
                <li key={o.id}>
                  <label className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input type="checkbox" checked={visible[o.id]} onChange={() => onToggle(o.id)} className="h-3.5 w-3.5 accent-signal" />
                    <span>{o.label}</span>
                    {empty[o.id] ? <span className="ml-auto text-steel">{empty[o.id]}</span> : null}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      ) : null}
    </div>
  )
}
