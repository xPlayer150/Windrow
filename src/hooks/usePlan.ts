import { useMemo } from 'react'
import { useDebouncedValue } from './useDebouncedValue'
import { BASELINE_PLAN_PARAMS, planRoutes } from '../algorithms/assignment/greedy'
import type { ScoringResult } from '../algorithms/priority/score'
import type { RoadNetwork } from '../types/geo'
import type { OperationConfig } from '../types/operation'
import type { ClearingPlan } from '../types/plan'
import { normalizeStreetName } from '../utils/streetNames'
import { adjustPlowsForSnow, planPriorityMap } from '../algorithms/replanning/conditions'

/** Segment ids of roads closed by special instructions, matched by normalized street name. */
export function closedSegmentIds(network: RoadNetwork, closedNames: string[]): Set<string> {
  const wanted = new Set(closedNames.map(normalizeStreetName))
  const out = new Set<string>()
  if (wanted.size === 0) return out
  for (const s of network.segments.values()) if (s.name && wanted.has(normalizeStreetName(s.name))) out.add(s.id)
  return out
}

/** Simulated snowfall rate the plan assumes, cm/h. The live forecast does not slow plows. */
export const plannedSnowRate = (config: OperationConfig) => (config.simulatedWeather.enabled ? config.simulatedWeather.snowfallCmPerHour : 0)

/**
 * Rebuilds the clearing plan whenever priorities, plows, depots or closures change.
 * Inputs are debounced: dragging a slider or clicking +/- several times rebuilds the plan once,
 * a quarter second after the last change, instead of on every step.
 */
const PLAN_DEBOUNCE_MS = 250

export function usePlan(
  network: RoadNetwork | null,
  scoring: ScoringResult | null,
  config: OperationConfig,
  closedNames: string[],
  strategy: ClearingPlan['strategy'] = 'windrow',
): ClearingPlan | null {
  const deferredScoring = useDebouncedValue(scoring, PLAN_DEBOUNCE_MS)
  const configPlows = useDebouncedValue(config.plows, PLAN_DEBOUNCE_MS)
  const snowRate = plannedSnowRate(config)
  const plows = useMemo(() => adjustPlowsForSnow(configPlows, snowRate), [configPlows, snowRate])
  const depots = useDebouncedValue(config.depots, PLAN_DEBOUNCE_MS)
  const closedKey = [...new Set(closedNames)].sort().join('|')

  return useMemo(() => {
    if (!network || !deferredScoring) return null
    return planRoutes({
      network,
      priority: planPriorityMap(deferredScoring),
      plows,
      depots,
      closedSegmentIds: closedSegmentIds(network, closedKey ? closedKey.split('|') : []),
      strategy,
      params: strategy === 'baseline' ? BASELINE_PLAN_PARAMS : undefined,
    })
  }, [network, deferredScoring, plows, depots, closedKey, strategy])
}
