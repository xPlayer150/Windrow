import type { ReactNode } from 'react'
import { CloudSnow, Pause, Play, RotateCcw, RefreshCw, Wind } from 'lucide-react'
import { SERVICE_AREAS } from '../../data/serviceAreas'
import { describeWeatherCode } from '../../services/weather/weatherCodes'
import type { SimulationStatus } from '../../types/simulation'
import type { SimulatedWeather, WeatherLoadState } from '../../types/weather'
import { WindrowLogo } from './WindrowMark'
import { DataSources, type DataSourceRow } from './DataSources'
import { SPEED_OPTIONS } from '../../algorithms/simulation/controller'
import { formatSimClock } from '../../utils/format'

interface TopBarProps {
  serviceAreaId: string
  onServiceAreaChange: (id: string) => void
  simulationStatus: SimulationStatus
  weather: WeatherLoadState
  simulatedWeather: SimulatedWeather
  onRetryWeather: () => void
  /** Simulated minutes since Start. */
  clockMin: number
  /** Simulated minutes per real second. */
  speed: number
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onReset: () => void
  onSpeedChange: (speed: number) => void
  dataSources: DataSourceRow[]
  /** Signed-in user's menu, at the far right. */
  account?: ReactNode
}

const STATUS_TEXT: Record<SimulationStatus, string> = {
  no_plan: 'Planning',
  ready: 'Plan ready',
  running: 'Simulation running',
  paused: 'Simulation paused',
  complete: 'Simulation complete',
}

function WeatherReadout({ weather, simulated, onRetry }: { weather: WeatherLoadState; simulated: SimulatedWeather; onRetry: () => void }) {
  if (simulated.enabled) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <CloudSnow className="h-4 w-4 text-amber-300" aria-hidden="true" />
        <span className="tabular-nums">{simulated.temperatureC}°C</span>
        <span className="tabular-nums">{simulated.snowfallCmPerHour} cm/h</span>
        <span className="rounded bg-amber-300/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-200">Simulated weather</span>
      </div>
    )
  }
  if (weather.status === 'ready') {
    const { current, hourly } = weather.forecast
    const next24 = hourly.reduce((sum, h) => sum + (h.snowfallCm ?? 0), 0)
    return (
      <div className="flex items-center gap-3 text-sm" title={`Live forecast from Open-Meteo, fetched ${new Date(weather.forecast.fetchedAt).toLocaleTimeString()}${weather.forecast.missing.length ? `. Not returned: ${weather.forecast.missing.join(', ')}` : ''}`}>
        <CloudSnow className="h-4 w-4 text-sky-300" aria-hidden="true" />
        <span className="tabular-nums">{current.temperatureC === null ? '—' : Math.round(current.temperatureC)}°C</span>
        <span className="text-white/70">{current.weatherCode === null ? 'Conditions n/a' : describeWeatherCode(current.weatherCode)}</span>
        <span className="tabular-nums text-white/70">{next24.toFixed(1)} cm next 24 h</span>
        <span className="flex items-center gap-1 tabular-nums text-white/70">
          <Wind className="h-3.5 w-3.5" aria-hidden="true" />
          {current.windSpeedKmh === null ? '—' : Math.round(current.windSpeedKmh)} km/h
        </span>
      </div>
    )
  }
  if (weather.status === 'error') {
    return (
      <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-sm text-amber-200 hover:text-white">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Forecast unavailable. Retry
      </button>
    )
  }
  return <span className="text-sm text-white/60">Loading forecast…</span>
}

export function TopBar(props: TopBarProps) {
  const { serviceAreaId, onServiceAreaChange, simulationStatus, weather, simulatedWeather, onRetryWeather } = props
  const { clockMin, speed, onStart, onPause, onResume, onReset, onSpeedChange, dataSources, account } = props
  const canRun = simulationStatus !== 'no_plan'
  const active = simulationStatus === 'running' || simulationStatus === 'paused' || simulationStatus === 'complete'
  const disabledReason = canRun || active ? undefined : 'Generate a clearing plan first'
  const buttonClass =
    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-white/90 hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/35 disabled:hover:bg-transparent'

  return (
    <header className="flex h-13 shrink-0 items-center gap-6 bg-navy-deep px-4 text-white">
      <div className="flex items-center">
        <WindrowLogo className="h-[18px] w-auto" />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <span className="text-white/60">Service area</span>
        <select
          value={serviceAreaId}
          onChange={(e) => onServiceAreaChange(e.target.value)}
          className="h-8 rounded-md border border-white/15 bg-white/5 px-2 text-sm text-white"
        >
          {SERVICE_AREAS.map((a) => (
            <option key={a.id} value={a.id} className="text-navy">
              {a.name}, {a.municipality}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2 text-sm">
        <span className={`h-2 w-2 rounded-full ${simulationStatus === 'running' ? 'bg-signal' : 'bg-white/40'}`} aria-hidden="true" />
        <span>{STATUS_TEXT[simulationStatus]}</span>
        {active ? (
          <span className="tabular-nums text-white/70" title="Simulated time since Start. Not real time; no vehicles are being tracked.">
            {formatSimClock(clockMin)}
          </span>
        ) : null}
      </div>

      <div className="ml-auto flex items-center gap-3">
        <DataSources rows={dataSources} />
        <WeatherReadout weather={weather} simulated={simulatedWeather} onRetry={onRetryWeather} />
      </div>

      <div className="flex items-center gap-1 border-l border-white/10 pl-4" title={disabledReason}>
        {simulationStatus === 'running' ? (
          <button type="button" className={buttonClass} onClick={onPause}>
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause
          </button>
        ) : simulationStatus === 'paused' ? (
          <button type="button" className={buttonClass} onClick={onResume}>
            <Play className="h-4 w-4" aria-hidden="true" />
            Resume
          </button>
        ) : (
          <button type="button" className={buttonClass} disabled={!canRun} onClick={onStart}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {simulationStatus === 'complete' ? 'Run again' : 'Start'}
          </button>
        )}
        <button type="button" className={buttonClass} disabled={!active} onClick={onReset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
        <label className="ml-1 flex items-center gap-1 text-xs text-white/60" title="Simulated minutes per real second">
          Speed
          <select value={speed} onChange={(e) => onSpeedChange(Number(e.target.value))} className="h-7 rounded border border-white/15 bg-white/5 px-1 text-xs text-white">
            {SPEED_OPTIONS.map((v) => (
              <option key={v} value={v} className="text-navy">
                {v} min/s
              </option>
            ))}
          </select>
        </label>
      </div>
      {account}
    </header>
  )
}
