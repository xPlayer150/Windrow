import { describe, expect, it } from 'vitest'
import { graphFromLines, type RoadLineInput } from '../../../algorithms/graph/fromLines'
import { BASELINE_PLAN_PARAMS, planRoutes } from '../../../algorithms/assignment/greedy'
import type { Depot, SnowplowConfig } from '../../../types/fleet'
import type { LngLat } from '../../../types/geo'
import { buildRouteMapPdf, routeMapFileName, streetRuns, toRgb } from '../routeMapPdf'

const STEP = 0.0012
const pos = (i: number): LngLat => [-79.64 + (i % 6) * STEP, 43.59 - Math.floor(i / 6) * STEP * 0.75]
const street = (name: string, a: number, b: number): RoadLineInput => ({
  id: `${name}-${a}-${b}`,
  name,
  coordinates: [pos(a), pos(b)],
  roadClass: 'residential',
  oneway: false,
  lanes: null,
  required: true,
  fromNode: String(a),
  toNode: String(b),
})

// 6 × 5 grid: rows are "Row r St", columns "Col c Ave".
const lines: RoadLineInput[] = []
for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) lines.push(street(`Row ${r} St`, r * 6 + c, r * 6 + c + 1))
for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) lines.push(street(`Col ${c} Ave`, r * 6 + c, (r + 1) * 6 + c))
const network = graphFromLines(lines, 'test', 'sample')
const depots: Depot[] = [{ id: 'd1', name: 'Test Yard', position: pos(0), isSample: true }]
const plows: SnowplowConfig[] = [1, 2].map((n) => ({ id: `p${n}`, label: `Plow ${n}`, depotId: 'd1', available: true, clearingSpeedKmh: 20, travelSpeedKmh: 35 }))
const priority = new Map([...network.segments.keys()].map((id, i) => [id, (i % 7) / 7]))
const plan = planRoutes({ network, priority, plows, depots })

describe('route map PDF', () => {
  it('parses hex and hsl plow colours', () => {
    expect(toRgb('#2563eb')).toEqual([37, 99, 235])
    expect(toRgb('#fff')).toEqual([255, 255, 255])
    expect(toRgb('hsl(120, 100%, 50%)')).toEqual([0, 255, 0])
  })

  it('groups consecutive clearing steps on one street into runs', () => {
    for (const r of plan.routes) {
      const runs = streetRuns(network, r)
      expect(runs.length).toBeGreaterThan(0)
      expect(runs.map((x) => x.n)).toEqual(runs.map((_, i) => i + 1))
      const total = runs.reduce((s, x) => s + x.lengthM, 0)
      expect(total).toBeCloseTo(r.serviceDistanceM, 3)
    }
  })

  it('builds an overview plus one sheet per plow', async () => {
    const doc = await buildRouteMapPdf({
      areaName: 'Test Area',
      municipality: 'Mississauga, ON',
      network,
      plan,
      tiers: new Map([...priority].map(([id, p]) => [id, p > 0.7 ? 'critical' : p > 0.5 ? 'high' : p > 0.3 ? 'medium' : 'low'])),
      plows: plows.map((p) => ({ id: p.id, label: p.label })),
      plowColors: new Map([
        ['p1', '#2563eb'],
        ['p2', 'hsl(280, 80%, 42%)'],
      ]),
      depots,
      roadCredit: 'sample grid',
      generatedAt: new Date('2026-12-05T13:00:00'),
    })
    expect(doc.getNumberOfPages()).toBe(1 + plan.routes.filter((r) => r.servicedSegmentIds.length).length)
    const bytes = doc.output('arraybuffer')
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
  })

  it('names the file by area and date', () => {
    expect(routeMapFileName('City Centre', new Date('2026-12-05T13:00:00'))).toBe('windrow-route-maps-city-centre-2026-12-05.pdf')
  })

  it('baseline plan travels at least as far as the Windrow plan here', () => {
    const base = planRoutes({ network, priority, plows, depots, params: BASELINE_PLAN_PARAMS, strategy: 'baseline' })
    expect(base.strategy).toBe('baseline')
    expect(base.totals.deadheadDistanceM).toBeGreaterThanOrEqual(plan.totals.deadheadDistanceM)
  })
})
