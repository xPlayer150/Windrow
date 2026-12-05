import type { LngLat, RoadNetwork } from '../../types/geo'
import type { TransitRoute } from '../../types/transit'
import { localProjection, PointGrid } from '../priority/geometry'

/**
 * Matches MiWay route shapes to road segments.
 *
 * A segment is on a route when three points along it (at 20%, 50% and 80% of its length)
 * all lie within MATCH_DISTANCE_M of the route's shape, and the segment runs roughly the
 * same way as the shape there (within MAX_ANGLE_DEG). The angle test keeps short cross
 * streets that touch a bus route from matching it.
 *
 * Shapes are GTFS shapes.txt, simplified to ~8 m when the summary is built, so the 25 m
 * tolerance covers that plus typical centreline offsets. This is a geometric match, not a
 * published route-to-street table, and is labelled as such in the inspector.
 */
export const MATCH_DISTANCE_M = 25
export const MAX_ANGLE_DEG = 35
const CHUNK_M = 40
const SAMPLES = [0.2, 0.5, 0.8]

export interface SegmentTransit {
  routeIds: string[]
  /** Sum of the matched routes' trips on the service date; null when no route has trip counts. */
  tripsPerDay: number | null
}

interface Chunk {
  routeIndex: number
  a: [number, number]
  b: [number, number]
}

function distToChunk(p: [number, number], c: Chunk): number {
  const dx = c.b[0] - c.a[0]
  const dy = c.b[1] - c.a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - c.a[0]) * dx + (p[1] - c.a[1]) * dy) / len2))
  return Math.hypot(c.a[0] + t * dx - p[0], c.a[1] + t * dy - p[1])
}

/** Angle between two undirected directions, 0..90 degrees. */
function lineAngle(ax: number, ay: number, bx: number, by: number): number {
  const a = Math.atan2(ay, ax)
  const b = Math.atan2(by, bx)
  let d = Math.abs(a - b) % Math.PI
  if (d > Math.PI / 2) d = Math.PI - d
  return (d * 180) / Math.PI
}

/** Point and local direction at fraction f along a projected polyline. */
function sampleAt(line: [number, number][], f: number): { p: [number, number]; dir: [number, number] } {
  const lens: number[] = [0]
  for (let i = 1; i < line.length; i++) lens.push(lens[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const target = f * lens[lens.length - 1]
  let i = 1
  while (i < line.length - 1 && lens[i] < target) i++
  const seg = lens[i] - lens[i - 1]
  const t = seg > 0 ? (target - lens[i - 1]) / seg : 0
  const [ax, ay] = line[i - 1]
  const [bx, by] = line[i]
  return { p: [ax + (bx - ax) * t, ay + (by - ay) * t], dir: [bx - ax, by - ay] }
}

export function matchRoutesToSegments(network: RoadNetwork, routes: TransitRoute[]): Map<string, SegmentTransit> {
  const result = new Map<string, SegmentTransit>()
  const withShapes = routes.filter((r) => r.shapes.length > 0)
  if (withShapes.length === 0 || network.segments.size === 0) return result

  const refLat = network.nodes.values().next().value?.position[1] ?? 43.6
  const proj = localProjection(refLat)

  // Index shapes as short chunks so a grid query near any point finds them.
  const grid = new PointGrid<Chunk>(CHUNK_M * 2)
  withShapes.forEach((route, routeIndex) => {
    for (const shape of route.shapes) {
      const pts = shape.map((p: LngLat) => proj.toXY(p))
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1]
        const [bx, by] = pts[i]
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / CHUNK_M))
        for (let k = 0; k < n; k++) {
          const a: [number, number] = [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]
          const b: [number, number] = [ax + ((bx - ax) * (k + 1)) / n, ay + ((by - ay) * (k + 1)) / n]
          grid.add([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { routeIndex, a, b })
        }
      }
    }
  })

  const radius = MATCH_DISTANCE_M + CHUNK_M / 2
  for (const seg of network.segments.values()) {
    if (seg.geometry.length < 2) continue
    const line = seg.geometry.map((p) => proj.toXY(p))
    let candidates: Set<number> | null = null
    for (const f of SAMPLES) {
      const { p, dir } = sampleAt(line, f)
      const hits = new Set<number>()
      for (const { item } of grid.near(p[0], p[1], p[0], p[1], radius)) {
        if (candidates && !candidates.has(item.routeIndex)) continue
        if (hits.has(item.routeIndex)) continue
        if (distToChunk(p, item) > MATCH_DISTANCE_M) continue
        if (lineAngle(dir[0], dir[1], item.b[0] - item.a[0], item.b[1] - item.a[1]) > MAX_ANGLE_DEG) continue
        hits.add(item.routeIndex)
      }
      candidates = hits
      if (hits.size === 0) break
    }
    if (!candidates || candidates.size === 0) continue
    const matched = [...candidates].sort((a, b) => a - b).map((i) => withShapes[i])
    const counts = matched.map((r) => r.tripsPerDay).filter((t): t is number => t !== null)
    result.set(seg.id, {
      routeIds: matched.map((r) => r.id),
      tripsPerDay: counts.length ? counts.reduce((s, t) => s + t, 0) : null,
    })
  }
  return result
}
