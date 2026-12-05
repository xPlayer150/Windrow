import { CRITERION_LABELS } from '../../algorithms/priority/weights'
import type { PriorityCriterion, PriorityTier } from '../../types/priority'
import { MAP_COLORS, PRIORITY_COLORS } from './mapStyle'

function Line({ color, dashed = false, thin = false }: { color: string; dashed?: boolean; thin?: boolean }) {
  return (
    <svg width="22" height="8" aria-hidden="true">
      <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth={thin ? 2 : 4} strokeLinecap="round" strokeDasharray={dashed ? '4 3' : undefined} />
    </svg>
  )
}

const TIERS: PriorityTier[] = ['critical', 'high', 'medium', 'low']
const TIER_LABEL: Record<PriorityTier, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }

interface MapLegendProps {
  tierCounts: Record<PriorityTier, number> | null
  missing: PriorityCriterion[]
}

/** Key for road colours, with live counts per priority tier. */
export function MapLegend({ tierCounts, missing }: MapLegendProps) {
  const noData = missing.filter((c) => c !== 'pedestrian')
  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] rounded-md border border-ice bg-white/95 px-3 py-2.5 text-xs text-navy shadow-sm">
      <p className="mb-1.5 font-semibold">Road priority</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
        {TIERS.map((t) => (
          <li key={t} className="flex items-center gap-2 whitespace-nowrap">
            <Line color={PRIORITY_COLORS[t]} />
            {TIER_LABEL[t]}
            {tierCounts ? <span className="ml-auto tabular-nums text-steel">{tierCounts[t].toLocaleString()}</span> : null}
          </li>
        ))}
        <li className="flex items-center gap-2 whitespace-nowrap">
          <Line color={MAP_COLORS.unscored} thin />
          Not plowed by City
        </li>
        <li className="flex items-center gap-2 whitespace-nowrap">
          <Line color={MAP_COLORS.blocked} dashed />
          Closed
        </li>
        <li className="flex items-center gap-2 whitespace-nowrap">
          <Line color={MAP_COLORS.cleared} />
          Cleared
        </li>
      </ul>
      {tierCounts ? (
        <p className="mt-2 max-w-[17rem] border-t border-ice pt-1.5 text-slate">
          Click a road to see its score.
          {noData.length ? ` No data yet for ${noData.map((c) => CRITERION_LABELS[c].toLowerCase()).join(', ')}.` : ''} Pedestrian access uses a neutral default.
        </p>
      ) : null}
    </div>
  )
}
