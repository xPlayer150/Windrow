import { PRIORITY_CRITERIA, type CriterionScores, type PriorityTier, type PriorityWeights } from '../../types/priority'
import { normalizeWeights } from './weights'

export const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0)

/**
 * Weighted Sum Model: P_i = Σ_j w_j · x_ij.
 * Weights are normalized to sum to 1 and scores clamped to [0, 1], so P_i ∈ [0, 1].
 */
export function weightedSum(scores: CriterionScores, weights: PriorityWeights): number {
  const w = normalizeWeights(weights)
  let total = 0
  for (const k of PRIORITY_CRITERIA) total += w[k] * clamp01(scores[k])
  return clamp01(total)
}

/** Operational priority: OP_i = P_i · (1 + λ · U_i). With λ ≥ 0 and U_i ∈ [0, 1], OP_i ∈ [0, 1 + λ]. */
export function operationalPriority(infrastructure: number, urgency: number, lambda: number): number {
  return clamp01(infrastructure) * (1 + Math.max(0, lambda) * clamp01(urgency))
}

/** Lower bounds on OP_i for each tier. Planning assumptions, tuned for the demo; adjustable. */
export interface TierThresholds {
  critical: number
  high: number
  medium: number
}

export const DEFAULT_TIER_THRESHOLDS: TierThresholds = { critical: 0.55, high: 0.35, medium: 0.2 }

export function classifyPriority(op: number, t: TierThresholds = DEFAULT_TIER_THRESHOLDS): PriorityTier {
  if (op >= t.critical) return 'critical'
  if (op >= t.high) return 'high'
  if (op >= t.medium) return 'medium'
  return 'low'
}
