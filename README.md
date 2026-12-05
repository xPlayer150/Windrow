# Windrow

Snow-removal planning and fleet operations for municipal snow coordinators.
Windrow scores roads with a Weighted Sum Model, assigns plows with a
CARP-inspired heuristic, simulates the operation and replans when
conditions change. It covers every neighbourhood in Mississauga, Ontario.

Service areas are the City of Mississauga's Official Plan Character Areas for
its 25 neighbourhoods and the Downtown (Downtown Core and its four growth
centres), from the City's open data under the Open Government Licence –
Mississauga. The boundaries are bundled in `src/data/mississaugaCharacterAreas.json`;
refresh them with `npm run fetch-areas`. Roads and bus stops are clipped to the
chosen area's boundary. These are planning areas, not official
winter-maintenance zones.

## Status

Working now:

- Dashboard: top bar, operation setup, map, fleet panel and analytics strip.
- Road graph from City of Mississauga street centrelines or OpenStreetMap.
- Data integrations: Open-Meteo forecast, MiWay GTFS (`npm run fetch-data transitSummary`)
  and the MiWay Asset Bus Stops layer. Bus routes are matched to roads.
  The Data menu labels every source as real, estimate or simulated.
- Priority scoring (Weighted Sum Model with weather urgency) and plow routing/assignment.
- Deterministic fleet simulation: Start, Pause, Resume, Reset and speed control.
- **Route maps (PDF):** Fleet panel, then "Download route maps". It gives one overview sheet
  coloured by priority, then a route sheet for each plow. Each route sheet has numbered street runs,
  the order of streets with times, a legend, a north arrow and a scale bar. The maps are vector only,
  for Letter landscape. They are a planning aid, not an official City map.
- **Cost savings:** the analytics strip prices the Windrow plan against a baseline
  of priority-only dispatch (α = 0: each plow always drives to the most urgent remaining
  road, with no route optimization). The baseline uses the same roads, fleet and priorities.
  - Cost is plow-hours × hourly rate, plus diesel by plowing and travel km.
  - CO₂ is 2.68 kg per litre of diesel.
  - Rates are estimates and editable under "Assumptions". Defaults: $175/h for plow and
    operator, $1.60/L diesel, 0.65 L/km plowing, 0.45 L/km travel.

- **Incidents and replanning:** during a run, closing a road, taking a plow out of
  service, changing simulated snowfall, or prioritizing a road or a map-picked area
  replans from the current minute (rolling horizon). Finished work is kept, plows finish
  the block they are on, and the remaining roads are reassigned to plows in service.
  The Fleet panel's "Plan changes" log explains each change in plain language.
  Heavier snowfall also slows plows (4% per cm/h above 1 cm/h, floor 60%), a planning
  assumption.

- **Sign-in and roles:** Supabase Auth with email and password, registration, password
  reset, persistent sessions, protected routes, profiles (name, title, organization, photo
  or initials) and three roles: administrator, coordinator, viewer. Each organization sees
  only its own people (Postgres row level security). Without Supabase settings, Windrow runs
  in a clearly labelled, not-secure demo mode with sample accounts. See
  [docs/authentication.md](docs/authentication.md).

- **Opening animation**: every time the app opens before sign-in, a plow clears a snowy street and leaves
  a windrow (three.js, loaded in its own chunk). Skip with the button or Esc; it never plays with
  reduced motion on. `?nointro` skips it. The truck is Kenney's CC0 Car Kit
  garbage truck with a blade added in code; see [public/models/CREDITS.md](public/models/CREDITS.md).
- **Works on phones and tablets**: below 1024 px the panels become Map / Setup / Fleet / Analytics tabs.

Judges' walkthrough: [docs/demo-script.md](docs/demo-script.md).

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build
npm run lint     # oxlint
```

The app opens at a sign-in screen. Without Supabase settings it runs in demo mode: use a
sample account listed there (password `Windrow2026`) or register. To use real accounts, see
[docs/authentication.md](docs/authentication.md).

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
