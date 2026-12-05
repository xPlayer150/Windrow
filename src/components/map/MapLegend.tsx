import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { plowColor } from '../fleet/plowColors'
import { CRITERION_LABELS } from '../../algorithms/priority/weights'
import type { PriorityCriterion, PriorityTier } from '../../types/priority'
import type { RoadGroup } from './highlight'
import { MAP_COLORS, PRIORITY_COLORS } from './mapStyle'

function Line({ color, dashed = false, thin = false }: { color: string; dashed?: boolean; thin?: boolean }) {
  return (
    <svg width="22" height="8" aria-hidden="true" className="shrink-0">
      <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth={thin ? 2 : 4} strokeLinecap="round" strokeDasharray={dashed ? '4 3' : undefined} />
    </svg>
  )
}

const TIERS: PriorityTier[] = ['critical', 'high', 'medium', 'low']
const TIER_LABEL: Record<PriorityTier, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export type MapView = 'priority' | 'routes'

interface MapLegendProps {
  tierCounts: Record<PriorityTier, number> | null
  missing: PriorityCriterion[]
  /** Which road groups are drawn; null while the road layer is off. */
  roadGroups: Record<RoadGroup, boolean> | null
  onToggleRoadGroup: (id: RoadGroup) => void
  /** True once a plan with routes exists; enables the view switch. */
  hasRoutes: boolean
  view: MapView
  onViewChange: (view: MapView) => void
}

/**
 * Map key and view switch. "Priority" colours every road by its tier (tier rows double as
 * show/hide toggles); "Plow routes" colours roads by the plow assigned to clear them.
 */
export function MapLegend({ tierCounts, missing, roadGroups, onToggleRoadGroup, hasRoutes, view, onViewChange }: MapLegendProps) {
  // Start folded on phones, where the key would cover most of the map.
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 640)
  const noData = missing.filter((c) => c !== 'pedestrian')
  const showing: MapView = hasRoutes ? view : 'priority'

  const groupRow = (id: RoadGroup, label: string, line: ReactNode, count?: number) => {
    const on = roadGroups?.[id] ?? true
    return (
      <li key={id}>
        <button
          type="button"
          disabled={!roadGroups}
          onClick={() => onToggleRoadGroup(id)}
          aria-pressed={on}
          title={roadGroups ? (on ? `Hide ${label.toLowerCase()} roads` : `Show ${label.toLowerCase()} roads`) : undefined}
          className={`flex w-full items-center gap-2 whitespace-nowrap rounded px-1 py-0.5 text-left enabled:hover:bg-frost ${on ? '' : 'text-steel line-through opacity-60'}`}
        >
          {line}
          {label}
          {count !== undefined ? <span className="ml-auto pl-2 tabular-nums text-steel">{count.toLocaleString()}</span> : null}
        </button>
      </li>
    )
  }
  const keyRow = (line: ReactNode, label: string) => (
    <li className="flex items-center gap-2 whitespace-nowrap px-1 py-0.5">
      {line}
      {label}
    </li>
  )
  const tab = (id: MapView, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={showing === id}
      onClick={() => {
        onViewChange(id)
        setOpen(true)
      }}
      className={`h-7 rounded px-2.5 font-semibold ${showing === id ? 'bg-navy text-white' : 'text-slate hover:bg-frost hover:text-navy'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] w-[15.5rem] rounded-md border border-ice bg-white/95 text-xs text-navy shadow-sm">
      <div className="flex items-center gap-1 p-1.5">
        {hasRoutes ? (
          <div role="tablist" aria-label="Map colours" className="flex gap-0.5">
            {tab('priority', 'Priority')}
            {tab('routes', 'Plow routes')}
          </div>
        ) : (
          <span className="px-1.5 font-semibold">Road priority</span>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Hide map key' : 'Show map key'}
          className="ml-auto rounded p-1 text-slate hover:bg-frost hover:text-navy"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? '' : 'rotate-180'}`} aria-hidden="true" />
        </button>
      </div>
      {open ? (
        <div className="border-t border-ice px-2 pb-2.5 pt-1.5">
          {showing === 'priority' ? (
            <>
              <ul className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                {TIERS.map((t) => groupRow(t, TIER_LABEL[t], <Line color={PRIORITY_COLORS[t]} />, tierCounts?.[t]))}
              </ul>
              <ul className="space-y-0.5">
                {groupRow('unscored', 'Not plowed by City', <Line color={MAP_COLORS.unscored} thin />)}
                {keyRow(<Line color={MAP_COLORS.blocked} dashed />, 'Closed')}
                {keyRow(<Line color={MAP_COLORS.cleared} />, 'Cleared')}
              </ul>
              {tierCounts ? (
                <p className="mt-1.5 border-t border-ice px-1 pt-1.5 leading-snug text-slate">
                  Click a road to see why it scored that way.
                  {noData.length ? ` No data yet for ${noData.map((c) => CRITERION_LABELS[c].toLowerCase()).join(', ')}.` : ''}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <ul className="space-y-0.5">
                {keyRow(
                  <span className="flex gap-0.5">
                    <Line color={plowColor(0)} />
                    <Line color={plowColor(1)} />
                  </span>,
                  'Clearing, one colour per plow',
                )}
                {keyRow(<Line color={plowColor(0)} dashed thin />, 'Travel only, blade up')}
                {keyRow(<Line color={MAP_COLORS.cleared} />, 'Cleared in the simulation')}
                {keyRow(<Line color={MAP_COLORS.blocked} dashed />, 'Closed')}
              </ul>
              <p className="mt-1.5 border-t border-ice px-1 pt-1.5 leading-snug text-slate">
                Click a route to follow that plow. Switch to Priority to inspect a road.
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
