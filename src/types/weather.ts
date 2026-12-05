export interface WeatherSample {
  /** ISO local time in the service area's time zone. */
  time: string
  temperatureC: number
  /** Snowfall over the preceding hour, cm. */
  snowfallCm: number
  /** Snow depth on the ground, m. */
  snowDepthM: number | null
  /** Total precipitation over the preceding hour, mm. */
  precipitationMm: number
  windSpeedKmh: number
  /** WMO weather interpretation code. */
  weatherCode: number
}

export interface WeatherForecast {
  source: 'open-meteo'
  latitude: number
  longitude: number
  timezone: string
  current: WeatherSample
  hourly: WeatherSample[]
  fetchedAt: string
}

/**
 * Coordinator-entered storm conditions used instead of, or on top of,
 * the forecast. Always labelled as simulated in the interface.
 */
export interface SimulatedWeather {
  enabled: boolean
  snowfallCmPerHour: number
  accumulatedSnowCm: number
  temperatureC: number
  windSpeedKmh: number
}

export type WeatherLoadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; forecast: WeatherForecast }
  | { status: 'error'; message: string }
