import { describe, expect, it } from 'vitest'
import type { LngLat } from '../../types/geo'
import { bboxOfRings, inRings, interiorPoint, ringArea } from '../polygon'

// An L shape whose bounding-box centre (1.5, 1.5) is outside the shape.
const L: LngLat[] = [
  [0, 0],
  [3, 0],
  [3, 1],
  [1, 1],
  [1, 3],
  [0, 3],
  [0, 0],
]

describe('polygon helpers', () => {
  it('tests points against the rings', () => {
    expect(inRings([0.5, 2], [L])).toBe(true)
    expect(inRings([2, 0.5], [L])).toBe(true)
    expect(inRings([2, 2], [L])).toBe(false)
    expect(inRings([2, 2], [L, [[1.5, 1.5], [2.5, 1.5], [2.5, 2.5], [1.5, 2.5], [1.5, 1.5]]])).toBe(true)
  })

  it('finds the bbox and area', () => {
    expect(bboxOfRings([L])).toEqual([0, 0, 3, 3])
    expect(ringArea(L)).toBeCloseTo(5)
  })

  it('returns an interior point when the bbox centre is outside', () => {
    const p = interiorPoint(L)
    expect(inRings(p, [L])).toBe(true)
  })
})
