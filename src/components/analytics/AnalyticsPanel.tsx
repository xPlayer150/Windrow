import { lazy, Suspense, useState, memo } from 'react'
import type { WeatherLoadState } from '../../types/weather'
import type { ClearingPlan } from '../../types/plan'
import { formatDuration, formatKm, formatPct, formatSimClock } from '../../utils/format'
import type { SimulationSnapshot } from '../../algorithms/simulation/engine'
import { TAB } from '../common/buttons'
import { PanelToggle } from '../common/PanelToggle'
import { SourceTag } from '../common/SourceTag'
import { CostSavings } from './CostSavings'

// Recharts is the heaviest dependency; load it after the map shell renders.
const ForecastChart = lazy(() => import('./ForecastChart').then((m) => ({ default: m.ForecastChart })))

interface AnalyticsPanelProps {
  weather: WeatherLoadState
  simulatedWeather: boolean
  plan: ClearingPlan | null
  /** Priority-only plan on the same inputs, for the cost comparison. */
  baselinePlan: ClearingPlan | null
  /** Live simulated state while a run is active. */
  simulation: SimulationSnapshot | null
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Full-screen tab on narrow screens: every pane stacked, no collapse control. */
  fill?: boolean
}

type Pane = 'metrics' | 'forecast' | 'savings'
const PANES: [Pane, string][] = [
  ['metrics', 'Metrics'],
  ['forecast', 'Forecast'],
  ['savings', 'Cost savings'],
]

function AnalyticsPanelInner({ weather, simulatedWeather, plan, baselinePlan, simulation, collapsed, onToggleCollapsed, fill = false }: AnalyticsPanelProps) {
  const [pane, setPane] = useState<Pane>('metrics')
  const t = plan && plan.routes.length ? plan.totals : null
  const sim = simulation
  const metrics: [string, string, string?][] =
    sim && t
      ? [
          ['Cleared', `${sim.clearedCount.toLocaleString()} of ${sim.totalAssigned.toLocaleString()}`, 'Simulated progress'],
          ['Road cleared', `${(sim.clearedLengthM / 1000).toFixed(1)} of ${formatKm(sim.totalAssignedLengthM)}`],
          ['Simulated time', formatSimClock(sim.clockMin), 'Minutes since Start in the simulation, not real time'],
          [
            'Time left',
            sim.clockMin >= sim.clearingDoneMin ? 'All cleared' : formatDuration(sim.clearingDoneMin - sim.clockMin),
            `Planned finish at ${formatSimClock(sim.clearingDoneMin)}`,
          ],
          ['Fleet utilization', formatPct(t.utilization), 'Clearing time over total plow time (planned)'],
        ]
      : [
          ['Assigned', t ? `${t.assignedSegments.toLocaleString()} of ${t.requiredSegments.toLocaleString()}` : '—'],
          [
            'Distance travelled',
            t ? formatKm(t.serviceDistanceM + t.deadheadDistanceM) : '—',
            t ? `${formatKm(t.deadheadDistanceM)} of it travel only` : undefined,
          ],
          ['Time to clear', t ? formatDuration(t.completionMin) : '—', 'Planned, from the start of the operation'],
          ['Priority coverage', t ? formatPct(t.priorityCoverage) : '—', 'Share of total priority that is assigned'],
          ['Fleet utilization', t ? formatPct(t.utilization) : '—', 'Clearing time over total plow time'],
        ]
  if (collapsed && !fill) {
    return (
      <section aria-label="Operation analytics" className="flex h-10 shrink-0 items-center gap-3 border-t border-ice bg-white pl-2 pr-3">
        <PanelToggle side="bottom" collapsed label="analytics" onToggle={onToggleCollapsed} />
        <dl className="flex min-w-0 flex-1 items-center gap-5 overflow-hidden text-[13px]">
          {metrics.slice(0, 4).map(([label, value, hint]) => (
            <div key={label} className="flex shrink-0 items-baseline gap-1.5" title={hint}>
              <dt className="text-slate">{label}</dt>
              <dd className={`tabular-nums ${t ? 'font-medium text-navy' : 'text-steel'}`}>{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={onToggleCollapsed} className="shrink-0 text-xs font-medium text-signal hover:underline">
          Forecast and cost savings
        </button>
      </section>
    )
  }
  /** Narrow docked panel shows one pane at a time; wide or full-screen shows all. */
  const show = (id: Pane, display = 'block') =>
    fill ? display : pane === id ? `${display} min-h-0 overflow-y-auto` : display === 'flex' ? 'hidden @3xl:flex' : 'hidden @3xl:block'
  return (
    <section
      aria-label="Operation analytics"
      className={fill ? 'min-h-0 flex-1 overflow-y-auto bg-white' : 'relative @container h-[200px] shrink-0 border-t border-ice bg-white'}
    >
      {fill ? null : (
        <div className="absolute right-2 top-2 z-10">
          <PanelToggle side="bottom" collapsed={false} label="analytics" onToggle={onToggleCollapsed} />
        </div>
      )}
      {fill ? null : (
        <div role="tablist" aria-label="Analytics" className="flex h-9 items-center gap-0.5 border-b border-ice px-2 @3xl:hidden">
          {PANES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pane === id}
              onClick={() => setPane(id)}
              className={TAB(pane === id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className={fill ? 'divide-y divide-ice' : 'grid h-[calc(100%-2.25rem)] @3xl:h-full @3xl:grid-cols-[1fr_1fr_1.35fr]'}>
        <div className={`px-4 py-3 @3xl:border-r @3xl:border-ice ${show('metrics')}`}>
          <header className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold">Operation metrics</h2>
            {sim ? <SourceTag kind="simulated" label="Simulated" /> : null}
          </header>
          {sim ? (
            <div
              className="mb-2 h-1.5 overflow-hidden rounded-full bg-frost"
              role="progressbar"
              aria-label="Road cleared"
              aria-valuenow={Math.round((sim.clearedLengthM / Math.max(1, sim.totalAssignedLengthM)) * 100)}
            >
              <div
                className="h-full bg-cleared transition-[width]"
                style={{
                  width: `${(sim.clearedLengthM / Math.max(1, sim.totalAssignedLengthM)) * 100}%`,
                }}
              />
            </div>
          ) : null}
          <dl className="space-y-1.5">
            {metrics.map(([label, value, hint]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 text-sm" title={hint}>
                <dt className="min-w-0 truncate text-slate">{label}</dt>
                <dd className={`shrink-0 whitespace-nowrap tabular-nums ${t ? 'font-medium text-navy' : 'text-steel'}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className={`flex-col px-4 py-3 @3xl:border-r @3xl:border-ice ${show('forecast', 'flex')} ${fill ? 'h-56' : ''}`}>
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

        <div className={`py-3 pl-4 pr-4 @3xl:pr-10 ${show('savings')}`}>
          <CostSavings plan={plan} baseline={baselinePlan} />
        </div>
      </div>
    </section>
  )
}

export const AnalyticsPanel = memo(AnalyticsPanelInner)
