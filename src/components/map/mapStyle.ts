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
  blocked: '#d4301f',
  serviceArea: '#1f6feb',
  depot: '#13233a',
  busStop: '#0e7490',
} as const

export const BASEMAP = {
  url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
}
