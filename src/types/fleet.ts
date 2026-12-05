import type { LngLat } from './geo'

export interface Depot {
  id: string
  name: string
  position: LngLat
  /** True for a demo default that does not represent a real municipal yard. */
  isSample: boolean
}

export type SnowplowStatus = 'idle' | 'en_route' | 'clearing' | 'delayed' | 'unavailable'

/** Static, coordinator-configured description of a plow. */
export interface SnowplowConfig {
  id: string
  label: string
  depotId: string
  available: boolean
  /** Plowing speed while clearing, km/h. */
  clearingSpeedKmh: number
  /** Deadhead travel speed when not clearing, km/h. */
  travelSpeedKmh: number
}

/** Live state of a plow during a simulated operation. */
export interface SnowplowState {
  id: string
  status: SnowplowStatus
  position: LngLat
  assignedSegmentIds: string[]
  completedSegmentIds: string[]
  /** Ordered path as a list of segment ids, including deadhead travel. */
  routeSegmentIds: string[]
  completionPct: number
  /** Simulated minutes from operation start. */
  estimatedCompletionMin: number | null
}
