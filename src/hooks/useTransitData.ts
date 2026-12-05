import { useEffect, useMemo, useState } from 'react'
import { GTFS_DIR, loadGtfs, SUMMARY_PATH, type GtfsDataset } from '../services/transit/gtfs'
import { LOCAL_PATH, loadBusStopAssets, type AssetStop } from '../services/transit/busStopAssets'
import { mergeStops } from '../services/transit/mergeStops'
import type { BusStop, DatasetStatus, TransitRoute } from '../types/transit'

export interface TransitData {
  gtfs: DatasetStatus
  busStopAssets: DatasetStatus
  /** GTFS stops merged with the asset layer; stops marked out of service are left out. */
  stops: BusStop[]
  routes: TransitRoute[]
  /** 'summary' = full feed (trip counts, shapes); 'stops-only' = stops.txt only; null = none. */
  gtfsLevel: GtfsDataset['level'] | null
  serviceDate: string | null
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error')

/** Loads MiWay GTFS and the asset bus-stop layer. Missing files are reported, never faked. */
export function useTransitData(): TransitData {
  const [gtfsData, setGtfsData] = useState<GtfsDataset | null>(null)
  const [assets, setAssets] = useState<AssetStop[] | null>(null)
  const [gtfs, setGtfs] = useState<DatasetStatus>({ status: 'loading' })
  const [busStopAssets, setBusStopAssets] = useState<DatasetStatus>({ status: 'loading' })

  useEffect(() => {
    let live = true
    loadGtfs()
      .then((d) => {
        if (!live) return
        if (!d) return setGtfs({ status: 'missing', expectedPath: `public${SUMMARY_PATH} or public${GTFS_DIR}/stops.txt` })
        setGtfsData(d)
        setGtfs({
          status: 'ready',
          count: d.stops.length,
          loadedAt: new Date().toISOString(),
          detail: d.level === 'summary' ? `${d.routes.length} routes, trips for ${d.serviceDate}` : 'stops.txt only: no trip counts or route shapes',
        })
      })
      .catch((e: unknown) => live && setGtfs({ status: 'error', message: errorText(e) }))
    loadBusStopAssets()
      .then((d) => {
        if (!live) return
        if (!d) return setBusStopAssets({ status: 'missing', expectedPath: `public${LOCAL_PATH}` })
        setAssets(d.stops)
        setBusStopAssets({ status: 'ready', count: d.stops.length, loadedAt: new Date().toISOString(), detail: d.source === 'live' ? 'live ArcGIS layer' : 'local export' })
      })
      .catch((e: unknown) => live && setBusStopAssets({ status: 'error', message: errorText(e) }))
    return () => {
      live = false
    }
  }, [])

  const stops = useMemo(() => {
    const merged = mergeStops(gtfsData?.stops ?? [], assets ?? [])
    return merged.filter((s) => s.inService !== false)
  }, [gtfsData, assets])

  return { gtfs, busStopAssets, stops, routes: gtfsData?.routes ?? [], gtfsLevel: gtfsData?.level ?? null, serviceDate: gtfsData?.serviceDate ?? null }
}
