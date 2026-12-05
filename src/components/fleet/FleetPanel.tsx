import { AlertTriangle, Info, OctagonAlert } from 'lucide-react'
import type { Dispatch } from 'react'
import type { ConfigAction } from '../../hooks/useOperationConfig'
import type { OperationConfig } from '../../types/operation'
import { CollapsedRail, PanelToggle } from '../common/PanelToggle'
import { Section } from '../common/Section'
import { SourceTag } from '../common/SourceTag'
import type { Alert } from './alerts'

const ALERT_ICON = {
  info: <Info className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />,
  warning: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />,
  critical: <OctagonAlert className="mt-0.5 h-4 w-4 shrink-0 text-blocked" aria-hidden="true" />,
}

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
  collapsed: boolean
  onToggleCollapsed: () => void
}

export function FleetPanel({ config, alerts, dispatch, collapsed, onToggleCollapsed }: FleetPanelProps) {
  if (collapsed) {
    const critical = alerts.filter((a) => a.level === 'critical').length
    return (
      <CollapsedRail side="right" label={critical ? `Fleet · ${critical} alert${critical > 1 ? 's' : ''}` : 'Fleet'} onToggle={onToggleCollapsed} />
    )
  }
  const available = config.plows.filter((p) => p.available).length
  const unavailable = config.plows.length - available
  const depotName = new Map(config.depots.map((d) => [d.id, d.name]))

  return (
    <aside aria-label="Fleet operations" className="flex w-[300px] shrink-0 flex-col border-l border-ice bg-white">
      <div className="flex items-center justify-between border-b border-ice py-2.5 pl-2 pr-4">
        <PanelToggle side="right" collapsed={false} label="Fleet panel" onToggle={onToggleCollapsed} />
        <h2 className="text-[15px] font-semibold">Fleet</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title="Status">
          <div className="grid grid-cols-3 gap-2">
            <Count label="Available" value={available} tone="text-navy" />
            <Count label="Active" value={0} tone="text-signal" />
            <Count label="Unavailable" value={unavailable} tone={unavailable ? 'text-blocked' : 'text-steel'} />
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-slate">Fleet completion estimate</span>
            <SourceTag kind="placeholder" />
          </div>
        </Section>

        <Section title="Snowplows" aside="Tap to change availability">
          <ul className="space-y-1">
            {config.plows.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'toggle_plow', plowId: p.id })}
                  aria-pressed={p.available}
                  className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-frost"
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${p.available ? 'bg-cleared' : 'bg-blocked'}`} aria-hidden="true" />
                  <span className="font-medium">{p.label}</span>
                  <span className="flex-1 truncate text-xs text-slate">{depotName.get(p.depotId) ?? 'No depot'}</span>
                  <span className={`text-xs ${p.available ? 'text-slate' : 'font-medium text-blocked'}`}>{p.available ? 'Idle' : 'Unavailable'}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Assigned road segments">
          <p className="text-sm text-slate">No plan yet. Assignments appear here once a clearing plan is generated.</p>
        </Section>

        <Section title="Alerts" aside={alerts.length || undefined}>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate">No alerts.</p>
          ) : (
            <ul className="space-y-2">
              {alerts.map((a) => (
                <li key={a.id} className="flex gap-2 text-sm">
                  {ALERT_ICON[a.level]}
                  <span>{a.message}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </aside>
  )
}
