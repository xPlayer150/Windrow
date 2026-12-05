import type { TransitData } from '../../hooks/useTransitData'
import type { RoadNetwork } from '../../types/geo'
import type { WeatherLoadState } from '../../types/weather'
import type { DataSourceRow } from './DataSources'

interface Inputs {
  weather: WeatherLoadState
  simulatedWeather: boolean
  roads: { status: 'loading' } | { status: 'ready'; network: RoadNetwork } | { status: 'error'; message: string }
  facilities: { status: 'loading' } | { status: 'ready'; count: number; origin: 'cache' | 'live' } | { status: 'error'; message: string }
  transit: TransitData
  matchedSegments: number
  simulationActive: boolean
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const ymd = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`

const ROAD_SOURCE: Record<RoadNetwork['source'], string> = {
  city: 'City of Mississauga street centrelines',
  openstreetmap: 'OpenStreetMap roads',
  geojson: 'Local roads file',
  sample: 'Built-in sample roads',
}

/** One row per input, saying whether it is real (live or file), estimated, simulated or missing. */
export function dataSourceRows(i: Inputs): DataSourceRow[] {
  const rows: DataSourceRow[] = []

  if (i.simulatedWeather) rows.push({ name: 'Weather', kind: 'simulated', detail: 'Simulated storm settings are on, replacing the forecast in scoring.' })
  else if (i.weather.status === 'ready') {
    const f = i.weather.forecast
    rows.push({
      name: 'Weather: Open-Meteo',
      kind: 'live',
      detail: `Snowfall, snow depth, precipitation, temperature, wind, weather code at the area centre. Fetched ${time(f.fetchedAt)}${f.fromCache ? ' (cached)' : ''}.${f.missing.length ? ` Not returned: ${f.missing.join(', ')}.` : ''}`,
    })
  } else if (i.weather.status === 'error') rows.push({ name: 'Weather: Open-Meteo', kind: 'missing', detail: i.weather.message })
  else rows.push({ name: 'Weather: Open-Meteo', kind: 'placeholder', detail: 'Loading…' })

  if (i.roads.status === 'ready') {
    const n = i.roads.network
    rows.push({ name: 'Roads', kind: n.source === 'sample' ? 'sample' : 'live', detail: `${ROAD_SOURCE[n.source]}: ${n.segments.size.toLocaleString()} segments.` })
  } else rows.push({ name: 'Roads', kind: i.roads.status === 'error' ? 'missing' : 'placeholder', detail: i.roads.status === 'error' ? i.roads.message : 'Loading…' })

  if (i.facilities.status === 'ready')
    rows.push({
      name: 'Places: OpenStreetMap',
      kind: i.facilities.origin === 'cache' ? 'static' : 'live',
      detail: `${i.facilities.count} hospitals, stations, schools and services${i.facilities.origin === 'cache' ? ' from the downloaded file' : ' via Overpass'}.`,
    })
  else rows.push({ name: 'Places: OpenStreetMap', kind: i.facilities.status === 'error' ? 'missing' : 'placeholder', detail: i.facilities.status === 'error' ? i.facilities.message : 'Loading…' })

  const g = i.transit.gtfs
  if (g.status === 'ready')
    rows.push({
      name: 'MiWay GTFS',
      kind: 'static',
      detail:
        i.transit.gtfsLevel === 'summary'
          ? `${g.count.toLocaleString()} stops, ${i.transit.routes.length} route${i.transit.routes.length === 1 ? '' : 's'}. Trip counts are for ${i.transit.serviceDate ? ymd(i.transit.serviceDate) : 'the feed'}.`
          : `${g.count.toLocaleString()} stops from stops.txt only. Run npm run fetch-data transitSummary for routes and trip counts.`,
    })
  else rows.push({ name: 'MiWay GTFS', kind: g.status === 'missing' || g.status === 'error' ? 'missing' : 'placeholder', detail: g.status === 'missing' ? `Expected at ${g.expectedPath}.` : g.status === 'error' ? g.message : 'Loading…' })

  const a = i.transit.busStopAssets
  if (a.status === 'ready') rows.push({ name: 'MiWay Asset Bus Stops', kind: a.detail === 'live ArcGIS layer' ? 'live' : 'static', detail: `${a.count.toLocaleString()} stop${a.count === 1 ? '' : 's'}: accessibility, shelters, service status (${a.detail}).` })
  else rows.push({ name: 'MiWay Asset Bus Stops', kind: a.status === 'missing' || a.status === 'error' ? 'missing' : 'placeholder', detail: a.status === 'missing' ? `Expected at ${a.expectedPath}.` : a.status === 'error' ? a.message : 'Loading…' })

  rows.push({
    name: 'Bus routes on roads',
    kind: i.matchedSegments ? 'estimate' : 'missing',
    detail: i.matchedSegments ? `${i.matchedSegments.toLocaleString()} road segments matched to GTFS route shapes by geometry (within 25 m, same direction).` : 'Needs GTFS shapes (transit summary).',
  })
  rows.push({ name: 'Pedestrian accessibility', kind: 'estimate', detail: 'No sidewalk data. Estimated from accessible and sheltered bus stops; other roads get a neutral 0.5.' })
  rows.push({ name: 'Plow speeds and times', kind: 'estimate', detail: 'From the clearing and travel speeds set for each plow.' })
  rows.push({
    name: 'Plow positions and clearing',
    kind: 'simulated',
    detail: i.simulationActive ? 'Simulation running from the frozen plan. Not GPS.' : 'Simulated when you press Start. Not GPS.',
  })
  return rows
}
