import { useCallback, useEffect, useRef, useState } from 'react'
import { buildGraph } from '../algorithms/graph/buildGraph'
import { cachedRoadsPath, fetchOsmRoads, loadCachedOsmRoads, PLOWABLE_CLASSES } from '../services/geographic/overpass'
import type { OsmElement } from '../services/geographic/overpass'
import type { RoadNetwork, ServiceArea } from '../types/geo'

export type RoadNetworkState =
  | { status: 'loading' }
  | { status: 'missing'; expectedPath: string }
  | { status: 'fetching' }
  | { status: 'ready'; network: RoadNetwork; origin: 'cache' | 'live' }
  | { status: 'error'; message: string }

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error')

function toNetwork(areaId: string, elements: OsmElement[]): RoadNetwork {
  return buildGraph(elements, { serviceAreaId: areaId, plowableClasses: PLOWABLE_CLASSES, source: 'openstreetmap' })
}

/**
 * Loads the road graph for a service area. Tries the cached Overpass file
 * first; the coordinator can fetch live OSM data when no cache exists.
 * State is keyed by area id, so switching areas reads as loading.
 */
export function useRoadNetwork(area: ServiceArea) {
  const [entry, setEntry] = useState<{ areaId: string; state: RoadNetworkState } | null>(null)
  const liveController = useRef<AbortController | null>(null)
  const areaId = area.id
  const bbox = area.bbox

  useEffect(() => {
    const controller = new AbortController()
    const settle = (state: RoadNetworkState) => setEntry({ areaId, state })
    loadCachedOsmRoads(areaId, controller.signal)
      .then((data) =>
        settle(
          data
            ? { status: 'ready', network: toNetwork(areaId, data.elements), origin: 'cache' }
            : { status: 'missing', expectedPath: `public${cachedRoadsPath(areaId)}` },
        ),
      )
      .catch((error: unknown) => {
        if (!controller.signal.aborted) settle({ status: 'error', message: errorMessage(error) })
      })
    return () => {
      controller.abort()
      liveController.current?.abort()
    }
  }, [areaId])

  const fetchLive = useCallback(async () => {
    liveController.current?.abort()
    const controller = new AbortController()
    liveController.current = controller
    setEntry({ areaId, state: { status: 'fetching' } })
    try {
      const data = await fetchOsmRoads(bbox, controller.signal)
      setEntry({ areaId, state: { status: 'ready', network: toNetwork(areaId, data.elements), origin: 'live' } })
    } catch (error) {
      if (!controller.signal.aborted) setEntry({ areaId, state: { status: 'error', message: errorMessage(error) } })
    }
  }, [areaId, bbox])

  const roads: RoadNetworkState = entry?.areaId === areaId ? entry.state : { status: 'loading' }
  return { roads, fetchLive }
}
