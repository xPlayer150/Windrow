import type { LngLat, RoadNetwork, RoadNode, RoadSegment } from '../../types/geo'
import { inRings } from '../../utils/polygon'

function midpoint(geometry: LngLat[]): LngLat {
  if (geometry.length === 0) return [NaN, NaN]
  if (geometry.length % 2 === 1) return geometry[(geometry.length - 1) / 2]
  const a = geometry[geometry.length / 2 - 1]
  const b = geometry[geometry.length / 2]
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

/**
 * Keeps the segments whose midpoint lies inside the area's rings, and the
 * nodes they touch. Road sources are queried by bounding box, so this trims
 * the streets of neighbouring areas.
 */
export function clipNetworkToArea(network: RoadNetwork, rings: LngLat[][]): RoadNetwork {
  if (rings.length === 0) return network
  const segments = new Map<string, RoadSegment>()
  for (const [id, segment] of network.segments) if (inRings(midpoint(segment.geometry), rings)) segments.set(id, segment)
  if (segments.size === network.segments.size) return network
  const nodes = new Map<string, RoadNode>()
  for (const segment of segments.values()) {
    for (const nodeId of [segment.fromNodeId, segment.toNodeId]) {
      if (nodes.has(nodeId)) continue
      const node = network.nodes.get(nodeId)
      if (node) nodes.set(nodeId, { ...node, segmentIds: node.segmentIds.filter((s) => segments.has(s)) })
    }
  }
  return { ...network, nodes, segments }
}
