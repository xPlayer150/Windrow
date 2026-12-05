import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { graphFromLines, type RoadLineInput } from '../../algorithms/graph/fromLines'
import type { BBox, RoadNetwork } from '../../types/geo'
import { classifyRoad } from './roadClasses'

export const LOCAL_ROADS_PATH = '/data/geographic/roads.geojson'
const CITY_CENTRELINE_URL = 'https://services6.arcgis.com/hM5ymMLbxIyWTjn2/arcgis/rest/services/StreetCentreline/FeatureServer/0'
const CITY_PAGE = 2000

type Props = Record<string, unknown> | null

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const int = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number.parseInt(String(v ?? ''), 10)
  return Number.isFinite(n) ? n : null
}

/** Splits LineString and MultiLineString features into single lines. Other geometry is reported as invalid. */
function lines(geometry: Geometry | null): unknown[] {
  if (!geometry) return [null]
  if (geometry.type === 'LineString') return [geometry.coordinates]
  if (geometry.type === 'MultiLineString') return geometry.coordinates
  return [null]
}

/** Reads a generic roads GeoJSON (OSM-style or City-style properties). */
function fromGenericFeature(f: Feature<Geometry, Props>): RoadLineInput[] {
  const p = f.properties ?? {}
  const raw = str(p.highway) ?? str(p.class) ?? str(p.TYPE) ?? str(p.type)
  const { roadClass, required } = classifyRoad(raw)
  const baseId = str(p.id) ?? (f.id !== undefined ? String(f.id) : null) ?? (int(p.SEG_ID) !== null ? `city-${p.SEG_ID}` : null)
  const parts = lines(f.geometry)
  return parts.map((coordinates, i) => ({
    id: baseId ? (parts.length > 1 ? `${baseId}.${i}` : baseId) : undefined,
    name: str(p.name) ?? str(p.FULLNAME),
    coordinates,
    roadClass,
    sourceClass: raw ?? undefined,
    oneway: p.oneway === 'yes' || p.oneway === true || (int(p.ONEWAY) ?? 0) !== 0,
    lanes: int(p.lanes) ?? int(p.LANE_NUM),
    required: typeof p.required === 'boolean' ? p.required : required,
    fromNode: p.NODE_FROM != null ? String(p.NODE_FROM) : undefined,
    toNode: p.NODE_TO != null ? String(p.NODE_TO) : undefined,
  }))
}

export function networkFromGeoJson(data: FeatureCollection<Geometry, Props>, areaId: string, source: RoadNetwork['source']): RoadNetwork {
  if (!data || !Array.isArray(data.features)) throw new Error('Road file is not a GeoJSON FeatureCollection')
  return graphFromLines(data.features.flatMap((f) => fromGenericFeature(f)), areaId, source)
}

/** public/data/geographic/roads.geojson, or null when the file is absent. */
export async function loadLocalRoads(areaId: string, signal?: AbortSignal): Promise<RoadNetwork | null> {
  const response = await fetch(LOCAL_ROADS_PATH, { signal })
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok || type.includes('text/html')) return null
  let data: FeatureCollection<Geometry, Props>
  try {
    data = await response.json()
  } catch {
    throw new Error(`${LOCAL_ROADS_PATH} is not valid JSON`)
  }
  return networkFromGeoJson(data, areaId, 'geojson')
}

/** City of Mississauga Street Centrelines inside the bbox, as a road graph. */
export async function fetchCityRoads(bbox: BBox, areaId: string, signal?: AbortSignal): Promise<RoadNetwork> {
  const [west, south, east, north] = bbox
  const features: Feature<Geometry, Props>[] = []
  for (let offset = 0; offset < 100_000; offset += CITY_PAGE) {
    const params = new URLSearchParams({
      where: '1=1',
      geometry: `${west},${south},${east},${north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      outSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'SEG_ID,FULLNAME,TYPE,ONEWAY,LANE_NUM,NODE_FROM,NODE_TO',
      orderByFields: 'SEG_ID',
      resultOffset: String(offset),
      resultRecordCount: String(CITY_PAGE),
      f: 'geojson',
    })
    const response = await fetch(`${CITY_CENTRELINE_URL}/query?${params}`, { signal })
    if (!response.ok) throw new Error(`City centreline service returned HTTP ${response.status}`)
    const page = (await response.json()) as FeatureCollection<Geometry, Props> & {
      error?: { message: string }
      properties?: { exceededTransferLimit?: boolean }
    }
    if (page.error) throw new Error(`City centreline service: ${page.error.message}`)
    features.push(...(page.features ?? []))
    if (!page.properties?.exceededTransferLimit && (page.features?.length ?? 0) < CITY_PAGE) break
  }
  return networkFromGeoJson({ type: 'FeatureCollection', features }, areaId, 'city')
}
