/**
 * One colour per plow route. The first colours are hand-picked to be far apart
 * from each other and from the map's own colours (priority tiers, cleared green,
 * closed-road red). Larger fleets get extra hues spread by the golden angle,
 * skipping the hue bands the map already uses.
 */
const PALETTE = ['#2563eb', '#7c3aed', '#0891b2', '#334155', '#c026d3', '#65a30d', '#1e40af', '#db2777']

/** Hue bands (degrees) taken by map colours: reds/oranges/yellows, cleared green, low-tier steel blue. */
const RESERVED: [number, number][] = [
  [340, 360],
  [0, 55],
  [140, 160],
  [200, 215],
]

function reserved(h: number): boolean {
  return RESERVED.some(([a, b]) => h >= a && h < b)
}

function generated(n: number): string {
  let h = 0
  let k = 0
  for (let i = 0; i <= n; ) {
    h = (k * 137.508) % 360
    k++
    if (!reserved(h)) i++
  }
  const light = n % 2 === 0 ? 42 : 58
  return `hsl(${h.toFixed(0)}, 80%, ${light}%)`
}

export function plowColor(index: number): string {
  return index < PALETTE.length ? PALETTE[index] : generated(index - PALETTE.length)
}
