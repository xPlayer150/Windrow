import { useEffect, useState } from 'react'
import { fetchCityStreets, type CityStreet } from '../services/geographic/cityStreets'
import type { ServiceArea } from '../types/geo'

export type CityStreetsState =
  | { status: 'loading' }
  | { status: 'ready'; streets: CityStreet[] }
  | { status: 'error'; message: string }

/** Loads official City of Mississauga street names for the service area. */
export function useCityStreets(area: ServiceArea): CityStreetsState {
  const [entry, setEntry] = useState<{ areaId: string; state: CityStreetsState } | null>(null)
  const areaId = area.id
  const bbox = area.bbox

  useEffect(() => {
    const controller = new AbortController()
    fetchCityStreets(bbox, controller.signal)
      .then((streets) => setEntry({ areaId, state: { status: 'ready', streets } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setEntry({ areaId, state: { status: 'error', message: error instanceof Error ? error.message : 'Unknown error' } })
      })
    return () => controller.abort()
  }, [areaId, bbox])

  return entry?.areaId === areaId ? entry.state : { status: 'loading' }
}
