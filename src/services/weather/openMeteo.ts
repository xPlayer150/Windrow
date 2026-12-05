import type { WeatherForecast, WeatherSample } from '../../types/weather'

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
const VARIABLES = ['temperature_2m', 'snowfall', 'snow_depth', 'precipitation', 'wind_speed_10m', 'weather_code'] as const
const TIMEZONE = 'America/Toronto'
const FORECAST_HOURS = 24

type Variable = (typeof VARIABLES)[number]
type Series = Record<Variable, (number | null)[]> & { time: string[] }
type Current = Record<Variable, number | null> & { time: string }

interface OpenMeteoResponse {
  latitude: number
  longitude: number
  timezone: string
  current: Current
  hourly: Series
}

function sample(time: string, get: (v: Variable) => number | null): WeatherSample {
  return {
    time,
    temperatureC: get('temperature_2m') ?? 0,
    snowfallCm: get('snowfall') ?? 0,
    snowDepthM: get('snow_depth'),
    precipitationMm: get('precipitation') ?? 0,
    windSpeedKmh: get('wind_speed_10m') ?? 0,
    weatherCode: get('weather_code') ?? 0,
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

/** Fetches current and next-24-hour conditions from Open-Meteo. No API key needed. */
export async function fetchForecast(latitude: number, longitude: number, signal?: AbortSignal): Promise<WeatherForecast> {
  const response = await fetch(buildForecastUrl(latitude, longitude), { signal })
  if (!response.ok) throw new Error(`Open-Meteo returned HTTP ${response.status}`)
  const data = (await response.json()) as OpenMeteoResponse

  const hourly = data.hourly.time.map((time, i) => sample(time, (v) => data.hourly[v][i] ?? null))
  return {
    source: 'open-meteo',
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone,
    current: sample(data.current.time, (v) => data.current[v]),
    hourly,
    fetchedAt: new Date().toISOString(),
  }
}
