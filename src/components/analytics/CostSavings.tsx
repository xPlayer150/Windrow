import { useState, memo } from 'react'
import {
  compareCosts,
  CO2_KG_PER_L_DIESEL,
  DEFAULT_COST_ASSUMPTIONS,
  type CostAssumptions,
  type CostMetric,
  type PlanCost,
} from '../../algorithms/costs/costModel'
import type { ClearingPlan } from '../../types/plan'
import { formatDuration } from '../../utils/format'
import { SourceTag } from '../common/SourceTag'

const money = (x: number) => `$${Math.round(x).toLocaleString()}`
const num = (x: number, unit: string, digits = 0) => `${x.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits })} ${unit}`

const ROWS: { key: CostMetric; label: string; fmt: (x: number) => string; hint: string }[] = [
  { key: 'totalCost', label: 'Cost', fmt: money, hint: 'Plow-hours × hourly rate + fuel' },
  { key: 'plowHours', label: 'Plow-hours', fmt: (x) => num(x, 'h', 1), hint: 'Each plow counted from leaving its depot until it is back' },
  { key: 'fuelL', label: 'Diesel', fmt: (x) => num(x, 'L'), hint: 'Plowing km × L/km plowing + travel km × L/km travel' },
  { key: 'co2Kg', label: 'CO₂', fmt: (x) => num(x / 1000, 't', 2), hint: `${CO2_KG_PER_L_DIESEL} kg CO₂ per litre of diesel` },
  { key: 'travelKm', label: 'Travel km', fmt: (x) => num(x, 'km', 1), hint: 'Driving between roads with the blade up' },
  { key: 'completionMin', label: 'Clear time', fmt: formatDuration, hint: 'Until the last plow clears its last road' },
]

const FIELDS: { key: keyof CostAssumptions; label: string; step: number }[] = [
  { key: 'hourlyRate', label: 'Plow + operator ($/h, no fuel)', step: 5 },
  { key: 'dieselPrice', label: 'Diesel ($/L)', step: 0.05 },
  { key: 'fuelPerKmPlowing', label: 'Fuel plowing (L/km)', step: 0.05 },
  { key: 'fuelPerKmTravel', label: 'Fuel travelling (L/km)', step: 0.05 },
]

function SavedCell({ saved, pct, fmt }: { saved: number; pct: number | null; fmt: (x: number) => string }) {
  if (Math.abs(saved) < 1e-6) return <span className="text-steel">—</span>
  const good = saved > 0
  return (
    <span className={`font-medium ${good ? 'text-cleared' : 'text-blocked'}`} title={`${good ? 'Saves' : 'Costs'} ${fmt(Math.abs(saved))}`}>
      {pct !== null ? `${good ? '−' : '+'}${Math.round(Math.abs(pct) * 100)}%` : `${good ? '−' : '+'}${fmt(Math.abs(saved))}`}
    </span>
  )
}

interface CostSavingsProps {
  plan: ClearingPlan | null
  baseline: ClearingPlan | null
}

/** Estimated operating cost of the Windrow plan against priority-only dispatch on the same roads and fleet. */
function CostSavingsInner({ plan, baseline }: CostSavingsProps) {
  const [assumptions, setAssumptions] = useState<CostAssumptions>(DEFAULT_COST_ASSUMPTIONS)
  const [editing, setEditing] = useState(false)
  const ready = plan && baseline && plan.routes.length > 0 && baseline.routes.length > 0
  const cmp = ready ? compareCosts(plan, baseline, assumptions) : null

  return (
    <>
      <header className="mb-1.5 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold" title="Baseline: each plow always drives to the most urgent remaining road, with no route optimization">
          Savings vs baseline
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setEditing((e) => !e)} aria-expanded={editing} className="text-xs font-medium text-signal hover:underline">
            {editing ? 'Done' : 'Assumptions'}
          </button>
          <SourceTag kind="estimate" label="Estimate" />
        </div>
      </header>
      {editing ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {FIELDS.map((f) => (
            <label key={f.key} className="flex flex-col text-xs text-slate">
              {f.label}
              <input
                type="number"
                min={0}
                step={f.step}
                value={assumptions[f.key]}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v) && v >= 0) setAssumptions((a) => ({ ...a, [f.key]: v }))
                }}
                className="mt-0.5 rounded border border-ice px-1.5 py-0.5 text-sm tabular-nums text-navy"
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => setAssumptions(DEFAULT_COST_ASSUMPTIONS)}
            className="col-span-2 justify-self-start text-xs text-slate hover:text-navy hover:underline"
          >
            Reset to defaults
          </button>
        </div>
      ) : cmp ? (
        <CostTable windrow={cmp.windrow} baseline={cmp.baseline} saved={cmp.saved} savedPct={cmp.savedPct} />
      ) : (
        <p className="text-sm text-slate">Shown once a plan exists. Windrow's routes are costed against priority-only dispatch on the same roads and fleet.</p>
      )}
    </>
  )
}

interface CostTableProps {
  windrow: PlanCost
  baseline: PlanCost
  saved: PlanCost
  savedPct: Record<CostMetric, number | null>
}

function CostTable({ windrow, baseline, saved, savedPct }: CostTableProps) {
  return (
    <table className="w-full whitespace-nowrap text-[13px] leading-[18px]">
      <thead>
        <tr className="text-left text-xs text-slate">
          <th className="font-normal" />
          <th className="text-right font-normal">Windrow</th>
          <th className="text-right font-normal">Baseline</th>
          <th className="text-right font-normal">Saved</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {ROWS.map((r) => (
          <tr key={r.key} title={r.hint}>
            <td className={`pr-2 ${r.key === 'totalCost' ? 'font-medium text-navy' : 'text-slate'}`}>{r.label}</td>
            <td className="px-1 text-right font-medium text-navy">{r.fmt(windrow[r.key])}</td>
            <td className="px-1 text-right text-slate">{r.fmt(baseline[r.key])}</td>
            <td className="pl-1 text-right">
              <SavedCell saved={saved[r.key]} pct={savedPct[r.key]} fmt={r.fmt} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export const CostSavings = memo(CostSavingsInner)
