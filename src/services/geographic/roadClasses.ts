import type { RoadClass } from '../../types/geo'

/**
 * City of Mississauga Street Centreline TYPE codes to Windrow road classes.
 * HWY, HOT and RAMP are provincial highways and their ramps: the City does
 * not plow them, so they are drawn but not required.
 */
const CITY_TYPES: Record<string, { roadClass: RoadClass; required: boolean }> = {
  HWY: { roadClass: 'motorway', required: false },
  HOT: { roadClass: 'motorway', required: false },
  RAMP: { roadClass: 'motorway', required: false },
  ART: { roadClass: 'primary', required: true },
  MJRCOL: { roadClass: 'secondary', required: true },
  MNRCOL: { roadClass: 'tertiary', required: true },
  LOCAL: { roadClass: 'residential', required: true },
}

const OSM_CLASSES = new Set<RoadClass>(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service'])

/** Maps a City TYPE code or an OSM highway value. Unknown values become 'unclassified' and required. */
export function classifyRoad(raw: string | null | undefined): { roadClass: RoadClass; required: boolean } {
  const value = (raw ?? '').trim()
  const city = CITY_TYPES[value.toUpperCase()]
  if (city) return city
  const osm = value.toLowerCase().replace(/_link$/, '') as RoadClass
  if (OSM_CLASSES.has(osm)) return { roadClass: osm, required: osm !== 'motorway' && osm !== 'trunk' }
  return { roadClass: 'unclassified', required: true }
}
