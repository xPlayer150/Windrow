import type { BBox, RoadClass } from '../../types/geo'

/**
 * Public Overpass endpoints, tried in order: the main instance is often rate-limited (429) or busy (504).
 * Set VITE_OVERPASS_URL to use only a mirror or self-hosted instance.
 */
export const OVERPASS_URLS: string[] = import.meta.env.VITE_OVERPASS_URL
  ? [import.meta.env.VITE_OVERPASS_URL]
  : ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

/** POSTs an Overpass QL query, falling back to the next endpoint on a network error or non-OK response. */
export async function queryOverpass<T>(query: string, signal?: AbortSignal): Promise<T> {
  let lastError: unknown = null
  for (const url of OVERPASS_URLS) {
    try {
      const response = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), signal })
      if (!response.ok) throw new Error(`Overpass (${new URL(url).host}) returned HTTP ${response.status}`)
      // Some mirrors answer errors or overload with an HTML page and a 200 status.
      if (!(response.headers.get('content-type') ?? '').includes('json')) throw new Error(`Overpass (${new URL(url).host}) did not return JSON`)
      return (await response.json()) as T
    } catch (e) {
      if (signal?.aborted) throw e
      lastError = e
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Overpass is unreachable')
}

/** OSM highway classes Windrow plows. Footways, cycleways and tracks are excluded. */
export const PLOWABLE_CLASSES: RoadClass[] = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'residential',
  'unclassified',
  'service',
]

export interface OsmNode {
  type: 'node'
  id: number
  lat: number
  lon: number
  tags?: Record<string, string>
}

export interface OsmWay {
  type: 'way'
  id: number
  nodes: number[]
  tags?: Record<string, string>
}

export type OsmElement = OsmNode | OsmWay

export interface OsmResponse {
  elements: OsmElement[]
}

/** Overpass QL for plowable roads inside a bbox. Overpass expects (south, west, north, east). */
export function buildRoadQuery([west, south, east, north]: BBox): string {
  const classes = PLOWABLE_CLASSES.join('|')
  return `[out:json][timeout:60];
way["highway"~"^(${classes})$"]["area"!="yes"](${south},${west},${north},${east});
(._;>;);
out body;`
}

/** Fetches roads live from Overpass. Prefer a cached file in public/data/geographic for demos. */
export async function fetchOsmRoads(bbox: BBox, signal?: AbortSignal): Promise<OsmResponse> {
  return queryOverpass<OsmResponse>(buildRoadQuery(bbox), signal)
}

/** Path of a cached Overpass response for a service area. */
export function cachedRoadsPath(serviceAreaId: string): string {
  return `/data/geographic/${serviceAreaId}.roads.json`
}

/**
 * Loads a cached Overpass response from public/data/geographic.
 * Returns null when the file is absent, so callers can fall back.
 */
export async function loadCachedOsmRoads(serviceAreaId: string, signal?: AbortSignal): Promise<OsmResponse | null> {
  const response = await fetch(cachedRoadsPath(serviceAreaId), { signal })
  const type = response.headers.get('content-type') ?? ''
  // Vite's dev server answers unknown paths with index.html, so check the type too.
  if (!response.ok || !type.includes('json')) return null
  return (await response.json()) as OsmResponse
}
