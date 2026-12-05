import { memo } from 'react'
import { AlertTriangle, CheckCircle2, CloudSnow, OctagonAlert, Route, Truck } from 'lucide-react'
import type { SimulationSnapshot } from '../../algorithms/simulation/engine'
import type { ClearingPlan } from '../../types/plan'
import type { SimulatedWeather, WeatherLoadState } from '../../types/weather'
import type { Alert } from '../fleet/alerts'
import { formatDuration } from '../../utils/format'

interface OperationStatusProps {
  weather: WeatherLoadState
  simulatedWeather: SimulatedWeather
  plan: ClearingPlan | null
  simulation: SimulationSnapshot | null
  plowCount: number
  availablePlows: number
  alerts: Alert[]
}

const ACTIVE = new Set(['travelling', 'clearing', 'returning'])

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      {icon}
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap text-[11px] text-slate">{label}</div>
        <div className="whitespace-nowrap text-[15px] font-semibold tabular-nums text-navy">
          {value}
          {sub ? <span className="ml-1.5 hidden text-xs font-normal text-slate xl:inline">{sub}</span> : null}
        </div>
      </div>
    </div>
  )
}

/** The operation at a glance: snowfall, roads cleared, plows working and the one warning that matters most. */
function OperationStatusInner({ weather, simulatedWeather, plan, simulation, plowCount, availablePlows, alerts }: OperationStatusProps) {
  const icon = 'hidden h-4 w-4 shrink-0 text-steel sm:block'

  let snow = '—'
  let snowSub: string | undefined
  if (simulatedWeather.enabled) {
    snow = `${simulatedWeather.snowfallCmPerHour} cm/h`
    snowSub = 'simulated'
  } else if (weather.status === 'ready') {
    snow = `${weather.forecast.hourly.reduce((s, h) => s + (h.snowfallCm ?? 0), 0).toFixed(1)} cm`
    snowSub = 'next 24 h'
  } else if (weather.status === 'error') snowSub = 'forecast unavailable'

  const t = plan && plan.routes.length ? plan.totals : null
  const roads = simulation ? `${simulation.clearedCount.toLocaleString()} of ${simulation.totalAssigned.toLocaleString()}` : t ? `0 of ${t.assignedSegments.toLocaleString()}` : '—'
  const roadsSub = simulation
    ? simulation.clockMin >= simulation.clearingDoneMin
      ? 'all cleared'
      : `${formatDuration(simulation.clearingDoneMin - simulation.clockMin)} left`
    : t
      ? `done in ${formatDuration(t.completionMin)}`
      : undefined

  const working = simulation
    ? simulation.vehicles.filter((v) => ACTIVE.has(v.status)).length
    : (plan?.routes.filter((r) => r.servicedSegmentIds.length > 0 && r.stoppedAtMin === undefined).length ?? 0)
  const plowsSub = availablePlows < plowCount ? `${plowCount - availablePlows} out of service` : simulation ? 'working' : 'with routes'

  const top = alerts.find((a) => a.level === 'critical') ?? alerts.find((a) => a.level === 'warning')

  return (
    <div role="status" aria-label="Operation status" className="flex h-14 shrink-0 items-center gap-5 border-b border-ice bg-white px-4 xl:gap-8">
      <Stat icon={<CloudSnow className={icon} aria-hidden="true" />} label="Snowfall" value={snow} sub={snowSub} />
      <Stat icon={<Route className={icon} aria-hidden="true" />} label="Roads cleared" value={roads} sub={roadsSub} />
      <Stat icon={<Truck className={icon} aria-hidden="true" />} label="Plows active" value={`${working} of ${availablePlows}`} sub={plowsSub} />
      <div className="ml-auto flex min-w-0 max-w-[26rem] flex-1 items-center justify-end gap-2 text-[13px]">
        {top ? (
          <>
            {top.level === 'critical' ? (
              <OctagonAlert className="h-4 w-4 shrink-0 text-blocked" aria-label={top.message} />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-label={top.message} />
            )}
            <span className={`hidden line-clamp-2 sm:[display:-webkit-box] ${top.level === 'critical' ? 'font-medium text-blocked' : 'text-navy'}`} title={top.message}>
              {top.message}
            </span>
          </>
        ) : (
          <>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-cleared" aria-hidden="true" />
            <span className="hidden text-slate sm:inline">No warnings</span>
          </>
        )}
      </div>
    </div>
  )
}

export const OperationStatus = memo(OperationStatusInner)
