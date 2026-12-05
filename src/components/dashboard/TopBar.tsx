import { CloudSnow, Pause, Play, RotateCcw, RefreshCw, Wind } from 'lucide-react'
import { SERVICE_AREAS } from '../../data/serviceAreas'
import { describeWeatherCode } from '../../services/weather/weatherCodes'
import type { SimulationStatus } from '../../types/simulation'
import type { SimulatedWeather, WeatherLoadState } from '../../types/weather'
import { WindrowMark } from './WindrowMark'

interface TopBarProps {
  serviceAreaId: string
  onServiceAreaChange: (id: string) => void
  simulationStatus: SimulationStatus
  weather: WeatherLoadState
  simulatedWeather: SimulatedWeather
  onRetryWeather: () => void
}

const STATUS_TEXT: Record<SimulationStatus, string> = {
  no_plan: 'Planning',
  ready: 'Plan ready',
  running: 'Operation running',
  paused: 'Paused',
  complete: 'Complete',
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
    const next24 = hourly.reduce((sum, h) => sum + h.snowfallCm, 0)
    return (
      <div className="flex items-center gap-3 text-sm" title={`Open-Meteo, updated ${new Date(weather.forecast.fetchedAt).toLocaleTimeString()}`}>
        <CloudSnow className="h-4 w-4 text-sky-300" aria-hidden="true" />
        <span className="tabular-nums">{Math.round(current.temperatureC)}°C</span>
        <span className="text-white/70">{describeWeatherCode(current.weatherCode)}</span>
        <span className="tabular-nums text-white/70">{next24.toFixed(1)} cm next 24 h</span>
        <span className="flex items-center gap-1 tabular-nums text-white/70">
          <Wind className="h-3.5 w-3.5" aria-hidden="true" />
          {Math.round(current.windSpeedKmh)} km/h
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

export function TopBar({ serviceAreaId, onServiceAreaChange, simulationStatus, weather, simulatedWeather, onRetryWeather }: TopBarProps) {
  const canRun = simulationStatus !== 'no_plan'
  const disabledReason = canRun ? undefined : 'Generate a clearing plan first'
  const buttonClass =
    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-white/90 hover:bg-white/10 disabled:cursor-not-allowed disabled:text-white/35 disabled:hover:bg-transparent'

  return (
    <header className="flex h-13 shrink-0 items-center gap-6 bg-navy-deep px-4 text-white">
      <div className="flex items-center gap-2.5">
        <WindrowMark />
        <span className="text-[17px] font-semibold tracking-tight">Windrow</span>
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
      </div>

      <div className="ml-auto">
        <WeatherReadout weather={weather} simulated={simulatedWeather} onRetry={onRetryWeather} />
      </div>

      <div className="flex items-center gap-1 border-l border-white/10 pl-4" title={disabledReason}>
        <button type="button" className={buttonClass} disabled={!canRun}>
          <Play className="h-4 w-4" aria-hidden="true" />
          Start
        </button>
        <button type="button" className={buttonClass} disabled={!canRun}>
          <Pause className="h-4 w-4" aria-hidden="true" />
          Pause
        </button>
        <button type="button" className={buttonClass} disabled={!canRun}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
      </div>
    </header>
  )
}
