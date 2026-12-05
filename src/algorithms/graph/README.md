# Road graph

Builds a `RoadNetwork` (see `src/types/geo.ts`) from OpenStreetMap ways:
intersections become nodes and road segments between them become edges.
Edge length comes from `@turf/length`. Only plowable `highway` classes
inside the service area are kept and marked `required`.

Status: `buildGraph.ts` exists. Filtering rules and required-edge
selection are refined in the next stage.
