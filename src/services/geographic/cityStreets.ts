import type { FeatureCollection, LineString, MultiLineString } from 'geojson'
import type { BBox } from '../../types/geo'

/**
 * City of Mississauga "Street Centrelines" open dataset
 * (https://data.mississauga.ca/datasets/street-centrelines/about),
 * served from the City's public ArcGIS Online feature service.
 * Used for the official list of street names in a service area.
 */
const LAYER_URL = 'https://services6.arcgis.com/hM5ymMLbxIyWTjn2/arcgis/rest/services/StreetCentreline/FeatureServer/0'
const PAGE_SIZE = 2000

export interface CityStreet {
  /** FULLNAME, e.g. "HURONTARIO ST". */
  name: string
  /** Road Type (TYPE) as published by the City. */
  roadType: string | null
}

interface QueryResponse {
  features?: { attributes: { FULLNAME: string | null; TYPE: string | null } }[]
  exceededTransferLimit?: boolean
  error?: { message: string }
}

function queryUrl([west, south, east, north]: BBox, offset: number): string {
  const params = new URLSearchParams({
    where: "FULLNAME IS NOT NULL AND FULLNAME <> ''",
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'FULLNAME,TYPE',
    returnDistinctValues: 'true',
    returnGeometry: 'false',
    orderByFields: 'FULLNAME',
    resultOffset: String(offset),
    resultRecordCount: String(PAGE_SIZE),
    f: 'json',
  })
  return `${LAYER_URL}/query?${params}`
}

/** City street names that intersect the bbox, one entry per name, sorted A to Z. */
export async function fetchCityStreets(bbox: BBox, signal?: AbortSignal): Promise<CityStreet[]> {
  const byName = new Map<string, CityStreet>()
  for (let offset = 0; offset < 50_000; offset += PAGE_SIZE) {
    const response = await fetch(queryUrl(bbox, offset), { signal })
    if (!response.ok) throw new Error(`City street service returned HTTP ${response.status}`)
    const data = (await response.json()) as QueryResponse
    if (data.error) throw new Error(`City street service: ${data.error.message}`)
    for (const f of data.features ?? []) {
      const name = f.attributes.FULLNAME?.trim()
      if (name && !byName.has(name)) byName.set(name, { name, roadType: f.attributes.TYPE?.trim() || null })
    }
    if (!data.exceededTransferLimit) break
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** City Road Type codes. Unlisted codes are shown as published. */
const ROAD_TYPE_LABELS: Record<string, string> = {
  HWY: 'Highway',
  ART: 'Arterial',
  MJRCOL: 'Major collector',
  MNRCOL: 'Minor collector',
  LOCAL: 'Local',
  RAMP: 'Ramp',
}

export function roadTypeLabel(code: string | null): string {
  if (!code) return 'City street'
  return ROAD_TYPE_LABELS[code.toUpperCase()] ?? code
}

/** "HURONTARIO ST" to "Hurontario St", for display next to OSM names. */
export function toDisplayName(name: string): string {
  return name.toLowerCase().replace(/(^|[\s\-'(/])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase())
}

export type StreetLines = FeatureCollection<LineString | MultiLineString, { name: string }>

/**
 * Centreline geometry for the named streets inside the bbox, in WGS84.
 * Names are matched against FULLNAME case-insensitively.
 */
export async function fetchStreetGeometry(names: string[], bbox: BBox, signal?: AbortSignal): Promise<StreetLines> {
  const features: StreetLines['features'] = []
  if (names.length === 0) return { type: 'FeatureCollection', features }
  const list = names.map((n) => `'${n.toUpperCase().replace(/'/g, "''")}'`).join(',')
  const [west, south, east, north] = bbox
  for (let offset = 0; offset < 20_000; offset += PAGE_SIZE) {
    const params = new URLSearchParams({
      where: `UPPER(FULLNAME) IN (${list})`,
      geometry: `${west},${south},${east},${north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      outSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'FULLNAME',
      returnGeometry: 'true',
      resultOffset: String(offset),
      resultRecordCount: String(PAGE_SIZE),
      f: 'geojson',
    })
    const response = await fetch(`${LAYER_URL}/query?${params}`, { signal })
    if (!response.ok) throw new Error(`City street service returned HTTP ${response.status}`)
    const data = (await response.json()) as FeatureCollection<LineString | MultiLineString, { FULLNAME: string }> & {
      error?: { message: string }
      properties?: { exceededTransferLimit?: boolean }
    }
    if (data.error) throw new Error(`City street service: ${data.error.message}`)
    for (const f of data.features ?? []) {
      if (f.geometry) features.push({ type: 'Feature', geometry: f.geometry, properties: { name: f.properties.FULLNAME } })
    }
    if (!data.properties?.exceededTransferLimit) break
  }
  return { type: 'FeatureCollection', features }
}
