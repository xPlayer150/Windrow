import { useDeferredValue, useMemo } from 'react'
import { scoreNetwork, type ScoringResult } from '../algorithms/priority/score'
import { conditionsFromForecast, conditionsFromSimulation, weatherUrgency } from '../algorithms/priority/urgency'
import type { Facility, RoadNetwork } from '../types/geo'
import type { OperationConfig } from '../types/operation'
import type { BusStop } from '../types/transit'
import type { SegmentTransit } from '../algorithms/transit/matchRoutes'
import type { WeatherLoadState } from '../types/weather'

export interface PriorityState {
  result: ScoringResult | null
  urgency: number
  urgencySource: 'forecast' | 'simulated' | 'none'
}

/**
 * Runs the priority engine whenever its inputs change. Weight changes are
 * deferred so the sliders stay responsive while thousands of segments rescore.
 */
export function usePriorities(
  network: RoadNetwork | null,
  config: OperationConfig,
  weather: WeatherLoadState,
  facilities: Facility[] | null,
  stops: BusStop[] | null,
  segmentTransit: Map<string, SegmentTransit> | null = null,
): PriorityState {
  const weights = useDeferredValue(config.weights)
  const lambda = useDeferredValue(config.weatherInfluence)

  const conditions = config.simulatedWeather.enabled
    ? conditionsFromSimulation(config.simulatedWeather)
    : weather.status === 'ready'
      ? conditionsFromForecast(weather.forecast)
      : null
  const urgency = weatherUrgency(conditions)
  const urgencySource = conditions?.source ?? 'none'

  const prioritizedKey = config.instructions
    .filter((i) => i.kind === 'prioritize_segment')
    .map((i) => i.target)
    .join('|')

  // Stable key so the area list doesn't rescore on every render.
  const areaKey = JSON.stringify(config.instructions.filter((i) => i.kind === 'focus_area' && i.area).map((i) => i.area))

  const result = useMemo(
    () =>
      network
        ? scoreNetwork(network, {
            weights,
            lambda,
            urgency,
            facilities,
            stops,
            segmentTransit,
            prioritizedNames: prioritizedKey ? prioritizedKey.split('|') : [],
            priorityAreas: JSON.parse(areaKey),
          })
        : null,
    [network, weights, lambda, urgency, facilities, stops, segmentTransit, prioritizedKey, areaKey],
  )

  return { result, urgency, urgencySource }
}
