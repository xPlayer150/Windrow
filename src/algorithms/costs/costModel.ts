import type { ClearingPlan } from '../../types/plan'

/**
 * Operating-cost assumptions. These are planning estimates, not City figures:
 * the City does not publish a per-hour or per-km plowing cost. Every number is
 * editable in the dashboard so a coordinator can enter their own contract rates.
 */
export interface CostAssumptions {
  /** Plow truck with operator, $/h, excluding fuel. Paid from leaving the depot until back. */
  hourlyRate: number
  /** Diesel, $/L. */
  dieselPrice: number
  /** Fuel burned while plowing, L/km (blade down, heavy load). */
  fuelPerKmPlowing: number
  /** Fuel burned while travelling between roads, L/km. */
  fuelPerKmTravel: number
}

export const DEFAULT_COST_ASSUMPTIONS: CostAssumptions = {
  hourlyRate: 175,
  dieselPrice: 1.6,
  fuelPerKmPlowing: 0.65,
  fuelPerKmTravel: 0.45,
}

/** kg CO2 per litre of diesel burned (combustion only). */
export const CO2_KG_PER_L_DIESEL = 2.68

export interface PlanCost {
  plowHours: number
  totalKm: number
  travelKm: number
  fuelL: number
  fuelCost: number
  laborCost: number
  totalCost: number
  co2Kg: number
  /** Minutes until the last road is cleared. */
  completionMin: number
}

export function planCost(plan: ClearingPlan, a: CostAssumptions = DEFAULT_COST_ASSUMPTIONS): PlanCost {
  const serviceKm = plan.totals.serviceDistanceM / 1000
  const travelKm = plan.totals.deadheadDistanceM / 1000
  const plowHours = plan.routes.filter((r) => r.steps.length > 0).reduce((s, r) => s + r.returnMin, 0) / 60
  const fuelL = serviceKm * a.fuelPerKmPlowing + travelKm * a.fuelPerKmTravel
  const fuelCost = fuelL * a.dieselPrice
  const laborCost = plowHours * a.hourlyRate
  return {
    plowHours,
    totalKm: serviceKm + travelKm,
    travelKm,
    fuelL,
    fuelCost,
    laborCost,
    totalCost: fuelCost + laborCost,
    co2Kg: fuelL * CO2_KG_PER_L_DIESEL,
    completionMin: plan.totals.completionMin,
  }
}

export type CostMetric = keyof PlanCost

export interface CostComparison {
  windrow: PlanCost
  baseline: PlanCost
  /** baseline − windrow for each metric; positive means Windrow saves. */
  saved: PlanCost
  /** Saved over baseline, 0 to 1 (can be negative). null when the baseline is 0. */
  savedPct: Record<CostMetric, number | null>
}

export function compareCosts(windrow: ClearingPlan, baseline: ClearingPlan, a: CostAssumptions = DEFAULT_COST_ASSUMPTIONS): CostComparison {
  const w = planCost(windrow, a)
  const b = planCost(baseline, a)
  const keys = Object.keys(w) as CostMetric[]
  const saved = Object.fromEntries(keys.map((k) => [k, b[k] - w[k]])) as unknown as PlanCost
  const savedPct = Object.fromEntries(keys.map((k) => [k, b[k] > 0 ? (b[k] - w[k]) / b[k] : null])) as Record<CostMetric, number | null>
  return { windrow: w, baseline: b, saved, savedPct }
}
