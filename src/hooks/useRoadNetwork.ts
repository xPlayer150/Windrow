import { useCallback, useEffect, useRef, useState } from 'react'
import { buildGraph } from '../algorithms/graph/buildGraph'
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
 */
export function useRoadNetwork(area: ServiceArea) {
  const [entry, setEntry] = useState<{ areaId: string; state: RoadNetworkState } | null>(null)
  const liveController = useRef<AbortController | null>(null)
  const areaId = area.id
  const bbox = area.bbox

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
            network: buildGraph(cached.elements, { serviceAreaId: areaId, plowableClasses: PLOWABLE_CLASSES, source: 'openstreetmap' }),
          })
        }

        set({ status: 'loading', step: 'Loading City of Mississauga street centrelines…' })
        const city = await fetchCityRoads(bbox, areaId, signal)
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
  }, [areaId, bbox])

  /** Replaces the current network with live OpenStreetMap roads. */
  const fetchLive = useCallback(async () => {
    liveController.current?.abort()
    const controller = new AbortController()
    liveController.current = controller
    setEntry({ areaId, state: { status: 'loading', step: 'Downloading roads from OpenStreetMap…' } })
    try {
      const data = await fetchOsmRoads(bbox, controller.signal)
      const network = buildGraph(data.elements, { serviceAreaId: areaId, plowableClasses: PLOWABLE_CLASSES, source: 'openstreetmap' })
      setEntry({ areaId, state: { status: 'ready', network } })
    } catch (error) {
      if (!controller.signal.aborted) setEntry({ areaId, state: { status: 'error', message: errorMessage(error) } })
    }
  }, [areaId, bbox])

  const roads: RoadNetworkState = entry?.areaId === areaId ? entry.state : { status: 'loading', step: 'Loading roads…' }
  return { roads, fetchLive }
}
