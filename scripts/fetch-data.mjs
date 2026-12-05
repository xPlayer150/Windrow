#!/usr/bin/env node
/**
 * Downloads the open datasets Windrow reads at runtime into public/data.
 * The files are not committed: they are large (MiWay stop_times.txt is ~90 MB)
 * and each publisher's terms apply. Run: npm run fetch-data
 *
 *   MiWay GTFS        https://www.miapp.ca/GTFS/google_transit.zip
 *   MiWay bus stops   City of Mississauga ArcGIS, MiWay_Asset_Information layer 0
 *   Facilities        OpenStreetMap via Overpass (ODbL, © OpenStreetMap contributors)
 *
 * MiWay data: City of Mississauga Terms of Use,
 * http://www5.mississauga.ca/research_catalogue/CityofMississauga_TermsofUse.pdf
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = (...p) => join(root, 'public', 'data', ...p)
const UA = { 'User-Agent': 'windrow-data-fetch/1.0' }

const AREAS = {
  'mississauga-city-centre': [-79.668, 43.575, -79.618, 43.605],
  'mississauga-port-credit': [-79.6, 43.545, -79.57, 43.565],
}

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]

async function gtfs() {
  const dir = out('miway', 'gtfs')
  mkdirSync(dir, { recursive: true })
  const res = await fetch('https://www.miapp.ca/GTFS/google_transit.zip', { headers: UA })
  if (!res.ok) throw new Error(`GTFS download failed: HTTP ${res.status}`)
  const zip = join(dir, 'google_transit.zip')
  writeFileSync(zip, Buffer.from(await res.arrayBuffer()))
  execFileSync('unzip', ['-o', '-q', zip, '-d', dir])
  console.log('MiWay GTFS ->', dir)
}

async function busStops() {
  const layer = 'https://services6.arcgis.com/hM5ymMLbxIyWTjn2/arcgis/rest/services/MiWay_Asset_Information/FeatureServer/0/query'
  const features = []
  for (let offset = 0; ; offset += 2000) {
    const q = new URLSearchParams({ where: '1=1', outFields: '*', outSR: '4326', f: 'geojson', orderByFields: 'OBJECTID', resultOffset: String(offset), resultRecordCount: '2000' })
    const res = await fetch(`${layer}?${q}`, { headers: UA })
    if (!res.ok) throw new Error(`Bus stop layer failed: HTTP ${res.status}`)
    const page = await res.json()
    features.push(...(page.features ?? []))
    if (!page.features?.length || !(page.properties?.exceededTransferLimit ?? page.exceededTransferLimit)) break
  }
  mkdirSync(out('miway'), { recursive: true })
  writeFileSync(out('miway', 'bus-stop-assets.geojson'), JSON.stringify({ type: 'FeatureCollection', features }))
  console.log(`MiWay bus stops: ${features.length} features`)
}

function facilityQuery([west, south, east, north]) {
  const pad = 0.015
  const b = `${south - pad},${west - pad},${north + pad},${east + pad}`
  return `[out:json][timeout:60];
(
  nwr["amenity"~"^(hospital|fire_station|police|school|college|university|kindergarten|clinic|pharmacy|social_facility|community_centre)$"](${b});
  nwr["emergency"="ambulance_station"](${b});
);
out center tags;`
}

async function facilities() {
  mkdirSync(out('geographic'), { recursive: true })
  for (const [id, bbox] of Object.entries(AREAS)) {
    let saved = false
    for (const url of OVERPASS) {
      try {
        const res = await fetch(url, { method: 'POST', headers: UA, body: new URLSearchParams({ data: facilityQuery(bbox) }) })
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) continue
        const data = await res.json()
        if (!Array.isArray(data.elements)) continue
        writeFileSync(out('geographic', `${id}.facilities.json`), JSON.stringify(data))
        console.log(`Facilities ${id}: ${data.elements.length} elements from ${new URL(url).host}`)
        saved = true
        break
      } catch {
        // try the next mirror
      }
    }
    if (!saved) console.warn(`Facilities ${id}: every Overpass server failed; the app will try live.`)
  }
}

const only = process.argv.slice(2)
const jobs = { gtfs, busStops, facilities }
for (const [name, job] of Object.entries(jobs)) {
  if (only.length && !only.includes(name)) continue
  if (name === 'gtfs' && existsSync(out('miway', 'gtfs', 'stops.txt')) && !only.includes('gtfs')) {
    console.log('MiWay GTFS already present; run `npm run fetch-data gtfs` to refresh.')
    continue
  }
  try {
    await job()
  } catch (e) {
    console.error(`${name}: ${e.message}`)
    process.exitCode = 1
  }
}
