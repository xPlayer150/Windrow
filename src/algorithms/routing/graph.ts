import type { LngLat, RoadNetwork } from '../../types/geo'
import { localProjection } from '../priority/geometry'

/**
 * Compact adjacency (CSR) form of the road network for shortest-path search.
 *
 * Edges are undirected: the City centreline data flags one-way streets but not
 * their direction, so routing treats every street as two-way. Closed segments
 * are left out entirely, so no path can use them.
 */
export interface RoutingGraph {
  nodeIds: string[]
  nodeIndex: Map<string, number>
  positions: LngLat[]
  /** Edges of node i are edgeTo/edgeSeg/edgeLen[offsets[i] .. offsets[i+1]). */
  offsets: Int32Array
  edgeTo: Int32Array
  edgeSeg: string[]
  edgeLen: Float64Array
  closed: ReadonlySet<string>
}

export function buildRoutingGraph(network: RoadNetwork, closedSegmentIds: ReadonlySet<string> = new Set()): RoutingGraph {
  const nodeIds = [...network.nodes.keys()]
  const nodeIndex = new Map(nodeIds.map((id, i) => [id, i]))
  const positions = nodeIds.map((id) => network.nodes.get(id)!.position)
  const degree = new Int32Array(nodeIds.length)
  const usable: { a: number; b: number; id: string; len: number }[] = []
  for (const s of network.segments.values()) {
    if (closedSegmentIds.has(s.id)) continue
    const a = nodeIndex.get(s.fromNodeId)
    const b = nodeIndex.get(s.toNodeId)
    if (a === undefined || b === undefined) continue
    usable.push({ a, b, id: s.id, len: s.lengthMeters })
    degree[a]++
    if (a !== b) degree[b]++
  }
  const offsets = new Int32Array(nodeIds.length + 1)
  for (let i = 0; i < nodeIds.length; i++) offsets[i + 1] = offsets[i] + degree[i]
  const total = offsets[nodeIds.length]
  const edgeTo = new Int32Array(total)
  const edgeSeg: string[] = new Array(total)
  const edgeLen = new Float64Array(total)
  const fill = offsets.slice(0, nodeIds.length)
  const add = (from: number, to: number, id: string, len: number) => {
    const k = fill[from]++
    edgeTo[k] = to
    edgeSeg[k] = id
    edgeLen[k] = len
  }
  for (const e of usable) {
    add(e.a, e.b, e.id, e.len)
    if (e.a !== e.b) add(e.b, e.a, e.id, e.len)
  }
  return { nodeIds, nodeIndex, positions, offsets, edgeTo, edgeSeg, edgeLen, closed: closedSegmentIds }
}

/** Min-heap of (key, node) pairs for Dijkstra. Stale entries are skipped by the caller. */
class MinHeap {
  private keys: number[] = []
  private vals: number[] = []
  get size() {
    return this.keys.length
  }
  push(key: number, val: number) {
    const { keys, vals } = this
    let i = keys.length
    keys.push(key)
    vals.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      keys[i] = keys[p]
      vals[i] = vals[p]
      i = p
    }
    keys[i] = key
    vals[i] = val
  }
  pop(): [number, number] {
    const { keys, vals } = this
    const topK = keys[0]
    const topV = vals[0]
    const lastK = keys.pop()!
    const lastV = vals.pop()!
    const n = keys.length
    if (n > 0) {
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        if (l >= n) break
        const r = l + 1
        const c = r < n && keys[r] < keys[l] ? r : l
        if (keys[c] >= lastK) break
        keys[i] = keys[c]
        vals[i] = vals[c]
        i = c
      }
      keys[i] = lastK
      vals[i] = lastV
    }
    return [topK, topV]
  }
}

/** Single-source shortest paths in metres. prevEdge[i] is the edge used to reach node i, or -1. */
export interface ShortestPaths {
  source: number
  dist: Float64Array
  prevEdge: Int32Array
  prevNode: Int32Array
}

/**
 * Dijkstra from one node. Edge weights are segment lengths.
 * With `visit`, each node is reported as it is settled (in order of distance); returning true stops
 * the search there. Distances of nodes not yet settled are then upper bounds, not final.
 */
export function dijkstra(g: RoutingGraph, source: number, visit?: (node: number, dist: number) => boolean): ShortestPaths {
  const n = g.nodeIds.length
  const dist = new Float64Array(n).fill(Infinity)
  const prevEdge = new Int32Array(n).fill(-1)
  const prevNode = new Int32Array(n).fill(-1)
  const heap = new MinHeap()
  dist[source] = 0
  heap.push(0, source)
  while (heap.size) {
    const [d, u] = heap.pop()
    if (d > dist[u]) continue
    if (visit && visit(u, d)) break
    for (let k = g.offsets[u]; k < g.offsets[u + 1]; k++) {
      const v = g.edgeTo[k]
      const nd = d + g.edgeLen[k]
      if (nd < dist[v]) {
        dist[v] = nd
        prevEdge[v] = k
        prevNode[v] = u
        heap.push(nd, v)
      }
    }
  }
  return { source, dist, prevEdge, prevNode }
}

/** One traversed edge: the segment and the direction it was driven. */
export interface Traversal {
  segmentId: string
  fromNode: string
  toNode: string
  lengthM: number
}

/** Path from the search source to `target`, as segment traversals in driving order. Null if unreachable. */
export function pathTo(g: RoutingGraph, sp: ShortestPaths, target: number): Traversal[] | null {
  if (!Number.isFinite(sp.dist[target])) return null
  const out: Traversal[] = []
  let v = target
  while (v !== sp.source) {
    const k = sp.prevEdge[v]
    const u = sp.prevNode[v]
    out.push({ segmentId: g.edgeSeg[k], fromNode: g.nodeIds[u], toNode: g.nodeIds[v], lengthM: g.edgeLen[k] })
    v = u
  }
  return out.reverse()
}

/**
 * Graph node nearest to a point, by straight-line distance. Only nodes with at
 * least one open edge count, so a depot never snaps onto an isolated or closed stub.
 */
export function nearestNode(g: RoutingGraph, p: LngLat): number {
  const proj = localProjection(p[1])
  const [px, py] = proj.toXY(p)
  let best = -1
  let bestD = Infinity
  for (let i = 0; i < g.nodeIds.length; i++) {
    if (g.offsets[i + 1] === g.offsets[i]) continue
    const [x, y] = proj.toXY(g.positions[i])
    const d = (x - px) ** 2 + (y - py) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}
