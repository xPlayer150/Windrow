import type { BBox, LngLat, ServiceArea } from '../types/geo'

function ringFromBBox([west, south, east, north]: BBox): LngLat[] {
  return [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ]
}

function area(def: Omit<ServiceArea, 'boundary' | 'center'>): ServiceArea {
  const [west, south, east, north] = def.bbox
  return { ...def, center: [(south + north) / 2, (west + east) / 2], boundary: ringFromBBox(def.bbox) }
}

/**
 * Demonstration service areas in Mississauga, Ontario.
 * Boundaries are rectangular study zones chosen for the demo.
 * They are not official City of Mississauga winter-maintenance zones.
 * Add an entry here to support another area; every service reads its bbox.
 */
export const SERVICE_AREAS: ServiceArea[] = [
  area({
    id: 'mississauga-city-centre',
    name: 'City Centre',
    municipality: 'Mississauga, ON',
    defaultZoom: 14,
    bbox: [-79.668, 43.575, -79.618, 43.605],
  }),
  area({
    id: 'mississauga-port-credit',
    name: 'Port Credit',
    municipality: 'Mississauga, ON',
    defaultZoom: 15,
    bbox: [-79.6, 43.545, -79.57, 43.565],
  }),
]

export const DEFAULT_SERVICE_AREA_ID = SERVICE_AREAS[0].id

const AREA_BY_ID = new Map(SERVICE_AREAS.map((a) => [a.id, a]))

export function getServiceArea(id: string): ServiceArea {
  return AREA_BY_ID.get(id) ?? SERVICE_AREAS[0]
}
