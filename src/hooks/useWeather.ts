import { useCallback, useEffect, useState } from 'react'
import { fetchForecast } from '../services/weather/openMeteo'
import type { WeatherLoadState } from '../types/weather'

type Settled = Extract<WeatherLoadState, { status: 'ready' | 'error' }>

/**
 * Loads the Open-Meteo forecast for a point and reloads when it changes.
 * Results are keyed by request, so a stale result reads as loading
 * without a synchronous setState inside the effect.
 */
export function useWeather(lat: number, lng: number) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: Settled } | null>(null)
  const key = `${lat},${lng},${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    fetchForecast(lat, lng, controller.signal)
      .then((forecast) => setResult({ key, state: { status: 'ready', forecast } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'Unknown error'
        setResult({ key, state: { status: 'error', message } })
      })
    return () => controller.abort()
  }, [lat, lng, key])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const weather: WeatherLoadState = result?.key === key ? result.state : { status: 'loading' }
  return { weather, retry }
}
