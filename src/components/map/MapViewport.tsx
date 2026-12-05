import { useEffect } from 'react'
import { useMap, useMapEvents } from 'react-leaflet'
import type { ServiceArea, LngLat } from '../../types/geo'

/** Fits the map to the service area whenever the area changes. */
export function FitToServiceArea({ area }: { area: ServiceArea }) {
  const map = useMap()
  const [west, south, east, north] = area.bbox
  useEffect(() => {
    map.fitBounds(
      [
        [south, west],
        [north, east],
      ],
      { padding: [24, 24] },
    )
  }, [map, west, south, east, north])
  return null
}

/** Captures one map click while depot placement is active. */
export function PlacementHandler({ active, onPlace }: { active: boolean; onPlace: (position: LngLat) => void }) {
  const map = useMapEvents({
    click(e) {
      if (active) onPlace([e.latlng.lng, e.latlng.lat])
    },
  })
  useEffect(() => {
    map.getContainer().style.cursor = active ? 'crosshair' : ''
  }, [map, active])
  return null
}

/** Keeps Leaflet's size in sync when side panels collapse or expand. */
export function InvalidateOnResize() {
  const map = useMap()
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}
