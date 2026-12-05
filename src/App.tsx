import { useCallback, useMemo, useState } from 'react'
import { AnalyticsPanel } from './components/analytics/AnalyticsPanel'
import { listNamedRoads } from './algorithms/graph/roadNames'
import { ConfigurationPanel } from './components/configuration/ConfigurationPanel'
import { TopBar } from './components/dashboard/TopBar'
import { deriveAlerts } from './components/fleet/alerts'
import { FleetPanel } from './components/fleet/FleetPanel'
import { OperationsMap } from './components/map/OperationsMap'
import { RoadDataStatus } from './components/map/RoadDataStatus'
import { SegmentInspector } from './components/map/SegmentInspector'
import { getServiceArea } from './data/serviceAreas'
import { useOperationConfig } from './hooks/useOperationConfig'
import { useCityStreets } from './hooks/useCityStreets'
import { useClosedRoads } from './hooks/useClosedRoads'
import { useFacilities } from './hooks/useFacilities'
import { usePlan } from './hooks/usePlan'
import { usePriorities } from './hooks/usePriorities'
import { useSimulation } from './hooks/useSimulation'
import { plowColor } from './components/fleet/plowColors'
import { useRoadNetwork } from './hooks/useRoadNetwork'
import { useTransitData } from './hooks/useTransitData'
import { useWeather } from './hooks/useWeather'
import type { LngLat } from './types/geo'
import type { SimulationStatus } from './types/simulation'
import { roadTypeLabel, toDisplayName } from './services/geographic/cityStreets'
import { inBBox } from './utils/geo'
import { dataSourceRows } from './components/dashboard/dataSourceRows'
import { matchRoutesToSegments } from './algorithms/transit/matchRoutes'

export default function App() {
  const [config, dispatch] = useOperationConfig()
  const [placingDepot, setPlacingDepot] = useState(false)
  const [collapsed, setCollapsed] = useState({ setup: false, fleet: false, analytics: false })
  const togglePanel = useCallback((panel: 'setup' | 'fleet' | 'analytics') => setCollapsed((c) => ({ ...c, [panel]: !c[panel] })), [])
  const area = getServiceArea(config.serviceAreaId)

  const { weather, retry: retryWeather } = useWeather(area.center[0], area.center[1])
  const { roads, fetchLive } = useRoadNetwork(area)
  const transit = useTransitData()
  const cityStreets = useCityStreets(area)
  const facilitiesState = useFacilities(area)
  const [selected, setSelected] = useState<{ areaId: string; segmentId: string } | null>(null)


  const busStops = useMemo(() => transit.stops.filter((s) => inBBox(s.position, area.bbox)), [transit.stops, area.bbox])
  const network = roads.status === 'ready' ? roads.network : null
  // Official City street names when available; otherwise names from the loaded OSM roads.
  const roadOptions = useMemo(() => {
    if (cityStreets.status === 'ready' && cityStreets.streets.length > 0) {
      return cityStreets.streets.map((s) => ({ name: toDisplayName(s.name), roadClass: roadTypeLabel(s.roadType) }))
    }
    return network ? listNamedRoads(network).map((r) => ({ name: r.name, roadClass: r.roadClass })) : []
  }, [cityStreets, network])
  const roadSource = cityStreets.status === 'ready' && cityStreets.streets.length > 0 ? 'city' : network ? 'osm' : 'none'
  const closedNames = useMemo(() => config.instructions.filter((i) => i.kind === 'close_road').map((i) => i.target), [config.instructions])
  const closedRoads = useClosedRoads(area, closedNames, network)
  const facilities = facilitiesState.status === 'ready' ? facilitiesState.facilities : null
  // Bus routes along each road, from GTFS shapes (empty when only stops.txt is loaded).
  const segmentTransit = useMemo(() => (network && transit.routes.length ? matchRoutesToSegments(network, transit.routes) : null), [network, transit.routes])
  const priority = usePriorities(network, config, weather, facilities, transit.stops.length ? transit.stops : null, segmentTransit)
  // Selection resets when the area changes; derived instead of cleared in an effect.
  const selectedSegmentId = selected?.areaId === area.id && network?.segments.has(selected.segmentId) ? selected.segmentId : null
  const selectSegment = useCallback((segmentId: string | null) => setSelected(segmentId ? { areaId: config.serviceAreaId, segmentId } : null), [config.serviceAreaId])
  const livePlan = usePlan(network, priority.result, config, closedNames)
  const sim = useSimulation(network, livePlan)
  // While a run is active the plan is frozen at Start; otherwise it follows the live inputs.
  const plan = sim.plan
  const simulationStatus: SimulationStatus =
    sim.playback.status !== 'idle' ? sim.playback.status : livePlan && livePlan.routes.length > 0 ? 'ready' : 'no_plan'
  const plowColors = useMemo(() => new Map(config.plows.map((p, i) => [p.id, plowColor(i)])), [config.plows])
  const plowLabels = useMemo(() => new Map(config.plows.map((p) => [p.id, p.label])), [config.plows])
  const [selectedPlow, setSelectedPlow] = useState<string | null>(null)
  const selectedPlowId = selectedPlow && plan?.routes.some((r) => r.plowId === selectedPlow) ? selectedPlow : null
  const selectPlow = useCallback((id: string) => setSelectedPlow((cur) => (cur === id ? null : id)), [])
  const dataSources = dataSourceRows({
    weather,
    simulatedWeather: config.simulatedWeather.enabled,
    roads,
    facilities:
      facilitiesState.status === 'ready' ? { status: 'ready', count: facilitiesState.facilities.length, origin: facilitiesState.origin } : facilitiesState,
    transit,
    matchedSegments: segmentTransit?.size ?? 0,
    simulationActive: sim.playback.status !== 'idle',
  })
  const alerts = deriveAlerts(config, weather, roads, transit, plan)

  const handlePlaceDepot = useCallback(
    (position: LngLat) => {
      dispatch({ type: 'add_depot', position })
      setPlacingDepot(false)
    },
    [dispatch],
  )

  const handleAreaChange = useCallback(
    (serviceAreaId: string) => {
      setPlacingDepot(false)
      dispatch({ type: 'set_service_area', serviceAreaId })
    },
    [dispatch],
  )

  return (
    <div className="flex h-full min-w-[1100px] flex-col">
      <TopBar
        serviceAreaId={config.serviceAreaId}
        onServiceAreaChange={handleAreaChange}
        simulationStatus={simulationStatus}
        weather={weather}
        simulatedWeather={config.simulatedWeather}
        onRetryWeather={retryWeather}
        clockMin={sim.playback.clockMin}
        speed={sim.playback.speed}
        onStart={sim.start}
        onPause={sim.pause}
        onResume={sim.resume}
        onReset={sim.reset}
        onSpeedChange={sim.setSpeed}
        dataSources={dataSources}
      />
      <div className="flex min-h-0 flex-1">
        <ConfigurationPanel
          config={config}
          dispatch={dispatch}
          placingDepot={placingDepot}
          onTogglePlacingDepot={() => setPlacingDepot((p) => !p)}
          forecastFailed={weather.status === 'error'}
          roads={roadOptions}
          roadSource={roadSource}
          collapsed={collapsed.setup}
          onToggleCollapsed={() => togglePanel('setup')}
        />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <OperationsMap
              area={area}
              network={network}
              priorities={priority.result?.priorities ?? null}
              selectedSegmentId={selectedSegmentId}
              onSelectSegment={selectSegment}
              facilities={facilities ?? []}
              facilitiesNote={
                facilitiesState.status === 'loading'
                  ? 'Loading…'
                  : facilitiesState.status === 'error'
                    ? "Couldn't load"
                    : facilitiesState.facilities.length === 0
                      ? 'None found'
                      : null
              }
              tierCounts={priority.result?.tierCounts ?? null}
              missing={priority.result?.missing ?? []}
              depots={config.depots}
              busStops={busStops}
              closedRoads={closedRoads}
              placingDepot={placingDepot}
              onPlaceDepot={handlePlaceDepot}
              plan={plan}
              plowColors={plowColors}
              plowLabels={plowLabels}
              selectedPlowId={selectedPlowId}
              onSelectPlow={selectPlow}
              simulation={sim.snapshot}
            />
            <RoadDataStatus state={roads} onFetchLive={fetchLive} />
            {network && selectedSegmentId ? (
              <SegmentInspector
                key={selectedSegmentId}
                network={network}
                segmentId={selectedSegmentId}
                priority={priority.result?.priorities.get(selectedSegmentId) ?? null}
                urgencySource={priority.urgencySource}
                onClose={() => selectSegment(null)}
              />
            ) : null}
          </div>
          <AnalyticsPanel
            weather={weather}
            simulatedWeather={config.simulatedWeather.enabled}
            plan={plan}
            simulation={sim.snapshot}
            collapsed={collapsed.analytics}
            onToggleCollapsed={() => togglePanel('analytics')}
          />
        </main>
        <FleetPanel
          config={config}
          alerts={alerts}
          dispatch={dispatch}
          plan={plan}
          network={network}
          priorities={priority.result?.priorities ?? null}
          plowColors={plowColors}
          selectedPlowId={selectedPlowId}
          onSelectPlow={selectPlow}
          onSelectSegment={selectSegment}
          simulation={sim.snapshot}
          collapsed={collapsed.fleet}
          onToggleCollapsed={() => togglePanel('fleet')}
        />
      </div>
    </div>
  )
}
