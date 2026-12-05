import type { BusStop, TransitRoute } from '../../types/transit'
import { parseCsv } from '../../utils/csv'
import { fetchLocalText } from '../../utils/fetchLocal'

/**
 * MiWay publishes its static GTFS feed on the City of Mississauga
 * developer download page:
 *   https://www.mississauga.ca/miway-transit/developer-download/
 * Unzip it into public/data/miway/gtfs/ (stops.txt, routes.txt, trips.txt,
 * shapes.txt, stop_times.txt, calendar.txt). The browser cannot unzip the
 * feed cross-origin, so it is loaded from local files.
 */
export const GTFS_DIR = '/data/miway/gtfs'

export async function loadGtfsStops(signal?: AbortSignal): Promise<BusStop[] | null> {
  const text = await fetchLocalText(`${GTFS_DIR}/stops.txt`, signal)
  if (text === null) return null
  return parseCsv(text)
    .filter((r) => (r.location_type ?? '0') === '0' || r.location_type === '')
    .map((r) => ({
      id: r.stop_id,
      code: r.stop_code || null,
      name: r.stop_name,
      position: [Number(r.stop_lon), Number(r.stop_lat)],
      wheelchairBoarding: (Number(r.wheelchair_boarding) || 0) as 0 | 1 | 2,
      routeIds: [],
      ridership: null,
      hasShelter: null,
      source: 'gtfs',
    }))
}

export async function loadGtfsRoutes(signal?: AbortSignal): Promise<TransitRoute[] | null> {
  const text = await fetchLocalText(`${GTFS_DIR}/routes.txt`, signal)
  if (text === null) return null
  // Shapes and trip counts are joined in the transit-integration stage.
  return parseCsv(text).map((r) => ({
    id: r.route_id,
    shortName: r.route_short_name,
    longName: r.route_long_name,
    color: r.route_color ? `#${r.route_color}` : null,
    shapes: [],
    weekdayTrips: null,
  }))
}
