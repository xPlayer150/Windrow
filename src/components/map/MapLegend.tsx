import { MAP_COLORS, PRIORITY_COLORS } from './mapStyle'

function Line({ color, dashed = false }: { color: string; dashed?: boolean }) {
  return (
    <svg width="22" height="8" aria-hidden="true">
      <line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={dashed ? '4 3' : undefined} />
    </svg>
  )
}

const ROWS: { label: string; color: string; dashed?: boolean }[] = [
  { label: 'Critical', color: PRIORITY_COLORS.critical },
  { label: 'High', color: PRIORITY_COLORS.high },
  { label: 'Medium', color: PRIORITY_COLORS.medium },
  { label: 'Low', color: PRIORITY_COLORS.low },
  { label: 'Not yet scored', color: MAP_COLORS.unscored },
  { label: 'Cleared', color: MAP_COLORS.cleared },
  { label: 'Closed or blocked', color: MAP_COLORS.blocked, dashed: true },
]

/** Static key for road-segment colours. Priority tiers appear once scoring runs. */
export function MapLegend() {
  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] rounded-md border border-ice bg-white/95 px-3 py-2.5 text-xs text-navy shadow-sm">
      <p className="mb-1.5 font-semibold">Road segments</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
        {ROWS.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            <Line color={r.color} dashed={r.dashed} />
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
