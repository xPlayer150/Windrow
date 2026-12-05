/**
 * Builds a compact transit summary from a MiWay GTFS feed.
 *
 * The raw feed is large (stop_times.txt is ~88 MB), so `npm run fetch-data` runs this once in
 * Node and writes public/data/miway/transit-summary.json, which the browser loads instead.
 * This file has no imports so Node can load it directly (type stripping); keep it that way.
 *
 * Everything in the summary is counted from the feed. Nothing is estimated except where a
 * field says so.
 */

export interface SummaryRoute {
  id: string
  shortName: string
  longName: string
  color: string | null
  /** Trips scheduled on `serviceDate`, all directions. */
  tripsOnDate: number
  /** The most used shape per direction across the feed, simplified to ~8 m, as [lng, lat]. */
  shapes: [number, number][][]
}

export interface SummaryStop {
  id: string
  code: string | null
  name: string
  lng: number
  lat: number
  /** GTFS wheelchair_boarding: 0 unknown, 1 accessible, 2 not accessible. */
  wheelchair: 0 | 1 | 2
  /** Routes with at least one trip serving this stop anywhere in the feed. */
  routeIds: string[]
  /** Bus departures from this stop on `serviceDate`. */
  tripsOnDate: number
}

export interface TransitSummary {
  version: 1
  generatedAt: string
  /** The day trip counts refer to, YYYYMMDD: the first weekday on or after the build date that the feed covers. */
  serviceDate: string
  feedDates: { first: string; last: string; count: number }
  routes: SummaryRoute[]
  stops: SummaryStop[]
}

/** Splits one CSV line (RFC 4180 quoting, no embedded newlines; GTFS files don't use them). */
export function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      out.push(field)
      field = ''
    } else field += ch
  }
  out.push(field)
  return out
}

/** Parses a whole small CSV file into rows keyed by (trimmed) header. */
export function readCsv(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length === 0) return []
  const keys = splitCsvLine(lines[0].replace(/^﻿/, '')).map((k) => k.trim())
  return lines.slice(1).map((l) => {
    const cells = splitCsvLine(l)
    const row: Record<string, string> = {}
    keys.forEach((k, i) => (row[k] = (cells[i] ?? '').trim()))
    return row
  })
}

function isWeekday(yyyymmdd: string): boolean {
  const d = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8)))
  const day = d.getUTCDay()
  return day >= 1 && day <= 5
}

/** First weekday on or after `today` that the feed covers; else the busiest date in the feed. */
export function pickServiceDate(servicesByDate: Map<string, Set<string>>, today: string): string {
  const dates = [...servicesByDate.keys()].sort()
  const next = dates.find((d) => d >= today && isWeekday(d))
  if (next) return next
  let best = dates[0] ?? today
  for (const d of dates) if ((servicesByDate.get(d)?.size ?? 0) > (servicesByDate.get(best)?.size ?? 0)) best = d
  return best
}

/** Douglas–Peucker on lng/lat with a tolerance in degrees of latitude (~111 km per degree). */
export function simplify(points: [number, number][], tolDeg: number): [number, number][] {
  if (points.length <= 2) return points
  const k = Math.cos((points[0][1] * Math.PI) / 180)
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = [points[a][0] * k, points[a][1]]
    const [bx, by] = [points[b][0] * k, points[b][1]]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    let maxD = -1
    let idx = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] * k
      const py = points[i][1]
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
      if (d > maxD) {
        maxD = d
        idx = i
      }
    }
    if (maxD > tolDeg) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

const round5 = (x: number) => Math.round(x * 1e5) / 1e5
const SHAPE_TOLERANCE_DEG = 8 / 111_000

export interface SummarizerInput {
  routesCsv: string
  tripsCsv: string
  stopsCsv: string
  calendarDatesCsv: string
  /** Optional: without it, routes have no shapes and can't be matched to roads. */
  shapesCsv?: string | null
  /** YYYYMMDD; defaults to the current date. */
  today?: string
}

/**
 * Feed everything except stop_times up front, then stream stop_times rows through
 * `addStopTime`, then call `finish`.
 */
export function createGtfsSummarizer(input: SummarizerInput) {
  const today = input.today ?? new Date().toISOString().slice(0, 10).replace(/-/g, '')

  const servicesByDate = new Map<string, Set<string>>()
  for (const r of readCsv(input.calendarDatesCsv)) {
    if (r.exception_type !== '1') continue
    let set = servicesByDate.get(r.date)
    if (!set) servicesByDate.set(r.date, (set = new Set()))
    set.add(r.service_id)
  }
  const serviceDate = pickServiceDate(servicesByDate, today)
  const active = servicesByDate.get(serviceDate) ?? new Set<string>()

  const trips = new Map<string, { routeId: string; activeOnDate: boolean }>()
  const routeTrips = new Map<string, number>()
  const shapeUse = new Map<string, Map<string, number>>() // routeId|direction -> shapeId -> trips (all dates)
  for (const t of readCsv(input.tripsCsv)) {
    const on = active.has(t.service_id)
    trips.set(t.trip_id, { routeId: t.route_id, activeOnDate: on })
    if (on) routeTrips.set(t.route_id, (routeTrips.get(t.route_id) ?? 0) + 1)
    // Shapes are chosen across the whole feed, so routes that don't run on serviceDate still get one.
    if (t.shape_id) {
      const key = `${t.route_id}|${t.direction_id || '0'}`
      let m = shapeUse.get(key)
      if (!m) shapeUse.set(key, (m = new Map()))
      m.set(t.shape_id, (m.get(t.shape_id) ?? 0) + 1)
    }
  }

  const stopRoutes = new Map<string, Set<string>>()
  const stopTrips = new Map<string, number>()

  return {
    serviceDate,
    addStopTime(tripId: string, stopId: string) {
      const trip = trips.get(tripId)
      if (!trip) return
      let set = stopRoutes.get(stopId)
      if (!set) stopRoutes.set(stopId, (set = new Set()))
      set.add(trip.routeId)
      if (trip.activeOnDate) stopTrips.set(stopId, (stopTrips.get(stopId) ?? 0) + 1)
    },
    finish(generatedAt = new Date().toISOString()): TransitSummary {
      // Shapes: the most used one per route and direction.
      const wanted = new Map<string, string>() // shapeId -> routeId
      for (const [key, m] of shapeUse) {
        const best = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
        if (best) wanted.set(best[0], key.split('|')[0])
      }
      const shapePts = new Map<string, { seq: number; p: [number, number] }[]>()
      if (input.shapesCsv) {
        for (const r of readCsv(input.shapesCsv)) {
          if (!wanted.has(r.shape_id)) continue
          let arr = shapePts.get(r.shape_id)
          if (!arr) shapePts.set(r.shape_id, (arr = []))
          arr.push({ seq: Number(r.shape_pt_sequence), p: [Number(r.shape_pt_lon), Number(r.shape_pt_lat)] })
        }
      }
      const routeShapes = new Map<string, [number, number][][]>()
      for (const [shapeId, routeId] of [...wanted.entries()].sort()) {
        const pts = shapePts.get(shapeId)
        if (!pts || pts.length < 2) continue
        pts.sort((a, b) => a.seq - b.seq)
        const line = simplify(
          pts.map((x) => x.p),
          SHAPE_TOLERANCE_DEG,
        ).map(([x, y]) => [round5(x), round5(y)] as [number, number])
        if (!routeShapes.has(routeId)) routeShapes.set(routeId, [])
        routeShapes.get(routeId)!.push(line)
      }

      const routes: SummaryRoute[] = readCsv(input.routesCsv).map((r) => ({
        id: r.route_id,
        shortName: r.route_short_name,
        longName: r.route_long_name,
        color: r.route_color ? `#${r.route_color}` : null,
        tripsOnDate: routeTrips.get(r.route_id) ?? 0,
        shapes: routeShapes.get(r.route_id) ?? [],
      }))

      const stops: SummaryStop[] = []
      for (const s of readCsv(input.stopsCsv)) {
        if (s.location_type && s.location_type !== '0') continue
        const lng = Number(s.stop_lon)
        const lat = Number(s.stop_lat)
        if (!Number.isFinite(lng) || !Number.isFinite(lat) || (lng === 0 && lat === 0)) continue
        const w = Number(s.wheelchair_boarding)
        stops.push({
          id: s.stop_id,
          code: s.stop_code || null,
          name: s.stop_name,
          lng: round5(lng),
          lat: round5(lat),
          wheelchair: w === 1 || w === 2 ? w : 0,
          routeIds: [...(stopRoutes.get(s.stop_id) ?? [])].sort(),
          tripsOnDate: stopTrips.get(s.stop_id) ?? 0,
        })
      }

      const dates = [...servicesByDate.keys()].sort()
      return {
        version: 1,
        generatedAt,
        serviceDate,
        feedDates: { first: dates[0] ?? '', last: dates[dates.length - 1] ?? '', count: dates.length },
        routes,
        stops,
      }
    },
  }
}
