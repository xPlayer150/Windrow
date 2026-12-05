import type { Dispatch } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { SimulatedWeather } from '../../types/weather'
import { Section } from '../common/Section'
import { SourceTag } from '../common/SourceTag'

const FIELDS: { key: keyof Omit<SimulatedWeather, 'enabled'>; label: string; unit: string; min: number; max: number; step: number }[] = [
  { key: 'snowfallCmPerHour', label: 'Snowfall rate', unit: 'cm/h', min: 0, max: 10, step: 0.5 },
  { key: 'accumulatedSnowCm', label: 'Accumulated snow', unit: 'cm', min: 0, max: 80, step: 1 },
  { key: 'temperatureC', label: 'Temperature', unit: '°C', min: -35, max: 5, step: 1 },
  { key: 'windSpeedKmh', label: 'Wind speed', unit: 'km/h', min: 0, max: 100, step: 5 },
]

/** Manual storm conditions. Used for demos and as the fallback when the forecast fails. */
export function SimulatedWeatherControls({ value, forecastFailed, dispatch }: { value: SimulatedWeather; forecastFailed: boolean; dispatch: Dispatch<ConfigAction> }) {
  return (
    <Section
      title="Storm conditions"
      aside={value.enabled ? <SourceTag kind="simulated" /> : <SourceTag kind="live" label="Forecast" />}
      collapsible
      defaultOpen={value.enabled || forecastFailed}
    >
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => dispatch({ type: 'set_simulated_weather', patch: { enabled: e.target.checked } })}
          className="h-4 w-4 accent-signal"
        />
        Use simulated conditions
      </label>
      {forecastFailed && !value.enabled ? (
        <p className="mt-2 text-xs text-amber-800">Forecast unavailable. Turn this on to plan with manual conditions.</p>
      ) : null}
      {value.enabled ? (
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
          {FIELDS.map((f) => (
            <label key={f.key} className="block text-xs text-slate">
              {f.label}
              <span className="mt-0.5 flex items-center gap-1">
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={value[f.key]}
                  onChange={(e) => dispatch({ type: 'set_simulated_weather', patch: { [f.key]: Number(e.target.value) } })}
                  className="h-8 w-full rounded-md border border-ice px-2 text-sm tabular-nums text-navy"
                />
                <span className="shrink-0">{f.unit}</span>
              </span>
            </label>
          ))}
        </div>
      ) : null}
    </Section>
  )
}
