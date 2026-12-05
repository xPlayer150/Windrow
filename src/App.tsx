import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnalyticsPanel } from './components/analytics/AnalyticsPanel'
import { listNamedRoads } from './algorithms/graph/roadNames'
import { ConfigurationPanel } from './components/configuration/ConfigurationPanel'
import { TopBar } from './components/dashboard/TopBar'
import { OperationStatus } from './components/dashboard/OperationStatus'
import { deriveAlerts } from './components/fleet/alerts'
import { FleetPanel } from './components/fleet/FleetPanel'
import { OperationsMap } from './components/map/OperationsMap'
import type { MapView } from './components/map/MapLegend'
import { RoadDataStatus } from './components/map/RoadDataStatus'
import { SegmentInspector } from './components/map/SegmentInspector'
import { getServiceArea } from './data/serviceAreas'
import { useOperationConfig } from './hooks/useOperationConfig'
import { useCityStreets } from './hooks/useCityStreets'
import { useClosedRoads } from './hooks/useClosedRoads'
import { useFacilities } from './hooks/useFacilities'
import { closedSegmentIds, plannedSnowRate, usePlan } from './hooks/usePlan'
import { adjustPlowsForSnow, nearestRoadName, planPriorityMap, segmentsInArea } from './algorithms/replanning/conditions'
import { detectIncidents, explainReplan, incidentSignature, signatureKey, type IncidentSignature } from './algorithms/replanning/incidents'
import { replanAt } from './algorithms/replanning/replan'
import { IncidentControls, PlanChanges, ReplanToast } from './components/fleet/IncidentControls'
import type { Incident } from './types/operation'
import { useAuth } from './auth/authContext'
import { can } from './auth/permissions'
import { UserMenu } from './auth/screens/UserMenu'
import { usePriorities } from './hooks/usePriorities'
import { useSimulation } from './hooks/useSimulation'
import { plowColor } from './components/fleet/plowColors'
import { useRoadNetwork } from './hooks/useRoadNetwork'
import { useTransitData } from './hooks/useTransitData'
import { useWeather } from './hooks/useWeather'
import { useThrottledValue } from './hooks/useThrottledValue'
import { useMediaQuery } from './hooks/useMediaQuery'
import { MobileTabs, type MobileTab } from './components/dashboard/MobileTabs'
import type { LngLat, RoadNetwork } from './types/geo'
import type { PriorityCriterion, PriorityTier } from './types/priority'
import type { SimulationStatus } from './types/simulation'
import { roadTypeLabel, toDisplayName } from './services/geographic/cityStreets'
import { inBBox } from './utils/geo'
import { inRings } from './utils/polygon'
import { matchRoutesToSegments } from './algorithms/transit/matchRoutes'

const ROAD_CREDIT: Record<RoadNetwork['source'], string> = {
  city: 'City of Mississauga Open Data, street centrelines',
  openstreetmap: '© OpenStreetMap contributors (ODbL)',
  geojson: 'supplied GeoJSON file',
  sample: 'sample grid, not real streets',
}

const NO_MISSING: PriorityCriterion[] = []

export default function App() {
  const { profile } = useAuth()
  const role = profile?.role
  const canEdit = can(role, 'edit_setup')
  const canIncidents = can(role, 'manage_incidents')
  const [config, dispatch] = useOperationConfig()
  const [placingDepot, setPlacingDepot] = useState(false)
  const [collapsed, setCollapsed] = useState({
    setup: false,
    fleet: false,
    // Secondary metrics start folded into a one-line summary so the map gets the room.
    analytics: true,
  })
  const togglePanel = useCallback((panel: 'setup' | 'fleet' | 'analytics') => setCollapsed((c) => ({ ...c, [panel]: !c[panel] })), [])
  // Stable handlers so memoized panels skip re-rendering on every simulation tick.
  const toggleSetup = useCallback(() => togglePanel('setup'), [togglePanel])
  const toggleFleet = useCallback(() => togglePanel('fleet'), [togglePanel])
  const toggleAnalytics = useCallback(() => togglePanel('analytics'), [togglePanel])
  const account = useMemo(() => <UserMenu />, [])
  const area = getServiceArea(config.serviceAreaId)

  const { weather, retry: retryWeather } = useWeather(area.center[0], area.center[1])
  const { roads, fetchLive } = useRoadNetwork(area)
  const transit = useTransitData()
  const cityStreets = useCityStreets(area)
  const facilitiesState = useFacilities(area)
  const [selected, setSelected] = useState<{
    areaId: string
    segmentId: string
  } | null>(null)

  const busStops = useMemo(() => transit.stops.filter((s) => inBBox(s.position, area.bbox) && inRings(s.position, area.rings)), [transit.stops, area])
  const network = roads.status === 'ready' ? roads.network : null
  // Official City street names when available; otherwise names from the loaded OSM roads.
  const roadOptions = useMemo(() => {
    if (cityStreets.status === 'ready' && cityStreets.streets.length > 0) {
      return cityStreets.streets.map((s) => ({
        name: toDisplayName(s.name),
        roadClass: roadTypeLabel(s.roadType),
      }))
    }
    return network
      ? listNamedRoads(network).map((r) => ({
          name: r.name,
          roadClass: r.roadClass,
        }))
      : []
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
  const selectSegment = useCallback(
    (segmentId: string | null) => setSelected(segmentId ? { areaId: config.serviceAreaId, segmentId } : null),
    [config.serviceAreaId],
  )
  const livePlan = usePlan(network, priority.result, config, closedNames)
  // Comparison plan for the cost panel; skipped while the panel is collapsed to save the work.
  const wide = useMediaQuery('(min-width: 1024px)')
  const [tab, setTab] = useState<MobileTab>('map')
  // The baseline plan only feeds the cost comparison; skip it while that view is hidden.
  const showSavings = wide ? !collapsed.analytics : tab === 'analytics'
  const baselinePlan = usePlan(showSavings ? network : null, priority.result, config, closedNames, 'baseline')
  const sim = useSimulation(network, livePlan)
  // The map moves on every tick; the side panels redraw at most four times a second while running.
  const panelSnapshot = useThrottledValue(sim.snapshot, sim.playback.status === 'running', 250)
  // While a run is active the plan is the one built at Start plus any replans; otherwise it follows the live inputs.
  const plan = sim.plan

  // Rolling-horizon replanning: during a run, a change to closures, plow availability,
  // simulated snowfall or priorities is an incident. The plan is rebuilt from the current
  // minute, keeping finished work. Debounced so a burst of edits (several snowfall clicks) replans once.
  const signature = useMemo(() => incidentSignature(config), [config])
  const sigKey = signatureKey(signature)
  const runBase = useRef<IncidentSignature | null>(null)
  const startRun = useCallback(() => {
    runBase.current = signature
    sim.start()
  }, [signature, sim])
  const resetRun = useCallback(() => {
    runBase.current = null
    sim.reset()
  }, [sim])
  const replanRun = sim.replan
  useEffect(() => {
    const base = runBase.current
    if (!sim.active || !network || !priority.result || !base || signatureKey(base) === sigKey) return
    const scoring = priority.result
    const timer = setTimeout(() => {
      runBase.current = signature
      const label = (id: string) => config.plows.find((p) => p.id === id)?.label ?? id
      replanRun((current, atMin, snapshot) => {
        const incidents = detectIncidents(base, signature, atMin, label)
        if (incidents.length === 0) return null
        const priorityMap = planPriorityMap(scoring)
        const { plan: next, diff } = replanAt({
          network,
          previous: current,
          atMin,
          priority: priorityMap,
          plows: adjustPlowsForSnow(config.plows, plannedSnowRate(config)),
          depots: config.depots,
          closedSegmentIds: closedSegmentIds(network, closedNames),
          positions: new Map(snapshot.vehicles.map((v) => [v.plowId, v.position])),
        })
        const segmentsFor = (inc: Incident) => {
          const area = inc.areaId ? config.instructions.find((i) => i.id === inc.areaId)?.area : undefined
          if (area) return segmentsInArea(network, area.center, area.radiusM)
          return inc.target ? [...closedSegmentIds(network, [inc.target])] : []
        }
        return {
          plan: next,
          record: {
            atMin,
            incidents,
            explanation: explainReplan(incidents, diff, {
              plowLabel: label,
              segmentsFor,
            }),
          },
        }
      })
    }, 800)
    return () => clearTimeout(timer)
  }, [sim.active, network, priority.result, sigKey, signature, config, closedNames, replanRun])

  const [placingArea, setPlacingArea] = useState(false)
  // Below 1024 px the panels become full-screen tabs; placing something on the map jumps to the map tab.
  const togglePlacingDepot = useCallback(() => {
    setPlacingDepot((p) => !p)
    setTab('map')
  }, [])
  const togglePlacingArea = useCallback(() => {
    setPlacingArea((p) => !p)
    setTab('map')
  }, [])
  const priorityAreas = useMemo(
    () => config.instructions.flatMap((i) => (i.kind === 'focus_area' && i.area ? [{ id: i.id, label: i.target, ...i.area }] : [])),
    [config.instructions],
  )
  const placeArea = useCallback(
    (center: LngLat) => {
      const road = network ? nearestRoadName(network, center) : null
      const target = road ? `area around ${road}` : `area at ${center[1].toFixed(4)}, ${center[0].toFixed(4)}`
      dispatch({
        type: 'add_instruction',
        instruction: {
          kind: 'focus_area',
          target,
          note: '',
          area: { center, radiusM: 400 },
        },
      })
      setPlacingArea(false)
    },
    [dispatch, network],
  )
  const simulationStatus: SimulationStatus = sim.playback.status !== 'idle' ? sim.playback.status : livePlan && livePlan.routes.length > 0 ? 'ready' : 'no_plan'
  const plowColors = useMemo(() => new Map(config.plows.map((p, i) => [p.id, plowColor(i)])), [config.plows])
  const plowLabels = useMemo(() => new Map(config.plows.map((p) => [p.id, p.label])), [config.plows])
  const [selectedPlow, setSelectedPlow] = useState<string | null>(null)
  const selectedPlowId = selectedPlow && plan?.routes.some((r) => r.plowId === selectedPlow) ? selectedPlow : null
  const [mapView, setMapView] = useState<MapView>('routes')
  // Following a plow only makes sense with routes drawn.
  const selectPlow = useCallback((id: string) => {
    setSelectedPlow((cur) => (cur === id ? null : id))
    setMapView('routes')
  }, [])
  const [exporting, setExporting] = useState(false)
  const downloadMaps = useCallback(async () => {
    if (!network || !plan || plan.routes.length === 0) return
    setExporting(true)
    try {
      const { buildRouteMapPdf, routeMapFileName } = await import('./services/export/routeMapPdf')
      const tiers = new Map<string, PriorityTier>()
      for (const [id, p] of priority.result?.priorities ?? []) tiers.set(id, p.tier)
      const generatedAt = new Date()
      const doc = await buildRouteMapPdf({
        areaName: area.name,
        municipality: area.municipality,
        network,
        plan,
        tiers: priority.result ? tiers : null,
        plows: config.plows.map((p) => ({ id: p.id, label: p.label })),
        plowColors,
        depots: config.depots,
        roadCredit: ROAD_CREDIT[network.source],
        generatedAt,
      })
      doc.save(routeMapFileName(area.name, generatedAt))
    } finally {
      setExporting(false)
    }
  }, [network, plan, priority.result, area, config.plows, config.depots, plowColors])
  const alerts = useMemo(() => deriveAlerts(config, weather, roads, transit, plan), [config, weather, roads, transit, plan])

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

  const runExtras = useMemo(
    () =>
      sim.active && canIncidents ? (
        <>
          <IncidentControls config={config} dispatch={dispatch} roads={roadOptions} placingArea={placingArea} onTogglePlacingArea={togglePlacingArea} />
          <PlanChanges history={sim.history} />
        </>
      ) : null,
    [sim.active, sim.history, canIncidents, config, dispatch, roadOptions, placingArea, togglePlacingArea],
  )

  const fleetBadge = alerts.filter((a) => a.level === 'critical').length

  const setupPanel = (fill: boolean) => (
    <ConfigurationPanel
      config={config}
      dispatch={dispatch}
      placingDepot={placingDepot}
      onTogglePlacingDepot={togglePlacingDepot}
      forecastFailed={weather.status === 'error'}
      roads={roadOptions}
      roadSource={roadSource}
      collapsed={collapsed.setup}
      onToggleCollapsed={toggleSetup}
      readOnly={!canEdit}
      fill={fill}
      onServiceAreaChange={handleAreaChange}
    />
  )
  const fleetPanel = (fill: boolean) => (
    <FleetPanel
      config={config}
      onDownloadMaps={downloadMaps}
      exportingMaps={exporting}
      canChangeAvailability={canIncidents}
      runExtras={runExtras}
      alerts={alerts}
      dispatch={dispatch}
      plan={plan}
      network={network}
      priorities={priority.result?.priorities ?? null}
      plowColors={plowColors}
      selectedPlowId={selectedPlowId}
      onSelectPlow={selectPlow}
      onSelectSegment={selectSegment}
      simulation={panelSnapshot}
      collapsed={collapsed.fleet}
      onToggleCollapsed={toggleFleet}
      fill={fill}
    />
  )
  const analyticsPanel = (fill: boolean) => (
    <AnalyticsPanel
      weather={weather}
      simulatedWeather={config.simulatedWeather.enabled}
      plan={plan}
      baselinePlan={baselinePlan}
      simulation={panelSnapshot}
      collapsed={collapsed.analytics}
      onToggleCollapsed={toggleAnalytics}
      fill={fill}
    />
  )
  const statusStrip = (
    <OperationStatus
      weather={weather}
      simulatedWeather={config.simulatedWeather}
      plan={plan}
      simulation={panelSnapshot}
      plowCount={config.plows.length}
      availablePlows={config.plows.filter((p) => p.available).length}
      alerts={alerts}
    />
  )
  const mapArea = (
    <>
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
        missing={priority.result?.missing ?? NO_MISSING}
        depots={config.depots}
        busStops={busStops}
        closedRoads={closedRoads}
        placingDepot={placingDepot || placingArea}
        onPlaceDepot={placingArea ? placeArea : handlePlaceDepot}
        placementHint={placingArea ? 'Click the map to prioritize roads within 400 m' : undefined}
        priorityAreas={priorityAreas}
        plan={plan}
        plowColors={plowColors}
        plowLabels={plowLabels}
        selectedPlowId={selectedPlowId}
        onSelectPlow={selectPlow}
        view={mapView}
        onViewChange={setMapView}
        simulation={sim.snapshot}
      />
      <RoadDataStatus state={roads} onFetchLive={fetchLive} />
      {sim.active ? <ReplanToast history={sim.history} /> : null}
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
    </>
  )

  return (
    <div className="flex h-full flex-col">
      <TopBar
        serviceAreaId={config.serviceAreaId}
        onServiceAreaChange={handleAreaChange}
        simulationStatus={simulationStatus}
        weather={weather}
        simulatedWeather={config.simulatedWeather}
        onRetryWeather={retryWeather}
        clockMin={sim.playback.clockMin}
        speed={sim.playback.speed}
        onStart={startRun}
        onPause={sim.pause}
        onResume={sim.resume}
        onReset={resetRun}
        onSpeedChange={sim.setSpeed}
        account={account}
      />
      {wide ? (
        <div className="flex min-h-0 flex-1">
          {setupPanel(false)}
          <main className="flex min-w-0 flex-1 flex-col">
            {statusStrip}
            <div className="relative min-h-0 flex-1">{mapArea}</div>
            {analyticsPanel(false)}
          </main>
          {fleetPanel(false)}
        </div>
      ) : (
        <>
          {tab === 'map' ? statusStrip : null}
          <div className={tab === 'map' ? 'relative min-h-0 flex-1' : 'hidden'}>{mapArea}</div>
          {tab === 'setup' ? setupPanel(true) : null}
          {tab === 'fleet' ? fleetPanel(true) : null}
          {tab === 'analytics' ? analyticsPanel(true) : null}
          <MobileTabs tab={tab} onChange={setTab} fleetBadge={fleetBadge} />
        </>
      )}
    </div>
  )
}
