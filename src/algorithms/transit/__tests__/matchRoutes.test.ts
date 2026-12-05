import { describe, expect, it } from 'vitest'
import { graphFromLines, type RoadLineInput } from '../../graph/fromLines'
import { matchRoutesToSegments } from '../matchRoutes'
import type { LngLat } from '../../../types/geo'
import type { TransitRoute } from '../../../types/transit'

// Grid ~100 m blocks. Main St runs east-west through n4-n5-n6-n7; side streets cross it.
const STEP = 0.0012
const pos = (i: number): LngLat => [-79.64 + (i % 4) * STEP, 43.59 - Math.floor(i / 4) * STEP * 0.75]
const road = (id: string, a: number, b: number): RoadLineInput => ({
  id,
  name: id,
  coordinates: [pos(a), pos(b)],
  roadClass: 'residential',
  oneway: false,
  lanes: null,
  required: true,
  fromNode: String(a),
  toNode: String(b),
})
const net = graphFromLines(
  [road('main-1', 4, 5), road('main-2', 5, 6), road('main-3', 6, 7), road('side-a', 1, 5), road('side-b', 5, 9), road('north-1', 0, 1)],
  'test',
  'sample',
)
const id = (name: string) => [...net.segments.values()].find((s) => s.name === name)!.id

// Shape slightly off the centreline (~8 m north), as GTFS shapes usually are.
const off = 0.00007
const route = (rid: string, trips: number | null, from = 4, to = 7): TransitRoute => ({
  id: rid,
  shortName: rid,
  longName: rid,
  color: null,
  tripsPerDay: trips,
  shapes: [[[pos(from)[0], pos(from)[1] + off], [pos(to)[0], pos(to)[1] + off]]],
})

describe('matching transit routes to road segments', () => {
  it('matches every segment a shape runs along', () => {
    const m = matchRoutesToSegments(net, [route('1', 120)])
    expect(m.get(id('main-1'))?.routeIds).toEqual(['1'])
    expect(m.get(id('main-2'))?.routeIds).toEqual(['1'])
    expect(m.get(id('main-3'))?.routeIds).toEqual(['1'])
  })

  it('does not match cross streets or parallel streets a block away', () => {
    const m = matchRoutesToSegments(net, [route('1', 120)])
    expect(m.has(id('side-a'))).toBe(false)
    expect(m.has(id('side-b'))).toBe(false)
    expect(m.has(id('north-1'))).toBe(false)
  })

  it('only matches the part of a road the route covers', () => {
    const m = matchRoutesToSegments(net, [route('2', 50, 4, 5)])
    expect(m.has(id('main-1'))).toBe(true)
    expect(m.has(id('main-2'))).toBe(false)
  })

  it('sums trips across routes sharing a road and keeps null when no counts exist', () => {
    const m = matchRoutesToSegments(net, [route('1', 120), route('2', 30, 4, 5), route('3', null)])
    expect(m.get(id('main-1'))).toEqual({ routeIds: ['1', '2', '3'], tripsPerDay: 150 })
    const unknown = matchRoutesToSegments(net, [route('3', null)])
    expect(unknown.get(id('main-1'))).toEqual({ routeIds: ['3'], tripsPerDay: null })
  })

  it('returns nothing when routes have no shapes', () => {
    expect(matchRoutesToSegments(net, [{ ...route('1', 10), shapes: [] }]).size).toBe(0)
  })

  it('handles long simplified shape pieces (one straight 300 m piece)', () => {
    const m = matchRoutesToSegments(net, [route('9', 10, 4, 7)])
    expect(m.size).toBe(3)
  })
})
