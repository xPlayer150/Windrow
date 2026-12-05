export interface WeatherSample {
  /** ISO local time in the service area's time zone. */
  time: string
  /** Every value is null when Open-Meteo did not return it; nothing is filled in. */
  temperatureC: number | null
  /** Snowfall over the preceding hour, cm. */
  snowfallCm: number | null
  /** Snow depth on the ground, m. */
  snowDepthM: number | null
  /** Total precipitation over the preceding hour, mm. */
  precipitationMm: number | null
  windSpeedKmh: number | null
  /** WMO weather interpretation code. */
  weatherCode: number | null
}

export interface WeatherForecast {
  source: 'open-meteo'
  latitude: number
  longitude: number
  timezone: string
  current: WeatherSample
  hourly: WeatherSample[]
  fetchedAt: string
  /** Requested variables that came back empty for every hour (for example snow depth on some models). */
  missing: string[]
  /** True when this forecast came from the in-memory cache instead of a new request. */
  fromCache: boolean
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
