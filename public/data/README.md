# Local data

Windrow reads these files at runtime. `miway/transit-summary.json`,
`miway/bus-stop-assets.geojson` and the per-area `geographic/<service-area-id>.facilities.json`
files are committed, so a clean clone builds and runs with no fetch step. Refresh them with

    npm run fetch-data

(add `gtfs`, `transitSummary`, `busStops` or `facilities` to run one step; existing
facilities files are kept, so delete one to refresh it). The raw `miway/gtfs/` folder is
not committed: `npm run fetch-data gtfs` downloads it. The app reports any missing file
and keeps working.

## geographic/

- `roads.geojson` (optional, committable): your own road centrelines.
  When present it replaces the City of Mississauga street centreline service.
- `<service-area-id>.facilities.json`: hospitals, fire, ambulance and police
  stations, schools, pharmacies, clinics and community services from
  OpenStreetMap (Overpass). © OpenStreetMap contributors, ODbL.
- `<service-area-id>.roads.json` (optional): a cached Overpass road response,
  used only when the City service is unavailable.

## miway/

- `gtfs/`: MiWay's static GTFS feed, unzipped (`stops.txt`, `routes.txt`,
  `trips.txt`, `shapes.txt`, `stop_times.txt`, `calendar_dates.txt`).
  Source: https://www.mississauga.ca/miway-transit/developer-download/
  (zip: https://www.miapp.ca/GTFS/google_transit.zip).
- `transit-summary.json`: built from `gtfs/` by `npm run fetch-data transitSummary`
  (also runs after `gtfs`). Holds each route's main shapes and its trips on one
  service day, plus each stop's routes and departures. The browser loads this instead of
  the 88 MB `stop_times.txt`. Without it, only `stops.txt` is used (no trip counts or shapes).
- `bus-stop-assets.geojson`: the City's MiWay Asset Bus Stops layer
  (`MiWay_Asset_Information/FeatureServer/0`) in WGS84. It records shelters
  and accessibility but has no ridership field. Fields used: `Stop` (joins GTFS
  `stop_code`), `Description_Location`, `Routes`, `Accessible`, `Shelter`, `ShelterType`,
  `Owner`, `ServiceStatus` (`In_Service` is blank in every record). Set
  `VITE_MIWAY_BUS_STOPS_URL` to the layer URL to query it live instead.

Both MiWay datasets are published under the City of Mississauga Terms of Use,
which allow use, modification and redistribution for any lawful purpose when
the terms or their link are included:
http://www5.mississauga.ca/research_catalogue/CityofMississauga_TermsofUse.pdf
