import { describe, expect, it } from 'vitest'
import type { ClearingPlan, VehicleRoute } from '../../../types/plan'
import { CO2_KG_PER_L_DIESEL, compareCosts, planCost } from '../costModel'

const route = (returnMin: number, serviceM: number, deadheadM: number): VehicleRoute => ({
  plowId: 'p',
  depotId: 'd',
  depotNodeId: 'n',
  steps: [{ segmentId: 's', fromNode: 'a', toNode: 'b', lengthM: serviceM, kind: 'service', startMin: 0, endMin: returnMin }],
  servicedSegmentIds: ['s'],
  serviceDistanceM: serviceM,
  deadheadDistanceM: deadheadM,
  serviceMin: 0,
  deadheadMin: 0,
  clearingDoneMin: returnMin,
  returnMin,
  priorityServed: 0,
})

const plan = (routes: VehicleRoute[], strategy: ClearingPlan['strategy'] = 'windrow'): ClearingPlan => ({
  strategy,
  routes,
  unassigned: [],
  closedSegmentIds: [],
  params: { detourPenaltyPerMin: 0.1 },
  totals: {
    requiredSegments: routes.length,
    assignedSegments: routes.length,
    serviceDistanceM: routes.reduce((s, r) => s + r.serviceDistanceM, 0),
    deadheadDistanceM: routes.reduce((s, r) => s + r.deadheadDistanceM, 0),
    completionMin: Math.max(...routes.map((r) => r.clearingDoneMin)),
    priorityCoverage: 1,
    utilization: 1,
    imbalance: 1,
  },
})

const A = { hourlyRate: 100, dieselPrice: 2, fuelPerKmPlowing: 0.5, fuelPerKmTravel: 0.25 }

describe('plan cost', () => {
  it('charges plow-hours until each plow is back and fuel by kind of km', () => {
    const c = planCost(plan([route(60, 10_000, 4_000), route(30, 6_000, 0)]), A)
    expect(c.plowHours).toBeCloseTo(1.5)
    expect(c.fuelL).toBeCloseTo(16 * 0.5 + 4 * 0.25)
    expect(c.totalCost).toBeCloseTo(1.5 * 100 + 9 * 2)
    expect(c.co2Kg).toBeCloseTo(9 * CO2_KG_PER_L_DIESEL)
    expect(c.travelKm).toBeCloseTo(4)
  })

  it('reports savings as baseline minus Windrow', () => {
    const cmp = compareCosts(plan([route(60, 10_000, 2_000)]), plan([route(90, 10_000, 8_000)], 'baseline'), A)
    expect(cmp.saved.plowHours).toBeCloseTo(0.5)
    expect(cmp.saved.travelKm).toBeCloseTo(6)
    expect(cmp.savedPct.travelKm).toBeCloseTo(0.75)
    expect(cmp.saved.totalCost).toBeGreaterThan(0)
  })
})
