import type { BBox, Facility, FacilityKind } from '../../types/geo'
import { OVERPASS_URL } from './overpass'

interface OsmFacility {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

/** OSM tags Windrow treats as emergency services, schools and essential services. */
function kindOf(tags: Record<string, string>): FacilityKind | null {
  const a = tags.amenity
  if (a === 'hospital') return 'hospital'
  if (a === 'fire_station') return 'fire_station'
  if (a === 'police') return 'police'
  if (tags.emergency === 'ambulance_station') return 'ambulance_station'
  if (a === 'school' || a === 'college' || a === 'university' || a === 'kindergarten') return 'school'
  if (a === 'clinic' || a === 'pharmacy' || a === 'social_facility' || a === 'community_centre') return 'essential'
  return null
}

export function buildFacilityQuery([west, south, east, north]: BBox): string {
  // Pad the box ~1.5 km so hospitals just outside the zone still count.
  const pad = 0.015
  const b = `${south - pad},${west - pad},${north + pad},${east + pad}`
  return `[out:json][timeout:60];
(
  nwr["amenity"~"^(hospital|fire_station|police|school|college|university|kindergarten|clinic|pharmacy|social_facility|community_centre)$"](${b});
  nwr["emergency"="ambulance_station"](${b});
);
out center tags;`
}

export function parseFacilities(elements: OsmFacility[]): Facility[] {
  const out: Facility[] = []
  for (const e of elements) {
    const kind = kindOf(e.tags ?? {})
    const lat = e.lat ?? e.center?.lat
    const lon = e.lon ?? e.center?.lon
    if (!kind || lat === undefined || lon === undefined) continue
    out.push({ id: `${e.type}/${e.id}`, kind, name: e.tags?.name ?? 'Unnamed', position: [lon, lat] })
  }
  return out
}

export const cachedFacilitiesPath = (areaId: string) => `/data/geographic/${areaId}.facilities.json`

/** Facilities from a cached Overpass file, else live from Overpass. */
export async function loadFacilities(bbox: BBox, areaId: string, signal?: AbortSignal): Promise<{ facilities: Facility[]; origin: 'cache' | 'live' }> {
  const cached = await fetch(cachedFacilitiesPath(areaId), { signal })
  if (cached.ok && (cached.headers.get('content-type') ?? '').includes('json')) {
    const data = (await cached.json()) as { elements: OsmFacility[] }
    return { facilities: parseFacilities(data.elements ?? []), origin: 'cache' }
  }
  const response = await fetch(OVERPASS_URL, { method: 'POST', body: new URLSearchParams({ data: buildFacilityQuery(bbox) }), signal })
  if (!response.ok) throw new Error(`Overpass returned HTTP ${response.status}`)
  const data = (await response.json()) as { elements: OsmFacility[] }
  return { facilities: parseFacilities(data.elements ?? []), origin: 'live' }
}
