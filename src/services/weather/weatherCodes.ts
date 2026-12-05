/** WMO weather interpretation codes, as used by Open-Meteo. */
const DESCRIPTIONS: Record<number, string> = {
  0: 'Clear',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Heavy freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Heavy freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Rain showers',
  81: 'Rain showers',
  82: 'Violent rain showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Thunderstorm with hail',
}

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86])
const ICE_CODES = new Set([56, 57, 66, 67])

export function describeWeatherCode(code: number): string {
  return DESCRIPTIONS[code] ?? `Code ${code}`
}

export function isWinterPrecipitation(code: number): boolean {
  return SNOW_CODES.has(code) || ICE_CODES.has(code)
}
