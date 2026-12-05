import type { Facility, FacilityKind, RoadClass } from '../../types/geo'
import type { BusStop } from '../../types/transit'
import { clamp01 } from './wsm'

/**
 * Road classification and traffic importance, x_roadClass.
 * Ordinal scale by functional class. Planning assumption, not a City standard.
 */
export const ROAD_CLASS_SCORES: Record<RoadClass, number> = {
  motorway: 1,
  trunk: 1,
  primary: 1,
  secondary: 0.8,
  tertiary: 0.6,
  unclassified: 0.4,
  residential: 0.3,
  service: 0.1,
}

export function roadClassScore(roadClass: RoadClass, lanes: number | null): number {
  // Wide roads carry more traffic: +0.05 per lane beyond two, capped at 1.
  const laneBonus = lanes && lanes > 2 ? 0.05 * (lanes - 2) : 0
  return clamp01(ROAD_CLASS_SCORES[roadClass] + laneBonus)
}

/** Linear distance decay: 1 at the facility, 0 at `radius` metres and beyond. */
export function distanceDecay(distanceM: number, radiusM: number): number {
  if (!(radiusM > 0)) return 0
  return clamp01(1 - distanceM / radiusM)
}

/** How strongly each facility kind pulls priority, and over what distance. Assumptions, documented in the README. */
export const FACILITY_INFLUENCE: Record<FacilityKind, { criterion: 'emergency' | 'facilities'; weight: number; radiusM: number }> = {
  hospital: { criterion: 'emergency', weight: 1, radiusM: 1500 },
  fire_station: { criterion: 'emergency', weight: 0.9, radiusM: 1000 },
  ambulance_station: { criterion: 'emergency', weight: 0.9, radiusM: 1000 },
  police: { criterion: 'emergency', weight: 0.7, radiusM: 800 },
  school: { criterion: 'facilities', weight: 1, radiusM: 400 },
  pharmacy: { criterion: 'facilities', weight: 0.7, radiusM: 300 },
  clinic: { criterion: 'facilities', weight: 0.7, radiusM: 300 },
  essential: { criterion: 'facilities', weight: 0.7, radiusM: 300 },
}

/** Score from the strongest nearby facility: max_k(weight_k · decay(d_k)). */
export function facilityScore(nearby: { facility: Facility; distanceM: number }[]): { score: number; best: { facility: Facility; distanceM: number } | null } {
  let score = 0
  let best: { facility: Facility; distanceM: number } | null = null
  for (const n of nearby) {
    const inf = FACILITY_INFLUENCE[n.facility.kind]
    const s = inf.weight * distanceDecay(n.distanceM, inf.radiusM)
    if (s > score) {
      score = s
      best = n
    }
  }
  return { score: clamp01(score), best }
}

/** Stops within this distance of a segment count as served by it. */
export const TRANSIT_STOP_RADIUS_M = 40
/** Number of stop "points" that saturates the stop part of the transit score at 1. */
export const TRANSIT_SATURATION = 3
/** Scheduled bus trips per day along a road that saturate the route part at 1. */
export const BUS_TRIPS_SATURATION = 300

/**
 * Stop part: each nearby stop contributes 1, +0.5 per route beyond the first. When GTFS
 * trip counts are loaded, a stop is scaled by its departures relative to the median stop
 * (×0.5 to ×2).
 */
export function stopScore(stops: BusStop[], medianTrips: number | null): number {
  let points = 0
  for (const s of stops) {
    let p = 1 + Math.max(0, s.routeIds.length - 1) / 2
    if (s.tripsPerDay !== null && medianTrips) p *= Math.max(0.5, Math.min(2, s.tripsPerDay / medianTrips))
    points += p
  }
  return clamp01(points / TRANSIT_SATURATION)
}

/**
 * Route part: buses that drive this road, from GTFS shapes matched to segments. Uses scheduled
 * trips per day when known; otherwise 0.25 per matched route.
 */
export function routeScore(onRoute: { routeIds: string[]; tripsPerDay: number | null } | null | undefined): number {
  if (!onRoute || onRoute.routeIds.length === 0) return 0
  if (onRoute.tripsPerDay !== null) return clamp01(onRoute.tripsPerDay / BUS_TRIPS_SATURATION)
  return clamp01(onRoute.routeIds.length * 0.25)
}

/** x_transit combines both parts so either can raise it and both together raise it more. */
export const combineTransit = (stop: number, route: number) => 1 - (1 - stop) * (1 - route)

/**
 * Pedestrian accessibility, x_pedestrian. No sidewalk dataset is available, so this is an
 * estimate from bus stops on the segment: people walk to every stop, wheelchair users need
 * a cleared path to accessible stops, and riders wait at shelters.
 * Roads with no stop get the neutral value.
 */
export const PEDESTRIAN_NEUTRAL = 0.5
export function pedestrianScore(stops: BusStop[]): number {
  if (stops.length === 0) return PEDESTRIAN_NEUTRAL
  let x = 0.6
  if (stops.some((s) => s.accessible === true)) x += 0.25
  if (stops.some((s) => s.hasShelter === true)) x += 0.15
  return clamp01(x)
}
