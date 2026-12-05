import { divIcon } from 'leaflet'

function svg(isSample: boolean): string {
  const fill = isSample ? '#ffffff' : '#13233a'
  const stroke = '#13233a'
  const glyph = isSample ? '#13233a' : '#ffffff'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
    <rect x="2" y="2" width="22" height="22" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="2" ${isSample ? 'stroke-dasharray="3 2"' : ''}/>
    <path d="M7 18 V11 L13 7 L19 11 V18 Z" fill="none" stroke="${glyph}" stroke-width="2" stroke-linejoin="round"/>
  </svg>`
}

export const depotIcon = divIcon({ html: svg(false), className: '', iconSize: [26, 26], iconAnchor: [13, 13] })
export const sampleDepotIcon = divIcon({ html: svg(true), className: '', iconSize: [26, 26], iconAnchor: [13, 13] })
