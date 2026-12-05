import { memo } from 'react'
import { CircleMarker, Polyline, Tooltip } from 'react-leaflet'
import { VEHICLE_STATUS_LABEL, type SimulationSnapshot } from '../../algorithms/simulation/engine'
import type { LngLat, RoadNetwork } from '../../types/geo'
import { formatPct } from '../../utils/format'
import { MAP_COLORS } from './mapStyle'

const toLatLng = (line: LngLat[]) => line.map(([lng, lat]) => [lat, lng] as [number, number])


/** Roads cleared so far: one multi-line layer, redrawn only when the cleared count changes. */
const ClearedRoads = memo(
  function ClearedRoads({ network, ids }: { network: RoadNetwork; ids: ReadonlySet<string>; count: number }) {
    const positions = [...ids].map((id) => network.segments.get(id)).filter((s) => s !== undefined).map((s) => toLatLng(s.geometry))
    if (positions.length === 0) return null
    return <Polyline positions={positions} interactive={false} pathOptions={{ color: MAP_COLORS.cleared, weight: 5, opacity: 0.95 }} />
  },
  (a, b) => a.network === b.network && a.count === b.count,
)

interface SimulationLayerProps {
  network: RoadNetwork
  snapshot: SimulationSnapshot
  colors: Map<string, string>
  labels: Map<string, string>
  selectedPlowId: string | null
  onSelectPlow: (id: string) => void
  showVehicles: boolean
}

/** Simulated plows and cleared roads. Positions come from the plan, not from GPS. */
export function SimulationLayer({ network, snapshot, colors, labels, selectedPlowId, onSelectPlow, showVehicles }: SimulationLayerProps) {
  return (
    <>
      <ClearedRoads network={network} ids={snapshot.clearedSegmentIds} count={snapshot.clearedCount} />
      {snapshot.inProgress.map((p) => (
        <Polyline key={`p-${p.plowId}`} positions={toLatLng(p.line)} interactive={false} pathOptions={{ color: MAP_COLORS.cleared, weight: 5, opacity: 0.95 }} />
      ))}
      {(showVehicles ? snapshot.vehicles : []).map((v) => {
        const out = v.status === 'unavailable'
        const color = out ? '#94a3b8' : (colors.get(v.plowId) ?? '#2563eb')
        const selected = v.plowId === selectedPlowId
        return (
          <CircleMarker
            key={v.plowId}
            center={[v.position[1], v.position[0]]}
            radius={selected ? 9 : 7}
            eventHandlers={{ click: () => onSelectPlow(v.plowId) }}
            pathOptions={{ color: out ? '#b42318' : '#ffffff', weight: 2.5, fillColor: color, fillOpacity: 1, opacity: 1, dashArray: out ? '3 2' : undefined }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {`${labels.get(v.plowId) ?? v.plowId} (simulated) · ${VEHICLE_STATUS_LABEL[v.status]} · ${out ? `${v.clearedCount} segments cleared before stopping` : `${formatPct(v.completion)} cleared`}`}
            </Tooltip>
          </CircleMarker>
        )
      })}
    </>
  )
}
