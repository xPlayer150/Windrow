import type { LngLat } from './geo'

/** A stop from MiWay GTFS `stops.txt`, optionally enriched by the Asset Bus Stops layer. */
export interface BusStop {
  id: string
  code: string | null
  name: string
  position: LngLat
  /** GTFS `wheelchair_boarding`: 0 unknown, 1 accessible, 2 not accessible. */
  wheelchairBoarding: 0 | 1 | 2
  routeIds: string[]
  /** Average daily boardings from the asset dataset, when published. */
  ridership: number | null
  hasShelter: boolean | null
  source: 'gtfs' | 'asset' | 'merged'
}

/** A route from GTFS `routes.txt` with shapes from `shapes.txt`. */
export interface TransitRoute {
  id: string
  shortName: string
  longName: string
  color: string | null
  shapes: LngLat[][]
  /** Scheduled trips per weekday, from `trips.txt` and `calendar.txt`. */
  weekdayTrips: number | null
}

export type DatasetStatus =
  | { status: 'not_loaded' }
  | { status: 'loading' }
  | { status: 'missing'; expectedPath: string }
  | { status: 'ready'; count: number; loadedAt: string }
  | { status: 'error'; message: string }
