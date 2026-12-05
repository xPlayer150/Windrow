import { describe, expect, it } from 'vitest'
import { graphFromLines, type RoadLineInput } from '../../graph/fromLines'
import { planRoutes } from '../../assignment/greedy'
import { prepareSimulation, snapshotAt } from '../engine'
import { SimulationController, type Scheduler } from '../controller'
import type { Depot, SnowplowConfig } from '../../../types/fleet'
import type { LngLat } from '../../../types/geo'

/** Same 4 × 3 sample grid as the assignment tests. */
const STEP = 0.0012
const pos = (i: number): LngLat => [-79.64 + (i % 4) * STEP, 43.59 - Math.floor(i / 4) * STEP * 0.75]
const street = (id: string, a: number, b: number): RoadLineInput => ({
  id,
  name: `${id} St`,
  coordinates: [pos(a), pos(b)],
  roadClass: 'residential',
  oneway: false,
  lanes: null,
  required: true,
  fromNode: String(a),
  toNode: String(b),
})
const lines: RoadLineInput[] = []
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) lines.push(street(`h${r}${c}`, r * 4 + c, r * 4 + c + 1))
for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) lines.push(street(`v${r}${c}`, r * 4 + c, (r + 1) * 4 + c))
const net = graphFromLines(lines, 'test', 'sample')
const depot: Depot = { id: 'd1', name: 'Depot', position: pos(5), isSample: true }
const plow = (n: number): SnowplowConfig => ({ id: `plow-${n}`, label: `Plow ${n}`, depotId: 'd1', available: true, clearingSpeedKmh: 20, travelSpeedKmh: 35 })
const priority = new Map([...net.segments.keys()].map((id, i) => [id, 0.2 + (i % 5) * 0.1]))
const plan = planRoutes({ network: net, priority, plows: [plow(1), plow(2), plow(3)], depots: [depot] })
const sim = prepareSimulation(net, plan)

/** Manual scheduler: ticks only when the test says so. */
function manual(): Scheduler & { fire: (n: number) => void; active: () => boolean } {
  let fn: (() => void) | null = null
  return {
    setInterval: (f) => ((fn = f), 1),
    clearInterval: () => (fn = null),
    fire: (n) => {
      for (let i = 0; i < n && fn; i++) fn()
    },
    active: () => fn !== null,
  }
}

describe('simulation engine', () => {
  it('starts with every plow at its depot and nothing cleared', () => {
    const s = snapshotAt(sim, 0)
    expect(s.clearedCount).toBe(0)
    for (const v of s.vehicles) {
      expect(v.completion).toBe(0)
      expect(['travelling', 'clearing']).toContain(v.status)
    }
  })

  it('ends with every assigned segment cleared and every plow back and done', () => {
    const s = snapshotAt(sim, sim.endMin)
    expect(s.complete).toBe(true)
    expect(s.clearedCount).toBe(plan.totals.assignedSegments)
    expect(s.clearedCount).toBe(net.segments.size)
    for (const v of s.vehicles) {
      expect(v.status).toBe('done')
      expect(v.completion).toBe(1)
      expect(v.clearedCount).toBe(v.assignedCount)
    }
  })

  it('clears roads progressively and never un-clears one', () => {
    let prev = new Set<string>()
    let prevPct = 0
    for (let t = 0; t <= sim.endMin; t += 0.5) {
      const s = snapshotAt(sim, t)
      for (const id of prev) expect(s.clearedSegmentIds.has(id)).toBe(true)
      const pct = s.clearedLengthM / s.totalAssignedLengthM
      expect(pct).toBeGreaterThanOrEqual(prevPct)
      for (const v of s.vehicles) expect(v.completion).toBeGreaterThanOrEqual(0)
      prev = new Set(s.clearedSegmentIds)
      prevPct = pct
    }
  })

  it('marks a segment cleared exactly when its plow finishes it', () => {
    const step = plan.routes[0].steps.find((s) => s.kind === 'service')!
    expect(snapshotAt(sim, step.endMin - 0.01).clearedSegmentIds.has(step.segmentId)).toBe(false)
    expect(snapshotAt(sim, step.endMin).clearedSegmentIds.has(step.segmentId)).toBe(true)
    const mid = snapshotAt(sim, (step.startMin + step.endMin) / 2)
    const v = mid.vehicles.find((x) => x.plowId === plan.routes[0].plowId)!
    expect(v.status).toBe('clearing')
    expect(v.segmentId).toBe(step.segmentId)
    expect(mid.inProgress.some((p) => p.segmentId === step.segmentId)).toBe(true)
  })

  it('reports travelling and returning for travel-only steps', () => {
    const r = plan.routes.find((x) => x.steps.at(-1)!.kind === 'deadhead')!
    const last = r.steps.at(-1)!
    const v = snapshotAt(sim, (last.startMin + last.endMin) / 2).vehicles.find((x) => x.plowId === r.plowId)!
    expect(v.status).toBe('returning')
    expect(v.completion).toBe(1)
  })

  it('places a moving plow on its current segment, between its ends', () => {
    const step = plan.routes[1].steps[0]
    const seg = net.segments.get(step.segmentId)!
    const v = snapshotAt(sim, (step.startMin + step.endMin) / 2).vehicles.find((x) => x.plowId === plan.routes[1].plowId)!
    const [a, b] = [seg.geometry[0], seg.geometry.at(-1)!]
    const between = (x: number, p: number, q: number) => x >= Math.min(p, q) - 1e-9 && x <= Math.max(p, q) + 1e-9
    expect(between(v.position[0], a[0], b[0]) && between(v.position[1], a[1], b[1])).toBe(true)
  })

  it('is deterministic: the same plan and clock give identical snapshots', () => {
    const again = prepareSimulation(net, planRoutes({ network: net, priority, plows: [plow(1), plow(2), plow(3)], depots: [depot] }))
    for (const t of [0, 3.3, sim.endMin / 2, sim.endMin]) {
      const a = snapshotAt(sim, t)
      const b = snapshotAt(again, t)
      expect(b.vehicles).toEqual(a.vehicles)
      expect([...b.clearedSegmentIds].sort()).toEqual([...a.clearedSegmentIds].sort())
    }
  })
})

describe('simulation controller', () => {
  it('runs, pauses, resumes and completes with a fixed-step clock', () => {
    const sch = manual()
    const c = new SimulationController<string>({ tickMs: 100, scheduler: sch })
    c.setSpeed(5) // 0.5 simulated minutes per tick
    c.start('plan', 3)
    expect(c.getState().status).toBe('running')
    sch.fire(2)
    expect(c.getState().clockMin).toBe(1)
    c.pause()
    expect(c.getState().status).toBe('paused')
    expect(sch.active()).toBe(false)
    c.tick()
    expect(c.getState().clockMin).toBe(1)
    c.resume()
    sch.fire(10)
    expect(c.getState()).toMatchObject({ status: 'complete', clockMin: 3 })
    expect(sch.active()).toBe(false)
  })

  it('reset clears the clock and the frozen plan', () => {
    const sch = manual()
    const c = new SimulationController<string>({ scheduler: sch })
    c.start('plan', 10)
    sch.fire(3)
    c.reset()
    expect(c.getState()).toMatchObject({ status: 'idle', clockMin: 0 })
    expect(c.getPayload()).toBeNull()
    expect(sch.active()).toBe(false)
  })

  it('reaches the same clock values on every run', () => {
    const run = () => {
      const sch = manual()
      const c = new SimulationController({ scheduler: sch })
      c.setSpeed(2)
      c.start(null, 50)
      const seen: number[] = []
      c.subscribe(() => seen.push(c.getState().clockMin))
      sch.fire(40)
      c.pause()
      c.resume()
      sch.fire(400)
      return seen
    }
    expect(run()).toEqual(run())
  })

  it('notifies subscribers on every change', () => {
    const sch = manual()
    const c = new SimulationController({ scheduler: sch })
    let calls = 0
    const off = c.subscribe(() => calls++)
    c.start(null, 1)
    sch.fire(1)
    off()
    sch.fire(1)
    expect(calls).toBe(2)
  })
})
