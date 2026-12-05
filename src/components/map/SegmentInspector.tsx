import { ChevronDown, X } from 'lucide-react'
import { useState } from 'react'
import { CRITERION_LABELS } from '../../algorithms/priority/weights'
import type { PriorityExplanation } from '../../algorithms/priority/score'
import type { RoadNetwork } from '../../types/geo'
import { PRIORITY_COLORS } from './mapStyle'

const fmt = (x: number, d = 2) => x.toFixed(d)

const STATUS_NOTE = {
  data: null,
  estimate: 'Estimate',
  'no-data': 'No data',
  'neutral-default': 'Neutral default',
} as const

interface SegmentInspectorProps {
  network: RoadNetwork
  segmentId: string
  priority: PriorityExplanation | null
  urgencySource: 'forecast' | 'simulated' | 'none'
  onClose: () => void
}

/** Explains one road segment: attributes, then every term of its priority score. */
export function SegmentInspector({ network, segmentId, priority, urgencySource, onClose }: SegmentInspectorProps) {
  const seg = network.segments.get(segmentId)
  const [minimized, setMinimized] = useState(false)
  if (!seg) return null
  const from = network.nodes.get(seg.fromNodeId)
  const to = network.nodes.get(seg.toNodeId)

  return (
    <aside
      aria-label="Road segment details"
      className="pointer-events-auto absolute bottom-8 right-3 z-[600] max-h-[calc(100%-5rem)] w-80 overflow-y-auto rounded-md border border-ice bg-white text-xs text-navy shadow-md"
    >
      <header className="sticky top-0 flex items-start gap-2 border-b border-ice bg-white px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{seg.name ?? 'Unnamed road'}</h2>
          <p className="text-slate">
            Segment {seg.id}
            {minimized && priority ? <span className="capitalize"> · {priority.tier} priority</span> : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMinimized((m) => !m)}
          aria-expanded={!minimized}
          className="rounded p-1 text-steel hover:bg-frost hover:text-navy"
          aria-label={minimized ? 'Expand segment details' : 'Minimize segment details'}
          title={minimized ? 'Expand' : 'Minimize'}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${minimized ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={onClose} className="rounded p-1 text-steel hover:bg-frost hover:text-navy" aria-label="Close segment details">
          <X className="h-4 w-4" />
        </button>
      </header>

      {minimized ? null : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-3 py-2.5">
            <dt className="text-slate">Class</dt>
            <dd>
              {seg.sourceClass ?? seg.roadClass}
              {seg.sourceClass && seg.sourceClass !== seg.roadClass ? <span className="text-steel"> ({seg.roadClass})</span> : null}
            </dd>
            <dt className="text-slate">Length</dt>
            <dd className="tabular-nums">{Math.round(seg.lengthMeters).toLocaleString()} m</dd>
            <dt className="text-slate">Lanes</dt>
            <dd>{seg.lanes ?? 'Not published'}</dd>
            <dt className="text-slate">One-way</dt>
            <dd>{seg.oneway ? 'Yes' : 'No'}</dd>
            <dt className="text-slate">Nodes</dt>
            <dd className="tabular-nums">
              {from?.segmentIds.length ?? 0}-way to {to?.segmentIds.length ?? 0}-way junction
            </dd>
            <dt className="text-slate">Plowed</dt>
            <dd>{seg.required ? 'Yes, in this operation' : 'No, provincial highway or ramp'}</dd>
          </dl>

          {priority ? (
            <section className="border-t border-ice px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold">Priority</h3>
                <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold capitalize text-white" style={{ background: PRIORITY_COLORS[priority.tier] }}>
                  {priority.tier}
                </span>
              </div>
              <table className="w-full tabular-nums">
                <thead className="text-left text-slate">
                  <tr>
                    <th className="pb-1 font-normal">Criterion</th>
                    <th className="pb-1 pl-3 text-right font-normal">x</th>
                    <th className="pb-1 pl-3 text-right font-normal">w</th>
                    <th className="pb-1 pl-3 text-right font-normal">w·x</th>
                  </tr>
                </thead>
                <tbody>
                  {priority.criteria.map((c) => (
                    <tr key={c.criterion} className="border-t border-frost align-top">
                      <td className="py-1 pr-2">
                        {CRITERION_LABELS[c.criterion]}
                        <span className="block text-steel">
                          {STATUS_NOTE[c.status] ? <strong className="font-medium text-amber-800">{STATUS_NOTE[c.status]}. </strong> : null}
                          {c.detail}
                        </span>
                      </td>
                      <td className="py-1 pl-3 text-right">{fmt(c.score)}</td>
                      <td className="py-1 pl-3 text-right">{fmt(c.weight)}</td>
                      <td className="py-1 pl-3 text-right font-medium">{fmt(c.contribution, 3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 border-t border-ice pt-2 tabular-nums">
                <dt>Infrastructure priority P = Σ w·x</dt>
                <dd className="text-right font-medium">{fmt(priority.infrastructurePriority, 3)}</dd>
                <dt>
                  Weather urgency U <span className="text-steel">({urgencySource === 'none' ? 'no weather data' : urgencySource})</span>
                </dt>
                <dd className="text-right">{fmt(priority.urgency)}</dd>
                <dt>Weather influence λ</dt>
                <dd className="text-right">{fmt(priority.lambda)}</dd>
                <dt className="font-semibold">Operational priority P(1 + λU)</dt>
                <dd className="text-right font-semibold">{fmt(priority.operationalPriority, 3)}</dd>
              </dl>
              {priority.override ? <p className="mt-2 rounded bg-frost px-2 py-1 font-medium">{priority.override}: shown as critical.</p> : null}
            </section>
          ) : seg.required ? (
            <p className="border-t border-ice px-3 py-2.5 text-slate">Scoring…</p>
          ) : null}
        </>
      )}
    </aside>
  )
}
