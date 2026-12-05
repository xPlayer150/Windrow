import { useCallback, useMemo, useState } from 'react'
import { AnalyticsPanel } from './components/analytics/AnalyticsPanel'
import { listNamedRoads } from './algorithms/graph/roadNames'
import { ConfigurationPanel } from './components/configuration/ConfigurationPanel'
import { TopBar } from './components/dashboard/TopBar'
import { deriveAlerts } from './components/fleet/alerts'
import { FleetPanel } from './components/fleet/FleetPanel'
import { OperationsMap } from './components/map/OperationsMap'
import { RoadDataStatus } from './components/map/RoadDataStatus'
import { getServiceArea } from './data/serviceAreas'
import { useOperationConfig } from './hooks/useOperationConfig'
import { useCityStreets } from './hooks/useCityStreets'
import { useClosedRoads } from './hooks/useClosedRoads'
import { useRoadNetwork } from './hooks/useRoadNetwork'
import { useTransitData } from './hooks/useTransitData'
import { useWeather } from './hooks/useWeather'
import type { LngLat } from './types/geo'
import type { SimulationStatus } from './types/simulation'
import { roadTypeLabel, toDisplayName } from './services/geographic/cityStreets'
import { inBBox } from './utils/geo'

export default function App() {
  const [config, dispatch] = useOperationConfig()
  const [placingDepot, setPlacingDepot] = useState(false)
  const area = getServiceArea(config.serviceAreaId)

  const { weather, retry: retryWeather } = useWeather(area.center[0], area.center[1])
  const { roads, fetchLive } = useRoadNetwork(area)
  const transit = useTransitData()
  const cityStreets = useCityStreets(area)

  // The optimization engine is the next build stage; until then no plan exists.
  const simulationStatus: SimulationStatus = 'no_plan'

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
  const alerts = deriveAlerts(config, weather, roads, transit)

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
        />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <OperationsMap
              area={area}
              network={network}
              depots={config.depots}
              busStops={busStops}
              closedRoads={closedRoads}
              placingDepot={placingDepot}
              onPlaceDepot={handlePlaceDepot}
            />
            <RoadDataStatus state={roads} onFetchLive={fetchLive} />
          </div>
          <AnalyticsPanel weather={weather} simulatedWeather={config.simulatedWeather.enabled} />
        </main>
        <FleetPanel config={config} alerts={alerts} dispatch={dispatch} />
      </div>
    </div>
  )
}
