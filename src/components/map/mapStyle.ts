import type { PriorityTier } from '../../types/priority'

/**
 * Map stroke styles, shared by the map layers and the legend so the two
 * never drift apart. Values mirror the CSS tokens in index.css.
 */
export const PRIORITY_COLORS: Record<PriorityTier, string> = {
  critical: '#8e1c58',
  high: '#e0662b',
  medium: '#d8a40a',
  low: '#6f93b8',
}

export const MAP_COLORS = {
  unscored: '#7d8a9a',
  cleared: '#23875a',
  blocked: '#8b0f0f',
  serviceArea: '#1f6feb',
  depot: '#13233a',
  busStop: '#0e7490',
  selected: '#13233a',
} as const

/** CARTO basemaps key from .env (VITE_CARTO_BASEMAPS_KEY). Optional. */
const CARTO_KEY: string | undefined = import.meta.env.VITE_CARTO_BASEMAPS_KEY?.trim() || undefined

const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'

export type BasemapId = 'positron' | 'dark-matter' | 'voyager' | 'satellite'

export interface Basemap {
  id: BasemapId
  label: string
  url: string
  attribution: string
  /** Highest zoom the provider serves; Leaflet upscales beyond it. */
  maxNativeZoom?: number
}

/** CARTO raster style paths. Keyed and public endpoints share the style names. */
const STYLES: { id: BasemapId; label: string; style: string; publicPath: string }[] = [
  { id: 'positron', label: 'Light', style: 'light_all', publicPath: 'light_all' },
  { id: 'dark-matter', label: 'Dark', style: 'dark_all', publicPath: 'dark_all' },
  { id: 'voyager', label: 'Streets', style: 'voyager', publicPath: 'rastertiles/voyager' },
]

function tileUrl(style: string, publicPath: string): string {
  return CARTO_KEY
    ? `https://basemaps.cartocdn.com/rastertiles/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`
    : `https://{s}.basemaps.cartocdn.com/${publicPath}/{z}/{x}/{y}{r}.png`
}

/**
 * CARTO basemaps: Positron (default), Dark Matter and Voyager. With a key,
 * tiles come from the keyed endpoint; without one, the public CDN.
 */
export const BASEMAPS: Basemap[] = [
  ...STYLES.map(({ id, label, style, publicPath }) => ({
    id,
    label,
    url: tileUrl(style, publicPath),
    attribution: ATTRIBUTION,
  })),
  {
    // Esri World Imagery. No key needed; attribution is required by Esri's terms.
    id: 'satellite',
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxNativeZoom: 18,
  },
]

export const DEFAULT_BASEMAP: BasemapId = 'positron'
