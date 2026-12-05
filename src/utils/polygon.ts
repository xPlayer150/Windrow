import type { BBox, LngLat } from '../types/geo'

/** True when the point is inside any of the rings (even-odd rule per ring). */
export function inRings([x, y]: LngLat, rings: LngLat[][]): boolean {
  for (const ring of rings) {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
    if (inside) return true
  }
  return false
}

export function bboxOfRings(rings: LngLat[][]): BBox {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const ring of rings) {
    for (const [lng, lat] of ring) {
      if (lng < west) west = lng
      if (lng > east) east = lng
      if (lat < south) south = lat
      if (lat > north) north = lat
    }
  }
  return [west, south, east, north]
}

/** Planar area of a ring in square degrees (shoelace). Only used to compare rings. */
export function ringArea(ring: LngLat[]): number {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(sum) / 2
}

/**
 * A point guaranteed to lie inside the ring: the middle of the widest
 * horizontal span through the ring, scanning a few latitudes near its middle.
 * The bbox centre can fall outside an L-shaped or curved area.
 */
export function interiorPoint(ring: LngLat[]): LngLat {
  const [west, south, east, north] = bboxOfRings([ring])
  const centre: LngLat = [(west + east) / 2, (south + north) / 2]
  if (inRings(centre, [ring])) return centre
  let best: LngLat = centre
  let bestWidth = -1
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const y = south + (north - south) * f
    const xs: number[] = []
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]
      const [xj, yj] = ring[j]
      if (yi > y !== yj > y) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi)
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const width = xs[k + 1] - xs[k]
      if (width > bestWidth) {
        bestWidth = width
        best = [(xs[k] + xs[k + 1]) / 2, y]
      }
    }
  }
  return best
}
