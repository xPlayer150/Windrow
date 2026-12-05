import type { Depot, SnowplowConfig } from './fleet'
import type { LngLat } from './geo'
import type { PriorityWeights } from './priority'
import type { SimulatedWeather } from './weather'

export type InstructionKind =
  | 'close_road'
  | 'prioritize_segment'
  | 'focus_area'
  | 'prioritize_facility'
  | 'plow_unavailable'

export interface SpecialInstruction {
  id: string
  kind: InstructionKind
  /** Segment id, plow id, facility id or free-text place, depending on kind. */
  target: string
  note: string
  createdAt: string
  /** For a map-picked focus area: its centre and radius. */
  area?: { center: LngLat; radiusM: number }
}

export interface OperationConfig {
  serviceAreaId: string
  plows: SnowplowConfig[]
  depots: Depot[]
  weights: PriorityWeights
  /** lambda in OP_i = P_i(1 + lambda U_i). */
  weatherInfluence: number
  instructions: SpecialInstruction[]
  simulatedWeather: SimulatedWeather
}

export type IncidentKind =
  | 'road_closure'
  | 'road_reopened'
  | 'plow_unavailable'
  | 'plow_returned'
  | 'snowfall_increase'
  | 'snowfall_decrease'
  | 'priority_change'

/** Something that changed mid-operation and caused a replan. */
export interface Incident {
  id: string
  kind: IncidentKind
  /** Simulated minute it happened. */
  createdAtMin: number
  /** Road name or area label. */
  target?: string
  plowId?: string
  /** Focus-area instruction id, for area priorities. */
  areaId?: string
  /** Snowfall before and after, cm/h. */
  fromValue?: number
  toValue?: number
  description: string
}

/** One mid-run replan: what happened and why the plan changed. */
export interface ReplanRecord {
  revision: number
  atMin: number
  incidents: Incident[]
  explanation: string[]
}

export interface Assignment {
  plowId: string
  /** Required segments to service, in planned order. */
  segmentIds: string[]
  /** Full traversal including deadhead legs between serviced segments. */
  routeSegmentIds: string[]
  serviceDistanceM: number
  deadheadDistanceM: number
  estimatedDurationMin: number
}

export interface OperationPlan {
  id: string
  strategy: 'windrow' | 'baseline'
  createdAtMin: number
  assignments: Assignment[]
  /** Explanations of what changed relative to the previous plan, if any. */
  changeLog: string[]
}
