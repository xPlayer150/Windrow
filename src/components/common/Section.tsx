import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

interface SectionProps {
  title: string
  /** Short right-aligned context, such as a count or a data-source label. */
  aside?: ReactNode
  children: ReactNode
  /** Lets people fold away a section they aren't using. */
  collapsible?: boolean
  defaultOpen?: boolean
}

/** A titled region inside a side panel, separated by a hairline rather than a card. */
export function Section({ title, aside, children, collapsible = false, defaultOpen = true }: SectionProps) {
  if (collapsible) {
    return (
      <details open={defaultOpen} className="group/section border-b border-ice last:border-b-0">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 hover:bg-snow [&::-webkit-details-marker]:hidden">
          <ChevronRight className="h-4 w-4 shrink-0 text-steel transition-transform group-open/section:rotate-90" aria-hidden="true" />
          <h2 className="flex-1 text-[13px] font-semibold text-navy">{title}</h2>
          {aside ? <span className="text-xs text-slate">{aside}</span> : null}
        </summary>
        <div className="px-4 pb-4">{children}</div>
      </details>
    )
  }
  return (
    <section className="border-b border-ice px-4 py-4 last:border-b-0">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-navy">{title}</h2>
        {aside ? <div className="text-xs text-slate">{aside}</div> : null}
      </header>
      {children}
    </section>
  )
}
