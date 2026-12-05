# Windrow

Snow-removal planning and fleet operations for municipal snow coordinators.
Windrow scores roads with a Weighted Sum Model, assigns plows with a
CARP-inspired heuristic, simulates the operation and replans when
conditions change. The demo service area is in Mississauga, Ontario.

## Status

This is the foundation stage. Working now:

- Dashboard shell: top bar, operation setup, map, fleet panel, analytics strip.
- Leaflet map with the service-area boundary, depots, layer control and legend.
- Road graph built from OpenStreetMap (Overpass), from a cached file or a live download.
- Live Open-Meteo forecast (current conditions and 24 h snowfall chart), with a simulated-weather fallback.
- Operation setup: fleet size, plow availability, depot placement on the map,
  WSM weights that always total 100%, weather influence λ, special instructions.
- Alerts derived from current state.
- Loaders for MiWay GTFS and Asset Bus Stops (reported as missing until the files are added).

Not built yet: priority scoring, routing, assignment, simulation, replanning,
baseline comparison and the opening animation. Their folders under
`src/algorithms/` and `src/components/animation/` describe the plan.
Simulation controls stay disabled until a plan exists, and every metric
shows "—" rather than placeholder numbers.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build
npm run lint     # oxlint
```

Requires Node 20.19 or newer. No environment variables are needed. To use a
CARTO basemaps key, copy `.env.example` to `.env` and set
`VITE_CARTO_BASEMAPS_KEY`. See
`.env.example` for optional data-source overrides and
`public/data/README.md` for adding road and MiWay data.

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4, Leaflet with React Leaflet,
Turf.js (`@turf/length`, `@turf/helpers`),
Recharts, Lucide icons, Public Sans. No backend.

## Layout

```
src/
  algorithms/   pure logic, no React (priority, graph, routing, assignment, replanning, simulation)
  components/   dashboard, map, fleet, analytics, configuration, animation, common
  data/         service areas, defaults, sample/ fallbacks
  hooks/        weather, road network, transit data, operation config
  services/     weather (Open-Meteo), geographic (Overpass), transit (GTFS, ArcGIS)
  types/        shared domain types
  utils/
.claude/skills/ Claude Code skills used to build this project
```
