# Simulation

Plays a clearing plan forward in simulated time. Nothing here is GPS or live
tracking: plow positions are computed from the plan, and the interface labels
them as simulated.

## Pieces

- `engine.ts`: pure functions, no React.
  - `prepareSimulation(network, plan)` orients every route step's geometry once.
  - `snapshotAt(prepared, minute)` returns the whole fleet state at that
    simulated minute. It includes each plow's position, status, current
    segment, segments cleared, completion % and planned finish. It also returns
    the set of cleared roads and the partly cleared segment under each plow.
- `controller.ts`: `SimulationController` handles Start, Pause, Resume, Reset
  and speed. React reads it through `subscribe` and `getState`, using
  `useSyncExternalStore` in `src/hooks/useSimulation.ts`.

## Determinism

The plan already fixes when each step starts and ends, so the fleet state is a
pure function of (network, plan, minute). The clock moves in fixed ticks of
`speed × 0.1 s` simulated minutes, rounded to 1e-6, and never reads wall-clock
time. A run that is paused, resumed or sped up still passes through the same
states. Planning (`planRoutes`) is deterministic too, so the same inputs replay
identically. The tests in `__tests__/simulation.test.ts` check this.

## Status rules

| Status | When |
| --- | --- |
| Travelling | Driving a travel-only step before its last clearing step |
| Clearing | On a clearing step. The segment turns green when the step ends. The part behind the plow turns green as it moves. |
| Returning to depot | Travel after its last segment is cleared |
| Done | Back at the depot |

Completion % is time-weighted: clearing minutes done divided by clearing
minutes planned, counting the segment in progress.

## Assumptions and limits

- Plows follow the plan exactly. There are no breakdowns, traffic, or refuelling or salt stops.
- The plan is frozen at Start. Changing weights, fleet or closures during a
  run has no effect until Reset.
- Speeds are the configured clearing and travel speeds, held constant.
