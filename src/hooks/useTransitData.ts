import { useEffect, useState } from 'react'
import { GTFS_DIR, loadGtfsRoutes, loadGtfsStops } from '../services/transit/gtfs'
import { LOCAL_PATH, loadBusStopAssets } from '../services/transit/busStopAssets'
import type { BusStop, DatasetStatus } from '../types/transit'

export interface TransitData {
  gtfsStops: DatasetStatus
  gtfsRoutes: DatasetStatus
  busStopAssets: DatasetStatus
  stops: BusStop[]
}

function settle<T>(
  promise: Promise<T[] | null>,
  expectedPath: string,
  onData: (items: T[]) => void,
  onStatus: (s: DatasetStatus) => void,
  signal: AbortSignal,
) {
  onStatus({ status: 'loading' })
  promise
    .then((items) => {
      if (signal.aborted) return
      if (items === null) return onStatus({ status: 'missing', expectedPath })
      onData(items)
      onStatus({ status: 'ready', count: items.length, loadedAt: new Date().toISOString() })
    })
    .catch((error: unknown) => {
      if (signal.aborted) return
      onStatus({ status: 'error', message: error instanceof Error ? error.message : 'Unknown error' })
    })
}

/** Loads MiWay datasets from public/data/miway. Missing files are reported, not faked. */
export function useTransitData(): TransitData {
  const [gtfsStops, setGtfsStops] = useState<DatasetStatus>({ status: 'not_loaded' })
  const [gtfsRoutes, setGtfsRoutes] = useState<DatasetStatus>({ status: 'not_loaded' })
  const [busStopAssets, setBusStopAssets] = useState<DatasetStatus>({ status: 'not_loaded' })
  const [stops, setStops] = useState<BusStop[]>([])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    settle(loadGtfsStops(signal), `public${GTFS_DIR}/stops.txt`, setStops, setGtfsStops, signal)
    settle(loadGtfsRoutes(signal), `public${GTFS_DIR}/routes.txt`, () => {}, setGtfsRoutes, signal)
    settle(loadBusStopAssets(signal), `public${LOCAL_PATH}`, () => {}, setBusStopAssets, signal)
    return () => controller.abort()
  }, [])

  return { gtfsStops, gtfsRoutes, busStopAssets, stops }
}
