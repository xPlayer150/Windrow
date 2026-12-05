# Local data

Windrow reads these files at runtime. None ship with the repo; the app
reports each missing file and keeps working.

## geographic/

`<service-area-id>.roads.json`: a cached Overpass API response for the
service area (for example `mississauga-city-centre.roads.json`).
Without it, use **Load roads from OpenStreetMap** on the map to fetch live.
To create the cache, run the query from `buildRoadQuery()` in
`src/services/geographic/overpass.ts` at https://overpass-turbo.eu and
export the raw JSON.

## miway/

- `gtfs/`: unzip MiWay's static GTFS feed here (`stops.txt`, `routes.txt`,
  `trips.txt`, `shapes.txt`, `stop_times.txt`, `calendar.txt`).
  Download: https://www.mississauga.ca/miway-transit/developer-download/
- `bus-stop-assets.geojson`: the MiWay Asset Bus Stops layer exported as
  GeoJSON (WGS84), from the City's `MiWay_Asset_Information` ArcGIS
  feature service. Alternatively set `VITE_MIWAY_BUS_STOPS_URL` to the
  layer URL to query it live.
