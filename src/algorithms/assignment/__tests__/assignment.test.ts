import { describe, expect, it } from 'vitest'
import { graphFromLines, type RoadLineInput } from '../../graph/fromLines'
import { buildRoutingGraph, dijkstra, nearestNode, pathTo } from '../../routing/graph'
import { planRoutes } from '../greedy'
import type { Depot, SnowplowConfig } from '../../../types/fleet'
import type { LngLat } from '../../../types/geo'
import type { VehicleRoute } from '../../../types/plan'

/**
 * Small sample graph: a 4 × 3 grid of intersections ~100 m apart.
 *
 *   n0 ── n1 ── n2 ── n3
 *   │     │     │     │
 *   n4 ── n5 ── n6 ── n7
 *   │     │     │     │
 *   n8 ── n9 ── n10 ─ n11      plus an isolated street n20 ── n21
 */
const STEP = 0.0012
const pos = (i: number): LngLat => [-79.64 + (i % 4) * STEP, 43.59 - Math.floor(i / 4) * STEP * 0.75]

function street(id: string, a: number, b: number): RoadLineInput {
  return { id, name: `${id} St`, coordinates: [pos(a), pos(b)], roadClass: 'residential', oneway: false, lanes: null, required: true, fromNode: String(a), toNode: String(b) }
}

function sampleNetwork() {
  const lines: RoadLineInput[] = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) lines.push(street(`h${r}${c}`, r * 4 + c, r * 4 + c + 1))
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) lines.push(street(`v${r}${c}`, r * 4 + c, (r + 1) * 4 + c))
  lines.push({ ...street('island', 20, 21), coordinates: [[-79.6, 43.6], [-79.599, 43.6]] })
  return graphFromLines(lines, 'test', 'sample')
}

const depot: Depot = { id: 'd1', name: 'Depot', position: pos(0), isSample: true }
const plow = (n: number, available = true): SnowplowConfig => ({
  id: `plow-${n}`,
  label: `Plow ${n}`,
  depotId: 'd1',
  available,
  clearingSpeedKmh: 20,
  travelSpeedKmh: 35,
})

const net = sampleNetwork()
const segId = (local: string) => [...net.segments.values()].find((s) => s.name === `${local} St`)!.id
const uniformPriority = new Map([...net.segments.keys()].map((id) => [id, 0.3]))

function assertContinuous(r: VehicleRoute) {
  let at = r.depotNodeId
  for (const s of r.steps) {
    expect(s.fromNode).toBe(at)
    at = s.toNode
  }
  expect(at).toBe(r.depotNodeId)
}

describe('routing graph', () => {
  it('finds the shortest path and its length', () => {
    const g = buildRoutingGraph(net)
    const sp = dijkstra(g, g.nodeIndex.get('n0')!)
    const path = pathTo(g, sp, g.nodeIndex.get('n3')!)!
    expect(path.map((t) => t.segmentId)).toEqual([segId('h00'), segId('h01'), segId('h02')])
    expect(sp.dist[g.nodeIndex.get('n3')!]).toBeCloseTo(path.reduce((s, t) => s + t.lengthM, 0), 6)
  })

  it('routes around a closed segment', () => {
    const closed = new Set([segId('h01')])
    const g = buildRoutingGraph(net, closed)
    const sp = dijkstra(g, g.nodeIndex.get('n1')!)
    const path = pathTo(g, sp, g.nodeIndex.get('n2')!)!
    expect(path.map((t) => t.segmentId)).not.toContain(segId('h01'))
    expect(path.length).toBe(3)
  })

  it('reports unreachable nodes as null paths', () => {
    const g = buildRoutingGraph(net)
    const sp = dijkstra(g, g.nodeIndex.get('n0')!)
    expect(pathTo(g, sp, g.nodeIndex.get('n20')!)).toBeNull()
  })

  it('snaps a point to the nearest connected node', () => {
    const g = buildRoutingGraph(net)
    expect(g.nodeIds[nearestNode(g, [pos(5)[0] + 0.0001, pos(5)[1]])]).toBe('n5')
  })
})

describe('greedy assignment', () => {
  const grid = [...net.segments.values()].filter((s) => s.name !== 'island St').map((s) => s.id)

  it('assigns every reachable required segment exactly once', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1), plow(2), plow(3)], depots: [depot] })
    const served = plan.routes.flatMap((r) => r.servicedSegmentIds)
    expect(new Set(served).size).toBe(served.length)
    expect([...served].sort()).toEqual([...grid].sort())
    expect(plan.unassigned).toEqual([{ segmentId: segId('island'), reason: 'unreachable' }])
  })

  it('produces continuous routes that start and end at the depot', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1), plow(2)], depots: [depot] })
    plan.routes.forEach(assertContinuous)
  })

  it('serves the highest priority segment first when detours are free', () => {
    const priority = new Map(uniformPriority).set(segId('h22'), 0.9)
    const plan = planRoutes({ network: net, priority, plows: [plow(1)], depots: [depot], params: { detourPenaltyPerMin: 0 } })
    expect(plan.routes[0].servicedSegmentIds[0]).toBe(segId('h22'))
  })

  it('prefers nearby work when priorities are equal', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1)], depots: [depot] })
    const first = net.segments.get(plan.routes[0].servicedSegmentIds[0])!
    expect([first.fromNodeId, first.toNodeId]).toContain('n0')
  })

  it('never drives or clears a closed segment', () => {
    const closed = new Set([segId('v01'), segId('h11')])
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1), plow(2)], depots: [depot], closedSegmentIds: closed })
    const driven = plan.routes.flatMap((r) => r.steps.map((s) => s.segmentId))
    for (const id of closed) expect(driven).not.toContain(id)
    expect(plan.closedSegmentIds).toEqual([...closed].sort())
  })

  it('splits work across plows without large imbalance', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1), plow(2), plow(3)], depots: [depot] })
    expect(plan.routes.every((r) => r.servicedSegmentIds.length > 0)).toBe(true)
    expect(plan.totals.imbalance).toBeLessThan(1.6)
  })

  it('skips unavailable plows and is deterministic', () => {
    const input = { network: net, priority: uniformPriority, plows: [plow(1), plow(2, false), plow(3)], depots: [depot] }
    const a = planRoutes(input)
    expect(a.routes.map((r) => r.plowId)).toEqual(['plow-1', 'plow-3'])
    expect(planRoutes(input)).toEqual(a)
  })

  it('reports work as unassigned when no plow is available', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1, false)], depots: [depot] })
    expect(plan.routes).toHaveLength(0)
    expect(plan.unassigned.every((u) => u.reason === 'no_plows')).toBe(true)
    expect(plan.totals.priorityCoverage).toBe(0)
  })

  it('estimates time from distance and speed', () => {
    const plan = planRoutes({ network: net, priority: uniformPriority, plows: [plow(1)], depots: [depot] })
    const r = plan.routes[0]
    expect(r.serviceMin).toBeCloseTo((r.serviceDistanceM / 1000 / 20) * 60, 6)
    expect(r.deadheadMin).toBeCloseTo((r.deadheadDistanceM / 1000 / 35) * 60, 6)
    expect(r.returnMin).toBeCloseTo(r.serviceMin + r.deadheadMin, 6)
  })
})
