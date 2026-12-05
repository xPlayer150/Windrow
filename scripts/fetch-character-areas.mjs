#!/usr/bin/env node
/**
 * Downloads the City of Mississauga Official Plan Character Areas and keeps the neighbourhoods
 * and the Downtown Core (growth nodes and centres, employment and special purpose areas are
 * left out). Writes a compact copy to src/data/mississaugaCharacterAreas.json. Windrow offers each one as a
 * service area. Run: npm run fetch-areas
 *
 * Source: City of Mississauga, CharacterAreas_NewOP layer 36 (ArcGIS Online).
 * Contains information licensed under the Open Government Licence – City of Mississauga.
 * Shapes are simplified to about 20 m, which is plenty for picking roads.
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LAYER = 'https://services6.arcgis.com/hM5ymMLbxIyWTjn2/ArcGIS/rest/services/CharacterAreas_NewOP/FeatureServer/36'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'mississaugaCharacterAreas.json')

const params = new URLSearchParams({
  where: '1=1',
  outFields: 'CENTROID,TYPE',
  outSR: '4326',
  geometryPrecision: '5',
  maxAllowableOffset: '0.0002',
  f: 'geojson',
})
const response = await fetch(`${LAYER}/query?${params}`, { headers: { 'User-Agent': 'windrow-data-fetch/1.0' } })
if (!response.ok) throw new Error(`HTTP ${response.status}`)
const data = await response.json()
if (data.error) throw new Error(data.error.message)

/** Signed area in degrees², to keep outer rings and drop holes. Outer rings are clockwise in Esri order. */
const signedArea = (ring) => ring.reduce((s, [x1, y1], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length]
  return s + (x1 * y2 - x2 * y1)
}, 0) / 2

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Character-area types Windrow offers as service areas. */
const KEEP_TYPES = new Set(['Neighbourhood', 'Downtown Core'])

const areas = data.features.filter((f) => KEEP_TYPES.has(String(f.properties.TYPE).trim())).map((f) => {
  const name = String(f.properties.CENTROID).trim()
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  // GeoJSON from ArcGIS: the first ring of each polygon is the outer boundary.
  const rings = polygons.map((p) => p[0]).filter((r) => r.length >= 4 && Math.abs(signedArea(r)) > 1e-7)
  return { id: `mississauga-${slug(name)}`, code: name, type: String(f.properties.TYPE).trim(), rings }
}).filter((a) => a.rings.length > 0)

areas.sort((a, b) => a.code.localeCompare(b.code))
writeFileSync(OUT, JSON.stringify({ source: LAYER, fetchedAt: new Date().toISOString().slice(0, 10), areas }) + '\n')
console.log(`Wrote ${areas.length} areas to ${OUT}`)
