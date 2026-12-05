import { describe, expect, it } from 'vitest'
import type { LngLat, RoadNetwork, RoadNode, RoadSegment } from '../../../types/geo'
import { clipNetworkToArea } from '../clipToArea'

function network(): RoadNetwork {
  const pos: Record<string, LngLat> = { a: [0, 0], b: [1, 0], c: [3, 0] }
  const seg = (id: string, from: string, to: string): RoadSegment => ({
    id,
    name: null,
    fromNodeId: from,
    toNodeId: to,
    geometry: [pos[from], pos[to]],
    lengthMeters: 1,
    roadClass: 'residential',
    oneway: false,
    lanes: null,
    required: true,
  })
  const segments = new Map([seg('ab', 'a', 'b'), seg('bc', 'b', 'c')].map((s) => [s.id, s]))
  const nodes = new Map<string, RoadNode>(
    Object.entries(pos).map(([id, position]) => [
      id,
      { id, position, segmentIds: [...segments.values()].filter((s) => s.fromNodeId === id || s.toNodeId === id).map((s) => s.id) },
    ]),
  )
  return { source: 'city', serviceAreaId: 'x', nodes, segments, loadedAt: '', skippedFeatures: 0 }
}

describe('clipNetworkToArea', () => {
  it('keeps segments whose midpoint is inside and prunes nodes', () => {
    const box: LngLat[] = [[-0.5, -0.5], [1.5, -0.5], [1.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]]
    const clipped = clipNetworkToArea(network(), [box])
    expect([...clipped.segments.keys()]).toEqual(['ab'])
    expect([...clipped.nodes.keys()].sort()).toEqual(['a', 'b'])
    expect(clipped.nodes.get('b')?.segmentIds).toEqual(['ab'])
  })

  it('returns the same network when nothing is outside', () => {
    const net = network()
    const big: LngLat[] = [[-9, -9], [9, -9], [9, 9], [-9, 9], [-9, -9]]
    expect(clipNetworkToArea(net, [big])).toBe(net)
  })
})
