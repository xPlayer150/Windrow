import { lazy, Suspense } from 'react'
import type { WeatherLoadState } from '../../types/weather'
import { SourceTag } from '../common/SourceTag'

// Recharts is the heaviest dependency; load it after the map shell renders.
const ForecastChart = lazy(() => import('./ForecastChart').then((m) => ({ default: m.ForecastChart })))

const METRICS = ['Completion', 'Distance travelled', 'Est. duration', 'Priority coverage', 'Fleet utilization'] as const

export function AnalyticsPanel({ weather, simulatedWeather }: { weather: WeatherLoadState; simulatedWeather: boolean }) {
  return (
    <section aria-label="Operation analytics" className="grid h-[200px] shrink-0 grid-cols-[1fr_1.1fr_1fr] border-t border-ice bg-white">
      <div className="border-r border-ice px-4 py-3">
        <h2 className="mb-2 text-[13px] font-semibold">Operation metrics</h2>
        <dl className="space-y-1.5">
          {METRICS.map((m) => (
            <div key={m} className="flex items-center justify-between text-sm">
              <dt className="text-slate">{m}</dt>
              <dd className="tabular-nums text-steel">—</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col border-r border-ice px-4 py-3">
        <header className="mb-1 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold">Snowfall next 24 h (cm/h)</h2>
          {simulatedWeather ? <SourceTag kind="simulated" label="Overridden by simulation" /> : <SourceTag kind="live" label="Open-Meteo" />}
        </header>
        <div className="min-h-0 flex-1">
          {weather.status === 'ready' ? (
            <Suspense fallback={null}>
              <ForecastChart hourly={weather.forecast.hourly} />
            </Suspense>
          ) : (
            <p className="pt-6 text-sm text-slate">{weather.status === 'error' ? 'Forecast unavailable.' : 'Loading forecast…'}</p>
          )}
        </div>
      </div>

      <div className="px-4 py-3">
        <header className="mb-2 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold">Windrow plan vs baseline</h2>
          <SourceTag kind="placeholder" />
        </header>
        <p className="text-sm text-slate">
          Distance, completion time and priority coverage are compared here once both plans run on the same simulated network.
        </p>
      </div>
    </section>
  )
}
