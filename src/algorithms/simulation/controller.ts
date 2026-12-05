/**
 * Playback control for the simulation: start, pause, resume, reset and speed.
 *
 * The clock moves in fixed ticks. Each tick adds exactly `speed × tickMs / 1000` simulated
 * minutes, whatever the browser's real frame timing is, so a run that is paused, resumed or
 * sped up still passes through the same simulated states. The controller holds no React
 * state; React reads it through `subscribe` and `getState` (useSyncExternalStore).
 */

export type PlaybackStatus = 'idle' | 'running' | 'paused' | 'complete'

export interface PlaybackState {
  status: PlaybackStatus
  /** Simulated minutes since the operation started. */
  clockMin: number
  /** Simulated minutes per real second. */
  speed: number
  /** Minute the run ends; 0 when nothing is loaded. */
  endMin: number
}

export interface Scheduler {
  setInterval: (fn: () => void, ms: number) => unknown
  clearInterval: (handle: unknown) => void
}

const defaultScheduler: Scheduler = {
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: (h) => globalThis.clearInterval(h as ReturnType<typeof setInterval>),
}

export const SPEED_OPTIONS = [1, 2, 5, 10] as const
export const DEFAULT_SPEED = 2

/** Rounds to a millionth of a minute so repeated additions never drift between runs. */
const round = (x: number) => Math.round(x * 1e6) / 1e6

export class SimulationController<T = unknown> {
  private state: PlaybackState = { status: 'idle', clockMin: 0, speed: DEFAULT_SPEED, endMin: 0 }
  private payload: T | null = null
  private handle: unknown = null
  private listeners = new Set<() => void>()
  private readonly tickMs: number
  private readonly scheduler: Scheduler

  constructor(options: { tickMs?: number; scheduler?: Scheduler } = {}) {
    this.tickMs = options.tickMs ?? 100
    this.scheduler = options.scheduler ?? defaultScheduler
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getState = (): PlaybackState => this.state

  /** What the run was started with (the frozen plan), or null when idle. */
  getPayload(): T | null {
    return this.payload
  }

  /** Starts a run from minute 0 with a frozen payload (the plan) that lasts `endMin` minutes. */
  start(payload: T, endMin: number): void {
    this.stopTimer()
    this.payload = payload
    this.set({ status: endMin > 0 ? 'running' : 'complete', clockMin: 0, endMin })
    if (endMin > 0) this.startTimer()
  }

  /**
   * Swaps in a new payload (a replanned operation) without moving the clock. A running
   * run keeps running; a finished run that gained work pauses so it can be resumed.
   */
  replace(payload: T, endMin: number): void {
    if (this.state.status === 'idle') return
    this.payload = payload
    const { clockMin, status } = this.state
    if (clockMin >= endMin) {
      this.stopTimer()
      this.set({ endMin, clockMin: endMin, status: 'complete' })
    } else this.set({ endMin, status: status === 'complete' ? 'paused' : status })
  }

  pause(): void {
    if (this.state.status !== 'running') return
    this.stopTimer()
    this.set({ status: 'paused' })
  }

  resume(): void {
    if (this.state.status !== 'paused') return
    this.set({ status: 'running' })
    this.startTimer()
  }

  /** Back to before the start: no frozen plan, clock at 0. */
  reset(): void {
    this.stopTimer()
    this.payload = null
    this.set({ status: 'idle', clockMin: 0, endMin: 0 })
  }

  setSpeed(speed: number): void {
    if (speed > 0) this.set({ speed })
  }

  /** Advances one fixed tick. Public so tests can step the clock without timers. */
  tick(): void {
    if (this.state.status !== 'running') return
    const next = round(this.state.clockMin + (this.state.speed * this.tickMs) / 1000)
    if (next >= this.state.endMin) {
      this.stopTimer()
      this.set({ clockMin: this.state.endMin, status: 'complete' })
    } else this.set({ clockMin: next })
  }

  dispose(): void {
    this.stopTimer()
    this.listeners.clear()
  }

  private startTimer() {
    this.handle = this.scheduler.setInterval(() => this.tick(), this.tickMs)
  }

  private stopTimer() {
    if (this.handle !== null) this.scheduler.clearInterval(this.handle)
    this.handle = null
  }

  private set(patch: Partial<PlaybackState>) {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn()
  }
}
