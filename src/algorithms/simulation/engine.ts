import type { LngLat, RoadNetwork } from '../../types/geo'
import type { ClearingPlan, RouteStep } from '../../types/plan'
import { stepGeometry } from '../routing/routeGeometry'

/**
 * Simulation engine: a pure function of the plan and a simulated clock.
 *
 * The clearing plan already fixes when every step starts and ends, so the state of the fleet
 * at minute t is fully determined by (network, plan, t). Nothing here reads wall-clock time,
 * random numbers or React state, which makes every run reproducible: the same plan and the
 * same clock always give the same positions, statuses and cleared roads.
 *
 * Positions are simulated from the plan. They are not GPS readings and do not track any
 * real vehicle.
 */

export type VehicleStatus = 'waiting' | 'travelling' | 'clearing' | 'returning' | 'done' | 'unavailable'

export const VEHICLE_STATUS_LABEL: Record<VehicleStatus, string> = {
  waiting: 'Waiting',
  travelling: 'Travelling',
  clearing: 'Clearing',
  returning: 'Returning to depot',
  done: 'Done',
  unavailable: 'Out of service',
}

interface PreparedStep {
  step: RouteStep
  geometry: LngLat[]
  /** Cumulative planar length along `geometry`, 0..total, used to interpolate positions. */
  cumulative: number[]
}

interface PreparedRoute {
  plowId: string
  startPosition: LngLat
  steps: PreparedStep[]
  serviceMin: number
  clearingDoneMin: number
  returnMin: number
  assignedSegmentIds: string[]
  stoppedAtMin?: number
  stoppedPosition?: LngLat
}

export interface PreparedSimulation {
  plan: ClearingPlan
  network: RoadNetwork
  routes: PreparedRoute[]
  /** When the last plow is back at its depot; the simulation ends here. */
  endMin: number
  /** When the last assigned segment is cleared. */
  clearingDoneMin: number
  totalAssigned: number
  totalAssignedLengthM: number
}

export interface VehicleSnapshot {
  plowId: string
  status: VehicleStatus
  /** Simulated position on the road graph (not GPS). */
  position: LngLat
  /** Segment the plow is on, if any. */
  segmentId: string | null
  assignedCount: number
  clearedCount: number
  /** Share of this plow's clearing work done, 0 to 1 (time-weighted, includes the segment in progress). */
  completion: number
  /** Planned minute this plow finishes its last segment. */
  clearingDoneMin: number
  /** Planned minute this plow is back at its depot. */
  returnMin: number
}

export interface PartialClear {
  segmentId: string
  plowId: string
  /** The cleared part of the segment, from where the plow entered to where it is now. */
  line: LngLat[]
}

export interface SimulationSnapshot {
  clockMin: number
  vehicles: VehicleSnapshot[]
  clearedSegmentIds: ReadonlySet<string>
  inProgress: PartialClear[]
  clearedCount: number
  totalAssigned: number
  clearedLengthM: number
  totalAssignedLengthM: number
  /** Planned minute the last segment is cleared. */
  clearingDoneMin: number
  /** Minute the run ends (all plows back at their depots). */
  endMin: number
  complete: boolean
}

function planarCumulative(geom: LngLat[]): number[] {
  const out = [0]
  const k = Math.cos(((geom[0]?.[1] ?? 0) * Math.PI) / 180)
  for (let i = 1; i < geom.length; i++) {
    const dx = (geom[i][0] - geom[i - 1][0]) * k
    const dy = geom[i][1] - geom[i - 1][1]
    out.push(out[i - 1] + Math.hypot(dx, dy))
  }
  return out
}

/** Point at `fraction` (0..1) along a polyline, plus the part of the line up to it. */
function along(p: PreparedStep, fraction: number): { point: LngLat; upTo: LngLat[] } {
  const g = p.geometry
  const total = p.cumulative[p.cumulative.length - 1]
  if (g.length === 0) return { point: [0, 0], upTo: [] }
  if (total === 0 || fraction <= 0) return { point: g[0], upTo: [g[0]] }
  if (fraction >= 1) return { point: g[g.length - 1], upTo: g }
  const target = fraction * total
  let i = 1
  while (i < g.length - 1 && p.cumulative[i] < target) i++
  const a = p.cumulative[i - 1]
  const b = p.cumulative[i]
  const t = b > a ? (target - a) / (b - a) : 0
  const point: LngLat = [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t]
  return { point, upTo: [...g.slice(0, i), point] }
}

/** Precomputes oriented geometry for every step. Call once per plan. */
export function prepareSimulation(network: RoadNetwork, plan: ClearingPlan): PreparedSimulation {
  let totalAssignedLengthM = 0
  const routes: PreparedRoute[] = plan.routes.map((r) => {
    const node = network.nodes.get(r.depotNodeId)
    const steps = r.steps.map((step) => {
      const geometry = stepGeometry(network, step)
      return { step, geometry, cumulative: planarCumulative(geometry) }
    })
    for (const s of r.steps) if (s.kind === 'service') totalAssignedLengthM += s.lengthM
    return {
      plowId: r.plowId,
      startPosition: node?.position ?? steps[0]?.geometry[0] ?? [0, 0],
      steps,
      serviceMin: r.serviceMin,
      clearingDoneMin: r.clearingDoneMin,
      returnMin: r.returnMin,
      assignedSegmentIds: r.servicedSegmentIds,
      stoppedAtMin: r.stoppedAtMin,
      stoppedPosition: r.stoppedPosition,
    }
  })
  return {
    plan,
    network,
    routes,
    endMin: routes.reduce((m, r) => Math.max(m, r.returnMin), 0),
    clearingDoneMin: routes.reduce((m, r) => Math.max(m, r.clearingDoneMin), 0),
    totalAssigned: routes.reduce((n, r) => n + r.assignedSegmentIds.length, 0),
    totalAssignedLengthM,
  }
}

/** Index of the last step with startMin <= t (binary search; steps are in time order). */
function stepIndexAt(steps: PreparedStep[], t: number): number {
  let lo = 0
  let hi = steps.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (steps[mid].step.startMin <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** The state of the whole simulated fleet at simulated minute `clockMin`. */
export function snapshotAt(sim: PreparedSimulation, clockMin: number): SimulationSnapshot {
  const t = Math.max(0, Math.min(clockMin, sim.endMin))
  const cleared = new Set<string>()
  const inProgress: PartialClear[] = []
  let clearedLengthM = 0
  const vehicles: VehicleSnapshot[] = sim.routes.map((r) => {
    let serviceDoneMin = 0
    let clearedCount = 0
    for (const p of r.steps) {
      if (p.step.kind !== 'service' || p.step.endMin > t) continue
      cleared.add(p.step.segmentId)
      clearedLengthM += p.step.lengthM
      serviceDoneMin += p.step.endMin - p.step.startMin
      clearedCount++
    }

    const i = stepIndexAt(r.steps, t)
    const base = { plowId: r.plowId, assignedCount: r.assignedSegmentIds.length, clearedCount, clearingDoneMin: r.clearingDoneMin, returnMin: r.returnMin }
    if (r.stoppedAtMin !== undefined && t >= r.stoppedAtMin) {
      return { ...base, status: 'unavailable' as const, position: r.stoppedPosition ?? r.startPosition, segmentId: null, completion: 1 }
    }
    if (r.steps.length === 0 || i < 0) {
      return { ...base, status: 'waiting' as const, position: r.startPosition, segmentId: null, completion: r.assignedSegmentIds.length ? 0 : 1 }
    }
    const p = r.steps[i]
    if (t >= r.returnMin) {
      return { ...base, status: 'done' as const, position: r.startPosition, segmentId: null, completion: 1 }
    }
    const span = p.step.endMin - p.step.startMin
    const fraction = span > 0 ? Math.min(1, (t - p.step.startMin) / span) : 1
    const { point, upTo } = along(p, fraction)
    if (p.step.kind === 'service' && fraction < 1) {
      serviceDoneMin += t - p.step.startMin
      if (upTo.length >= 2) inProgress.push({ segmentId: p.step.segmentId, plowId: r.plowId, line: upTo })
    }
    const status: VehicleStatus = p.step.kind === 'service' ? 'clearing' : t >= r.clearingDoneMin ? 'returning' : 'travelling'
    const completion = clearedCount >= r.assignedSegmentIds.length || r.serviceMin <= 0 ? 1 : Math.min(1, serviceDoneMin / r.serviceMin)
    return { ...base, status, position: point, segmentId: p.step.segmentId, completion }
  })

  return {
    clockMin: t,
    vehicles,
    clearedSegmentIds: cleared,
    inProgress,
    clearedCount: cleared.size,
    totalAssigned: sim.totalAssigned,
    clearedLengthM,
    totalAssignedLengthM: sim.totalAssignedLengthM,
    clearingDoneMin: sim.clearingDoneMin,
    endMin: sim.endMin,
    complete: t >= sim.endMin,
  }
}
