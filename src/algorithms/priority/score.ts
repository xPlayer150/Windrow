import type { Facility, LngLat, RoadNetwork, RoadSegment } from '../../types/geo'
import { PRIORITY_CRITERIA, type CriterionScores, type PriorityCriterion, type PriorityTier, type PriorityWeights, type RoadPriority } from '../../types/priority'
import type { BusStop } from '../../types/transit'
import { normalizeStreetName } from '../../utils/streetNames'
import { facilityScore, FACILITY_INFLUENCE, PEDESTRIAN_NEUTRAL, roadClassScore, TRANSIT_STOP_RADIUS_M, transitScore } from './criteria'
import { localProjection, PointGrid, pointToPolylineMeters } from './geometry'
import { normalizeWeights } from './weights'
import { classifyPriority, clamp01, DEFAULT_TIER_THRESHOLDS, operationalPriority, weightedSum, type TierThresholds } from './wsm'

export type DataStatus = 'data' | 'no-data' | 'neutral-default'

export interface CriterionExplanation {
  criterion: PriorityCriterion
  score: number
  weight: number
  contribution: number
  status: DataStatus
  detail: string
}

export interface PriorityExplanation extends RoadPriority {
  lambda: number
  criteria: CriterionExplanation[]
  /** Set when a special instruction forced the tier. */
  override: string | null
}

export interface ScoringContext {
  weights: PriorityWeights
  lambda: number
  urgency: number
  facilities: Facility[] | null
  stops: BusStop[] | null
  /** Street names the coordinator asked to prioritize. */
  prioritizedNames?: string[]
  thresholds?: TierThresholds
}

export interface ScoringResult {
  priorities: Map<string, PriorityExplanation>
  tierCounts: Record<PriorityTier, number>
  /** Criteria with no data behind them for this run. */
  missing: PriorityCriterion[]
}

const fmtM = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`)
const KIND_LABEL: Record<Facility['kind'], string> = {
  hospital: 'Hospital',
  fire_station: 'Fire station',
  ambulance_station: 'Ambulance station',
  police: 'Police station',
  school: 'School',
  pharmacy: 'Pharmacy',
  clinic: 'Clinic',
  essential: 'Community service',
}

/**
 * Scores every required segment with the Weighted Sum Model and the weather
 * urgency factor. Pure function: no React, no network access.
 */
export function scoreNetwork(network: RoadNetwork, ctx: ScoringContext): ScoringResult {
  const weights = normalizeWeights(ctx.weights)
  const thresholds = ctx.thresholds ?? DEFAULT_TIER_THRESHOLDS
  const refLat = network.nodes.values().next().value?.position[1] ?? 43.6
  const proj = localProjection(refLat)

  const facilityGrid = new PointGrid<Facility>(500)
  for (const f of ctx.facilities ?? []) facilityGrid.add(proj.toXY(f.position), f)
  const stopGrid = new PointGrid<BusStop>(200)
  for (const s of ctx.stops ?? []) stopGrid.add(proj.toXY(s.position), s)

  const ridership = (ctx.stops ?? []).map((s) => s.ridership).filter((r): r is number => r !== null && r > 0).sort((a, b) => a - b)
  const medianRidership = ridership.length ? ridership[Math.floor(ridership.length / 2)] : null
  const maxFacilityRadius = Math.max(...Object.values(FACILITY_INFLUENCE).map((f) => f.radiusM))
  const prioritized = new Set((ctx.prioritizedNames ?? []).map(normalizeStreetName))

  const hasFacilities = (ctx.facilities?.length ?? 0) > 0
  const hasStops = (ctx.stops?.length ?? 0) > 0
  const missing: PriorityCriterion[] = ['pedestrian']
  if (!hasFacilities) missing.push('emergency', 'facilities')
  if (!hasStops) missing.push('transit')

  const priorities = new Map<string, PriorityExplanation>()
  const tierCounts: Record<PriorityTier, number> = { critical: 0, high: 0, medium: 0, low: 0 }

  for (const seg of network.segments.values()) {
    if (!seg.required) continue
    const line = seg.geometry.map((p: LngLat) => proj.toXY(p))
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const [x, y] of line) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }

    const nearEmergency: { facility: Facility; distanceM: number }[] = []
    const nearFacilities: { facility: Facility; distanceM: number }[] = []
    for (const { xy, item } of facilityGrid.near(minX, minY, maxX, maxY, maxFacilityRadius)) {
      const inf = FACILITY_INFLUENCE[item.kind]
      const d = pointToPolylineMeters(xy, line)
      if (d > inf.radiusM) continue
      ;(inf.criterion === 'emergency' ? nearEmergency : nearFacilities).push({ facility: item, distanceM: d })
    }
    const emergency = facilityScore(nearEmergency)
    const facilities = facilityScore(nearFacilities)

    const stops: BusStop[] = []
    for (const { xy, item } of stopGrid.near(minX, minY, maxX, maxY, TRANSIT_STOP_RADIUS_M)) {
      if (pointToPolylineMeters(xy, line) <= TRANSIT_STOP_RADIUS_M) stops.push(item)
    }

    const scores: CriterionScores = {
      emergency: emergency.score,
      transit: transitScore(stops, medianRidership),
      pedestrian: PEDESTRIAN_NEUTRAL,
      roadClass: roadClassScore(seg.roadClass, seg.lanes),
      facilities: facilities.score,
    }

    const p = weightedSum(scores, weights)
    const op = operationalPriority(p, ctx.urgency, ctx.lambda)
    const isPrioritized = seg.name !== null && prioritized.has(normalizeStreetName(seg.name))
    const tier = isPrioritized ? 'critical' : classifyPriority(op, thresholds)
    tierCounts[tier]++

    priorities.set(seg.id, {
      segmentId: seg.id,
      scores,
      infrastructurePriority: p,
      urgency: clamp01(ctx.urgency),
      operationalPriority: op,
      tier,
      lambda: ctx.lambda,
      override: isPrioritized ? 'Prioritized by a special instruction' : null,
      criteria: PRIORITY_CRITERIA.map((c) => ({
        criterion: c,
        score: scores[c],
        weight: weights[c],
        contribution: weights[c] * scores[c],
        ...explain(c, seg, { emergency, facilities, stops, hasFacilities, hasStops }),
      })),
    })
  }

  return { priorities, tierCounts, missing }
}

function explain(
  c: PriorityCriterion,
  seg: RoadSegment,
  d: {
    emergency: ReturnType<typeof facilityScore>
    facilities: ReturnType<typeof facilityScore>
    stops: BusStop[]
    hasFacilities: boolean
    hasStops: boolean
  },
): { status: DataStatus; detail: string } {
  switch (c) {
    case 'emergency':
    case 'facilities': {
      if (!d.hasFacilities) return { status: 'no-data', detail: 'No facility data loaded; scored 0.' }
      const best = (c === 'emergency' ? d.emergency : d.facilities).best
      return best
        ? { status: 'data', detail: `${KIND_LABEL[best.facility.kind]} ${fmtM(best.distanceM)} away: ${best.facility.name}` }
        : { status: 'data', detail: 'None within range.' }
    }
    case 'transit':
      if (!d.hasStops) return { status: 'no-data', detail: 'MiWay stop data not loaded; scored 0.' }
      return { status: 'data', detail: d.stops.length ? `${d.stops.length} bus stop${d.stops.length > 1 ? 's' : ''} within ${TRANSIT_STOP_RADIUS_M} m.` : 'No bus stops on this segment.' }
    case 'pedestrian':
      return { status: 'neutral-default', detail: 'No sidewalk data yet; neutral 0.5 for every road.' }
    case 'roadClass':
      return { status: 'data', detail: `${seg.sourceClass ?? seg.roadClass}${seg.lanes ? `, ${seg.lanes} lanes` : ''}` }
  }
}
