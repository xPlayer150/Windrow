import { useEffect, useMemo, useState } from 'react'
import { fetchStreetGeometry, type StreetLines } from '../services/geographic/cityStreets'
import type { RoadNetwork, ServiceArea } from '../types/geo'
import { normalizeStreetName } from '../utils/streetNames'

/** Closed segments from the loaded OSM network, matched by normalized name. */
function fromNetwork(names: string[], network: RoadNetwork | null): StreetLines {
  const features: StreetLines['features'] = []
  if (network) {
    const wanted = new Set(names.map(normalizeStreetName))
    for (const s of network.segments.values()) {
      if (s.name && wanted.has(normalizeStreetName(s.name))) {
        features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: s.geometry }, properties: { name: s.name } })
      }
    }
  }
  return { type: 'FeatureCollection', features }
}

/**
 * Geometry for roads closed by special instructions. Uses City centrelines,
 * and falls back to OpenStreetMap segments when the City service fails.
 */
export function useClosedRoads(area: ServiceArea, closedNames: string[], network: RoadNetwork | null): StreetLines | null {
  const key = [...new Set(closedNames)].sort().join('|')
  const [entry, setEntry] = useState<{ key: string; areaId: string; lines: StreetLines | null } | null>(null)
  const areaId = area.id
  const bbox = area.bbox

  useEffect(() => {
    const names = key ? key.split('|') : []
    if (names.length === 0) return
    const controller = new AbortController()
    fetchStreetGeometry(names, bbox, controller.signal)
      .then((lines) => setEntry({ key, areaId, lines }))
      .catch(() => {
        if (!controller.signal.aborted) setEntry({ key, areaId, lines: null })
      })
    return () => controller.abort()
  }, [key, areaId, bbox])

  const fallback = useMemo(() => (key ? fromNetwork(key.split('|'), network) : null), [key, network])
  if (!key) return null
  const city = entry?.key === key && entry.areaId === areaId ? entry.lines : undefined
  // undefined: City request in flight; null: City request failed.
  if (city && city.features.length > 0) return city
  return city === undefined && fallback?.features.length === 0 ? null : fallback
}
