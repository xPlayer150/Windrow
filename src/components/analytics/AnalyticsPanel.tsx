import { lazy, Suspense } from 'react'
import type { WeatherLoadState } from '../../types/weather'
import type { ClearingPlan } from '../../types/plan'
import { formatDuration, formatKm, formatPct } from '../../utils/format'
import { PanelToggle } from '../common/PanelToggle'
import { SourceTag } from '../common/SourceTag'

// Recharts is the heaviest dependency; load it after the map shell renders.
const ForecastChart = lazy(() => import('./ForecastChart').then((m) => ({ default: m.ForecastChart })))


interface AnalyticsPanelProps {
  weather: WeatherLoadState
  simulatedWeather: boolean
  plan: ClearingPlan | null
  collapsed: boolean
  onToggleCollapsed: () => void
}

export function AnalyticsPanel({ weather, simulatedWeather, plan, collapsed, onToggleCollapsed }: AnalyticsPanelProps) {
  const t = plan && plan.routes.length ? plan.totals : null
  const metrics: [string, string, string?][] = [
    ['Segments assigned', t ? `${t.assignedSegments.toLocaleString()} of ${t.requiredSegments.toLocaleString()}` : '—'],
    ['Distance travelled', t ? formatKm(t.serviceDistanceM + t.deadheadDistanceM) : '—', t ? `${formatKm(t.deadheadDistanceM)} of it travel only` : undefined],
    ['Est. time to clear all', t ? formatDuration(t.completionMin) : '—'],
    ['Priority coverage', t ? formatPct(t.priorityCoverage) : '—', 'Share of total priority that is assigned'],
    ['Fleet utilization', t ? formatPct(t.utilization) : '—', 'Clearing time over total plow time'],
  ]
  if (collapsed) {
    return (
      <section aria-label="Operation analytics" className="flex h-9 shrink-0 items-center gap-2 border-t border-ice bg-white px-3">
        <PanelToggle side="bottom" collapsed label="analytics" onToggle={onToggleCollapsed} />
        <button type="button" onClick={onToggleCollapsed} className="text-[13px] font-semibold text-slate hover:text-navy">
          Metrics, forecast and baseline comparison
        </button>
      </section>
    )
  }
  return (
    <section aria-label="Operation analytics" className="relative grid h-[200px] shrink-0 grid-cols-[1fr_1.1fr_1fr] border-t border-ice bg-white">
      <div className="absolute right-2 top-2">
        <PanelToggle side="bottom" collapsed={false} label="analytics" onToggle={onToggleCollapsed} />
      </div>
      <div className="border-r border-ice px-4 py-3">
        <h2 className="mb-2 text-[13px] font-semibold">Operation metrics</h2>
        <dl className="space-y-1.5">
          {metrics.map(([label, value, hint]) => (
            <div key={label} className="flex items-center justify-between text-sm" title={hint}>
              <dt className="text-slate">{label}</dt>
              <dd className={`tabular-nums ${t ? 'font-medium text-navy' : 'text-steel'}`}>{value}</dd>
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

      <div className="py-3 pl-4 pr-10">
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
