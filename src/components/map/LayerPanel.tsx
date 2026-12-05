import { ChevronDown, Layers } from 'lucide-react'
import { useState, type ReactNode, memo } from 'react'
import type { FacilityKind } from '../../types/geo'
import { FACILITY_KINDS, ROAD_GROUPS, type RoadGroup } from './highlight'
import { BASEMAPS, MAP_COLORS, PRIORITY_COLORS, type BasemapId } from './mapStyle'

export type OverlayId = 'serviceArea' | 'roads' | 'closedRoads' | 'depots' | 'vehicles' | 'busStops' | 'facilities'

const OVERLAYS: { id: OverlayId; label: string }[] = [
  { id: 'serviceArea', label: 'Service area' },
  { id: 'roads', label: 'Road network' },
  { id: 'closedRoads', label: 'Closed roads' },
  { id: 'depots', label: 'Depots' },
  { id: 'vehicles', label: 'Plow routes' },
  { id: 'busStops', label: 'Transit stops (MiWay)' },
  { id: 'facilities', label: 'Places' },
]

interface LayerPanelProps {
  basemap: BasemapId
  onBasemapChange: (id: BasemapId) => void
  visible: Record<OverlayId, boolean>
  onToggle: (id: OverlayId) => void
  /** Overlays with nothing loaded yet, shown with a hint instead of hidden. */
  empty: Partial<Record<OverlayId, string>>
  roadGroups: Record<RoadGroup, boolean>
  roadCounts: Partial<Record<RoadGroup, number>>
  onToggleRoadGroup: (id: RoadGroup) => void
  facilityKinds: Record<FacilityKind, boolean>
  facilityCounts: Partial<Record<FacilityKind, number>>
  onToggleFacilityKind: (id: FacilityKind) => void
}

const box = 'h-3.5 w-3.5 accent-signal'

function Count({ n }: { n: number | undefined }) {
  return n === undefined ? null : <span className="ml-auto tabular-nums text-steel">{n.toLocaleString()}</span>
}

/** Indented sub-toggles under a layer; greyed out while the layer itself is off. */
function SubList({ disabled, children }: { disabled: boolean; children: ReactNode }) {
  return <ul className={`ml-5 mt-0.5 space-y-0.5 border-l border-ice pl-2 ${disabled ? 'opacity-50' : ''}`}>{children}</ul>
}

/** Map style, layer visibility, and which road tiers and places to highlight. */
function LayerPanelInner(props: LayerPanelProps) {
  const { basemap, onBasemapChange, visible, onToggle, empty } = props
  const [open, setOpen] = useState(false)

  return (
    <div
      className={`absolute right-3 top-3 z-[500] flex max-h-[calc(100%-1.5rem)] flex-col ${open ? 'w-60' : ''} rounded-md border border-ice bg-white/95 text-xs text-navy shadow-sm`}
    >
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full shrink-0 items-center gap-2 px-3 py-2 font-semibold">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        <span className={open ? '' : 'sr-only sm:not-sr-only'}>Map layers</span>
        <ChevronDown className={`ml-auto h-3.5 w-3.5 text-slate transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
      </button>

      {open ? (
        <div className="min-h-0 overflow-y-auto border-t border-ice px-3 pb-3 pt-2">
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
                    <input type="checkbox" checked={visible[o.id]} onChange={() => onToggle(o.id)} className={box} />
                    <span>{o.label}</span>
                    {empty[o.id] ? <span className="ml-auto text-steel">{empty[o.id]}</span> : null}
                  </label>
                  {o.id === 'roads' && !empty.roads ? (
                    <SubList disabled={!visible.roads}>
                      {ROAD_GROUPS.map((g) => (
                        <li key={g.id}>
                          <label className="flex cursor-pointer items-center gap-2 py-0.5">
                            <input
                              type="checkbox"
                              checked={props.roadGroups[g.id]}
                              disabled={!visible.roads}
                              onChange={() => props.onToggleRoadGroup(g.id)}
                              className={box}
                            />
                            <span
                              className="h-1 w-3 rounded-full"
                              style={{ background: g.id === 'unscored' ? MAP_COLORS.unscored : PRIORITY_COLORS[g.id] }}
                              aria-hidden="true"
                            />
                            <span>{g.label}</span>
                            <Count n={props.roadCounts[g.id]} />
                          </label>
                        </li>
                      ))}
                    </SubList>
                  ) : null}
                  {o.id === 'facilities' && !empty.facilities ? (
                    <SubList disabled={!visible.facilities}>
                      {FACILITY_KINDS.map((k) => (
                        <li key={k.id}>
                          <label className="flex cursor-pointer items-center gap-2 py-0.5">
                            <input
                              type="checkbox"
                              checked={props.facilityKinds[k.id]}
                              disabled={!visible.facilities}
                              onChange={() => props.onToggleFacilityKind(k.id)}
                              className={box}
                            />
                            <span>{k.label}</span>
                            <Count n={props.facilityCounts[k.id] ?? 0} />
                          </label>
                        </li>
                      ))}
                    </SubList>
                  ) : null}
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
      ) : null}
    </div>
  )
}

export const LayerPanel = memo(LayerPanelInner)
