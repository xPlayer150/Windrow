/** One colour per plow route. Chosen to stay distinct from the priority-tier colours on the map. */
const PALETTE = ['#1f6feb', '#0f766e', '#7c3aed', '#15803d', '#0891b2', '#c026d3', '#4338ca', '#65a30d', '#0369a1', '#9333ea', '#047857', '#1e40af']

export function plowColor(index: number): string {
  return PALETTE[index % PALETTE.length]
}
