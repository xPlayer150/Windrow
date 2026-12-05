import { PRIORITY_CRITERIA, type PriorityCriterion, type PriorityWeights } from '../../types/priority'

/**
 * Illustrative starting weights for the Weighted Sum Model.
 * These are not official municipal standards.
 */
export const DEFAULT_WEIGHTS: PriorityWeights = {
  emergency: 0.3,
  transit: 0.25,
  pedestrian: 0.2,
  roadClass: 0.15,
  facilities: 0.1,
}

export const CRITERION_LABELS: Record<PriorityCriterion, string> = {
  emergency: 'Emergency services and hospitals',
  transit: 'Public transit',
  pedestrian: 'Pedestrian accessibility',
  roadClass: 'Road class and traffic',
  facilities: 'Schools and essential facilities',
}

/** Scales weights so they are non-negative and sum to 1. All-zero input returns equal weights. */
export function normalizeWeights(weights: PriorityWeights): PriorityWeights {
  let total = 0
  for (const key of PRIORITY_CRITERIA) total += Math.max(0, weights[key])
  const out = {} as PriorityWeights
  for (const key of PRIORITY_CRITERIA) {
    out[key] = total > 0 ? Math.max(0, weights[key]) / total : 1 / PRIORITY_CRITERIA.length
  }
  return out
}

/**
 * Sets one criterion's weight and rescales the others proportionally,
 * so the result still sums to 1. If the others are all zero, they share
 * the remainder equally.
 */
export function setWeight(weights: PriorityWeights, key: PriorityCriterion, value: number): PriorityWeights {
  const target = Math.min(1, Math.max(0, value))
  const others = PRIORITY_CRITERIA.filter((k) => k !== key)
  const othersTotal = others.reduce((sum, k) => sum + weights[k], 0)
  const remainder = 1 - target
  const out = { ...weights, [key]: target }
  for (const k of others) {
    out[k] = othersTotal > 0 ? (weights[k] / othersTotal) * remainder : remainder / others.length
  }
  return out
}

/**
 * Whole-number percentages that always sum to exactly 100,
 * using the largest-remainder method.
 */
export function toDisplayPercents(weights: PriorityWeights): Record<PriorityCriterion, number> {
  const normalized = normalizeWeights(weights)
  const raw = PRIORITY_CRITERIA.map((k) => ({ k, exact: normalized[k] * 100 }))
  const floored = raw.map((r) => ({ ...r, value: Math.floor(r.exact), rem: r.exact - Math.floor(r.exact) }))
  let missing = 100 - floored.reduce((s, r) => s + r.value, 0)
  const byRemainder = [...floored].sort((a, b) => b.rem - a.rem)
  for (const r of byRemainder) {
    if (missing <= 0) break
    r.value += 1
    missing -= 1
  }
  const out = {} as Record<PriorityCriterion, number>
  for (const r of byRemainder) out[r.k] = r.value
  return out
}
