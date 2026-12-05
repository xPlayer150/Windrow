import { AlertTriangle, FileDown, Info, OctagonAlert } from 'lucide-react'
import { memo, type Dispatch, type ReactNode } from 'react'
import type { PriorityExplanation } from '../../algorithms/priority/score'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { RoadNetwork } from '../../types/geo'
import type { OperationConfig } from '../../types/operation'
import type { ClearingPlan } from '../../types/plan'
import { formatDuration, formatKm, formatPct, formatSimClock } from '../../utils/format'
import { VEHICLE_STATUS_LABEL, type SimulationSnapshot } from '../../algorithms/simulation/engine'
import { CollapsedRail, PanelToggle } from '../common/PanelToggle'
import { Section } from '../common/Section'
import { SourceTag } from '../common/SourceTag'
import { PRIORITY_COLORS } from '../map/mapStyle'
import type { Alert } from './alerts'

const ALERT_ICON = {
  info: <Info className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />,
  warning: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />,
  critical: <OctagonAlert className="mt-0.5 h-4 w-4 shrink-0 text-blocked" aria-hidden="true" />,
}

/** Segments listed for the selected plow before "show all". */
const SEGMENT_LIST_LIMIT = 60

function Count({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <div className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</div>
      <div className="text-xs text-slate">{label}</div>
    </div>
  )
}

interface FleetPanelProps {
  config: OperationConfig
  alerts: Alert[]
  dispatch: Dispatch<ConfigAction>
  plan: ClearingPlan | null
  network: RoadNetwork | null
  priorities: Map<string, PriorityExplanation> | null
  plowColors: Map<string, string>
  selectedPlowId: string | null
  onSelectPlow: (id: string) => void
  onSelectSegment: (id: string) => void
  /** Live simulated state while a run is active. */
  simulation: SimulationSnapshot | null
  collapsed: boolean
  /** Full-screen tab on narrow screens. */
  fill?: boolean
  onToggleCollapsed: () => void
  /** Builds and downloads the printable route maps (PDF). */
  onDownloadMaps: () => void
  exportingMaps: boolean
  /** Incident controls and the plan-change log, shown while a run is active. */
  runExtras?: ReactNode
  /** False for viewers: plow availability can't be changed. */
  canChangeAvailability?: boolean
}

function FleetPanelInner(props: FleetPanelProps) {
  const {
    config,
    alerts,
    dispatch,
    plan,
    network,
    priorities,
    plowColors,
    selectedPlowId,
    onSelectPlow,
    onSelectSegment,
    simulation,
    collapsed,
    onToggleCollapsed,
    onDownloadMaps,
    exportingMaps,
    runExtras,
    canChangeAvailability = true,
    fill = false,
  } = props
  if (collapsed && !fill) {
    const critical = alerts.filter((a) => a.level === 'critical').length
    return <CollapsedRail side="right" label={critical ? `Fleet · ${critical} alert${critical > 1 ? 's' : ''}` : 'Fleet'} onToggle={onToggleCollapsed} />
  }

  const available = config.plows.filter((p) => p.available).length
  const unavailable = config.plows.length - available
  const depotName = new Map(config.depots.map((d) => [d.id, d.name]))
  const routes = new Map(plan?.routes.map((r) => [r.plowId, r]) ?? [])
  const active = plan?.routes.filter((r) => r.servicedSegmentIds.length > 0 && r.stoppedAtMin === undefined).length ?? 0
  const selected = selectedPlowId ? routes.get(selectedPlowId) : undefined
  const selectedLabel = config.plows.find((p) => p.id === selectedPlowId)?.label
  const vehicles = new Map(simulation?.vehicles.map((v) => [v.plowId, v]) ?? [])

  return (
    <aside
      aria-label="Fleet operations"
      className={fill ? 'flex min-h-0 w-full flex-1 flex-col bg-white' : 'flex w-[292px] shrink-0 flex-col border-l border-ice bg-white xl:w-[320px]'}
    >
      <div className="flex items-center justify-between border-b border-ice py-2.5 pl-2 pr-4">
        {fill ? <span /> : <PanelToggle side="right" collapsed={false} label="Fleet panel" onToggle={onToggleCollapsed} />}
        <h2 className="text-[15px] font-semibold">Fleet</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title="Status">
          <div className="grid grid-cols-3 gap-2">
            <Count label="Available" value={available} tone="text-navy" />
            <Count label="With routes" value={active} tone="text-signal" />
            <Count label="Unavailable" value={unavailable} tone={unavailable ? 'text-blocked' : 'text-steel'} />
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-slate">Fleet completion estimate</span>
            {simulation ? (
              <span className="font-semibold tabular-nums" title={`Planned finish at ${formatSimClock(simulation.clearingDoneMin)} (simulated)`}>
                {simulation.clockMin >= simulation.clearingDoneMin ? 'All cleared' : `${formatDuration(simulation.clearingDoneMin - simulation.clockMin)} left`}
              </span>
            ) : plan && plan.routes.length ? (
              <span className="font-semibold tabular-nums">{formatDuration(plan.totals.completionMin)}</span>
            ) : (
              <SourceTag kind="placeholder" />
            )}
          </div>
          <button
            type="button"
            onClick={onDownloadMaps}
            disabled={!plan?.routes.some((r) => r.servicedSegmentIds.length) || exportingMaps}
            title="Printable maps: an overview by priority, then one route sheet per plow with the order of streets"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-ice px-3 py-1.5 text-sm font-medium text-navy enabled:hover:bg-frost disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            {exportingMaps ? 'Preparing maps…' : 'Download route maps (PDF)'}
          </button>
        </Section>

        {runExtras}

        <Section title="Snowplows" aside={plan?.routes.length ? 'Click a plow to see its route' : undefined}>
          <ul className="space-y-1">
            {config.plows.map((p) => {
              const r = routes.get(p.id)
              const v = vehicles.get(p.id)
              const isSelected = p.id === selectedPlowId
              return (
                <li key={p.id} className={`rounded-md ${isSelected ? 'bg-frost ring-1 ring-ice' : ''}`}>
                  <div className="flex items-center gap-2 px-2 py-1.5 text-sm">
                    <button
                      type="button"
                      disabled={!r}
                      onClick={() => onSelectPlow(p.id)}
                      aria-pressed={isSelected}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left enabled:hover:text-signal disabled:cursor-default"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r ? plowColors.get(p.id) : '#c5ced9' }} aria-hidden="true" />
                      <span className="font-medium">{p.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'toggle_plow', plowId: p.id })}
                      disabled={!canChangeAvailability}
                      aria-pressed={p.available}
                      title={
                        !canChangeAvailability
                          ? 'Your role can’t change plow availability'
                          : simulation
                            ? p.available
                              ? 'Take out of service now. Its remaining roads go to other plows.'
                              : 'Return to service now. The plan is rebuilt to include it.'
                            : p.available
                              ? 'Mark unavailable'
                              : 'Mark available'
                      }
                      className={`shrink-0 rounded px-1.5 py-0.5 text-xs enabled:hover:bg-white disabled:opacity-60 ${p.available ? 'text-slate' : 'font-medium text-blocked'}`}
                    >
                      {p.available ? 'Available' : 'Unavailable'}
                    </button>
                  </div>
                  <p className="-mt-1 px-2 pb-1.5 pl-[26px] text-xs text-slate">
                    {r
                      ? `${r.servicedSegmentIds.length} segments · ${formatKm(r.serviceDistanceM)} · ${formatDuration(r.returnMin)}`
                      : (depotName.get(p.depotId) ?? 'No depot')}
                  </p>
                  {v ? (
                    <div className="px-2 pb-2 pl-[26px]">
                      <div className="mb-1 flex items-center justify-between text-xs text-slate">
                        <span
                          className={v.status === 'clearing' ? 'font-medium text-navy' : v.status === 'unavailable' ? 'font-medium text-blocked' : undefined}
                        >
                          {VEHICLE_STATUS_LABEL[v.status]}
                        </span>
                        <span className="tabular-nums">
                          {v.status === 'unavailable'
                            ? `${v.clearedCount} cleared before stopping`
                            : `${v.clearedCount}/${v.assignedCount} · ${formatPct(v.completion)}`}
                          {v.status === 'done' || v.status === 'returning' || v.status === 'unavailable'
                            ? ''
                            : ` · ${formatDuration(Math.max(0, v.clearingDoneMin - simulation!.clockMin))} left`}
                        </span>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-frost">
                        <div
                          className="h-full"
                          style={{ width: v.status === 'unavailable' ? 0 : `${v.completion * 100}%`, background: plowColors.get(p.id) }}
                        />
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </Section>

        <Section
          title="Assigned road segments"
          aside={
            selected
              ? `${selectedLabel} · ${selected.servicedSegmentIds.length}`
              : plan
                ? `${plan.totals.assignedSegments} of ${plan.totals.requiredSegments}`
                : undefined
          }
        >
          {!plan || plan.routes.length === 0 ? (
            <p className="text-sm text-slate">No plan yet. A plan is built once roads load and at least one plow is available.</p>
          ) : !selected ? (
            <div className="space-y-2 text-sm text-slate">
              <p>Select a plow to list its segments in clearing order.</p>
              <dl className="grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
                <dt>Clearing distance</dt>
                <dd className="text-right text-navy">{formatKm(plan.totals.serviceDistanceM)}</dd>
                <dt>Travel-only distance</dt>
                <dd className="text-right text-navy">{formatKm(plan.totals.deadheadDistanceM)}</dd>
                <dt>Busiest plow vs average</dt>
                <dd className="text-right text-navy">{plan.totals.imbalance.toFixed(2)}×</dd>
                {plan.unassigned.length ? (
                  <>
                    <dt>Unreachable segments</dt>
                    <dd className="text-right text-amber-800">{plan.unassigned.length}</dd>
                  </>
                ) : null}
                {plan.closedSegmentIds.length ? (
                  <>
                    <dt>Closed, skipped</dt>
                    <dd className="text-right text-navy">{plan.closedSegmentIds.length}</dd>
                  </>
                ) : null}
              </dl>
            </div>
          ) : (
            <SegmentList
              route={selected}
              network={network}
              priorities={priorities}
              onSelectSegment={onSelectSegment}
              cleared={simulation?.clearedSegmentIds ?? null}
              clearedCount={simulation?.clearedCount ?? -1}
            />
          )}
        </Section>

        <Section title="Alerts" aside={alerts.length || undefined}>
          <AlertList alerts={alerts} />
        </Section>
      </div>
    </aside>
  )
}

// Re-renders only when the cleared count changes, not on every simulation tick.
const SegmentList = memo(
  SegmentListInner,
  (a, b) =>
    a.route === b.route &&
    a.network === b.network &&
    a.priorities === b.priorities &&
    a.onSelectSegment === b.onSelectSegment &&
    a.clearedCount === b.clearedCount,
)

function SegmentListInner({
  route,
  network,
  priorities,
  onSelectSegment,
  cleared,
}: {
  route: ClearingPlan['routes'][number]
  network: RoadNetwork | null
  priorities: Map<string, PriorityExplanation> | null
  onSelectSegment: (id: string) => void
  cleared: ReadonlySet<string> | null
  clearedCount: number
}) {
  const steps = route.steps.filter((s) => s.kind === 'service')
  const shown = steps.slice(0, SEGMENT_LIST_LIMIT)
  return (
    <div className="text-sm">
      <dl className="mb-2 grid grid-cols-[1fr_auto] gap-y-1 text-slate tabular-nums">
        <dt>Clearing</dt>
        <dd className="text-right text-navy">
          {formatKm(route.serviceDistanceM)} · {formatDuration(route.serviceMin)}
        </dd>
        <dt>Travel only</dt>
        <dd className="text-right text-navy">
          {formatKm(route.deadheadDistanceM)} · {formatDuration(route.deadheadMin)}
        </dd>
        <dt>Last segment cleared</dt>
        <dd className="text-right font-medium text-navy">{formatDuration(route.clearingDoneMin)}</dd>
        <dt>Back at depot</dt>
        <dd className="text-right text-navy">{formatDuration(route.returnMin)}</dd>
      </dl>
      <ol className="divide-y divide-frost border-t border-ice">
        {shown.map((s, i) => {
          const seg = network?.segments.get(s.segmentId)
          const tier = priorities?.get(s.segmentId)?.tier
          return (
            <li key={s.segmentId}>
              <button type="button" onClick={() => onSelectSegment(s.segmentId)} className="flex w-full items-center gap-2 py-1 text-left hover:bg-frost">
                <span className="w-6 shrink-0 text-right text-xs tabular-nums text-steel">{i + 1}</span>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tier ? PRIORITY_COLORS[tier] : '#c5ced9' }} title={tier} />
                <span className={`min-w-0 flex-1 truncate ${cleared?.has(s.segmentId) ? 'text-steel line-through' : ''}`}>{seg?.name ?? 'Unnamed road'}</span>
                <span className="shrink-0 text-xs tabular-nums text-slate">{formatDuration(s.endMin)}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {steps.length > shown.length ? <p className="mt-1 text-xs text-steel">And {steps.length - shown.length} more segments.</p> : null}
    </div>
  )
}

const AlertList = memo(function AlertList({ alerts }: { alerts: FleetPanelProps['alerts'] }) {
  if (alerts.length === 0) return <p className="text-sm text-slate">No alerts.</p>
  return (
    <ul className="space-y-2">
      {alerts.map((a) => (
        <li key={a.id} className="flex gap-2 text-sm">
          {ALERT_ICON[a.level]}
          <span>{a.message}</span>
        </li>
      ))}
    </ul>
  )
})

export const FleetPanel = memo(FleetPanelInner)
