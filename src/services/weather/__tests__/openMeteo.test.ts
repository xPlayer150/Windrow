import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildForecastUrl, clearForecastCache, fetchForecast, parseForecast, VARIABLES } from '../openMeteo'

const body = (over: Record<string, unknown> = {}) => ({
  latitude: 43.59,
  longitude: -79.64,
  timezone: 'America/Toronto',
  current: { time: '2026-12-05T13:00', temperature_2m: -4.2, snowfall: 0.6, snow_depth: 0.08, precipitation: 0.6, wind_speed_10m: 22, weather_code: 73 },
  hourly: {
    time: ['2026-12-05T13:00', '2026-12-05T14:00'],
    temperature_2m: [-4, -5],
    snowfall: [0.6, 1.2],
    snow_depth: [null, null],
    precipitation: [0.5, 0.9],
    wind_speed_10m: [20, 25],
    weather_code: [73, 75],
  },
  ...over,
})

function mockFetch(response: { ok?: boolean; status?: number; json: unknown }) {
  const fn = vi.fn(async () => ({ ok: response.ok ?? true, status: response.status ?? 200, json: async () => response.json }))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearForecastCache()
})

describe('Open-Meteo', () => {
  it('requests all six variables for current and hourly at the given point', () => {
    const url = new URL(buildForecastUrl(43.58961, -79.64412))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('43.5896')
    expect(url.searchParams.get('longitude')).toBe('-79.6441')
    for (const key of ['current', 'hourly']) expect(url.searchParams.get(key)!.split(',')).toEqual([...VARIABLES])
    expect(url.searchParams.get('wind_speed_unit')).toBe('kmh')
  })

  it('parses current and hourly samples', () => {
    const f = parseForecast(body() as never, 'T')
    expect(f.current).toEqual({ time: '2026-12-05T13:00', temperatureC: -4.2, snowfallCm: 0.6, snowDepthM: 0.08, precipitationMm: 0.6, windSpeedKmh: 22, weatherCode: 73 })
    expect(f.hourly).toHaveLength(2)
    expect(f.hourly[1].snowfallCm).toBe(1.2)
    expect(f.missing).toEqual([])
  })

  it('keeps missing values null and lists variables that never arrived', () => {
    const b = body()
    delete (b.current as Record<string, unknown>).wind_speed_10m
    delete (b.hourly as Record<string, unknown>).wind_speed_10m
    const f = parseForecast(b as never)
    expect(f.current.windSpeedKmh).toBeNull()
    expect(f.hourly[0].snowDepthM).toBeNull()
    expect(f.missing).toEqual(['wind_speed_10m'])
  })

  it('rejects an error body and a response with no time axis', () => {
    expect(() => parseForecast({ error: true, reason: 'Latitude must be in range' } as never)).toThrow(/Latitude must be in range/)
    expect(() => parseForecast({ latitude: 0, longitude: 0, timezone: 'UTC' } as never)).toThrow(/missing/)
  })

  it('reports HTTP failures with the API reason', async () => {
    mockFetch({ ok: false, status: 400, json: { error: true, reason: 'Cannot initialize WeatherVariable' } })
    await expect(fetchForecast(43.59, -79.64)).rejects.toThrow('Open-Meteo returned HTTP 400: Cannot initialize WeatherVariable')
  })

  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    await expect(fetchForecast(43.59, -79.64)).rejects.toThrow('Failed to fetch')
  })

  it('caches a forecast per point and refetches when forced', async () => {
    const fn = mockFetch({ json: body() })
    const a = await fetchForecast(43.59, -79.64)
    const b = await fetchForecast(43.59, -79.64)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(a.fromCache).toBe(false)
    expect(b.fromCache).toBe(true)
    await fetchForecast(43.59, -79.64, undefined, true)
    expect(fn).toHaveBeenCalledTimes(2)
    await fetchForecast(43.6, -79.7)
    expect(fn).toHaveBeenCalledTimes(3)
  })
})
