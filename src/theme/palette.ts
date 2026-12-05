import type { PriorityTier } from '../types/priority'

/**
 * One source for the colours that carry meaning: the map, its legend, the
 * segment lists and the route-map PDF all read from here. Values mirror the
 * CSS tokens in index.css.
 */
export const PRIORITY_COLORS: Record<PriorityTier, string> = {
  critical: '#8e1c58',
  high: '#e0662b',
  medium: '#d8a40a',
  low: '#6f93b8',
}

export const CLOSED_COLOR = '#8b0f0f'
export const CLEARED_COLOR = '#23875a'
