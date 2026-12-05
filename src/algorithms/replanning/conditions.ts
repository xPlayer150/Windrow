import type { SnowplowConfig } from '../../types/fleet'
import type { LngLat, RoadNetwork } from '../../types/geo'
import { localProjection, pointToPolylineMeters } from '../priority/geometry'
import type { ScoringResult } from '../priority/score'

/**
 * Plowing speed in heavy snow, as a share of the configured speed.
 *
 * Planning assumption, not measured: up to 1 cm/h has no effect, then each extra cm/h
 * costs 4% of clearing speed, down to a floor of 60%. Travel with the blade up loses
 * half as much. Tune these to local experience.
 */
export function snowSpeedFactor(snowfallCmPerHour: number): { clearing: number; travel: number } {
  const loss = Math.min(0.4, 0.04 * Math.max(0, snowfallCmPerHour - 1))
  return { clearing: 1 - loss, travel: 1 - loss / 2 }
}

/** Plows with speeds reduced for the current snowfall rate. Returns the same array when nothing changes. */
export function adjustPlowsForSnow(plows: SnowplowConfig[], snowfallCmPerHour: number): SnowplowConfig[] {
  const f = snowSpeedFactor(snowfallCmPerHour)
  if (f.clearing === 1 && f.travel === 1) return plows
  return plows.map((p) => ({ ...p, clearingSpeedKmh: p.clearingSpeedKmh * f.clearing, travelSpeedKmh: p.travelSpeedKmh * f.travel }))
}

/**
 * Operational priority per segment as the planner uses it. A "prioritize" instruction
 * (road or area) lifts the segment above every scored road.
 */
export function planPriorityMap(scoring: ScoringResult): Map<string, number> {
  const priority = new Map<string, number>()
  for (const [id, p] of scoring.priorities) priority.set(id, p.override ? Math.max(p.operationalPriority, 1) + 1 : p.operationalPriority)
  return priority
}

/** Required segments within `radiusM` of a point (any part of the road). */
export function segmentsInArea(network: RoadNetwork, center: LngLat, radiusM: number): string[] {
  const proj = localProjection(center[1])
  const c = proj.toXY(center)
  const out: string[] = []
  for (const s of network.segments.values()) {
    if (!s.required) continue
    if (pointToPolylineMeters(c, s.geometry.map((p) => proj.toXY(p))) <= radiusM) out.push(s.id)
  }
  return out
}

/** Name of the closest named road to a point, for labelling a picked area. */
export function nearestRoadName(network: RoadNetwork, p: LngLat): string | null {
  const proj = localProjection(p[1])
  const xy = proj.toXY(p)
  let best: string | null = null
  let bestD = Infinity
  for (const s of network.segments.values()) {
    if (!s.name || /^unnamed/i.test(s.name)) continue
    const d = pointToPolylineMeters(xy, s.geometry.map((q) => proj.toXY(q)))
    if (d < bestD) {
      bestD = d
      best = s.name
    }
  }
  return best
}
