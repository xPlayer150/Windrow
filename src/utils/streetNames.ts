const ABBREVIATIONS: Record<string, string> = {
  street: 'st',
  road: 'rd',
  avenue: 'ave',
  drive: 'dr',
  boulevard: 'blvd',
  crescent: 'cres',
  court: 'crt',
  place: 'pl',
  lane: 'lane',
  trail: 'trl',
  circle: 'cir',
  gate: 'gt',
  terrace: 'terr',
  highway: 'hwy',
  parkway: 'pkwy',
  square: 'sq',
  west: 'w',
  east: 'e',
  north: 'n',
  south: 's',
}

/**
 * Normalizes a street name so City names ("HURONTARIO ST") and
 * OpenStreetMap names ("Hurontario Street") compare equal.
 */
export function normalizeStreetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ABBREVIATIONS[w] ?? w)
    .join(' ')
}
