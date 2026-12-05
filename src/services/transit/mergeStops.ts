import type { BusStop } from '../../types/transit'
import type { AssetStop } from './busStopAssets'

/** Strips leading zeros so "0001" and "1" join. */
const key = (code: string) => code.replace(/^0+(?=\d)/, '')

/**
 * Joins GTFS stops with asset records on the public stop number (GTFS stop_code = asset Stop).
 * GTFS keeps position, routes and trip counts; the asset layer adds accessibility, shelter and
 * service status. Asset stops missing from GTFS are kept with what the asset layer knows.
 * Stops the asset layer marks out of service stay in the list with inService = false.
 */
export function mergeStops(gtfs: BusStop[], assets: AssetStop[]): BusStop[] {
  const byCode = new Map<string, AssetStop>()
  for (const a of assets) byCode.set(key(a.stopNumber), a)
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

  for (const a of assets) {
    if (used.has(key(a.stopNumber))) continue
    merged.push({
      id: `asset-${a.stopNumber}`,
      code: a.stopNumber,
      name: a.name ?? `Stop ${a.stopNumber}`,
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
