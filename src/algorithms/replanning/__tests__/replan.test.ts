import { describe, expect, it } from 'vitest'
import { graphFromLines, type RoadLineInput } from '../../graph/fromLines'
import { planRoutes } from '../../assignment/greedy'
import { prepareSimulation, snapshotAt } from '../../simulation/engine'
import { SimulationController } from '../../simulation/controller'
import { replanAt, type ReplanInput } from '../replan'
import { adjustPlowsForSnow, segmentsInArea, snowSpeedFactor } from '../conditions'
import { detectIncidents, explainReplan, incidentSignature } from '../incidents'
import { createDefaultConfig } from '../../../data/defaults'
import type { Depot, SnowplowConfig } from '../../../types/fleet'
import type { LngLat } from '../../../types/geo'
import type { ClearingPlan, RouteStep } from '../../../types/plan'

/** 5 × 5 node grid, 40 two-way residential blocks, one depot in the middle. */
const N = 5
const STEP = 0.0012
const pos = (i: number): LngLat => [-79.64 + (i % N) * STEP, 43.59 - Math.floor(i / N) * STEP * 0.75]
const street = (id: string, name: string, a: number, b: number): RoadLineInput => ({
  id,
  name,
  coordinates: [pos(a), pos(b)],
  roadClass: 'residential',
  oneway: false,
  lanes: null,
  required: true,
  fromNode: String(a),
  toNode: String(b),
})
const lines: RoadLineInput[] = []
for (let r = 0; r < N; r++) for (let c = 0; c < N - 1; c++) lines.push(street(`h${r}${c}`, `Row ${r} St`, r * N + c, r * N + c + 1))
for (let r = 0; r < N - 1; r++) for (let c = 0; c < N; c++) lines.push(street(`v${r}${c}`, `Col ${c} Ave`, r * N + c, (r + 1) * N + c))
const net = graphFromLines(lines, 'test', 'sample')
const depot: Depot = { id: 'd1', name: 'Depot', position: pos(12), isSample: true }
const plow = (n: number, available = true): SnowplowConfig => ({ id: `plow-${n}`, label: `Plow ${n}`, depotId: 'd1', available, clearingSpeedKmh: 20, travelSpeedKmh: 35 })
const fleet = [plow(1), plow(2), plow(3)]
const priority = new Map([...net.segments.keys()].map((id, i) => [id, 0.2 + (i % 5) * 0.1]))
const initial = planRoutes({ network: net, priority, plows: fleet, depots: [depot] })
const AT = initial.totals.completionMin * 0.3
const allIds = [...net.segments.keys()]

function replan(patch: Partial<ReplanInput> = {}) {
  const sim = prepareSimulation(net, initial)
  const snap = snapshotAt(sim, AT)
  return replanAt({
    network: net,
    previous: initial,
    atMin: AT,
    priority,
    plows: fleet,
    depots: [depot],
    closedSegmentIds: new Set(),
    positions: new Map(snap.vehicles.map((v) => [v.plowId, v.position])),
    ...patch,
  })
}

const key = (s: RouteStep) => `${s.segmentId}:${s.kind}:${s.startMin}:${s.endMin}`
const future = (plan: ClearingPlan) => plan.routes.flatMap((r) => r.steps.filter((s) => s.startMin > AT).map((s) => ({ plowId: r.plowId, step: s })))
const serviceCounts = (plan: ClearingPlan) => {
  const n = new Map<string, number>()
  for (const r of plan.routes) for (const id of r.servicedSegmentIds) n.set(id, (n.get(id) ?? 0) + 1)
  return n
}
const clearedBy = (plan: ClearingPlan, t: number) => new Set(plan.routes.flatMap((r) => r.steps.filter((s) => s.kind === 'service' && s.endMin <= t).map((s) => s.segmentId)))

/** Completed work survives: every step that ended by the incident is unchanged. */
function expectWorkKept(next: ClearingPlan) {
  for (const r of initial.routes) {
    const before = r.steps.filter((s) => s.endMin <= AT).map(key)
    const after = next.routes.find((x) => x.plowId === r.plowId)!.steps.slice(0, before.length).map(key)
    expect(after).toEqual(before)
  }
  expect(clearedBy(initial, AT).size).toBeGreaterThan(0)
  for (const id of clearedBy(initial, AT)) expect(clearedBy(next, AT).has(id)).toBe(true)
}

/** Every open required segment is cleared exactly once, or reported unassigned. */
function expectFullCoverage(next: ClearingPlan, closed: Set<string>) {
  const counts = serviceCounts(next)
  const unassigned = new Set(next.unassigned.map((u) => u.segmentId))
  for (const id of allIds) {
    if (closed.has(id) && !clearedBy(next, AT).has(id) && !counts.has(id)) continue
    if (unassigned.has(id)) continue
    expect(counts.get(id), id).toBe(1)
  }
}

describe('rolling-horizon replanning', () => {
  it('keeps the plan unchanged in substance when nothing happened', () => {
    const { plan, diff } = replan()
    expectWorkKept(plan)
    expectFullCoverage(plan, new Set())
    expect(diff.keptCleared).toBe(clearedBy(initial, AT).size)
    expect(plan.revision).toBe(1)
  })

  it('road closure: drops closed roads from every future step and keeps finished work', () => {
    // Close a whole street that still has planned work after the incident.
    const name = ['Row 1 St', 'Row 3 St', 'Col 1 Ave', 'Col 3 Ave'].find((n) =>
      future(initial).some(({ step }) => step.kind === 'service' && net.segments.get(step.segmentId)?.name === n),
    )!
    const closed = new Set(allIds.filter((id) => net.segments.get(id)?.name === name))
    const { plan, diff } = replan({ closedSegmentIds: closed })

    expectWorkKept(plan)
    for (const { step } of future(plan)) expect(closed.has(step.segmentId), `${step.kind} on ${step.segmentId}`).toBe(false)
    expectFullCoverage(plan, closed)
    expect(diff.droppedClosed.length).toBeGreaterThan(0)
    for (const id of diff.droppedClosed) expect(plan.closedSegmentIds).toContain(id)

    const text = explainReplan([{ id: 'i1', kind: 'road_closure', createdAtMin: AT, target: name, description: `Closed ${name}.` }], diff, {
      plowLabel: (id) => id,
      segmentsFor: () => [],
    })
    expect(text[0]).toContain(`${name} closed`)
    expect(text.some((l) => l.includes('on closed roads came off the routes'))).toBe(true)
    expect(text.some((l) => l.startsWith('Kept '))).toBe(true)
  })

  it('vehicle unavailable: the plow stops, gets no new work, and others take its roads', () => {
    const victim = initial.routes.find((r) => r.steps.some((s) => s.kind === 'service' && s.startMin > AT))!.plowId
    const plows = fleet.map((p) => (p.id === victim ? { ...p, available: false } : p))
    const { plan, diff } = replan({ plows })

    expectWorkKept(plan)
    expectFullCoverage(plan, new Set())
    const stopped = plan.routes.find((r) => r.plowId === victim)!
    expect(stopped.stoppedAtMin).toBe(AT)
    for (const s of stopped.steps) expect(s.endMin).toBeLessThanOrEqual(AT)
    for (const { plowId } of future(plan)) expect(plowId).not.toBe(victim)

    const h = diff.stopped.find((x) => x.plowId === victim)!
    const plannedLeft = initial.routes.find((r) => r.plowId === victim)!.steps.filter((s) => s.kind === 'service' && s.startMin > AT).length
    expect([...h.handedTo.values()].reduce((a, b) => a + b, 0) + h.dropped).toBe(plannedLeft)
    expect(h.handedTo.has(victim)).toBe(false)

    // The simulation shows it out of service where it stopped.
    const snap = snapshotAt(prepareSimulation(net, plan), AT + 1)
    expect(snap.vehicles.find((v) => v.plowId === victim)!.status).toBe('unavailable')

    const text = explainReplan([{ id: 'i1', kind: 'plow_unavailable', createdAtMin: AT, plowId: victim, description: '' }], diff, {
      plowLabel: (id) => id.replace('plow-', 'Plow '),
      segmentsFor: () => [],
    })
    expect(text[0]).toMatch(/Plow \d went out of service at T\+\d+:\d\d after clearing/)
    expect(text[0]).toContain('went to Plow')
  })

  it('snowfall increase: slower plows, later finish, finished work kept', () => {
    const rate = 8
    const urgencyLift = 1.3
    const heavier = new Map([...priority].map(([id, p]) => [id, p * urgencyLift]))
    const { plan, diff } = replan({ priority: heavier, plows: adjustPlowsForSnow(fleet, rate) })

    expectWorkKept(plan)
    expectFullCoverage(plan, new Set())
    expect(diff.completionAfter).toBeGreaterThan(diff.completionBefore)
    // New clearing steps run at the reduced speed.
    const f = snowSpeedFactor(rate).clearing
    for (const { step } of future(plan)) {
      if (step.kind !== 'service') continue
      const kmh = step.lengthM / 1000 / ((step.endMin - step.startMin) / 60)
      expect(kmh).toBeCloseTo(20 * f, 6)
    }

    const text = explainReplan(
      [{ id: 'i1', kind: 'snowfall_increase', createdAtMin: AT, fromValue: 2, toValue: rate, description: `Snowfall rose from 2 to ${rate} cm/h.` }],
      diff,
      { plowLabel: (id) => id, segmentsFor: () => [] },
    )
    expect(text[0]).toContain('Plowing speed is now 72% of normal (was 96%)')
    expect(text.some((l) => l.includes('later'))).toBe(true)
  })

  it('priority change: a prioritized area is reached sooner', () => {
    // Pick the segment planned last and prioritize its surroundings.
    const lastPlanned = future(initial)
      .filter(({ step }) => step.kind === 'service')
      .sort((a, b) => b.step.startMin - a.step.startMin)[0].step
    const center = net.segments.get(lastPlanned.segmentId)!.geometry[0]
    const ids = segmentsInArea(net, center, 60).filter((id) => !clearedBy(initial, AT).has(id))
    expect(ids.length).toBeGreaterThan(0)
    const boosted = new Map(priority)
    for (const id of ids) boosted.set(id, 2)
    const { plan, diff } = replan({ priority: boosted })

    expectWorkKept(plan)
    expectFullCoverage(plan, new Set())
    const { before, after } = diff.firstStart(ids)
    expect(after).not.toBeNull()
    expect(after!).toBeLessThan(before!)
  })

  it('never assigns roads to a plow that is out of service or a closed road, across chained incidents', () => {
    const closed = new Set(allIds.filter((id) => net.segments.get(id)?.name === 'Col 2 Ave'))
    const first = replan({ closedSegmentIds: closed }).plan
    const plows = fleet.map((p) => (p.id === 'plow-1' ? { ...p, available: false } : p))
    const second = replanAt({ network: net, previous: first, atMin: AT + 5, priority, plows, depots: [depot], closedSegmentIds: closed })
    expect(second.plan.revision).toBe(2)
    for (const r of second.plan.routes) {
      for (const s of r.steps) {
        if (s.startMin <= AT + 5) continue
        expect(r.plowId).not.toBe('plow-1')
        expect(closed.has(s.segmentId)).toBe(false)
      }
    }
    const counts = serviceCounts(second.plan)
    for (const n of counts.values()) expect(n).toBe(1)
  })
})

describe('incident detection', () => {
  it('turns config changes into incidents', () => {
    const before = createDefaultConfig()
    const after = {
      ...before,
      plows: before.plows.map((p, i) => (i === 1 ? { ...p, available: false } : p)),
      instructions: [
        { id: 'a', kind: 'close_road' as const, target: 'King St', note: '', createdAt: '' },
        { id: 'b', kind: 'prioritize_segment' as const, target: 'Queen St', note: '', createdAt: '' },
      ],
      simulatedWeather: { ...before.simulatedWeather, enabled: true, snowfallCmPerHour: 6 },
    }
    const label = (id: string) => before.plows.find((p) => p.id === id)?.label ?? id
    const incidents = detectIncidents(incidentSignature(before), incidentSignature(after), 42, label)
    expect(incidents.map((i) => i.kind)).toEqual(['road_closure', 'plow_unavailable', 'snowfall_increase', 'priority_change'])
    expect(incidents[2].description).toBe('Snowfall rose from 0 to 6 cm/h.')
    expect(detectIncidents(incidentSignature(after), incidentSignature(after), 50, label)).toEqual([])
  })
})

describe('controller replace', () => {
  it('swaps the plan without moving the clock', () => {
    const ctrl = new SimulationController<string>({ scheduler: { setInterval: () => 1, clearInterval: () => {} } })
    ctrl.start('v0', 100)
    for (let i = 0; i < 50; i++) ctrl.tick()
    const t = ctrl.getState().clockMin
    ctrl.replace('v1', 140)
    expect(ctrl.getState()).toMatchObject({ clockMin: t, endMin: 140, status: 'running' })
    expect(ctrl.getPayload()).toBe('v1')
  })
})
