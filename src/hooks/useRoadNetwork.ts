import { useCallback, useEffect, useRef, useState } from 'react'
import { buildGraph } from '../algorithms/graph/buildGraph'
import { clipNetworkToArea } from '../algorithms/graph/clipToArea'
import { fetchOsmRoads, loadCachedOsmRoads, PLOWABLE_CLASSES } from '../services/geographic/overpass'
import { fetchCityRoads, loadLocalRoads } from '../services/geographic/roadSources'
import type { RoadNetwork, ServiceArea } from '../types/geo'

export type RoadNetworkState =
  | { status: 'loading'; step: string }
  | { status: 'ready'; network: RoadNetwork }
  | { status: 'error'; message: string }

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error')

/**
 * Loads the road graph for a service area, from the first source that works:
 *   1. public/data/geographic/roads.geojson
 *   2. a cached Overpass file for the area
 *   3. City of Mississauga Street Centrelines (live)
 * The coordinator can switch to live OpenStreetMap roads instead.
 * Sources 2 and 3 and live OSM are fetched by bounding box, then clipped to the area boundary.
 */
export function useRoadNetwork(area: ServiceArea) {
  const [entry, setEntry] = useState<{ areaId: string; state: RoadNetworkState } | null>(null)
  const liveController = useRef<AbortController | null>(null)
  const areaId = area.id
  const bbox = area.bbox
  const rings = area.rings

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const set = (state: RoadNetworkState) => !signal.aborted && setEntry({ areaId, state })
    ;(async () => {
      try {
        set({ status: 'loading', step: 'Checking for a local roads file…' })
        const local = await loadLocalRoads(areaId, signal).catch((e: unknown) => {
          if (signal.aborted) throw e
          console.warn('[Windrow] roads.geojson ignored:', errorMessage(e))
          return null
        })
        if (local && local.segments.size > 0) return set({ status: 'ready', network: local })

        const cached = await loadCachedOsmRoads(areaId, signal)
        if (cached) {
          return set({
            status: 'ready',
            network: clipNetworkToArea(
              buildGraph(cached.elements, { serviceAreaId: areaId, plowableClasses: PLOWABLE_CLASSES, source: 'openstreetmap' }),
              rings,
            ),
          })
        }

        set({ status: 'loading', step: 'Loading City of Mississauga street centrelines…' })
        const city = clipNetworkToArea(await fetchCityRoads(bbox, areaId, signal), rings)
        if (city.segments.size === 0) throw new Error('The City service returned no streets for this area')
        set({ status: 'ready', network: city })
      } catch (error) {
        set({ status: 'error', message: errorMessage(error) })
      }
    })()
    return () => {
      controller.abort()
      liveController.current?.abort()
    }
  }, [areaId, bbox, rings])

  /** Replaces the current network with live OpenStreetMap roads. */
  const fetchLive = useCallback(async () => {
    liveController.current?.abort()
    const controller = new AbortController()
    liveController.current = controller
    setEntry({ areaId, state: { status: 'loading', step: 'Downloading roads from OpenStreetMap…' } })
    try {
      const data = await fetchOsmRoads(bbox, controller.signal)
      const network = clipNetworkToArea(buildGraph(data.elements, { serviceAreaId: areaId, plowableClasses: PLOWABLE_CLASSES, source: 'openstreetmap' }), rings)
      setEntry({ areaId, state: { status: 'ready', network } })
    } catch (error) {
      if (!controller.signal.aborted) setEntry({ areaId, state: { status: 'error', message: errorMessage(error) } })
    }
  }, [areaId, bbox, rings])

  const roads: RoadNetworkState = entry?.areaId === areaId ? entry.state : { status: 'loading', step: 'Loading roads…' }
  return { roads, fetchLive }
}
