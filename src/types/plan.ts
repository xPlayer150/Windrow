/** One driven segment in a plow's route. */
export interface RouteStep {
  segmentId: string
  /** Direction driven, as graph node ids. */
  fromNode: string
  toNode: string
  lengthM: number
  /** 'service' clears the segment; 'deadhead' only travels over it. */
  kind: 'service' | 'deadhead'
  /** Minutes from operation start. */
  startMin: number
  endMin: number
}

export interface VehicleRoute {
  plowId: string
  depotId: string
  /** Graph node the depot snapped to. */
  depotNodeId: string
  /** Ordered steps from leaving the depot to returning to it. */
  steps: RouteStep[]
  /** Segments this plow clears, in order. Each segment appears in exactly one route. */
  servicedSegmentIds: string[]
  serviceDistanceM: number
  deadheadDistanceM: number
  serviceMin: number
  deadheadMin: number
  /** Minutes until this plow clears its last segment. */
  clearingDoneMin: number
  /** Minutes until it is back at the depot. */
  returnMin: number
  /** Sum of operational priority over its segments. */
  priorityServed: number
  /** Set when the plow was taken out of service mid-operation: it stops here at this minute. */
  stoppedAtMin?: number
  stoppedPosition?: [number, number]
}

export interface UnassignedSegment {
  segmentId: string
  reason: 'unreachable' | 'no_plows'
}

export interface PlanParameters {
  /** Priority points one minute of deadhead travel costs when choosing the next segment. */
  detourPenaltyPerMin: number
}

export interface ClearingPlan {
  /**
   * 'windrow' balances priority against travel time. 'baseline' is the comparison plan:
   * each plow always goes to the most urgent remaining road, however far away it is.
   */
  strategy: 'windrow' | 'baseline'
  routes: VehicleRoute[]
  unassigned: UnassignedSegment[]
  /** Required segments skipped because a closure blocks them. */
  closedSegmentIds: string[]
  params: PlanParameters
  /** 0 for the plan made at Start; each mid-run replan adds one. */
  revision?: number
  totals: {
    requiredSegments: number
    assignedSegments: number
    serviceDistanceM: number
    deadheadDistanceM: number
    /** Minutes until the last plow clears its last segment. */
    completionMin: number
    /** Share of total operational priority that is assigned, 0 to 1. */
    priorityCoverage: number
    /** Service time over total working time across plows, 0 to 1. */
    utilization: number
    /** Longest plow workload over the mean, 1 means perfectly even. */
    imbalance: number
  }
}
