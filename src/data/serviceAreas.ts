import type { BBox, LngLat, ServiceArea, ServiceAreaCategory } from '../types/geo'
import { bboxOfRings, interiorPoint, ringArea } from '../utils/polygon'
import characterAreas from './mississaugaCharacterAreas.json'

/**
 * Service areas are the City of Mississauga's Character Areas from the
 * Official Plan: neighbourhoods, the Downtown, growth nodes, employment areas
 * and special purpose areas. Boundaries come from the City's open data
 * (Open Government Licence – Mississauga) and are bundled by
 * `npm run fetch-areas`. They are planning areas, not official
 * winter-maintenance zones.
 */
interface CharacterAreaRecord {
  id: string
  code: string
  type: string
  rings: number[][][]
}

const CATEGORY_BY_TYPE: Record<string, ServiceAreaCategory> = {
  'Downtown Core': 'downtown',
  'Growth Centre': 'downtown',
  Neighbourhood: 'neighbourhood',
  'Growth Node': 'growth_node',
  'Employment Area': 'employment',
  'Special Purpose Area': 'special_purpose',
}

export const SERVICE_AREA_GROUPS: { category: ServiceAreaCategory; label: string }[] = [
  { category: 'downtown', label: 'Downtown' },
  { category: 'neighbourhood', label: 'Neighbourhoods' },
  { category: 'growth_node', label: 'Growth nodes' },
  { category: 'employment', label: 'Employment areas' },
  { category: 'special_purpose', label: 'Special purpose areas' },
]

/** "Port Credit NHD (East)" becomes "Port Credit East"; "Downtown Core DC" becomes "Downtown Core". */
export function displayName(code: string): string {
  const match = /^(.*?)(?:\s+[A-Z]{2,4})?(?:\s*\(([^)]+)\))?\s*$/.exec(code.trim())
  if (!match) return code.trim()
  const [, raw, part] = match
  const base = NAME_OVERRIDES[raw] ?? raw.replace(/\s+-\s+/g, '–')
  return part ? `${base} ${part}` : base
}

const NAME_OVERRIDES: Record<string, string> = { UTM: 'University of Toronto Mississauga' }

/** Zoom that fits the area's width in a map about 800 px wide. */
function zoomFor([west, south, east, north]: BBox): number {
  const span = Math.max(east - west, (north - south) * 1.4, 1e-4)
  return Math.min(16, Math.max(11, Math.floor(Math.log2((800 * 360) / (256 * span)))))
}

function toServiceArea(record: CharacterAreaRecord): ServiceArea {
  const rings = record.rings.map((ring) => ring.map(([lng, lat]) => [lng, lat] as LngLat))
  const largest = rings.reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a))
  const bbox = bboxOfRings(rings)
  const [lng, lat] = interiorPoint(largest)
  return {
    id: record.id,
    name: displayName(record.code),
    municipality: 'Mississauga, ON',
    category: CATEGORY_BY_TYPE[record.type] ?? 'special_purpose',
    center: [lat, lng],
    defaultZoom: zoomFor(bbox),
    bbox,
    boundary: largest,
    rings,
  }
}

function buildAreas(records: CharacterAreaRecord[]): ServiceArea[] {
  const areas = records.map(toServiceArea)
  // The same place name can appear under two types, e.g. Malton neighbourhood and Malton growth node.
  const counts = new Map<string, number>()
  for (const a of areas) counts.set(a.name, (counts.get(a.name) ?? 0) + 1)
  areas.forEach((a, i) => {
    if ((counts.get(a.name) ?? 0) > 1) a.name = `${a.name} (${records[i].type.toLowerCase()})`
  })
  const order = new Map(SERVICE_AREA_GROUPS.map((g, i) => [g.category, i]))
  return areas.sort((a, b) => (order.get(a.category) ?? 9) - (order.get(b.category) ?? 9) || a.name.localeCompare(b.name))
}

/** Only residential neighbourhoods and the Downtown are offered; growth nodes, employment and special purpose areas are left out. */
const OFFERED_TYPES = new Set(['Neighbourhood', 'Downtown Core', 'Growth Centre'])

export const SERVICE_AREAS: ServiceArea[] = buildAreas((characterAreas.areas as CharacterAreaRecord[]).filter((a) => OFFERED_TYPES.has(a.type)))

const AREA_BY_ID = new Map(SERVICE_AREAS.map((a) => [a.id, a]))

/** Ids from the earlier rectangular demo areas, mapped to the Character Area that replaced them. */
const LEGACY_IDS: Record<string, string> = {
  'mississauga-city-centre': 'mississauga-downtown-core-dc',
  'mississauga-port-credit': 'mississauga-port-credit-nhd-east',
}

export const DEFAULT_SERVICE_AREA_ID = AREA_BY_ID.has(LEGACY_IDS['mississauga-city-centre'])
  ? LEGACY_IDS['mississauga-city-centre']
  : SERVICE_AREAS[0].id

export function getServiceArea(id: string): ServiceArea {
  return AREA_BY_ID.get(id) ?? AREA_BY_ID.get(LEGACY_IDS[id] ?? '') ?? AREA_BY_ID.get(DEFAULT_SERVICE_AREA_ID) ?? SERVICE_AREAS[0]
}
