import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { SimulationController, type PlaybackState } from '../algorithms/simulation/controller'
import { prepareSimulation, snapshotAt, type PreparedSimulation, type SimulationSnapshot } from '../algorithms/simulation/engine'
import type { RoadNetwork } from '../types/geo'
import type { ClearingPlan } from '../types/plan'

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
}

/**
 * Connects the simulation controller (plain TypeScript, no React state) to the UI.
 * The plan is frozen when a run starts, so edits to weights or the fleet don't move plows
 * mid-run; Reset releases it.
 */
export function useSimulation(network: RoadNetwork | null, livePlan: ClearingPlan | null): SimulationApi {
  const [ctrl] = useState(() => new SimulationController<PreparedSimulation>())
  const playback = useSyncExternalStore(ctrl.subscribe, ctrl.getState)
  const prepared = ctrl.getPayload()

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
    ctrl.start(sim, sim.endMin)
  }, [ctrl, network, livePlan])

  return {
    playback,
    snapshot,
    plan: prepared?.plan ?? livePlan,
    start,
    pause: useCallback(() => ctrl.pause(), [ctrl]),
    resume: useCallback(() => ctrl.resume(), [ctrl]),
    reset: useCallback(() => ctrl.reset(), [ctrl]),
    setSpeed: useCallback((s: number) => ctrl.setSpeed(s), [ctrl]),
  }
}
