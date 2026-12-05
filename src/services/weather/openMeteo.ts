import type { WeatherForecast, WeatherSample } from '../../types/weather'

/**
 * Open-Meteo forecast API (https://open-meteo.com/en/docs). Free, no API key.
 * Requests current conditions plus the next 24 hours at the service area's centre.
 * Missing values stay null; nothing is filled in.
 */
const ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
export const VARIABLES = ['temperature_2m', 'snowfall', 'snow_depth', 'precipitation', 'wind_speed_10m', 'weather_code'] as const
const TIMEZONE = 'America/Toronto'
const FORECAST_HOURS = 24
/** Forecasts are reused for this long per location (Open-Meteo updates hourly). */
export const CACHE_TTL_MS = 10 * 60 * 1000
const TIMEOUT_MS = 15_000

type Variable = (typeof VARIABLES)[number]
type Series = Partial<Record<Variable, (number | null)[]>> & { time: string[] }
type Current = Partial<Record<Variable, number | null>> & { time: string }

interface OpenMeteoResponse {
  latitude: number
  longitude: number
  timezone: string
  current?: Current
  hourly?: Series
  error?: boolean
  reason?: string
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function sample(time: string, get: (v: Variable) => unknown): WeatherSample {
  return {
    time,
    temperatureC: num(get('temperature_2m')),
    snowfallCm: num(get('snowfall')),
    snowDepthM: num(get('snow_depth')),
    precipitationMm: num(get('precipitation')),
    windSpeedKmh: num(get('wind_speed_10m')),
    weatherCode: num(get('weather_code')),
  }
}

export function buildForecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current: VARIABLES.join(','),
    hourly: VARIABLES.join(','),
    forecast_hours: String(FORECAST_HOURS),
    timezone: TIMEZONE,
    wind_speed_unit: 'kmh',
  })
  return `${ENDPOINT}?${params}`
}

/** Turns a raw Open-Meteo response into a forecast. Throws on an error body or a missing time axis. */
export function parseForecast(data: OpenMeteoResponse, fetchedAt = new Date().toISOString()): WeatherForecast {
  if (data.error) throw new Error(`Open-Meteo error: ${data.reason ?? 'unknown reason'}`)
  if (!data.current?.time || !Array.isArray(data.hourly?.time)) throw new Error('Open-Meteo response is missing current or hourly data')
  const hourlyData = data.hourly
  const hourly = hourlyData.time.map((time, i) => sample(time, (v) => hourlyData[v]?.[i]))
  const current = data.current
  const missing = VARIABLES.filter((v) => num(current[v]) === null && !(hourlyData[v] ?? []).some((x) => num(x) !== null))
  return {
    source: 'open-meteo',
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone,
    current: sample(current.time, (v) => current[v]),
    hourly,
    fetchedAt,
    missing,
    fromCache: false,
  }
}

const cache = new Map<string, { at: number; forecast: WeatherForecast }>()

/** Clears the in-memory forecast cache (tests, or a forced refresh). */
export function clearForecastCache(): void {
  cache.clear()
}

/**
 * Fetches current and next-24-hour conditions. Reuses a forecast for the same point
 * for CACHE_TTL_MS unless `force` is set. Times out after 15 s.
 */
export async function fetchForecast(latitude: number, longitude: number, signal?: AbortSignal, force = false): Promise<WeatherForecast> {
  const url = buildForecastUrl(latitude, longitude)
  const hit = cache.get(url)
  if (!force && hit && Date.now() - hit.at < CACHE_TTL_MS) return { ...hit.forecast, fromCache: true }

  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout }).catch((e: unknown) => {
    if (timeout.aborted) throw new Error('Open-Meteo did not respond within 15 s')
    throw e
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as OpenMeteoResponse | null
    throw new Error(`Open-Meteo returned HTTP ${response.status}${body?.reason ? `: ${body.reason}` : ''}`)
  }
  const forecast = parseForecast((await response.json()) as OpenMeteoResponse)
  cache.set(url, { at: Date.now(), forecast })
  return forecast
}
