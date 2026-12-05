# Routing

`graph.ts` turns the road network into a compact adjacency list and runs
**Dijkstra** shortest paths over it (binary heap, edge weight = segment
length in metres).

- Closed segments (from "Close road" instructions) are removed from the
  graph, so no path, and no plow, can use them.
- Depots snap to the nearest node that still has an open edge.
- Every street is treated as two-way. The City centreline data flags
  one-way streets (`ONEWAY`) but does not say which direction, so direction
  can't be enforced yet. This is the main routing limitation.
- Dijkstra rather than A*: the planner needs distances from a plow to every
  remaining segment at once, which single-source Dijkstra gives in one pass.

`routeGeometry.ts` turns a route's steps into map polylines, oriented in
driving order.
