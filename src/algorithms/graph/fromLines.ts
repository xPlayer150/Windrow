import { lineString } from '@turf/helpers'
import { length } from '@turf/length'
import type { LngLat, RoadClass, RoadDataSource, RoadNetwork, RoadNode, RoadSegment } from '../../types/geo'

/** One road line from any source, already mapped to Windrow's attributes. */
export interface RoadLineInput {
  /** Stable id from the source, if it has one. */
  id?: string
  name: string | null
  coordinates: unknown
  roadClass: RoadClass
  sourceClass?: string
  oneway: boolean
  lanes: number | null
  required: boolean
  /** Source node ids, when the source publishes topology (City NODE_FROM / NODE_TO). */
  fromNode?: string
  toNode?: string
}

/** Coordinates closer than ~0.1 m share a node when the source has no node ids. */
const SNAP_DECIMALS = 6

function isLngLat(c: unknown): c is LngLat {
  return (
    Array.isArray(c) &&
    c.length >= 2 &&
    Number.isFinite(c[0]) &&
    Number.isFinite(c[1]) &&
    Math.abs(c[0] as number) <= 180 &&
    Math.abs(c[1] as number) <= 90
  )
}

/** Validates a LineString coordinate array. Returns null when unusable. */
export function cleanLine(coordinates: unknown): LngLat[] | null {
  if (!Array.isArray(coordinates)) return null
  const out: LngLat[] = []
  for (const c of coordinates) {
    if (!isLngLat(c)) return null
    const prev = out[out.length - 1]
    if (!prev || prev[0] !== c[0] || prev[1] !== c[1]) out.push([c[0], c[1]])
  }
  return out.length >= 2 ? out : null
}

export function snapKey([lng, lat]: LngLat): string {
  return `${lng.toFixed(SNAP_DECIMALS)},${lat.toFixed(SNAP_DECIMALS)}`
}

/** Deterministic id from geometry, for sources without their own ids. */
export function geometryId(line: LngLat[]): string {
  const text = `${snapKey(line[0])}|${snapKey(line[line.length - 1])}|${line.length}`
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return `g${(h >>> 0).toString(36)}`
}

/**
 * Builds a road graph from lines: each line is an edge, and its end points
 * become nodes. Lines sharing an end point (or a source node id) share a node.
 * Invalid geometry is skipped and counted, never guessed.
 */
export function graphFromLines(lines: RoadLineInput[], serviceAreaId: string, source: RoadDataSource): RoadNetwork {
  const nodes = new Map<string, RoadNode>()
  const segments = new Map<string, RoadSegment>()
  let skipped = 0

  const node = (key: string, position: LngLat): RoadNode => {
    let n = nodes.get(key)
    if (!n) {
      n = { id: key, position, segmentIds: [] }
      nodes.set(key, n)
    }
    return n
  }

  for (const input of lines) {
    const geometry = cleanLine(input.coordinates)
    if (!geometry) {
      skipped++
      continue
    }
    let id = input.id ?? geometryId(geometry)
    // Keep ids unique even if a source repeats one.
    for (let n = 2; segments.has(id); n++) id = `${input.id ?? geometryId(geometry)}~${n}`

    const start = geometry[0]
    const end = geometry[geometry.length - 1]
    const from = node(input.fromNode ? `n${input.fromNode}` : `p${snapKey(start)}`, start)
    const to = node(input.toNode ? `n${input.toNode}` : `p${snapKey(end)}`, end)

    segments.set(id, {
      id,
      name: input.name,
      fromNodeId: from.id,
      toNodeId: to.id,
      geometry,
      lengthMeters: length(lineString(geometry), { units: 'meters' }),
      roadClass: input.roadClass,
      sourceClass: input.sourceClass,
      oneway: input.oneway,
      lanes: input.lanes,
      required: input.required,
    })
    from.segmentIds.push(id)
    to.segmentIds.push(id)
  }

  return { source, serviceAreaId, nodes, segments, loadedAt: new Date().toISOString(), skippedFeatures: skipped }
}
