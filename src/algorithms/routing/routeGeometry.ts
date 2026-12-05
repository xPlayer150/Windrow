import type { LngLat, RoadNetwork } from '../../types/geo'
import type { RouteStep } from '../../types/plan'

export interface RouteLines {
  /** Runs of consecutive clearing steps, each as one polyline in driving order. */
  service: LngLat[][]
  /** Runs of consecutive travel-only steps. */
  deadhead: LngLat[][]
}

/** Segment geometry oriented in the direction the step drives it. */
export function stepGeometry(network: RoadNetwork, step: RouteStep): LngLat[] {
  const seg = network.segments.get(step.segmentId)
  if (!seg) return []
  return seg.fromNodeId === step.fromNode ? seg.geometry : [...seg.geometry].reverse()
}

/** Turns a route's steps into polylines for display, joining consecutive steps of the same kind. */
export function routeLines(network: RoadNetwork, steps: RouteStep[]): RouteLines {
  const out: RouteLines = { service: [], deadhead: [] }
  let current: LngLat[] | null = null
  let kind: RouteStep['kind'] | null = null
  for (const step of steps) {
    const geom = stepGeometry(network, step)
    if (geom.length < 2) continue
    if (step.kind !== kind || !current) {
      current = [...geom]
      kind = step.kind
      out[kind].push(current)
    } else {
      current.push(...geom.slice(1))
    }
  }
  return out
}
