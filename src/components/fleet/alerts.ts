import type { RoadNetworkState } from '../../hooks/useRoadNetwork'
import type { TransitData } from '../../hooks/useTransitData'
import type { OperationConfig } from '../../types/operation'
import type { WeatherLoadState } from '../../types/weather'
import type { ClearingPlan } from '../../types/plan'
import { isWinterPrecipitation } from '../../services/weather/weatherCodes'

export interface Alert {
  id: string
  level: 'info' | 'warning' | 'critical'
  message: string
}

/** Derives operational alerts from current state. Nothing here is hard-coded demo text. */
export function deriveAlerts(
  config: OperationConfig,
  weather: WeatherLoadState,
  roads: RoadNetworkState,
  transit: TransitData,
  plan: ClearingPlan | null,
): Alert[] {
  const alerts: Alert[] = []
  const available = config.plows.filter((p) => p.available).length

  if (available === 0) alerts.push({ id: 'no-plows', level: 'critical', message: 'No snowplows are available. Mark at least one available.' })
  else if (available < config.plows.length)
    alerts.push({ id: 'plows-out', level: 'warning', message: `${config.plows.length - available} of ${config.plows.length} snowplows are unavailable.` })

  if (weather.status === 'ready' && !config.simulatedWeather.enabled) {
    const next24 = weather.forecast.hourly.reduce((s, h) => s + (h.snowfallCm ?? 0), 0)
    const peak = weather.forecast.hourly.reduce((m, h) => Math.max(m, h.snowfallCm ?? 0), 0)
    if (next24 >= 5) alerts.push({ id: 'snow-24h', level: 'warning', message: `${next24.toFixed(1)} cm of snow forecast in the next 24 hours.` })
    if (peak >= 2) alerts.push({ id: 'snow-peak', level: 'critical', message: `Peak snowfall of ${peak.toFixed(1)} cm/h forecast.` })
    if (weather.forecast.current.weatherCode !== null && isWinterPrecipitation(weather.forecast.current.weatherCode) && next24 < 5)
      alerts.push({ id: 'snow-now', level: 'info', message: 'Winter precipitation is falling now.' })
  }
  if (weather.status === 'error' && !config.simulatedWeather.enabled)
    alerts.push({ id: 'weather-failed', level: 'warning', message: 'Weather forecast unavailable. Use simulated storm conditions.' })

  if (roads.status === 'error')
    alerts.push({ id: 'roads', level: 'warning', message: 'Road network not loaded. Load OpenStreetMap roads from the map before planning.' })

  if (config.depots.every((d) => d.isSample))
    alerts.push({ id: 'sample-depot', level: 'info', message: 'Using a sample depot location. Place real depots on the map.' })

  const transitMissing = [transit.gtfs, transit.busStopAssets].filter((s) => s.status === 'missing').length
  if (transitMissing > 0)
    alerts.push({ id: 'transit', level: 'info', message: 'Some MiWay data is missing (see Data in the top bar). Transit and accessibility scoring use only what is loaded.' })

  if (plan) {
    const unreachable = plan.unassigned.filter((u) => u.reason === 'unreachable').length
    if (unreachable > 0)
      alerts.push({ id: 'unreachable', level: 'warning', message: `${unreachable} road segments can't be reached from any depot (a closure or a gap in the road data cuts them off). They are left out of the plan.` })
    if (plan.closedSegmentIds.length > 0)
      alerts.push({ id: 'closed-skipped', level: 'info', message: `${plan.closedSegmentIds.length} closed segments are skipped and never driven.` })
  }

  return alerts
}
