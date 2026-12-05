import type { Depot, SnowplowConfig } from '../../types/fleet'
import type { RoadNetwork } from '../../types/geo'
import type { ClearingPlan, PlanParameters, RouteStep, UnassignedSegment, VehicleRoute } from '../../types/plan'
import { buildRoutingGraph, dijkstra, nearestNode, pathTo, type RoutingGraph, type ShortestPaths } from '../routing/graph'

/**
 * Windrow's assignment heuristic: CARP-inspired greedy list scheduling.
 *
 * The task is a Capacitated Arc Routing Problem (plows must traverse every
 * required street), which is NP-hard. Windrow does not solve it exactly.
 * It builds routes one segment at a time:
 *
 *   1. Required, uncleared, open segments become tasks; each must be cleared once.
 *   2. The plow with the least committed time so far picks next, which keeps
 *      workloads even (list scheduling).
 *   3. From its current position it runs Dijkstra over the open road graph and
 *      scores every remaining task:  score = OP − α · deadheadMinutes
 *      where OP is operational priority and α is the detour penalty.
 *   4. It takes the best-scoring task (ties: higher OP, then segment id), drives the
 *      shortest open path to the nearer end, clears the segment, and repeats.
 *   5. When no tasks remain, each plow drives back to its depot.
 *
 * Deterministic: the same inputs always give the same plan.
 */

/**
 * Default α = 0.1 per minute: a 3-minute detour costs 0.3 points, about the gap between the
 * low and high tiers. On a 1,500-segment test grid with arterial-style priorities this cleared
 * the top tier almost as fast as α = 0.05 while cutting deadhead travel by about 30% (see README).
 */
export const DEFAULT_PLAN_PARAMS: PlanParameters = { detourPenaltyPerMin: 0.1 }

/**
 * Baseline for cost comparison: priority-only dispatch with no route optimization
 * (α = 0). Each plow drives to the most urgent remaining road wherever it is,
 * the way a plain priority list is worked without routing.
 */
export const BASELINE_PLAN_PARAMS: PlanParameters = { detourPenaltyPerMin: 0 }

export interface PlanInput {
  network: RoadNetwork
  /** Operational priority per segment id. Missing scores count as 0. */
  priority: ReadonlyMap<string, number>
  plows: SnowplowConfig[]
  depots: Depot[]
  closedSegmentIds?: ReadonlySet<string>
  clearedSegmentIds?: ReadonlySet<string>
  params?: Partial<PlanParameters>
  strategy?: ClearingPlan['strategy']
  /**
   * Where each plow starts, for replanning mid-operation: a graph node and the minute it is
   * free there. Plows without an entry start at their depot at minute 0.
   */
  starts?: ReadonlyMap<string, { nodeId: string; clockMin: number }>
}

interface Task {
  id: string
  a: number
  b: number
  lengthM: number
  op: number
}

interface Vehicle {
  plow: SnowplowConfig
  depotId: string
  depotNode: number
  node: number
  clock: number
  steps: RouteStep[]
  route: VehicleRoute
  done: boolean
}

const minutes = (meters: number, kmh: number) => (meters / 1000 / kmh) * 60

function pushSteps(v: Vehicle, g: RoutingGraph, sp: ShortestPaths, target: number) {
  const path = pathTo(g, sp, target) ?? []
  for (const t of path) {
    const dur = minutes(t.lengthM, v.plow.travelSpeedKmh)
    v.steps.push({ ...t, kind: 'deadhead', startMin: v.clock, endMin: v.clock + dur })
    v.clock += dur
    v.route.deadheadDistanceM += t.lengthM
    v.route.deadheadMin += dur
  }
  v.node = target
}

export function planRoutes(input: PlanInput): ClearingPlan {
  const params: PlanParameters = { ...DEFAULT_PLAN_PARAMS, ...input.params }
  const closed = input.closedSegmentIds ?? new Set<string>()
  const cleared = input.clearedSegmentIds ?? new Set<string>()
  const g = buildRoutingGraph(input.network, closed)

  // 1. Tasks: required, not yet cleared, not closed.
  const tasks: Task[] = []
  const closedRequired: string[] = []
  for (const s of input.network.segments.values()) {
    if (!s.required || cleared.has(s.id)) continue
    if (closed.has(s.id)) {
      closedRequired.push(s.id)
      continue
    }
    const a = g.nodeIndex.get(s.fromNodeId)
    const b = g.nodeIndex.get(s.toNodeId)
    if (a === undefined || b === undefined) continue
    tasks.push({ id: s.id, a, b, lengthM: s.lengthMeters, op: input.priority.get(s.id) ?? 0 })
  }
  // 2. Priority order: the tie-break order for equal scores.
  tasks.sort((x, y) => y.op - x.op || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
  const totalOp = tasks.reduce((s, t) => s + t.op, 0)

  // 3. Vehicles at their depots.
  const depotById = new Map(input.depots.map((d) => [d.id, d]))
  const vehicles: Vehicle[] = []
  for (const plow of input.plows) {
    if (!plow.available) continue
    const depot = depotById.get(plow.depotId) ?? input.depots[0]
    if (!depot) continue
    const depotNode = nearestNode(g, depot.position)
    if (depotNode < 0) continue
    const route: VehicleRoute = {
      plowId: plow.id,
      depotId: depot.id,
      depotNodeId: g.nodeIds[depotNode],
      steps: [],
      servicedSegmentIds: [],
      serviceDistanceM: 0,
      deadheadDistanceM: 0,
      serviceMin: 0,
      deadheadMin: 0,
      clearingDoneMin: 0,
      returnMin: 0,
      priorityServed: 0,
    }
    const start = input.starts?.get(plow.id)
    const startNode = start ? (g.nodeIndex.get(start.nodeId) ?? depotNode) : depotNode
    const clock = start?.clockMin ?? 0
    vehicles.push({ plow, depotId: depot.id, depotNode, node: startNode, clock, steps: route.steps, route, done: false })
  }

  // 4. Greedy loop. `remaining` keeps priority order; assigned tasks are removed, so none is assigned twice.
  const remaining = new Set(tasks)
  while (remaining.size > 0) {
    let v: Vehicle | null = null
    for (const c of vehicles) if (!c.done && (!v || c.clock < v.clock || (c.clock === v.clock && c.plow.id < v.plow.id))) v = c
    if (!v) break

    const sp = dijkstra(g, v.node)
    let best: Task | null = null
    let bestScore = -Infinity
    let bestEntry = -1
    for (const t of remaining) {
      const da = sp.dist[t.a]
      const db = sp.dist[t.b]
      const d = Math.min(da, db)
      if (!Number.isFinite(d)) continue
      const score = t.op - params.detourPenaltyPerMin * minutes(d, v.plow.travelSpeedKmh)
      if (score > bestScore || (score === bestScore && best && (t.op > best.op || (t.op === best.op && t.id < best.id)))) {
        best = t
        bestScore = score
        bestEntry = da <= db ? t.a : t.b
      }
    }
    if (!best) {
      // Nothing left this plow can reach; others may still reach the rest.
      v.done = true
      continue
    }

    pushSteps(v, g, sp, bestEntry)
    const exit = bestEntry === best.a ? best.b : best.a
    const dur = minutes(best.lengthM, v.plow.clearingSpeedKmh)
    v.steps.push({
      segmentId: best.id,
      fromNode: g.nodeIds[bestEntry],
      toNode: g.nodeIds[exit],
      lengthM: best.lengthM,
      kind: 'service',
      startMin: v.clock,
      endMin: v.clock + dur,
    })
    v.clock += dur
    v.node = exit
    v.route.servicedSegmentIds.push(best.id)
    v.route.serviceDistanceM += best.lengthM
    v.route.serviceMin += dur
    v.route.priorityServed += best.op
    v.route.clearingDoneMin = v.clock
    remaining.delete(best)
  }

  // 5. Return to depot.
  for (const v of vehicles) {
    if (v.node !== v.depotNode) pushSteps(v, g, dijkstra(g, v.node), v.depotNode)
    v.route.returnMin = v.clock
  }

  const unassigned: UnassignedSegment[] = [...remaining].map((t) => ({
    segmentId: t.id,
    reason: vehicles.length === 0 ? 'no_plows' : 'unreachable',
  }))
  const routes = vehicles.map((v) => v.route)
  const serviceDistanceM = routes.reduce((s, r) => s + r.serviceDistanceM, 0)
  const deadheadDistanceM = routes.reduce((s, r) => s + r.deadheadDistanceM, 0)
  const workloads = routes.map((r) => r.returnMin)
  const meanLoad = workloads.length ? workloads.reduce((a, b) => a + b, 0) / workloads.length : 0
  const totalWork = workloads.reduce((a, b) => a + b, 0)
  const assignedOp = routes.reduce((s, r) => s + r.priorityServed, 0)
  return {
    strategy: input.strategy ?? 'windrow',
    routes,
    unassigned,
    closedSegmentIds: closedRequired.sort(),
    params,
    totals: {
      requiredSegments: tasks.length + closedRequired.length,
      assignedSegments: routes.reduce((s, r) => s + r.servicedSegmentIds.length, 0),
      serviceDistanceM,
      deadheadDistanceM,
      completionMin: Math.max(0, ...routes.map((r) => r.clearingDoneMin)),
      priorityCoverage: totalOp > 0 ? assignedOp / totalOp : tasks.length ? 0 : 1,
      utilization: totalWork > 0 ? routes.reduce((s, r) => s + r.serviceMin, 0) / totalWork : 0,
      imbalance: meanLoad > 0 ? Math.max(...workloads) / meanLoad : 1,
    },
  }
}
