export type SourceKind = 'live' | 'static' | 'estimate' | 'simulated' | 'sample' | 'placeholder' | 'missing'
type Kind = SourceKind

const STYLES: Record<Kind, string> = {
  live: 'bg-signal-soft text-signal',
  static: 'bg-emerald-50 text-emerald-800',
  estimate: 'bg-violet-50 text-violet-800',
  missing: 'bg-red-50 text-blocked',
  simulated: 'bg-amber-50 text-amber-800',
  sample: 'bg-frost text-slate',
  placeholder: 'bg-frost text-steel',
}

const LABELS: Record<Kind, string> = {
  live: 'Live data',
  static: 'Real data, file',
  estimate: 'Estimate',
  missing: 'Not loaded',
  simulated: 'Simulated',
  sample: 'Sample',
  placeholder: 'Awaiting plan',
}

/** Marks where a value comes from, so real (live or file), estimated, simulated and sample data are never confused. */
export function SourceTag({ kind, label }: { kind: Kind; label?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${STYLES[kind]}`}>
      {label ?? LABELS[kind]}
    </span>
  )
}
