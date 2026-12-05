type Kind = 'live' | 'simulated' | 'sample' | 'placeholder'

const STYLES: Record<Kind, string> = {
  live: 'bg-signal-soft text-signal',
  simulated: 'bg-amber-50 text-amber-800',
  sample: 'bg-frost text-slate',
  placeholder: 'bg-frost text-steel',
}

const LABELS: Record<Kind, string> = {
  live: 'Live data',
  simulated: 'Simulated',
  sample: 'Sample',
  placeholder: 'Awaiting plan',
}

/** Marks where a value comes from, so live, simulated and sample data are never confused. */
export function SourceTag({ kind, label }: { kind: Kind; label?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${STYLES[kind]}`}>
      {label ?? LABELS[kind]}
    </span>
  )
}
