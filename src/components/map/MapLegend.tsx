import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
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
const TIER_LABEL: Record<PriorityTier, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }

interface MapLegendProps {
  tierCounts: Record<PriorityTier, number> | null
  missing: PriorityCriterion[]
  /** Which road groups are drawn; null while the road layer is off. */
  roadGroups: Record<RoadGroup, boolean> | null
  onToggleRoadGroup: (id: RoadGroup) => void
  /** Adds the plow route key once a plan exists. */
  showRouteKey: boolean
}

/** Key for road colours, with live counts per tier. Tier rows double as show/hide toggles. */
export function MapLegend({ tierCounts, missing, roadGroups, onToggleRoadGroup, showRouteKey }: MapLegendProps) {
  const [open, setOpen] = useState(true)
  const noData = missing.filter((c) => c !== 'pedestrian')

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
          {count !== undefined ? <span className="ml-auto tabular-nums text-steel">{count.toLocaleString()}</span> : null}
        </button>
      </li>
    )
  }

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] rounded-md border border-ice bg-white/95 text-xs text-navy shadow-sm">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2 font-semibold">
        Road priority
        <ChevronDown className={`ml-auto h-3.5 w-3.5 text-slate transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
      </button>
      {open ? (
        <div className="border-t border-ice px-2 pb-2.5 pt-1.5">
          <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            {TIERS.map((t) => groupRow(t, TIER_LABEL[t], <Line color={PRIORITY_COLORS[t]} />, tierCounts?.[t]))}
            {groupRow('unscored', 'Not plowed by City', <Line color={MAP_COLORS.unscored} thin />)}
            <li className="flex items-center gap-2 whitespace-nowrap px-1 py-0.5">
              <Line color={MAP_COLORS.blocked} dashed />
              Closed
            </li>
            <li className="flex items-center gap-2 whitespace-nowrap px-1 py-0.5">
              <Line color={MAP_COLORS.cleared} />
              Cleared
            </li>
            {showRouteKey ? (
              <>
                <li className="flex items-center gap-2 whitespace-nowrap px-1 py-0.5">
                  <Line color="#2563eb" />
                  <Line color="#d946ef" />
                  Plow clearing (one colour per plow)
                </li>
                <li className="flex items-center gap-2 whitespace-nowrap px-1 py-0.5">
                  <Line color="#2563eb" dashed thin />
                  Plow travel only
                </li>
              </>
            ) : null}
          </ul>
          {tierCounts ? (
            <p className="mt-2 max-w-[17rem] border-t border-ice px-1 pt-1.5 text-slate">
              Click a tier to show or hide it. Click a road to see its score.
              {noData.length ? ` No data yet for ${noData.map((c) => CRITERION_LABELS[c].toLowerCase()).join(', ')}.` : ''}
              {missing.includes('pedestrian') ? ' Pedestrian access uses a neutral default.' : ' Pedestrian access is estimated from bus stops.'}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
