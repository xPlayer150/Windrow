import type { ReactNode } from 'react'
import { CloudSnow, Pause, Play, RotateCcw, RefreshCw, Wind } from 'lucide-react'
import { SERVICE_AREAS } from '../../data/serviceAreas'
import { describeWeatherCode } from '../../services/weather/weatherCodes'
import type { SimulationStatus } from '../../types/simulation'
import type { SimulatedWeather, WeatherLoadState } from '../../types/weather'
import { WindrowLogo, WindrowMark } from './WindrowMark'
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
      <div className="flex items-center gap-3 whitespace-nowrap text-sm">
        <CloudSnow className="h-4 w-4 text-amber-300" aria-hidden="true" />
        <span className="tabular-nums">{simulated.temperatureC}°C</span>
        <span className="tabular-nums">{simulated.snowfallCmPerHour} cm/h</span>
        <span className="hidden rounded bg-amber-300/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-200 xl:inline">Simulated weather</span>
      </div>
    )
  }
  if (weather.status === 'ready') {
    const { current, hourly } = weather.forecast
    const next24 = hourly.reduce((sum, h) => sum + (h.snowfallCm ?? 0), 0)
    return (
      <div
        className="flex items-center gap-3 whitespace-nowrap text-sm"
        title={`Live forecast from Open-Meteo, fetched ${new Date(weather.forecast.fetchedAt).toLocaleTimeString()}${weather.forecast.missing.length ? `. Not returned: ${weather.forecast.missing.join(', ')}` : ''}`}
      >
        <CloudSnow className="h-4 w-4 text-sky-300" aria-hidden="true" />
        <span className="tabular-nums">
          {current.temperatureC === null ? '—' : Math.round(current.temperatureC)}
          °C
        </span>
        <span className="hidden text-white/70 2xl:inline">{current.weatherCode === null ? 'Conditions n/a' : describeWeatherCode(current.weatherCode)}</span>
        <span className="hidden tabular-nums text-white/70 lg:inline">{next24.toFixed(1)} cm next 24 h</span>
        <span className="hidden items-center gap-1 tabular-nums text-white/70 2xl:flex">
          <Wind className="h-3.5 w-3.5" aria-hidden="true" />
          {current.windSpeedKmh === null ? '—' : Math.round(current.windSpeedKmh)} km/h
        </span>
      </div>
    )
  }
  if (weather.status === 'error') {
    return (
      <button type="button" onClick={onRetry} className="flex items-center gap-1.5 whitespace-nowrap text-sm text-amber-200 hover:text-white">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Forecast unavailable. Retry
      </button>
    )
  }
  return <span className="whitespace-nowrap text-sm text-white/60">Loading forecast…</span>
}

export function TopBar(props: TopBarProps) {
  const { serviceAreaId, onServiceAreaChange, simulationStatus, weather, simulatedWeather, onRetryWeather } = props
  const { clockMin, speed, onStart, onPause, onResume, onReset, onSpeedChange, dataSources, account } = props
  const canRun = simulationStatus !== 'no_plan'
  const active = simulationStatus === 'running' || simulationStatus === 'paused' || simulationStatus === 'complete'
  const disabledReason = canRun || active ? undefined : 'Generate a clearing plan first'
  const buttonClass =
    'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-medium text-white/90 hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/35 disabled:hover:bg-transparent'

  return (
    <header className="flex h-13 shrink-0 items-center gap-3 bg-navy-deep px-3 text-white lg:gap-5 lg:px-4">
      <div className="flex shrink-0 items-center">
        <WindrowLogo className="hidden h-[18px] w-auto sm:block" />
        <WindrowMark className="h-5 w-auto sm:hidden" />
      </div>

      <label className="hidden min-w-0 items-center gap-2 whitespace-nowrap text-sm sm:flex">
        <span className="hidden text-white/60 2xl:inline">Service area</span>
        <select
          value={serviceAreaId}
          onChange={(e) => onServiceAreaChange(e.target.value)}
          aria-label="Service area"
          className="h-8 min-w-0 max-w-[15rem] rounded-md border border-white/15 bg-white/5 px-2 text-sm text-white"
        >
          {SERVICE_AREAS.map((a) => (
            <option key={a.id} value={a.id} className="text-navy">
              {a.name}, {a.municipality}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2 whitespace-nowrap text-sm" role="status">
        <span className={`h-2 w-2 shrink-0 rounded-full ${simulationStatus === 'running' ? 'bg-signal' : 'bg-white/40'}`} aria-hidden="true" />
        <span className={`whitespace-nowrap ${active ? 'hidden xl:inline' : 'hidden sm:inline'}`}>{STATUS_TEXT[simulationStatus]}</span>
        {active ? (
          <span className="tabular-nums text-white/70" title="Simulated time since Start. Not real time; no vehicles are being tracked.">
            {formatSimClock(clockMin)}
          </span>
        ) : null}
      </div>

      <div className="ml-auto hidden items-center gap-3 sm:flex">
        <div className="hidden xl:block">
          <DataSources rows={dataSources} />
        </div>
        <WeatherReadout weather={weather} simulated={simulatedWeather} onRetry={onRetryWeather} />
      </div>

      <div className="ml-auto flex items-center gap-1 sm:ml-0 sm:border-l sm:border-white/10 sm:pl-2 lg:pl-4" title={disabledReason}>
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
        <button type="button" className={buttonClass} disabled={!active} onClick={onReset} aria-label="Reset simulation">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </button>
        <label className="ml-1 flex items-center gap-1 whitespace-nowrap text-xs text-white/60" title="Simulated minutes per real second">
          <span className="hidden xl:inline">Speed</span>
          <select
            value={speed}
            onChange={(e) => onSpeedChange(Number(e.target.value))}
            aria-label="Simulation speed"
            className="h-7 rounded border border-white/15 bg-white/5 px-1 text-xs text-white"
          >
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
