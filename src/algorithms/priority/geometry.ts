import type { LngLat } from '../../types/geo'

/**
 * Fast local metric projection (equirectangular around a reference latitude).
 * Error is well under 1% within a municipal service area, and it avoids
 * running Turf's geodesic functions millions of times when scoring every
 * segment against every facility. Lengths shown to users still come from Turf.
 */
export interface LocalProjection {
  toXY: (p: LngLat) => [number, number]
}

const EARTH_RADIUS_M = 6_371_008.8

export function localProjection(refLat: number): LocalProjection {
  const kx = (Math.PI / 180) * EARTH_RADIUS_M * Math.cos((refLat * Math.PI) / 180)
  const ky = (Math.PI / 180) * EARTH_RADIUS_M
  return { toXY: ([lng, lat]) => [lng * kx, lat * ky] }
}

/** Distance in metres from point p to polyline `line`, both already projected. */
export function pointToPolylineMeters(p: [number, number], line: [number, number][]): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]
    const [bx, by] = line[i]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2))
    const ex = ax + t * dx - p[0]
    const ey = ay + t * dy - p[1]
    best = Math.min(best, Math.hypot(ex, ey))
  }
  return best
}

/** Uniform grid of weighted points for radius queries. */
export class PointGrid<T> {
  private cells = new Map<string, { xy: [number, number]; item: T }[]>()
  private cellSize: number
  constructor(cellSize: number) {
    this.cellSize = cellSize
  }

  private key(x: number, y: number) {
    return `${Math.floor(x / this.cellSize)}:${Math.floor(y / this.cellSize)}`
  }

  add(xy: [number, number], item: T) {
    const k = this.key(xy[0], xy[1])
    const list = this.cells.get(k)
    if (list) list.push({ xy, item })
    else this.cells.set(k, [{ xy, item }])
  }

  /** Points whose cell overlaps the box [minX-r, maxX+r] × [minY-r, maxY+r]. */
  near(minX: number, minY: number, maxX: number, maxY: number, r: number): { xy: [number, number]; item: T }[] {
    const out: { xy: [number, number]; item: T }[] = []
    const x0 = Math.floor((minX - r) / this.cellSize)
    const x1 = Math.floor((maxX + r) / this.cellSize)
    const y0 = Math.floor((minY - r) / this.cellSize)
    const y1 = Math.floor((maxY + r) / this.cellSize)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(...(this.cells.get(`${x}:${y}`) ?? []))
    return out
  }
}
