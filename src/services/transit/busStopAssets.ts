import type { LngLat } from '../../types/geo'

/**
 * MiWay Asset Bus Stops, City of Mississauga ArcGIS feature service:
 *   https://services6.arcgis.com/hM5ymMLbxIyWTjn2/ArcGIS/rest/services/MiWay_Asset_Information/FeatureServer/0
 * Fields used: Stop (public stop number), Description_Location, Routes, Accessible,
 * Shelter, ShelterType, Owner, ServiceStatus. In_Service is blank in every record, so
 * ServiceStatus is used instead. The layer has no ridership field.
 * Values seen: Accessible "Yes"/"No"/"1"; Shelter "Yes"/"No"/"1"/"0"; "N/A" means not applicable.
 *
 * Source: public/data/miway/bus-stop-assets.geojson from `npm run fetch-data`, or the live
 * layer when VITE_MIWAY_BUS_STOPS_URL is set. Terms: City of Mississauga Terms of Use.
 */
export const LAYER_URL_DEFAULT = 'https://services6.arcgis.com/hM5ymMLbxIyWTjn2/arcgis/rest/services/MiWay_Asset_Information/FeatureServer/0'
const LIVE_URL: string | undefined = import.meta.env.VITE_MIWAY_BUS_STOPS_URL
export const LOCAL_PATH = '/data/miway/bus-stop-assets.geojson'
const PAGE = 2000

export interface AssetStop {
  stopNumber: string
  name: string | null
  position: LngLat
  routeIds: string[]
  accessible: boolean | null
  hasShelter: boolean | null
  shelterType: string | null
  owner: string | null
  inService: boolean | null
}

type Props = Record<string, unknown>
interface Feature {
  geometry: { type: string; coordinates: number[] } | null
  properties: Props | null
}

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' || /^n\/?a$/i.test(s) ? null : s
}

/** "Yes"/"1"/"true" -> true, "No"/"0"/"false" -> false, anything else -> null. */
export function yesNo(v: unknown): boolean | null {
  const s = text(v)
  if (s === null) return null
  if (/^(y|yes|true|1)$/i.test(s)) return true
  if (/^(n|no|false|0)$/i.test(s)) return false
  return null
}

export function parseAssetFeature(f: Feature): AssetStop | null {
  const p = f.properties ?? {}
  const stop = text(p.Stop)
  if (!stop || f.geometry?.type !== 'Point') return null
  const [lng, lat] = f.geometry.coordinates
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  const status = text(p.ServiceStatus)
  return {
    stopNumber: stop,
    name: text(p.Description_Location),
    position: [lng, lat],
    routeIds: (text(p.Routes) ?? '').split(/[,;/\s]+/).filter(Boolean),
    accessible: yesNo(p.Accessible),
    hasShelter: yesNo(p.Shelter),
    shelterType: text(p.ShelterType),
    owner: text(p.Owner),
    inService: status === null ? null : /^in service$/i.test(status) ? true : /out of service/i.test(status) ? false : null,
  }
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<{ features?: Feature[]; exceededTransferLimit?: boolean; properties?: { exceededTransferLimit?: boolean } } | null> {
  const res = await fetch(url, { signal })
  if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null
  return res.json()
}

/** Queries the live layer page by page (the service returns at most 2,000 records per request). */
async function fetchLive(layerUrl: string, signal?: AbortSignal): Promise<Feature[]> {
  const out: Feature[] = []
  for (let offset = 0; ; offset += PAGE) {
    const q = new URLSearchParams({ where: '1=1', outFields: '*', outSR: '4326', f: 'geojson', orderByFields: 'OBJECTID', resultOffset: String(offset), resultRecordCount: String(PAGE) })
    const page = await fetchJson(`${layerUrl}/query?${q}`, signal)
    if (!page) throw new Error('MiWay bus stop layer did not answer')
    out.push(...(page.features ?? []))
    if (!page.features?.length || !(page.properties?.exceededTransferLimit ?? page.exceededTransferLimit)) return out
  }
}

async function load(): Promise<{ stops: AssetStop[]; source: 'local' | 'live' } | null> {
  let features: Feature[] | null
  let source: 'local' | 'live'
  if (LIVE_URL) {
    features = await fetchLive(LIVE_URL)
    source = 'live'
  } else {
    features = (await fetchJson(LOCAL_PATH))?.features ?? null
    source = 'local'
  }
  if (!features) return null
  return { stops: features.map(parseAssetFeature).filter((s): s is AssetStop => s !== null), source }
}

let cached: Promise<{ stops: AssetStop[]; source: 'local' | 'live' } | null> | null = null

/** Loads the asset layer once per page. Null when no local export exists and no live URL is set. */
export function loadBusStopAssets(): Promise<{ stops: AssetStop[]; source: 'local' | 'live' } | null> {
  cached ??= load().catch((e: unknown) => {
    cached = null
    throw e
  })
  return cached
}
