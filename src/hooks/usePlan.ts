import { useDeferredValue, useMemo } from 'react'
import { planRoutes } from '../algorithms/assignment/greedy'
import type { ScoringResult } from '../algorithms/priority/score'
import type { RoadNetwork } from '../types/geo'
import type { OperationConfig } from '../types/operation'
import type { ClearingPlan } from '../types/plan'
import { normalizeStreetName } from '../utils/streetNames'

/** Segment ids of roads closed by special instructions, matched by normalized street name. */
export function closedSegmentIds(network: RoadNetwork, closedNames: string[]): Set<string> {
  const wanted = new Set(closedNames.map(normalizeStreetName))
  const out = new Set<string>()
  if (wanted.size === 0) return out
  for (const s of network.segments.values()) if (s.name && wanted.has(normalizeStreetName(s.name))) out.add(s.id)
  return out
}

/**
 * Rebuilds the clearing plan whenever priorities, plows, depots or closures change.
 * Inputs are deferred so typing and slider drags stay responsive while it runs.
 */
export function usePlan(network: RoadNetwork | null, scoring: ScoringResult | null, config: OperationConfig, closedNames: string[]): ClearingPlan | null {
  const deferredScoring = useDeferredValue(scoring)
  const plows = useDeferredValue(config.plows)
  const depots = useDeferredValue(config.depots)
  const closedKey = [...new Set(closedNames)].sort().join('|')

  return useMemo(() => {
    if (!network || !deferredScoring) return null
    const priority = new Map<string, number>()
    // A "prioritize" instruction lifts the segment above every scored road.
    for (const [id, p] of deferredScoring.priorities) priority.set(id, p.override ? Math.max(p.operationalPriority, 1) + 1 : p.operationalPriority)
    return planRoutes({
      network,
      priority,
      plows,
      depots,
      closedSegmentIds: closedSegmentIds(network, closedKey ? closedKey.split('|') : []),
    })
  }, [network, deferredScoring, plows, depots, closedKey])
}
