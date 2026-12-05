import { CloudSnow, MapPin, Minus, Plus, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { useEffect, useState, type Dispatch, memo } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { IncidentKind, OperationConfig, ReplanRecord } from '../../types/operation'
import { formatSimClock } from '../../utils/format'
import { Section } from '../common/Section'
import { RoadCombobox, type RoadOption } from '../configuration/RoadCombobox'

type RoadAction = 'close_road' | 'prioritize_segment'

interface IncidentControlsProps {
  config: OperationConfig
  dispatch: Dispatch<ConfigAction>
  roads: RoadOption[]
  placingArea: boolean
  onTogglePlacingArea: () => void
}

const SNOW_STEP = 2

/** Mid-run incidents. Each one replans from the current minute; finished work is kept. */
function IncidentControlsInner({ config, dispatch, roads, placingArea, onTogglePlacingArea }: IncidentControlsProps) {
  const [action, setAction] = useState<RoadAction>('close_road')
  const [road, setRoad] = useState('')
  const [formKey, setFormKey] = useState(0)
  const w = config.simulatedWeather
  const rate = w.enabled ? w.snowfallCmPerHour : 0

  const apply = () => {
    if (!road.trim()) return
    dispatch({ type: 'add_instruction', instruction: { kind: action, target: road.trim(), note: 'Added during the run' } })
    setRoad('')
    setFormKey((k) => k + 1)
  }
  const setRate = (next: number) => dispatch({ type: 'set_simulated_weather', patch: { enabled: true, snowfallCmPerHour: Math.max(0, Math.min(10, next)) } })

  return (
    <Section title="Incidents" aside="Replans from now">
      <div className="space-y-2">
        <div className="flex gap-2">
          <select
            value={action}
            onChange={(e) => setAction(e.target.value as RoadAction)}
            className="h-8 shrink-0 rounded-md border border-ice bg-white px-1.5 text-sm"
            aria-label="Incident type"
          >
            <option value="close_road">Close road</option>
            <option value="prioritize_segment">Prioritize road</option>
          </select>
          <RoadCombobox key={formKey} options={roads} value={road} onChange={setRoad} placeholder={roads.length ? 'Search roads' : 'No roads yet'} />
        </div>
        <button
          type="button"
          onClick={apply}
          disabled={!road.trim()}
          className="h-8 w-full rounded-md bg-navy px-3 text-sm font-medium text-white disabled:opacity-40"
        >
          {action === 'close_road' ? 'Close road and replan' : 'Prioritize road and replan'}
        </button>
        <button
          type="button"
          onClick={onTogglePlacingArea}
          aria-pressed={placingArea}
          className={`flex h-8 w-full items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium ${placingArea ? 'border-signal bg-frost text-signal' : 'border-ice text-navy hover:bg-frost'}`}
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          {placingArea ? 'Click the map to pick the area' : 'Prioritize an area on the map'}
        </button>
        <div className="flex items-center gap-2 rounded-md border border-ice px-2 py-1.5 text-sm">
          <CloudSnow className="h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
          <span className="flex-1">
            Snowfall <span className="font-semibold tabular-nums">{rate} cm/h</span>
            <span className="ml-1 text-xs text-slate">{w.enabled ? 'simulated' : 'off'}</span>
          </span>
          <button
            type="button"
            onClick={() => setRate(rate - SNOW_STEP)}
            disabled={rate <= 0}
            className="rounded p-1 enabled:hover:bg-frost disabled:opacity-40"
            aria-label={`Decrease snowfall by ${SNOW_STEP} cm/h`}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRate(rate + SNOW_STEP)}
            disabled={rate >= 10}
            className="rounded p-1 enabled:hover:bg-frost disabled:opacity-40"
            aria-label={`Increase snowfall by ${SNOW_STEP} cm/h`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Section>
  )
}

const INCIDENT_LABEL: Record<IncidentKind, string> = {
  road_closure: 'Road closed',
  road_reopened: 'Road reopened',
  plow_unavailable: 'Plow out of service',
  plow_returned: 'Plow back in service',
  snowfall_increase: 'Heavier snowfall',
  snowfall_decrease: 'Lighter snowfall',
  priority_change: 'Priority changed',
}

/** Why the plan changed, newest first. */
function PlanChangesInner({ history }: { history: ReplanRecord[] }) {
  if (history.length === 0) return null
  return (
    <Section title="Plan changes" aside={history.length}>
      <ol className="space-y-3">
        {[...history].reverse().map((h) => (
          <li key={h.revision} className="text-sm">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <span className="font-medium text-navy">{[...new Set(h.incidents.map((i) => INCIDENT_LABEL[i.kind]))].join(', ')}</span>
              <span className="shrink-0 text-xs tabular-nums text-slate">
                {formatSimClock(h.atMin)} · plan v{h.revision + 1}
              </span>
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-slate">
              {h.explanation.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Section>
  )
}

const DISRUPTIVE = new Set<IncidentKind>(['road_closure', 'plow_unavailable', 'snowfall_increase'])

/**
 * Short-lived banner over the map when the plan is rebuilt mid-run, so the change is seen
 * where it happens. The full record stays under Plan changes in the fleet panel.
 */
export function ReplanToast({ history }: { history: ReplanRecord[] }) {
  const latest = history.at(-1)
  const [dismissed, setDismissed] = useState<number | null>(null)
  useEffect(() => {
    if (!latest) return
    const t = window.setTimeout(() => setDismissed(latest.revision), 9000)
    return () => window.clearTimeout(t)
  }, [latest])
  if (!latest || dismissed === latest.revision) return null
  const kinds = [...new Set(latest.incidents.map((i) => i.kind))]
  const disruptive = kinds.some((k) => DISRUPTIVE.has(k))
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto absolute left-1/2 top-16 z-[600] w-[min(26rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-md border border-ice border-l-4 bg-white px-3.5 py-2.5 text-sm shadow-lg ${disruptive ? 'border-l-amber-500' : 'border-l-signal'}`}
    >
      <div className="flex items-start gap-2.5">
        {disruptive ? (
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        ) : (
          <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-navy">
            {kinds.map((k) => INCIDENT_LABEL[k]).join(', ')}
            <span className="ml-2 text-xs font-normal tabular-nums text-slate">
              {formatSimClock(latest.atMin)} · plan v{latest.revision + 1}
            </span>
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-slate">{latest.explanation[0]}</p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(latest.revision)}
          aria-label="Dismiss"
          className="-mr-1 rounded p-0.5 text-steel hover:bg-frost hover:text-navy"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export const IncidentControls = memo(IncidentControlsInner)

export const PlanChanges = memo(PlanChangesInner)
