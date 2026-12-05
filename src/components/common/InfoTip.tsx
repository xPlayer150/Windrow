import { Info } from 'lucide-react'
import type { ReactNode } from 'react'

/** A small "i" that shows longer help on hover or keyboard focus, keeping the panel itself short. */
export function InfoTip({ label, children, align = 'right' }: { label: string; children: ReactNode; align?: 'left' | 'right' }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button type="button" aria-label={label} className="inline-flex h-5 w-5 items-center justify-center rounded text-steel hover:text-navy focus-visible:text-navy">
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-6 z-[1100] w-60 rounded-md border border-ice bg-white p-2.5 text-xs font-normal leading-relaxed text-slate opacity-0 shadow-sm transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${
          align === 'right' ? 'right-0' : 'left-0'
        }`}
      >
        {children}
      </span>
    </span>
  )
}
