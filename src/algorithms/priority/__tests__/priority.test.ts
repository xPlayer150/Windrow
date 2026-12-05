import { describe, expect, it } from 'vitest'
import { graphFromLines } from '../../graph/fromLines'
import { BUS_TRIPS_SATURATION, combineTransit, distanceDecay, facilityScore, pedestrianScore, PEDESTRIAN_NEUTRAL, roadClassScore, routeScore, stopScore, TRANSIT_SATURATION } from '../criteria'
import { scoreNetwork } from '../score'
import { weatherUrgency, URGENCY_WEIGHTS } from '../urgency'
import { DEFAULT_WEIGHTS, normalizeWeights, setWeight, toDisplayPercents } from '../weights'
import { classifyPriority, operationalPriority, weightedSum } from '../wsm'
import type { CriterionScores, PriorityWeights } from '../../../types/priority'
import type { BusStop } from '../../../types/transit'

const stop = (id: string, extra: Partial<BusStop> = {}): BusStop => ({
  id,
  code: null,
  name: id,
  position: [0, 0],
  routeIds: ['1'],
  tripsPerDay: null,
  accessible: null,
  accessibleSource: null,
  hasShelter: null,
  shelterType: null,
  inService: null,
  source: 'gtfs',
  ...extra,
})

const sum = (w: PriorityWeights) => Object.values(w).reduce((a, b) => a + b, 0)
const ones: CriterionScores = { emergency: 1, transit: 1, pedestrian: 1, roadClass: 1, facilities: 1 }
const zeros: CriterionScores = { emergency: 0, transit: 0, pedestrian: 0, roadClass: 0, facilities: 0 }

describe('weights', () => {
  it('defaults match the spec and sum to 1', () => {
    expect(DEFAULT_WEIGHTS).toEqual({ emergency: 0.3, transit: 0.25, pedestrian: 0.2, roadClass: 0.15, facilities: 0.1 })
    expect(sum(DEFAULT_WEIGHTS)).toBeCloseTo(1, 12)
  })

  it('normalizes arbitrary positive weights to sum to 1', () => {
    const w = normalizeWeights({ emergency: 3, transit: 1, pedestrian: 0, roadClass: 0, facilities: 0 })
    expect(w.emergency).toBeCloseTo(0.75)
    expect(w.transit).toBeCloseTo(0.25)
    expect(sum(w)).toBeCloseTo(1, 12)
  })

  it('clamps negatives and falls back to equal weights when all are zero', () => {
    expect(normalizeWeights({ emergency: -1, transit: 1, pedestrian: 0, roadClass: 0, facilities: 0 }).transit).toBe(1)
    const eq = normalizeWeights({ emergency: 0, transit: 0, pedestrian: 0, roadClass: 0, facilities: 0 })
    expect(Object.values(eq).every((v) => v === 0.2)).toBe(true)
  })

  it('setWeight keeps the total at 1 and preserves the others’ proportions', () => {
    const w = setWeight(DEFAULT_WEIGHTS, 'emergency', 0.5)
    expect(w.emergency).toBe(0.5)
    expect(sum(w)).toBeCloseTo(1, 12)
    expect(w.transit / w.pedestrian).toBeCloseTo(0.25 / 0.2)
  })

  it('display percents always total exactly 100', () => {
    const w = normalizeWeights({ emergency: 1, transit: 1, pedestrian: 1, roadClass: 0, facilities: 0 })
    const p = toDisplayPercents(w)
    expect(Object.values(p).reduce((a, b) => a + b, 0)).toBe(100)
  })
})

describe('weighted sum model', () => {
  it('P = Σ w·x', () => {
    const x: CriterionScores = { emergency: 0.5, transit: 1, pedestrian: 0, roadClass: 0.4, facilities: 0 }
    expect(weightedSum(x, DEFAULT_WEIGHTS)).toBeCloseTo(0.3 * 0.5 + 0.25 * 1 + 0.15 * 0.4, 12)
  })

  it('is bounded by [0, 1] and clamps out-of-range scores', () => {
    expect(weightedSum(ones, DEFAULT_WEIGHTS)).toBeCloseTo(1, 12)
    expect(weightedSum(zeros, DEFAULT_WEIGHTS)).toBe(0)
    expect(weightedSum({ ...ones, emergency: 5 }, DEFAULT_WEIGHTS)).toBeCloseTo(1, 12)
  })

  it('OP = P(1 + λU)', () => {
    expect(operationalPriority(0.4, 0.5, 0.5)).toBeCloseTo(0.5)
    expect(operationalPriority(0.4, 0, 0.5)).toBeCloseTo(0.4)
    expect(operationalPriority(0.4, 1, 0)).toBeCloseTo(0.4)
    expect(operationalPriority(1, 1, 0.5)).toBeCloseTo(1.5)
  })

  it('classifies by threshold', () => {
    expect(classifyPriority(0.7)).toBe('critical')
    expect(classifyPriority(0.55)).toBe('critical')
    expect(classifyPriority(0.4)).toBe('high')
    expect(classifyPriority(0.2)).toBe('medium')
    expect(classifyPriority(0.19)).toBe('low')
  })
})

describe('criteria', () => {
  it('distance decay is linear from 1 to 0', () => {
    expect(distanceDecay(0, 1000)).toBe(1)
    expect(distanceDecay(500, 1000)).toBeCloseTo(0.5)
    expect(distanceDecay(1500, 1000)).toBe(0)
    expect(distanceDecay(10, 0)).toBe(0)
  })

  it('facility score takes the strongest facility', () => {
    const near = [
      { facility: { id: 'a', kind: 'police' as const, name: 'P', position: [0, 0] as [number, number] }, distanceM: 0 },
      { facility: { id: 'b', kind: 'hospital' as const, name: 'H', position: [0, 0] as [number, number] }, distanceM: 750 },
    ]
    // police: 0.7 × 1 = 0.7; hospital: 1 × (1 − 750/1500) = 0.5
    expect(facilityScore(near).score).toBeCloseTo(0.7)
    expect(facilityScore(near).best?.facility.id).toBe('a')
    expect(facilityScore([]).score).toBe(0)
  })

  it('road class score orders arterials above locals and adds a lane bonus', () => {
    expect(roadClassScore('primary', null)).toBeGreaterThan(roadClassScore('residential', null))
    expect(roadClassScore('tertiary', 4)).toBeCloseTo(0.7)
    expect(roadClassScore('primary', 6)).toBe(1)
  })

  it('transit stop score saturates and scales by departures', () => {
    expect(stopScore([], null)).toBe(0)
    expect(stopScore([stop('a')], null)).toBeCloseTo(1 / TRANSIT_SATURATION)
    expect(stopScore(['a', 'b', 'c', 'd'].map((x) => stop(x)), null)).toBe(1)
    // Twice the median departures doubles a stop's points; capped at ×2.
    expect(stopScore([stop('a', { tripsPerDay: 200 })], 100)).toBeCloseTo(2 / TRANSIT_SATURATION)
    expect(stopScore([stop('a', { tripsPerDay: 10_000 })], 100)).toBeCloseTo(2 / TRANSIT_SATURATION)
  })

  it('route score uses trips per day, or route count when trips are unknown', () => {
    expect(routeScore(null)).toBe(0)
    expect(routeScore({ routeIds: ['1'], tripsPerDay: BUS_TRIPS_SATURATION / 2 })).toBeCloseTo(0.5)
    expect(routeScore({ routeIds: ['1', '2'], tripsPerDay: null })).toBeCloseTo(0.5)
    expect(combineTransit(0.5, 0.5)).toBeCloseTo(0.75)
    expect(combineTransit(0, 0.4)).toBeCloseTo(0.4)
  })

  it('pedestrian estimate rises with accessible and sheltered stops', () => {
    expect(pedestrianScore([])).toBe(PEDESTRIAN_NEUTRAL)
    expect(pedestrianScore([stop('a')])).toBeCloseTo(0.6)
    expect(pedestrianScore([stop('a', { accessible: true })])).toBeCloseTo(0.85)
    expect(pedestrianScore([stop('a', { accessible: true, hasShelter: true })])).toBeCloseTo(1)
  })
})

describe('weather urgency', () => {
  it('is 0 without conditions and 1 at saturation', () => {
    expect(weatherUrgency(null)).toBe(0)
    expect(weatherUrgency({ snowNext12hCm: 30, snowDepthCm: 40, freezingPrecipitation: true, windKmh: 80, source: 'simulated' })).toBe(1)
  })

  it('ignores wind when no snow is falling', () => {
    expect(weatherUrgency({ snowNext12hCm: 0, snowDepthCm: 0, freezingPrecipitation: false, windKmh: 80, source: 'forecast' })).toBe(0)
  })

  it('blends factors by weight', () => {
    const u = weatherUrgency({ snowNext12hCm: 7.5, snowDepthCm: 0, freezingPrecipitation: false, windKmh: 0, source: 'forecast' })
    expect(u).toBeCloseTo(URGENCY_WEIGHTS.snowfall * 0.5)
  })
})

describe('scoreNetwork', () => {
  const network = graphFromLines(
    [
      { id: 'art', name: 'Main St', coordinates: [[-79.64, 43.59], [-79.63, 43.59]], roadClass: 'primary', oneway: false, lanes: 4, required: true },
      { id: 'loc', name: 'Quiet Cres', coordinates: [[-79.63, 43.59], [-79.63, 43.6]], roadClass: 'residential', oneway: false, lanes: null, required: true },
      { id: 'hwy', name: 'Hwy 403', coordinates: [[-79.65, 43.58], [-79.64, 43.59]], roadClass: 'motorway', oneway: true, lanes: 6, required: false },
      { id: 'bad', name: 'Broken', coordinates: [[999, 0]], roadClass: 'residential', oneway: false, lanes: null, required: true },
    ],
    'test',
    'sample',
  )

  it('builds nodes from shared end points and skips invalid geometry', () => {
    expect(network.segments.size).toBe(3)
    expect(network.skippedFeatures).toBe(1)
    expect(network.nodes.size).toBe(4)
    expect(network.segments.get('art')!.lengthMeters).toBeGreaterThan(700)
  })

  it('scores only required segments and explains every term', () => {
    const hospital = { id: 'h', kind: 'hospital' as const, name: 'Credit Valley', position: [-79.635, 43.5905] as [number, number] }
    const r = scoreNetwork(network, { weights: DEFAULT_WEIGHTS, lambda: 0.5, urgency: 0, facilities: [hospital], stops: null })
    expect(r.priorities.has('hwy')).toBe(false)
    const art = r.priorities.get('art')!
    const loc = r.priorities.get('loc')!
    expect(art.infrastructurePriority).toBeGreaterThan(loc.infrastructurePriority)
    expect(art.criteria.reduce((s, c) => s + c.contribution, 0)).toBeCloseTo(art.infrastructurePriority, 12)
    expect(art.criteria.find((c) => c.criterion === 'transit')!.status).toBe('no-data')
    expect(r.missing).toContain('transit')
  })

  it('weather raises operational priority without changing P', () => {
    const calm = scoreNetwork(network, { weights: DEFAULT_WEIGHTS, lambda: 0.5, urgency: 0, facilities: null, stops: null })
    const storm = scoreNetwork(network, { weights: DEFAULT_WEIGHTS, lambda: 0.5, urgency: 1, facilities: null, stops: null })
    const a = calm.priorities.get('art')!
    const b = storm.priorities.get('art')!
    expect(b.infrastructurePriority).toBe(a.infrastructurePriority)
    expect(b.operationalPriority).toBeCloseTo(a.operationalPriority * 1.5)
  })

  it('a prioritize instruction forces critical, matching names loosely', () => {
    const r = scoreNetwork(network, { weights: DEFAULT_WEIGHTS, lambda: 0.5, urgency: 0, facilities: null, stops: null, prioritizedNames: ['QUIET CRESCENT'] })
    expect(r.priorities.get('loc')!.tier).toBe('critical')
    expect(r.priorities.get('loc')!.override).not.toBeNull()
  })

  it('bus routes along a road and accessible stops raise transit and pedestrian scores', () => {
    const accessibleStop = stop('s1', { position: [-79.635, 43.59], accessible: true, hasShelter: true, tripsPerDay: 80 })
    const r = scoreNetwork(network, {
      weights: DEFAULT_WEIGHTS,
      lambda: 0.5,
      urgency: 0,
      facilities: null,
      stops: [accessibleStop],
      segmentTransit: new Map([['art', { routeIds: ['1', '2'], tripsPerDay: 150 }]]),
    })
    const art = r.priorities.get('art')!
    const loc = r.priorities.get('loc')!
    expect(art.scores.transit).toBeGreaterThan(0.5)
    expect(loc.scores.transit).toBe(0)
    expect(art.scores.pedestrian).toBeCloseTo(1)
    expect(loc.scores.pedestrian).toBe(0.5)
    const ped = art.criteria.find((c) => c.criterion === 'pedestrian')!
    expect(ped.status).toBe('estimate')
    expect(art.criteria.find((c) => c.criterion === 'transit')!.detail).toMatch(/routes 1, 2, 150 bus trips\/day/)
    expect(r.missing).not.toContain('pedestrian')
  })
})
