import { Database, X } from 'lucide-react'
import { useState } from 'react'
import { SourceTag, type SourceKind } from '../common/SourceTag'

export interface DataSourceRow {
  name: string
  kind: SourceKind
  /** What it supplies and its state, in one short line. */
  detail: string
}

/** "Data" button in the top bar: lists every input and whether it is real, estimated or simulated. */
export function DataSources({ rows }: { rows: DataSourceRow[] }) {
  const [open, setOpen] = useState(false)
  const problems = rows.filter((r) => r.kind === 'missing').length
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-white/90 hover:bg-white/10"
      >
        <Database className="h-4 w-4" aria-hidden="true" />
        Data
        {problems ? <span className="rounded bg-amber-300/20 px-1 text-[11px] text-amber-200">{problems} missing</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-10 z-[1100] w-[440px] rounded-lg border border-ice bg-white p-3 text-navy shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">Data sources</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close data sources" className="rounded p-1 text-slate hover:bg-frost">
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="divide-y divide-frost">
            {rows.map((r) => (
              <li key={r.name} className="flex items-start gap-2 py-1.5 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-slate">{r.detail}</div>
                </div>
                <SourceTag kind={r.kind} />
              </li>
            ))}
          </ul>
          <p className="mt-2 border-t border-ice pt-2 text-xs text-steel">
            Real data comes from the named publisher, either live or from a downloaded file. Estimates follow a stated rule from real data. Simulated values come from the
            simulation or from settings you enter, and do not track any real vehicle.
          </p>
        </div>
      ) : null}
    </div>
  )
}
