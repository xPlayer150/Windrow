import type { Depot, SnowplowConfig } from '../types/fleet'
import type { OperationConfig } from '../types/operation'
import type { SimulatedWeather } from '../types/weather'
import { DEFAULT_WEIGHTS } from '../algorithms/priority/weights'
import { DEFAULT_SERVICE_AREA_ID, getServiceArea } from './serviceAreas'

export const MIN_PLOWS = 1
export const MAX_PLOWS = 12
export const DEFAULT_PLOW_COUNT = 4

/** Typical tandem-axle plow speeds. Planning assumptions, not measured values. */
export const DEFAULT_CLEARING_SPEED_KMH = 20
export const DEFAULT_TRAVEL_SPEED_KMH = 35

/** lambda in OP_i = P_i(1 + lambda U_i). 0.5 lets weather raise priority by up to 50%. */
export const DEFAULT_WEATHER_INFLUENCE = 0.5

export const DEFAULT_SIMULATED_WEATHER: SimulatedWeather = {
  enabled: false,
  snowfallCmPerHour: 2,
  accumulatedSnowCm: 10,
  temperatureC: -6,
  windSpeedKmh: 25,
}

export function plowLabel(index: number): string {
  return `Plow ${String(index + 1).padStart(2, '0')}`
}

export function makePlow(index: number, depotId: string): SnowplowConfig {
  return {
    id: `plow-${index + 1}`,
    label: plowLabel(index),
    depotId,
    available: true,
    clearingSpeedKmh: DEFAULT_CLEARING_SPEED_KMH,
    travelSpeedKmh: DEFAULT_TRAVEL_SPEED_KMH,
  }
}

/** A placeholder depot at the service-area centre. Coordinators should move it. */
export function sampleDepotFor(serviceAreaId: string): Depot {
  const area = getServiceArea(serviceAreaId)
  return {
    id: 'depot-sample-1',
    name: 'Sample depot',
    position: [area.center[1], area.center[0]],
    isSample: true,
  }
}

export function createDefaultConfig(serviceAreaId = DEFAULT_SERVICE_AREA_ID): OperationConfig {
  const depot = sampleDepotFor(serviceAreaId)
  return {
    serviceAreaId,
    depots: [depot],
    plows: Array.from({ length: DEFAULT_PLOW_COUNT }, (_, i) => makePlow(i, depot.id)),
    weights: { ...DEFAULT_WEIGHTS },
    weatherInfluence: DEFAULT_WEATHER_INFLUENCE,
    instructions: [],
    simulatedWeather: { ...DEFAULT_SIMULATED_WEATHER },
  }
}
