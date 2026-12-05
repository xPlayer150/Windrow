import type { LngLat } from './geo'

/**
 * A MiWay stop. Position, routes and trip counts come from GTFS; accessibility,
 * shelter and service status from the City's Asset Bus Stops layer when the stop is in it.
 * Unknown values are null, never guessed.
 */
export interface BusStop {
  /** GTFS stop_id, or the asset layer's stop number for stops missing from GTFS. */
  id: string
  /** Public stop number (GTFS stop_code = asset "Stop"). */
  code: string | null
  name: string
  position: LngLat
  routeIds: string[]
  /** Departures on the transit summary's service date. Null when only stops.txt was loaded. */
  tripsPerDay: number | null
  /** Asset "Accessible" when present, else GTFS wheelchair_boarding (1 yes, 2 no). */
  accessible: boolean | null
  accessibleSource: 'asset' | 'gtfs' | null
  hasShelter: boolean | null
  /** Asset "ShelterType", e.g. Standard, Enhanced-12M. */
  shelterType: string | null
  /** Asset "ServiceStatus". Null when the stop isn't in the asset layer or the field is blank. */
  inService: boolean | null
  source: 'gtfs' | 'asset' | 'merged'
}

/** A MiWay route with its main shapes. */
export interface TransitRoute {
  id: string
  shortName: string
  longName: string
  color: string | null
  shapes: LngLat[][]
  /** Trips on the summary's service date. Null when only routes.txt was loaded. */
  tripsPerDay: number | null
}

export type DatasetStatus =
  | { status: 'not_loaded' }
  | { status: 'loading' }
  | { status: 'missing'; expectedPath: string }
  | { status: 'ready'; count: number; loadedAt: string; detail?: string }
  | { status: 'error'; message: string }
