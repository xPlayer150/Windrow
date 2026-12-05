import { useEffect, useState } from 'react'
import { loadFacilities } from '../services/geographic/facilities'
import type { Facility, ServiceArea } from '../types/geo'

export type FacilitiesState =
  | { status: 'loading' }
  | { status: 'ready'; facilities: Facility[]; origin: 'cache' | 'live' }
  | { status: 'error'; message: string }

/** Hospitals, emergency services, schools and essential services near the service area (OpenStreetMap). */
export function useFacilities(area: ServiceArea): FacilitiesState {
  const [entry, setEntry] = useState<{ areaId: string; state: FacilitiesState } | null>(null)
  const areaId = area.id
  const bbox = area.bbox

  useEffect(() => {
    const controller = new AbortController()
    loadFacilities(bbox, areaId, controller.signal)
      .then((r) => setEntry({ areaId, state: { status: 'ready', ...r } }))
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setEntry({ areaId, state: { status: 'error', message: e instanceof Error ? e.message : 'Unknown error' } })
      })
    return () => controller.abort()
  }, [areaId, bbox])

  return entry?.areaId === areaId ? entry.state : { status: 'loading' }
}
