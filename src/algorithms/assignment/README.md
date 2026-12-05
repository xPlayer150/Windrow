# Assignment: CARP-inspired greedy heuristic

Clearing streets is a Capacitated Arc Routing Problem (CARP): every
required street (arc) must be driven by some plow, starting and ending at a
depot. CARP is NP-hard, and Windrow does **not** solve it exactly or claim
an optimal plan. `greedy.ts` builds a good, explainable plan quickly and
deterministically.

## How a plan is built

1. **Tasks.** Every required segment that is not cleared and not closed.
   Provincial highways and ramps are not required (the City doesn't plow them).
2. **Priority.** Each task carries its operational priority
   `OP = P(1 + λU)` from the priority engine. A "Prioritize" instruction
   lifts a segment above every scored road.
3. **Next plow.** The available plow with the least committed time picks
   next (list scheduling). This keeps workloads even: the plans report
   "busiest plow vs average", which stays close to 1.0.
4. **Next segment.** From that plow's position, Dijkstra gives the
   shortest open-road distance to both ends of every remaining task. Each
   task scores

       score = OP − α × (deadhead minutes to reach it)

   and the plow takes the highest score. Ties go to higher OP, then to the
   lower segment id, so the same inputs always give the same plan.
5. **Drive and clear.** The plow drives the shortest path to the nearer end
   (deadhead), clears the segment to the far end, and the segment leaves the
   task set, so nothing is assigned twice.
6. **Finish.** When no reachable tasks remain, each plow drives back to its
   depot. Tasks no plow can reach (cut off by closures) are reported, not
   silently dropped.

## Estimates

- Clearing time = segment length ÷ clearing speed (default 20 km/h).
- Travel time = deadhead length ÷ travel speed (default 35 km/h).
- "Est. time to clear all" is when the last plow clears its last segment.
  Return-to-depot time is shown per plow.

These speeds are planning assumptions, not measured values.

## Choosing α

α (`detourPenaltyPerMin`, default 0.1) trades priority against travel. At
0.1 a 3-minute detour costs 0.3 priority points, roughly the gap between the
low and high tiers. On a 1,512-segment test grid with arterial-style
priorities and 4 plows:

| α     | travel-only km | all done | top tier done |
|-------|---------------:|---------:|--------------:|
| 0     | 2,851          | 1,357 min | 191 min |
| 0.015 | 537            | 367 min  | 60 min |
| 0.05  | 313            | 271 min  | 49 min |
| 0.1   | 222            | 232 min  | 57 min |
| 0.5   | 85             | 173 min  | 110 min |

Lower α serves the top tier sooner but drives much further; higher α
approaches nearest-street-first and lets high-priority roads wait.

## Assumptions and limitations

- **Greedy, not optimal.** Decisions are never revisited; no local search
  or route improvement step runs afterwards.
- **No capacity limits.** Salt and fuel capacity, shift lengths and
  refills are not modelled, so it is "CARP-inspired" rather than true CARP.
- **Two-way streets.** One-way direction is unknown in the source data.
- **One pass per segment.** Multi-lane roads needing several passes, and
  turn restrictions or U-turn costs, are not modelled.
- **Static plan.** Snowfall during the operation and plow breakdowns are
  handled by replanning (a later stage), not inside this heuristic.
- **Depot snapping** uses straight-line distance to the nearest open node.
