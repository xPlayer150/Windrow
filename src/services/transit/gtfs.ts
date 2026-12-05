import type { BusStop, TransitRoute } from '../../types/transit'
import { parseCsv } from '../../utils/csv'
import { fetchLocalText } from '../../utils/fetchLocal'
import type { TransitSummary } from './gtfsSummary'

/**
 * MiWay static GTFS (https://www.miapp.ca/GTFS/google_transit.zip), City of Mississauga Terms of Use.
 *
 * Preferred source: public/data/miway/transit-summary.json, built from the whole feed
 * (routes, trips, stop_times, shapes, calendar_dates) by `npm run fetch-data`.
 * Fallback: stops.txt and routes.txt alone; then trip counts and shapes are unknown (null / empty).
 */
export const GTFS_DIR = '/data/miway/gtfs'
export const SUMMARY_PATH = '/data/miway/transit-summary.json'

export interface GtfsDataset {
  stops: BusStop[]
  routes: TransitRoute[]
  /** 'summary' when built from the full feed, 'stops-only' when only stops.txt/routes.txt were found. */
  level: 'summary' | 'stops-only'
  /** Day trip counts refer to (YYYYMMDD), when known. */
  serviceDate: string | null
}

function gtfsStop(
  id: string,
  code: string | null,
  name: string,
  position: [number, number],
  wheelchair: number,
  routeIds: string[],
  tripsPerDay: number | null,
): BusStop {
  return {
    id,
    code,
    name,
    position,
    routeIds,
    tripsPerDay,
    accessible: wheelchair === 1 ? true : wheelchair === 2 ? false : null,
    accessibleSource: wheelchair === 1 || wheelchair === 2 ? 'gtfs' : null,
    hasShelter: null,
    shelterType: null,
    inService: null,
    source: 'gtfs',
  }
}

export function fromSummary(s: TransitSummary): GtfsDataset {
  return {
    level: 'summary',
    serviceDate: s.serviceDate,
    stops: s.stops.map((x) => gtfsStop(x.id, x.code, x.name, [x.lng, x.lat], x.wheelchair, x.routeIds, x.tripsOnDate)),
    routes: s.routes.map((r) => ({ id: r.id, shortName: r.shortName, longName: r.longName, color: r.color, shapes: r.shapes, tripsPerDay: r.tripsOnDate })),
  }
}

/** Parses stops.txt alone. Coordinates are trimmed (MiWay pads them with spaces). */
export function parseStopsTxt(text: string): BusStop[] {
  const out: BusStop[] = []
  for (const r of parseCsv(text)) {
    if (r.location_type && r.location_type.trim() !== '0') continue
    const lng = Number(r.stop_lon?.trim())
    const lat = Number(r.stop_lat?.trim())
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || (lng === 0 && lat === 0)) continue
    out.push(gtfsStop(r.stop_id.trim(), r.stop_code?.trim() || null, r.stop_name, [lng, lat], Number(r.wheelchair_boarding) || 0, [], null))
  }
  return out
}

export function parseRoutesTxt(text: string): TransitRoute[] {
  return parseCsv(text).map((r) => ({
    id: r.route_id,
    shortName: r.route_short_name,
    longName: r.route_long_name,
    color: r.route_color ? `#${r.route_color}` : null,
    shapes: [],
    tripsPerDay: null,
  }))
}

async function load(signal?: AbortSignal): Promise<GtfsDataset | null> {
  const summary = await fetchLocalText(SUMMARY_PATH, signal)
  if (summary !== null) {
    const parsed = JSON.parse(summary) as TransitSummary
    if (parsed.version !== 1 || !Array.isArray(parsed.stops)) throw new Error('transit-summary.json has an unexpected format; rerun npm run fetch-data transitSummary')
    return fromSummary(parsed)
  }
  const stopsText = await fetchLocalText(`${GTFS_DIR}/stops.txt`, signal)
  if (stopsText === null) return null
  const routesText = await fetchLocalText(`${GTFS_DIR}/routes.txt`, signal)
  return { level: 'stops-only', serviceDate: null, stops: parseStopsTxt(stopsText), routes: routesText ? parseRoutesTxt(routesText) : [] }
}

// Static files: load once per page, share between callers.
let cached: Promise<GtfsDataset | null> | null = null

/** Loads MiWay GTFS data (cached for the page's lifetime). Null when no files are present. */
export function loadGtfs(): Promise<GtfsDataset | null> {
  cached ??= load().catch((e: unknown) => {
    cached = null // let a later call retry
    throw e
  })
  return cached
}
