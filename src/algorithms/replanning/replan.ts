import type { Depot, SnowplowConfig } from '../../types/fleet'
import type { LngLat, RoadNetwork } from '../../types/geo'
import type { ClearingPlan, RouteStep, VehicleRoute } from '../../types/plan'
import { planRoutes } from '../assignment/greedy'

/**
 * Rolling-horizon replanning.
 *
 * When something changes mid-operation, Windrow does not start over. At minute t:
 *
 *   1. Work already done is fixed. Every step that ended by t stays in the plan unchanged.
 *   2. A plow keeps the step it is on (it can't vanish mid-block), unless it was just taken
 *      out of service, in which case it stops where it is and that step is dropped.
 *   3. Every required segment not yet cleared or in progress, and not closed, goes back into
 *      the pool with its new priority.
 *   4. The planner rebuilds routes for the plows still in service, each starting where its
 *      current step ends, at the minute it ends.
 *   5. The old and new plans are compared so the change can be explained.
 *
 * Pure function: same inputs, same plan.
 */

export interface ReplanInput {
  network: RoadNetwork
  previous: ClearingPlan
  /** Simulated minute of the incident. */
  atMin: number
  /** Operational priority per segment, after the incident. */
  priority: ReadonlyMap<string, number>
  /** Plows after the incident; `available: false` takes a plow out of service. Speeds already adjusted for snow. */
  plows: SnowplowConfig[]
  depots: Depot[]
  closedSegmentIds: ReadonlySet<string>
  /** Where each plow is at `atMin` (from the simulation), used for plows that stop. */
  positions?: ReadonlyMap<string, LngLat>
}

export interface PlowHandoff {
  plowId: string
  /** Segments it had cleared before it stopped. */
  clearedCount: number
  /** Segments it still had planned, now given to other plows: plowId to count. */
  handedTo: Map<string, number>
  /** Its planned segments no other plow can take. */
  dropped: number
}

export interface ReplanDiff {
  atMin: number
  /** Segments cleared by `atMin`; kept as done. */
  keptCleared: number
  /** Segments being cleared at `atMin`; plows finish them. */
  inProgress: number
  /** Required segments still to clear after the replan. */
  remaining: number
  /** Remaining segments that moved to a different plow. */
  reassigned: number
  /** Segments that were planned and are now closed. */
  droppedClosed: string[]
  /** Segments the new plan can't reach. */
  unreachable: number
  /** Segments the previous plan couldn't reach. */
  unreachableBefore: number
  stopped: PlowHandoff[]
  /** Plows back in service. */
  resumed: string[]
  plowsInService: number
  completionBefore: number
  completionAfter: number
  /** First planned start of each prioritized segment, before and after (minutes). */
  firstStart: (ids: Iterable<string>) => { before: number | null; after: number | null }
}

export interface ReplanResult {
  plan: ClearingPlan
  diff: ReplanDiff
}

const isService = (s: RouteStep) => s.kind === 'service'

/** Planned plow for each segment cleared after `atMin` (not done, not in progress). */
function futureOwners(plan: ClearingPlan, atMin: number): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of plan.routes) for (const s of r.steps) if (isService(s) && s.startMin > atMin) out.set(s.segmentId, r.plowId)
  return out
}

function serviceStarts(plan: ClearingPlan): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of plan.routes) for (const s of r.steps) if (isService(s)) out.set(s.segmentId, s.startMin)
  return out
}

function totalsOf(routes: VehicleRoute[]) {
  const serviceDistanceM = routes.reduce((s, r) => s + r.serviceDistanceM, 0)
  const deadheadDistanceM = routes.reduce((s, r) => s + r.deadheadDistanceM, 0)
  const working = routes.filter((r) => r.stoppedAtMin === undefined || r.steps.length > 0)
  const workloads = working.map((r) => r.returnMin)
  const meanLoad = workloads.length ? workloads.reduce((a, b) => a + b, 0) / workloads.length : 0
  const totalWork = workloads.reduce((a, b) => a + b, 0)
  return {
    serviceDistanceM,
    deadheadDistanceM,
    completionMin: Math.max(0, ...routes.map((r) => r.clearingDoneMin)),
    utilization: totalWork > 0 ? routes.reduce((s, r) => s + r.serviceMin, 0) / totalWork : 0,
    imbalance: meanLoad > 0 ? Math.max(...workloads) / meanLoad : 1,
  }
}

/** Rebuilds a route's totals from its steps. */
function rebuild(base: VehicleRoute, steps: RouteStep[], priority: ReadonlyMap<string, number>): VehicleRoute {
  const r: VehicleRoute = { ...base, steps, servicedSegmentIds: [], serviceDistanceM: 0, deadheadDistanceM: 0, serviceMin: 0, deadheadMin: 0, clearingDoneMin: 0, returnMin: 0, priorityServed: 0 }
  for (const s of steps) {
    const dur = s.endMin - s.startMin
    if (isService(s)) {
      r.servicedSegmentIds.push(s.segmentId)
      r.serviceDistanceM += s.lengthM
      r.serviceMin += dur
      r.clearingDoneMin = s.endMin
      r.priorityServed += priority.get(s.segmentId) ?? 0
    } else {
      r.deadheadDistanceM += s.lengthM
      r.deadheadMin += dur
    }
  }
  r.returnMin = steps.length ? steps[steps.length - 1].endMin : 0
  return r
}

export function replanAt(input: ReplanInput): ReplanResult {
  const { network, previous, atMin, priority, closedSegmentIds: closed } = input
  const plowById = new Map(input.plows.map((p) => [p.id, p]))
  const prevById = new Map(previous.routes.map((r) => [r.plowId, r]))

  const fixed = new Map<string, RouteStep[]>()
  const starts = new Map<string, { nodeId: string; clockMin: number }>()
  const stoppedRoutes: VehicleRoute[] = []
  const stopped: PlowHandoff[] = []
  const resumed: string[] = []
  let inProgress = 0

  for (const r of previous.routes) {
    const plow = plowById.get(r.plowId)
    const done = r.steps.filter((s) => s.endMin <= atMin)
    const current = r.steps.find((s) => s.startMin <= atMin && s.endMin > atMin)
    const wasStopped = r.stoppedAtMin !== undefined

    if (!plow || !plow.available) {
      if (wasStopped) {
        stoppedRoutes.push(r)
        continue
      }
      // Out of service now: keep what it finished, stop where it is.
      const last = done[done.length - 1]
      const node = network.nodes.get(last ? last.toNode : r.depotNodeId)
      const route = rebuild(r, done, priority)
      route.stoppedAtMin = atMin
      route.returnMin = atMin
      route.stoppedPosition = input.positions?.get(r.plowId) ?? node?.position
      stoppedRoutes.push(route)
      stopped.push({ plowId: r.plowId, clearedCount: route.servicedSegmentIds.length, handedTo: new Map(), dropped: 0 })
      continue
    }

    const prefix = wasStopped ? r.steps : current ? [...done, current] : done
    if (current && isService(current)) inProgress++
    if (wasStopped) resumed.push(r.plowId)
    const last = prefix[prefix.length - 1]
    fixed.set(r.plowId, prefix)
    starts.set(r.plowId, { nodeId: last ? last.toNode : r.depotNodeId, clockMin: Math.max(atMin, last && !wasStopped ? last.endMin : atMin) })
  }
  // Plows that had no route (they were out of service at Start) begin at their depot now.
  for (const p of input.plows) {
    if (p.available && !prevById.has(p.id)) {
      resumed.push(p.id)
      starts.set(p.id, { nodeId: '', clockMin: atMin })
    }
  }

  // Done or in progress: never planned again.
  const cleared = new Set<string>()
  for (const steps of fixed.values()) for (const s of steps) if (isService(s)) cleared.add(s.segmentId)
  for (const r of stoppedRoutes) for (const id of r.servicedSegmentIds) cleared.add(id)
  let keptCleared = 0
  for (const r of previous.routes) for (const s of r.steps) if (isService(s) && s.endMin <= atMin) keptCleared++

  const inService = input.plows.filter((p) => p.available)
  const next = planRoutes({
    network,
    priority,
    plows: inService,
    depots: input.depots,
    closedSegmentIds: closed,
    clearedSegmentIds: cleared,
    params: previous.params,
    strategy: previous.strategy,
    starts,
  })

  const routes: VehicleRoute[] = []
  for (const cont of next.routes) {
    const base = prevById.get(cont.plowId) ?? cont
    const steps = [...(fixed.get(cont.plowId) ?? []), ...cont.steps]
    const route = rebuild({ ...base, depotId: cont.depotId, depotNodeId: cont.depotNodeId }, steps, priority)
    delete route.stoppedAtMin
    delete route.stoppedPosition
    routes.push(route)
  }
  routes.push(...stoppedRoutes)
  const order = new Map(input.plows.map((p, i) => [p.id, i]))
  routes.sort((a, b) => (order.get(a.plowId) ?? 99) - (order.get(b.plowId) ?? 99))

  // Required segments, closed ones and coverage over the whole operation.
  let required = 0
  let totalOp = 0
  const closedRequired: string[] = []
  for (const s of network.segments.values()) {
    if (!s.required) continue
    required++
    if (closed.has(s.id) && !cleared.has(s.id)) closedRequired.push(s.id)
    else totalOp += priority.get(s.id) ?? 0
  }
  const assignedOp = routes.reduce((s, r) => s + r.priorityServed, 0)
  const t = totalsOf(routes)
  const plan: ClearingPlan = {
    strategy: previous.strategy,
    routes,
    unassigned: next.unassigned,
    closedSegmentIds: closedRequired.sort(),
    params: previous.params,
    revision: (previous.revision ?? 0) + 1,
    totals: {
      requiredSegments: required,
      assignedSegments: routes.reduce((s, r) => s + r.servicedSegmentIds.length, 0),
      ...t,
      priorityCoverage: totalOp > 0 ? Math.min(1, assignedOp / totalOp) : 1,
    },
  }

  // Compare old and new futures.
  const before = futureOwners(previous, atMin)
  const after = futureOwners(plan, atMin)
  let reassigned = 0
  for (const [id, owner] of after) if (before.has(id) && before.get(id) !== owner) reassigned++
  const droppedClosed = [...before.keys()].filter((id) => closed.has(id)).sort()
  for (const h of stopped) {
    for (const [id, owner] of before) {
      if (owner !== h.plowId) continue
      const to = after.get(id)
      if (to) h.handedTo.set(to, (h.handedTo.get(to) ?? 0) + 1)
      else h.dropped++
    }
  }
  const startsBefore = serviceStarts(previous)
  const startsAfter = serviceStarts(plan)
  const firstStart = (ids: Iterable<string>) => {
    let b: number | null = null
    let a: number | null = null
    for (const id of ids) {
      const x = startsBefore.get(id)
      const y = startsAfter.get(id)
      if (x !== undefined && x > atMin) b = b === null ? x : Math.min(b, x)
      if (y !== undefined && y > atMin) a = a === null ? y : Math.min(a, y)
    }
    return { before: b, after: a }
  }

  return {
    plan,
    diff: {
      atMin,
      keptCleared,
      inProgress,
      remaining: after.size,
      reassigned,
      droppedClosed,
      unreachable: next.unassigned.length,
      unreachableBefore: previous.unassigned.length,
      stopped,
      resumed,
      plowsInService: inService.length,
      completionBefore: previous.totals.completionMin,
      completionAfter: plan.totals.completionMin,
      firstStart,
    },
  }
}
