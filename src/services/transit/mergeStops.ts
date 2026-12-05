import type { BusStop } from '../../types/transit'
import type { AssetStop } from './busStopAssets'

/** Trims and strips leading zeros so "0001", "1" and "1 " join. */
const key = (code: string) => code.trim().replace(/^0+(?=\d)/, '')

/** Rank used to pick one record when the asset layer repeats a stop number. */
const serviceRank = (a: AssetStop) => (a.inService === true ? 2 : a.inService === null ? 1 : 0)

/**
 * Joins GTFS stops with asset records on the public stop number (GTFS stop_code = asset Stop).
 * GTFS keeps position, routes and trip counts; the asset layer adds accessibility, shelter and
 * service status. Asset stops missing from GTFS are kept with what the asset layer knows.
 * Stops the asset layer marks out of service stay in the list with inService = false.
 */
export function mergeStops(gtfs: BusStop[], assets: AssetStop[]): BusStop[] {
  // The asset export repeats some stop numbers (usually one copy without a ServiceStatus).
  // Keep one record per number, preferring the one marked in service.
  const byCode = new Map<string, AssetStop>()
  for (const a of assets) {
    const k = key(a.stopNumber)
    const cur = byCode.get(k)
    if (!cur || serviceRank(a) > serviceRank(cur)) byCode.set(k, a)
  }
  const used = new Set<string>()

  const merged = gtfs.map((s): BusStop => {
    const a = s.code ? byCode.get(key(s.code)) : undefined
    if (!a) return s
    used.add(key(a.stopNumber))
    const accessibleFromAsset = a.accessible !== null
    return {
      ...s,
      accessible: accessibleFromAsset ? a.accessible : s.accessible,
      accessibleSource: accessibleFromAsset ? 'asset' : s.accessibleSource,
      hasShelter: a.hasShelter,
      shelterType: a.shelterType,
      inService: a.inService,
      routeIds: s.routeIds.length ? s.routeIds : a.routeIds,
      source: 'merged',
    }
  })

  for (const [k, a] of byCode) {
    if (used.has(k)) continue
    const code = a.stopNumber.trim()
    merged.push({
      id: `asset-${code}`,
      code,
      name: a.name ?? `Stop ${code}`,
      position: a.position,
      routeIds: a.routeIds,
      tripsPerDay: null,
      accessible: a.accessible,
      accessibleSource: a.accessible !== null ? 'asset' : null,
      hasShelter: a.hasShelter,
      shelterType: a.shelterType,
      inService: a.inService,
      source: 'asset',
    })
  }
  return merged
}
