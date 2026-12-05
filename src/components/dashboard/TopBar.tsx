import { memo } from 'react'
import type { ReactNode } from 'react'
import { CloudSnow, Pause, Play, RotateCcw, RefreshCw, Wind } from 'lucide-react'
import { ServiceAreaOptions } from '../common/ServiceAreaOptions'
import { describeWeatherCode } from '../../services/weather/weatherCodes'
import type { SimulationStatus } from '../../types/simulation'
import type { SimulatedWeather, WeatherLoadState } from '../../types/weather'
import { WindrowLogo, WindrowMark } from './WindrowMark'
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
  /** Signed-in user's menu, at the far right. */
  account?: ReactNode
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
    const { current } = weather.forecast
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
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Forecast unavailable. Retry
      </button>
    )
  }
  return <span className="whitespace-nowrap text-sm text-white/60">Loading forecast…</span>
}

function TopBarInner(props: TopBarProps) {
  const { serviceAreaId, onServiceAreaChange, simulationStatus, weather, simulatedWeather, onRetryWeather } = props
  const { clockMin, speed, onStart, onPause, onResume, onReset, onSpeedChange, account } = props
  const canRun = simulationStatus !== 'no_plan'
  const active = simulationStatus === 'running' || simulationStatus === 'paused' || simulationStatus === 'complete'
  const disabledReason = canRun || active ? undefined : 'Generate a clearing plan first'
  const base = 'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium disabled:cursor-not-allowed'
  // Start is the one filled accent in the bar; the other run controls stay quiet.
  const primaryClass = `${base} bg-signal text-white enabled:hover:bg-[#185ccc] disabled:bg-white/10 disabled:text-white/35`
  const buttonClass = `${base} text-white/90 enabled:hover:bg-white/10 disabled:text-white/35`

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
          <ServiceAreaOptions optionClassName="text-navy" />
        </select>
      </label>

      {active ? (
        <span
          className="whitespace-nowrap text-sm tabular-nums text-white/70"
          role="status"
          title="Simulated time since Start. Not real time; no vehicles are being tracked."
        >
          {formatSimClock(clockMin)}
        </span>
      ) : null}

      <div className="ml-auto hidden items-center gap-3 sm:flex">
        <WeatherReadout weather={weather} simulated={simulatedWeather} onRetry={onRetryWeather} />
      </div>

      <div className="ml-auto flex items-center gap-1 sm:ml-0 sm:border-l sm:border-white/10 sm:pl-2 lg:pl-4" title={disabledReason}>
        {simulationStatus === 'running' ? (
          <button type="button" className={`${buttonClass} bg-white/10`} onClick={onPause}>
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause
          </button>
        ) : simulationStatus === 'paused' ? (
          <button type="button" className={primaryClass} onClick={onResume}>
            <Play className="h-4 w-4" aria-hidden="true" />
            Resume
          </button>
        ) : (
          <button type="button" className={primaryClass} disabled={!canRun} onClick={onStart}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {simulationStatus === 'complete' ? 'Run again' : (
              <>
                Start<span className="hidden md:inline"> simulation</span>
              </>
            )}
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

export const TopBar = memo(TopBarInner)
