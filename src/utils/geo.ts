import type { BBox, LngLat } from '../types/geo'

export function inBBox([lng, lat]: LngLat, [west, south, east, north]: BBox): boolean {
  return lng >= west && lng <= east && lat >= south && lat <= north
}
