import type { SnowplowState } from './fleet'
import type { Incident, OperationPlan } from './operation'

export type SimulationStatus = 'no_plan' | 'ready' | 'running' | 'paused' | 'complete'

export interface SimulationState {
  status: SimulationStatus
  /** Simulated minutes since the operation started. */
  clockMin: number
  /** Simulated minutes advanced per real second. */
  speed: number
  plows: SnowplowState[]
  clearedSegmentIds: Set<string>
  closedSegmentIds: Set<string>
  incidents: Incident[]
  plan: OperationPlan | null
}

export interface PerformanceMetrics {
  strategy: 'windrow' | 'baseline'
  totalDistanceKm: number
  deadheadDistanceKm: number
  completionTimeMin: number
  /** Share of priority-weighted work cleared, 0 to 1. */
  priorityCoverage: number
  /** Share of required segments cleared, 0 to 1. */
  segmentsClearedPct: number
  /** Share of available plow-time spent clearing, 0 to 1. */
  fleetUtilization: number
  /** Estimated from distance and a stated L/100 km assumption. */
  fuelLitres: number | null
}
