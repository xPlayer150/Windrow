import { BarChart3, Map as MapIcon, SlidersHorizontal, Truck } from 'lucide-react'

export type MobileTab = 'map' | 'setup' | 'fleet' | 'analytics'

const TABS: { id: MobileTab; label: string; Icon: typeof MapIcon }[] = [
  { id: 'map', label: 'Map', Icon: MapIcon },
  { id: 'setup', label: 'Setup', Icon: SlidersHorizontal },
  { id: 'fleet', label: 'Fleet', Icon: Truck },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
]

/** Bottom navigation for phones and small tablets, where the three panels can't sit side by side. */
export function MobileTabs({ tab, onChange, fleetBadge }: { tab: MobileTab; onChange: (t: MobileTab) => void; fleetBadge?: number }) {
  return (
    <nav aria-label="Sections" className="grid shrink-0 grid-cols-4 border-t border-ice bg-white pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-current={tab === id ? 'page' : undefined}
          className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${tab === id ? 'text-signal' : 'text-slate hover:text-navy'}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
          {label}
          {id === 'fleet' && fleetBadge ? (
            <span
              className="absolute right-[calc(50%-1.4rem)] top-2 min-w-4 rounded-full bg-blocked px-1 text-[10px] leading-4 text-white"
              aria-label={`${fleetBadge} alerts`}
            >
              {fleetBadge}
            </span>
          ) : null}
          {tab === id ? <span className="absolute inset-x-6 top-0 h-0.5 rounded-b bg-signal" aria-hidden="true" /> : null}
        </button>
      ))}
    </nav>
  )
}
