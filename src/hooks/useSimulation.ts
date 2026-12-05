import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { SimulationController, type PlaybackState } from '../algorithms/simulation/controller'
import { prepareSimulation, snapshotAt, type PreparedSimulation, type SimulationSnapshot } from '../algorithms/simulation/engine'
import type { RoadNetwork } from '../types/geo'
import type { ClearingPlan } from '../types/plan'
import type { ReplanRecord } from '../types/operation'

/** Builds a new plan at the current minute, or returns null to keep the current one. */
export type ReplanBuilder = (current: ClearingPlan, atMin: number, snapshot: SimulationSnapshot) => { plan: ClearingPlan; record: Omit<ReplanRecord, 'revision'> } | null

export interface SimulationApi {
  playback: PlaybackState
  /** Fleet state at the current simulated minute; null before Start and after Reset. */
  snapshot: SimulationSnapshot | null
  /** The plan being simulated (frozen at Start), or the live plan when idle. */
  plan: ClearingPlan | null
  start: () => void
  pause: () => void
  resume: () => void
  reset: () => void
  setSpeed: (speed: number) => void
  /** Replans mid-run from the current minute; completed work is kept. */
  replan: (build: ReplanBuilder) => void
  /** Every replan since Start, oldest first. */
  history: ReplanRecord[]
  /** True while a run is loaded (running, paused or complete). */
  active: boolean
}

/**
 * Connects the simulation controller (plain TypeScript, no React state) to the UI.
 * The plan is fixed when a run starts. Incidents (closures, plows out of service, snowfall,
 * new priorities) replan it from the current minute through `replan`; Reset releases it.
 */
/** What a run holds: the prepared plan and the replans made since Start. */
interface RunPayload {
  sim: PreparedSimulation
  history: ReplanRecord[]
}

export function useSimulation(network: RoadNetwork | null, livePlan: ClearingPlan | null): SimulationApi {
  const [ctrl] = useState(() => new SimulationController<RunPayload>())
  const playback = useSyncExternalStore(ctrl.subscribe, ctrl.getState)
  const run = ctrl.getPayload()
  const prepared = run?.sim ?? null

  // Stop the timer when the app unmounts.
  useEffect(() => () => ctrl.pause(), [ctrl])
  // A different road network (new service area or data source) ends the run.
  useEffect(() => {
    if (prepared && prepared.network !== network) ctrl.reset()
  }, [ctrl, prepared, network])

  const snapshot = useMemo(() => (prepared ? snapshotAt(prepared, playback.clockMin) : null), [prepared, playback.clockMin])

  const start = useCallback(() => {
    if (!network || !livePlan || livePlan.routes.length === 0) return
    const sim = prepareSimulation(network, livePlan)
    ctrl.start({ sim, history: [] }, sim.endMin)
  }, [ctrl, network, livePlan])

  const replan = useCallback(
    (build: ReplanBuilder) => {
      const current = ctrl.getPayload()
      if (!current || ctrl.getState().status === 'idle') return
      const atMin = ctrl.getState().clockMin
      const result = build(current.sim.plan, atMin, snapshotAt(current.sim, atMin))
      if (!result) return
      const sim = prepareSimulation(current.sim.network, result.plan)
      const record: ReplanRecord = { ...result.record, revision: result.plan.revision ?? current.history.length + 1 }
      ctrl.replace({ sim, history: [...current.history, record] }, sim.endMin)
    },
    [ctrl],
  )

  return {
    playback,
    snapshot,
    plan: prepared?.plan ?? livePlan,
    start,
    pause: useCallback(() => ctrl.pause(), [ctrl]),
    resume: useCallback(() => ctrl.resume(), [ctrl]),
    reset: useCallback(() => ctrl.reset(), [ctrl]),
    setSpeed: useCallback((s: number) => ctrl.setSpeed(s), [ctrl]),
    replan,
    history: run?.history ?? EMPTY,
    active: playback.status !== 'idle',
  }
}

const EMPTY: ReplanRecord[] = []
