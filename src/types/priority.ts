/** Criteria of the Weighted Sum Model, in display order. */
export const PRIORITY_CRITERIA = ['emergency', 'transit', 'pedestrian', 'roadClass', 'facilities'] as const

export type PriorityCriterion = (typeof PRIORITY_CRITERIA)[number]

/** Weights w_j. Must be non-negative and sum to 1. */
export type PriorityWeights = Record<PriorityCriterion, number>

/** Normalized criterion scores x_ij for one segment, each in [0, 1]. */
export type CriterionScores = Record<PriorityCriterion, number>

export type PriorityTier = 'critical' | 'high' | 'medium' | 'low'

export interface RoadPriority {
  segmentId: string
  scores: CriterionScores
  /** P_i = sum_j w_j * x_ij, in [0, 1]. */
  infrastructurePriority: number
  /** U_i, weather-driven urgency, in [0, 1]. */
  urgency: number
  /** OP_i = P_i * (1 + lambda * U_i). */
  operationalPriority: number
  tier: PriorityTier
}
