import { PanelBottomClose, PanelBottomOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'

type Side = 'left' | 'right' | 'bottom'

const ICONS = {
  left: { open: PanelLeftClose, closed: PanelLeftOpen },
  right: { open: PanelRightClose, closed: PanelRightOpen },
  bottom: { open: PanelBottomClose, closed: PanelBottomOpen },
} as const

/** Icon button that collapses or expands a side panel. */
export function PanelToggle({ side, collapsed, label, onToggle }: { side: Side; collapsed: boolean; label: string; onToggle: () => void }) {
  const Icon = collapsed ? ICONS[side].closed : ICONS[side].open
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      aria-label={`${collapsed ? 'Show' : 'Hide'} ${label}`}
      title={`${collapsed ? 'Show' : 'Hide'} ${label}`}
      className="rounded p-1 text-steel hover:bg-frost hover:text-navy"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** Narrow strip left behind by a collapsed side panel: the toggle plus the panel's name, written vertically. */
export function CollapsedRail({ side, label, onToggle, className = '' }: { side: 'left' | 'right'; label: string; onToggle: () => void; className?: string }) {
  return (
    <aside aria-label={label} className={`flex w-10 shrink-0 flex-col items-center gap-3 bg-white py-2 ${side === 'left' ? 'border-r' : 'border-l'} border-ice ${className}`}>
      <PanelToggle side={side} collapsed label={label} onToggle={onToggle} />
      <button type="button" onClick={onToggle} className="text-xs font-semibold text-slate [writing-mode:vertical-rl] hover:text-navy">
        {label}
      </button>
    </aside>
  )
}
