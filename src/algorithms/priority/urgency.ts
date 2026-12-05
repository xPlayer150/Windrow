import type { SimulatedWeather, WeatherForecast } from '../../types/weather'
import { clamp01 } from './wsm'

/** Inputs to the weather urgency factor U. */
export interface StormConditions {
  /** Snow expected over the next 12 hours, cm. */
  snowNext12hCm: number
  /** Snow already on the ground, cm. */
  snowDepthCm: number
  /** Freezing rain or drizzle expected. */
  freezingPrecipitation: boolean
  /** Wind speed, km/h (drifting snow). */
  windKmh: number
  source: 'forecast' | 'simulated'
}

const FREEZING_CODES = new Set([56, 57, 66, 67])

export function conditionsFromForecast(f: WeatherForecast): StormConditions {
  const next12 = f.hourly.slice(0, 12)
  return {
    snowNext12hCm: next12.reduce((s, h) => s + (h.snowfallCm ?? 0), 0),
    snowDepthCm: (f.current.snowDepthM ?? 0) * 100,
    freezingPrecipitation: next12.some((h) => h.weatherCode !== null && FREEZING_CODES.has(h.weatherCode)),
    // Missing wind counts as calm: urgency is never raised by data we don't have.
    windKmh: f.current.windSpeedKmh ?? 0,
    source: 'forecast',
  }
}

export function conditionsFromSimulation(w: SimulatedWeather): StormConditions {
  return {
    snowNext12hCm: w.snowfallCmPerHour * 12,
    snowDepthCm: w.accumulatedSnowCm,
    freezingPrecipitation: w.temperatureC > -3 && w.temperatureC <= 1 && w.snowfallCmPerHour > 0,
    windKmh: w.windSpeedKmh,
    source: 'simulated',
  }
}

/** Saturation points: at or above these, a factor contributes fully. Planning assumptions. */
export const URGENCY_SATURATION = { snowNext12hCm: 15, snowDepthCm: 20, windKmh: 50 }
export const URGENCY_WEIGHTS = { snowfall: 0.5, depth: 0.25, freezing: 0.15, wind: 0.1 }

/**
 * Weather urgency U ∈ [0, 1]: a weighted blend of incoming snow, snow on the
 * ground, freezing precipitation and wind. Applied equally to every segment;
 * road-level snow is not observed, so U is a storm-wide estimate.
 */
export function weatherUrgency(c: StormConditions | null): number {
  if (!c) return 0
  const s = URGENCY_SATURATION
  const w = URGENCY_WEIGHTS
  return clamp01(
    w.snowfall * clamp01(c.snowNext12hCm / s.snowNext12hCm) +
      w.depth * clamp01(c.snowDepthCm / s.snowDepthCm) +
      w.freezing * (c.freezingPrecipitation ? 1 : 0) +
      // Wind only matters while snow is falling (drifting).
      w.wind * clamp01(c.windKmh / s.windKmh) * (c.snowNext12hCm > 0 ? 1 : 0),
  )
}
