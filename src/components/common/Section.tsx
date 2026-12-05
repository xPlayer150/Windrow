import type { ReactNode } from 'react'

interface SectionProps {
  title: string
  /** Short right-aligned context, such as a count or a data-source label. */
  aside?: ReactNode
  children: ReactNode
}

/** A titled region inside a side panel, separated by a hairline rather than a card. */
export function Section({ title, aside, children }: SectionProps) {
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
