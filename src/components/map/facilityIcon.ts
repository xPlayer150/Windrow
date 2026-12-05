import { divIcon, type DivIcon } from 'leaflet'
import type { FacilityKind } from '../../types/geo'

const GLYPH: Record<FacilityKind, { letter: string; fill: string }> = {
  hospital: { letter: 'H', fill: '#1d4ed8' },
  fire_station: { letter: 'F', fill: '#1d4ed8' },
  ambulance_station: { letter: 'A', fill: '#1d4ed8' },
  police: { letter: 'P', fill: '#1d4ed8' },
  school: { letter: 'S', fill: '#475569' },
  pharmacy: { letter: 'Rx', fill: '#047857' },
  clinic: { letter: '+', fill: '#0e7490' },
  essential: { letter: 'C', fill: '#475569' },
}

function make(kind: FacilityKind): DivIcon {
  const { letter, fill } = GLYPH[kind]
  const html = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><rect x="1" y="1" width="16" height="16" rx="3" fill="${fill}" stroke="#fff" stroke-width="1.5"/><text x="9" y="13" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${letter.length > 1 ? 8 : 10}" font-weight="700" fill="#fff">${letter}</text></svg>`
  return divIcon({ html, className: '', iconSize: [18, 18], iconAnchor: [9, 9] })
}

export const FACILITY_ICONS = Object.fromEntries(
  (Object.keys(GLYPH) as FacilityKind[]).map((k) => [k, make(k)]),
) as Record<FacilityKind, DivIcon>
