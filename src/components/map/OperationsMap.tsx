import { memo, useCallback, useMemo, useState } from 'react'
import { Circle, CircleMarker, GeoJSON, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet'
import type { FeatureCollection, LineString } from 'geojson'
import type { Depot } from '../../types/fleet'
import type { Facility, FacilityKind, LngLat, RoadNetwork, ServiceArea } from '../../types/geo'
import type { PriorityExplanation } from '../../algorithms/priority/score'
import type { PriorityCriterion, PriorityTier } from '../../types/priority'
import { FACILITY_ICONS } from './facilityIcon'
import type { BusStop } from '../../types/transit'
import type { StreetLines } from '../../services/geographic/cityStreets'
import { depotIcon, sampleDepotIcon } from './depotIcon'
import { MapLegend, type MapView } from './MapLegend'
import { RouteLayer } from './RouteLayer'
import { SimulationLayer } from './SimulationLayer'
import type { SimulationSnapshot } from '../../algorithms/simulation/engine'
import type { ClearingPlan } from '../../types/plan'
import { LayerPanel, type OverlayId } from './LayerPanel'
import { BASEMAPS, DEFAULT_BASEMAP, MAP_COLORS, PRIORITY_COLORS, type BasemapId } from './mapStyle'
import { ALL_ROAD_GROUPS, DEFAULT_FACILITY_KINDS, type RoadGroup } from './highlight'
import { FitToServiceArea, InvalidateOnResize, PlacementHandler } from './MapViewport'

interface OperationsMapProps {
  area: ServiceArea
  network: RoadNetwork | null
  priorities: Map<string, PriorityExplanation> | null
  selectedSegmentId: string | null
  onSelectSegment: (id: string | null) => void
  depots: Depot[]
  busStops: BusStop[]
  facilities: Facility[]
  /** Why the places layer is empty, when it is: loading, a load error, or nothing found. */
  facilitiesNote: string | null
  /** Roads closed by special instructions, drawn on top of everything else. */
  closedRoads: StreetLines | null
  tierCounts: Record<PriorityTier, number> | null
  missing: PriorityCriterion[]
  /** True while the next map click places something (a depot or a priority area). */
  placingDepot: boolean
  onPlaceDepot: (position: LngLat) => void
  /** Banner shown while placing. */
  placementHint?: string
  /** Prioritized areas picked on the map. */
  priorityAreas?: { id: string; label: string; center: LngLat; radiusM: number }[]
  plan: ClearingPlan | null
  plowColors: Map<string, string>
  plowLabels: Map<string, string>
  selectedPlowId: string | null
  /** Colour roads by priority tier or by assigned plow. */
  view: MapView
  onViewChange: (view: MapView) => void
  onSelectPlow: (id: string) => void
  /** Simulated fleet state while a run is active. */
  simulation: SimulationSnapshot | null
}

type SegmentProps = { id: string; name: string | null; roadClass: string; required: boolean }

function toFeatureCollection(network: RoadNetwork): FeatureCollection<LineString, SegmentProps> {
  const features: FeatureCollection<LineString, SegmentProps>['features'] = []
  for (const s of network.segments.values()) {
    features.push({
      type: 'Feature',
      properties: { id: s.id, name: s.name, roadClass: s.sourceClass ?? s.roadClass, required: s.required },
      geometry: { type: 'LineString', coordinates: s.geometry },
    })
  }
  return { type: 'FeatureCollection', features }
}

const versions = new WeakMap<object, number>()
let nextVersion = 1
/** A stable number per priorities object, so the layer restyles only when scores change. */
function versionOf(o: object): number {
  let v = versions.get(o)
  if (!v) {
    v = nextVersion++
    versions.set(o, v)
  }
  return v
}

interface RoadLayerProps {
  network: RoadNetwork
  priorities: Map<string, PriorityExplanation> | null
  /** Road groups to draw; the rest are left off the map (they are still scored). */
  groups: Record<RoadGroup, boolean>
  onSelect: (id: string) => void
}

/**
 * Road network drawn on canvas, coloured by priority tier once scored.
 * The GeoJSON is built once per network; restyling happens via the layer key.
 */
const RoadLayer = memo(function RoadLayer({ network, priorities, groups, onSelect }: RoadLayerProps) {
  const data = useMemo(() => toFeatureCollection(network), [network])
  const groupKey = (Object.keys(groups) as RoadGroup[]).filter((g) => groups[g]).join('.')
  const styleKey = `${network.loadedAt}-${priorities ? versionOf(priorities) : 0}-${groupKey}`
  return (
    <GeoJSON
      key={styleKey}
      data={data}
      filter={(f) => {
        const p = f.properties as SegmentProps
        if (!p.required) return groups.unscored
        const tier = priorities?.get(p.id)?.tier
        // Required roads without a score yet stay visible.
        return tier ? groups[tier] : true
      }}
      style={(f) => {
        const p = f?.properties
        if (!p?.required) return { color: MAP_COLORS.unscored, weight: 1.5, opacity: 0.4 }
        const tier = priorities?.get(p.id)?.tier
        // Width steps down with priority so the important roads read first where lines meet.
        return { color: tier ? PRIORITY_COLORS[tier] : MAP_COLORS.unscored, weight: tier ? TIER_WEIGHT[tier] : 2.5, opacity: 0.9 }
      }}
      onEachFeature={(f, layer) => {
        const p = f.properties as SegmentProps
        const tier = priorities?.get(p.id)?.tier
        layer.bindTooltip(`${p.name ?? 'Unnamed road'} · ${p.roadClass}${p.required ? (tier ? ` · ${tier}` : '') : ' · not plowed by the City'}`, {
          sticky: true,
        })
        layer.on('click', () => onSelect(p.id))
      }}
    />
  )
})

const TIER_WEIGHT = { critical: 4.5, high: 3.5, medium: 2.75, low: 2.25 } as const

/** Selected road: a translucent accent halo plus a thin dark core, so the road stands out without hiding its neighbours. */
function SelectedSegment({ network, id }: { network: RoadNetwork; id: string }) {
  const seg = network.segments.get(id)
  if (!seg) return null
  const positions = seg.geometry.map(([lng, lat]) => [lat, lng] as [number, number])
  return (
    <>
      <Polyline positions={positions} interactive={false} pathOptions={{ color: MAP_COLORS.highlight, weight: 14, opacity: 0.3, lineCap: 'round' }} />
      <Polyline positions={positions} interactive={false} pathOptions={{ color: MAP_COLORS.selected, weight: 3.5, opacity: 1, lineCap: 'round' }} />
    </>
  )
}

/** Closed roads: a light casing under a dashed dark-red line, so closures read on any basemap. */
const ClosedRoadLayer = memo(function ClosedRoadLayer({ lines }: { lines: StreetLines }) {
  const key = useMemo(() => `${lines.features.length}-${lines.features.map((f) => f.properties.name).join('|')}`, [lines])
  return (
    <>
      <GeoJSON key={`casing-${key}`} data={lines} interactive={false} style={{ color: '#ffffff', weight: 9, opacity: 0.85, lineCap: 'round' }} />
      <GeoJSON
        key={`line-${key}`}
        data={lines}
        style={{ color: MAP_COLORS.blocked, weight: 6, opacity: 1, dashArray: '10 6', lineCap: 'butt' }}
        onEachFeature={(f, layer) => layer.bindTooltip(`Closed: ${f.properties.name}`, { sticky: true })}
      />
    </>
  )
})

// Road network and transit stops start hidden; turn them on from Map layers.
const DEFAULT_VISIBLE: Record<OverlayId, boolean> = {
  serviceArea: true,
  roads: false,
  closedRoads: true,
  depots: true,
  vehicles: true,
  busStops: false,
  facilities: true,
}

// Static map layers are memoized so a simulation tick (10 per second) doesn't rebuild hundreds of markers.
const FacilityLayer = memo(function FacilityLayer({ facilities }: { facilities: Facility[] }) {
  return (
    <>
      {facilities.map((f) => (
        <Marker key={f.id} position={[f.position[1], f.position[0]]} icon={FACILITY_ICONS[f.kind]}>
          <Tooltip>{f.name}</Tooltip>
        </Marker>
      ))}
    </>
  )
})

const DepotLayer = memo(function DepotLayer({ depots }: { depots: Depot[] }) {
  return (
    <>
      {depots.map((d) => (
        <Marker key={d.id} position={[d.position[1], d.position[0]]} icon={d.isSample ? sampleDepotIcon : depotIcon}>
          <Popup>
            <strong>{d.name}</strong>
            <br />
            {d.isSample ? 'Sample location. Place a real depot from the configuration panel.' : 'Coordinator-placed depot'}
          </Popup>
        </Marker>
      ))}
    </>
  )
})

const BusStopLayer = memo(function BusStopLayer({ stops }: { stops: BusStop[] }) {
  return (
    <>
      {stops.map((s) => (
        <CircleMarker
          key={s.id}
          center={[s.position[1], s.position[0]]}
          radius={3}
          pathOptions={{ color: MAP_COLORS.busStop, weight: 1, fillOpacity: s.accessible === false ? 0.25 : 0.8 }}
        >
          <Tooltip>
            <strong>{s.name}</strong>
            {s.code ? ` · stop ${s.code}` : ''}
            <br />
            {s.routeIds.length ? `Routes ${s.routeIds.join(', ')}` : 'Routes unknown'}
            {s.tripsPerDay !== null ? ` · ${s.tripsPerDay} departures/day` : ''}
            <br />
            {s.accessible === null ? 'Accessibility unknown' : s.accessible ? 'Accessible' : 'Not accessible'}
            {s.hasShelter === null ? '' : s.hasShelter ? ` · shelter${s.shelterType ? ` (${s.shelterType})` : ''}` : ' · no shelter'}
            <br />
            <span style={{ color: '#8a97a8' }}>MiWay {s.source === 'merged' ? 'GTFS + asset layer' : s.source === 'asset' ? 'asset layer' : 'GTFS'}</span>
          </Tooltip>
        </CircleMarker>
      ))}
    </>
  )
})

const PriorityAreaLayer = memo(function PriorityAreaLayer({ areas }: { areas: NonNullable<OperationsMapProps['priorityAreas']> }) {
  return (
    <>
      {areas.map((a) => (
        <Circle
          key={a.id}
          center={[a.center[1], a.center[0]]}
          radius={a.radiusM}
          interactive={false}
          pathOptions={{ color: PRIORITY_COLORS.critical, weight: 2, dashArray: '5 4', fillOpacity: 0.08 }}
        >
          <Tooltip permanent direction="top" className="!text-xs">
            Priority: {a.label}
          </Tooltip>
        </Circle>
      ))}
    </>
  )
})

function OperationsMapInner({
  area,
  network,
  priorities,
  selectedSegmentId,
  onSelectSegment,
  depots,
  busStops,
  facilities,
  facilitiesNote,
  closedRoads,
  tierCounts,
  missing,
  placingDepot,
  onPlaceDepot,
  placementHint = 'Click the map to place a depot',
  priorityAreas = [],
  plan,
  plowColors,
  plowLabels,
  selectedPlowId,
  onSelectPlow,
  view,
  onViewChange,
  simulation,
}: OperationsMapProps) {
  const boundary = useMemo(() => area.rings.map((ring) => [ring.map(([lng, lat]) => [lat, lng] as [number, number])]), [area])
  const [basemapId, setBasemapId] = useState<BasemapId>(DEFAULT_BASEMAP)
  const [visible, setVisible] = useState(DEFAULT_VISIBLE)
  const toggle = useCallback((id: OverlayId) => setVisible((v) => ({ ...v, [id]: !v[id] })), [])
  const [roadGroups, setRoadGroups] = useState(ALL_ROAD_GROUPS)
  const toggleRoadGroup = useCallback((id: RoadGroup) => setRoadGroups((g) => ({ ...g, [id]: !g[id] })), [])
  const [facilityKinds, setFacilityKinds] = useState(DEFAULT_FACILITY_KINDS)
  const toggleFacilityKind = useCallback((id: FacilityKind) => setFacilityKinds((k) => ({ ...k, [id]: !k[id] })), [])

  const roadCounts = useMemo(() => {
    const counts: Partial<Record<RoadGroup, number>> = { ...tierCounts }
    if (network) {
      let unscored = 0
      for (const s of network.segments.values()) if (!s.required) unscored++
      counts.unscored = unscored
    }
    return counts
  }, [network, tierCounts])
  const facilityCounts = useMemo(() => {
    const counts: Partial<Record<FacilityKind, number>> = {}
    for (const f of facilities) counts[f.kind] = (counts[f.kind] ?? 0) + 1
    return counts
  }, [facilities])
  const shownFacilities = useMemo(() => facilities.filter((f) => facilityKinds[f.kind]), [facilities, facilityKinds])
  const basemap = BASEMAPS.find((b) => b.id === basemapId) ?? BASEMAPS[0]

  const noPlan = !plan || plan.routes.length === 0
  const noClosures = !closedRoads || closedRoads.features.length === 0
  const empty = useMemo(() => {
    const e: Partial<Record<OverlayId, string>> = {}
    if (!network) e.roads = 'Not loaded'
    if (busStops.length === 0) e.busStops = 'No data'
    if (facilitiesNote) e.facilities = facilitiesNote
    if (noPlan) e.vehicles = 'No plan yet'
    if (noClosures) e.closedRoads = 'None'
    return e
  }, [network, busStops.length, facilitiesNote, noPlan, noClosures])

  return (
    <div className="relative h-full w-full">
      <MapContainer center={area.center} zoom={area.defaultZoom} preferCanvas className="h-full w-full" zoomControl>
        <TileLayer key={basemap.id} url={basemap.url} attribution={basemap.attribution} maxNativeZoom={basemap.maxNativeZoom} maxZoom={19} />
        <FitToServiceArea area={area} />
        <PlacementHandler active={placingDepot} onPlace={onPlaceDepot} />
        <InvalidateOnResize />

        {visible.serviceArea ? (
          <Polygon positions={boundary} pathOptions={{ color: MAP_COLORS.serviceArea, weight: 2, dashArray: '6 4', fillOpacity: 0.03 }} interactive={false} />
        ) : null}

        {visible.roads && network ? <RoadLayer network={network} priorities={priorities} groups={roadGroups} onSelect={onSelectSegment} /> : null}
        {network && selectedSegmentId ? <SelectedSegment network={network} id={selectedSegmentId} /> : null}

        {visible.facilities ? <FacilityLayer facilities={shownFacilities} /> : null}

        {visible.vehicles && network && plan && view === 'routes' ? (
          <RouteLayer network={network} plan={plan} colors={plowColors} labels={plowLabels} selectedPlowId={selectedPlowId} onSelectPlow={onSelectPlow} />
        ) : null}

        {network && simulation ? (
          <SimulationLayer
            network={network}
            snapshot={simulation}
            colors={plowColors}
            labels={plowLabels}
            selectedPlowId={selectedPlowId}
            onSelectPlow={onSelectPlow}
            showVehicles={visible.vehicles}
          />
        ) : null}

        {visible.closedRoads && closedRoads ? <ClosedRoadLayer lines={closedRoads} /> : null}

        <PriorityAreaLayer areas={priorityAreas} />

        {visible.depots ? <DepotLayer depots={depots} /> : null}

        {visible.busStops ? <BusStopLayer stops={busStops} /> : null}
      </MapContainer>

      <LayerPanel
        basemap={basemapId}
        onBasemapChange={setBasemapId}
        visible={visible}
        onToggle={toggle}
        empty={empty}
        roadGroups={roadGroups}
        roadCounts={roadCounts}
        onToggleRoadGroup={toggleRoadGroup}
        facilityKinds={facilityKinds}
        facilityCounts={facilityCounts}
        onToggleFacilityKind={toggleFacilityKind}
      />
      <MapLegend
        tierCounts={tierCounts}
        missing={missing}
        roadGroups={visible.roads ? roadGroups : null}
        onToggleRoadGroup={toggleRoadGroup}
        hasRoutes={visible.vehicles && !!plan?.routes.length}
        view={view}
        onViewChange={onViewChange}
      />

      {placingDepot ? (
        <div className="absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-md bg-navy px-3 py-1.5 text-sm text-white shadow">{placementHint}</div>
      ) : null}
    </div>
  )
}

export const OperationsMap = memo(OperationsMapInner)
