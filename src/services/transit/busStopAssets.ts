import type { FeatureCollection, Point } from 'geojson'
import type { BusStop } from '../../types/transit'

/**
 * MiWay Asset Bus Stops, published by the City of Mississauga as an ArcGIS
 * feature service:
 *   https://services6.arcgis.com/hM5ymMLbxIyWTjn2/arcgis/rest/services/MiWay_Asset_Information/FeatureServer/0
 * Fields: Stop, Description_Location, Routes, Accessible, Shelter, ShelterType, ServiceStatus.
 * The layer has no ridership field. `npm run fetch-data` exports it to LOCAL_PATH;
 * set VITE_MIWAY_BUS_STOPS_URL to the layer URL to query it live instead.
 * Terms: City of Mississauga Terms of Use (see public/data/README.md).
 */
const LAYER_URL: string | undefined = import.meta.env.VITE_MIWAY_BUS_STOPS_URL
export const LOCAL_PATH = '/data/miway/bus-stop-assets.geojson'

type AssetProps = Record<string, string | number | null>

function pick(props: AssetProps, ...keys: string[]): string | number | null {
  for (const key of keys) {
    const match = Object.keys(props).find((k) => k.toLowerCase() === key.toLowerCase())
    if (match && props[match] !== null && props[match] !== '') return props[match]
  }
  return null
}

function toBusStop(feature: FeatureCollection<Point, AssetProps>['features'][number], index: number): BusStop {
  const p = feature.properties ?? {}
  const id = pick(p, 'stop_id', 'Stop', 'stopid', 'STOP_NUM', 'OBJECTID') ?? index
  const shelter = pick(p, 'shelter', 'has_shelter')
  const ridership = pick(p, 'ridership', 'boardings', 'avg_daily_boardings')
  return {
    id: String(id),
    code: String(pick(p, 'stop_code', 'Stop', 'stopcode') ?? '') || null,
    name: String(pick(p, 'stop_name', 'Description_Location', 'name', 'location') ?? `Stop ${id}`),
    position: feature.geometry.coordinates as [number, number],
    wheelchairBoarding: 0,
    routeIds: String(pick(p, 'Routes') ?? '')
      .split(/[,;\s]+/)
      .filter(Boolean),
    ridership: ridership === null ? null : Number(ridership),
    hasShelter: shelter === null ? null : /^(y|yes|true|1)$/i.test(String(shelter)),
    source: 'asset',
  }
}

/**
 * Loads bus-stop assets as GeoJSON. Field names in the asset layer are
 * matched loosely; the transit-integration stage maps them precisely once
 * the layer schema is confirmed. Returns null when no source is available.
 */
export async function loadBusStopAssets(signal?: AbortSignal): Promise<BusStop[] | null> {
  const url = LAYER_URL ? `${LAYER_URL}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson` : LOCAL_PATH
  const response = await fetch(url, { signal })
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) return null
  const data = (await response.json()) as FeatureCollection<Point, AssetProps>
  return data.features.filter((f) => f.geometry?.type === 'Point').map(toBusStop)
}
