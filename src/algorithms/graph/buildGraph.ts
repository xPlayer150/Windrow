import { lineString } from '@turf/helpers'
import { length } from '@turf/length'
import type { LngLat, RoadClass, RoadNetwork, RoadNode, RoadSegment } from '../../types/geo'
import type { OsmElement, OsmNode, OsmWay } from '../../services/geographic/overpass'

export interface BuildGraphOptions {
  serviceAreaId: string
  plowableClasses: readonly RoadClass[]
  source: RoadNetwork['source']
}

function isNode(e: OsmElement): e is OsmNode {
  return e.type === 'node'
}

function isWay(e: OsmElement): e is OsmWay {
  return e.type === 'way'
}

/**
 * Converts OSM ways into a road graph.
 * A way is split wherever it touches another way (an intersection) or ends.
 * Each split piece becomes one RoadSegment edge; its ends become RoadNodes.
 */
export function buildGraph(elements: OsmElement[], options: BuildGraphOptions): RoadNetwork {
  const allowed = new Set<string>(options.plowableClasses)
  const coords = new Map<number, LngLat>()
  for (const e of elements) if (isNode(e)) coords.set(e.id, [e.lon, e.lat])

  const ways = elements.filter(isWay).filter((w) => allowed.has(w.tags?.highway ?? ''))

  // Count how many ways use each OSM node; shared nodes are intersections.
  const useCount = new Map<number, number>()
  for (const way of ways) {
    for (const id of new Set(way.nodes)) useCount.set(id, (useCount.get(id) ?? 0) + 1)
  }

  const nodes = new Map<string, RoadNode>()
  const segments = new Map<string, RoadSegment>()

  const ensureNode = (osmId: number): RoadNode | null => {
    const key = `n${osmId}`
    const existing = nodes.get(key)
    if (existing) return existing
    const position = coords.get(osmId)
    if (!position) return null
    const node: RoadNode = { id: key, osmId, position, segmentIds: [] }
    nodes.set(key, node)
    return node
  }

  for (const way of ways) {
    const tags = way.tags ?? {}
    let start = 0
    let piece = 0
    for (let i = 1; i < way.nodes.length; i++) {
      const isBreak = i === way.nodes.length - 1 || (useCount.get(way.nodes[i]) ?? 0) > 1
      if (!isBreak) continue

      const ids = way.nodes.slice(start, i + 1)
      const geometry = ids.map((id) => coords.get(id)).filter((c): c is LngLat => c !== undefined)
      const from = ensureNode(ids[0])
      const to = ensureNode(ids[ids.length - 1])
      start = i
      if (!from || !to || geometry.length < 2) continue

      const id = `w${way.id}-${piece++}`
      const lanes = Number.parseInt(tags.lanes ?? '', 10)
      segments.set(id, {
        id,
        osmWayId: way.id,
        name: tags.name ?? tags.ref ?? null,
        fromNodeId: from.id,
        toNodeId: to.id,
        geometry,
        lengthMeters: length(lineString(geometry), { units: 'meters' }),
        roadClass: tags.highway as RoadClass,
        sourceClass: tags.highway,
        oneway: tags.oneway === 'yes' || tags.oneway === '1' || tags.junction === 'roundabout',
        lanes: Number.isFinite(lanes) ? lanes : null,
        // Private service roads (parking aisles, driveways) are not municipal responsibility.
        required: !(tags.highway === 'service' && (tags.service !== undefined || tags.access === 'private')),
      })
      from.segmentIds.push(id)
      to.segmentIds.push(id)
    }
  }

  return {
    source: options.source,
    serviceAreaId: options.serviceAreaId,
    nodes,
    segments,
    loadedAt: new Date().toISOString(),
    skippedFeatures: 0,
  }
}
