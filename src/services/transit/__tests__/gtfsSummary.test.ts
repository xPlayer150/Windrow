import { describe, expect, it } from 'vitest'
import { createGtfsSummarizer, pickServiceDate, readCsv, simplify, splitCsvLine } from '../gtfsSummary'

// A two-route feed in the same shape as MiWay's (no calendar.txt, only calendar_dates.txt,
// coordinates with leading spaces, quoted names).
const routes = `route_id,agency_id,route_short_name,route_long_name,route_type,route_color
1,"mississauga-on-ca",1,"Dundas",3,D33517
2,"mississauga-on-ca",2,"Hurontario",3,
`
const calendarDates = `service_id,date,exception_type
WK,20261207,1
WK,20261208,1
SAT,20261205,1
`
const trips = `route_id,service_id,trip_id,trip_headsign,direction_id,shape_id
1,WK,t1,"1 E",0,s1
1,WK,t2,"1 E",0,s1
1,WK,t3,"1 W",1,s2
2,SAT,t4,"2 N",0,s3
`
const stops = `stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,wheelchair_boarding
0001,0001,"Dundas St at A",  43.6000, -79.6000,0,1
0002,0002,"Dundas St at B",  43.6000, -79.5990,0,2
0003,0003,"Hurontario at C",  43.6100, -79.6100,0,
P1,,"Parent station",43.6,-79.6,1,
`
const shapes = `shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence
s1,43.6000,-79.6000,1
s1,43.60001,-79.5995,2
s1,43.6000,-79.5990,3
s2,43.6000,-79.5990,1
s2,43.6000,-79.6000,2
s3,43.6100,-79.6100,1
s3,43.6200,-79.6100,2
`
const stopTimes = [
  ['t1', '0001'],
  ['t1', '0002'],
  ['t2', '0001'],
  ['t2', '0002'],
  ['t3', '0002'],
  ['t3', '0001'],
  ['t4', '0003'],
  ['ghost-trip', '0003'],
]

function build(today = '20261205') {
  const s = createGtfsSummarizer({ routesCsv: routes, tripsCsv: trips, stopsCsv: stops, calendarDatesCsv: calendarDates, shapesCsv: shapes, today })
  for (const [t, st] of stopTimes) s.addStopTime(t, st)
  return s.finish('2026-12-05T00:00:00Z')
}

describe('GTFS summary', () => {
  it('splits quoted CSV fields and trims headers and values', () => {
    expect(splitCsvLine('a,"b, c","d ""e"""')).toEqual(['a', 'b, c', 'd "e"'])
    expect(readCsv('﻿x, y\n 1 , 2 \n')[0]).toEqual({ x: '1', y: '2' })
  })

  it('counts trips for the first weekday on or after today that the feed covers', () => {
    const sum = build('20261205') // a Saturday: the next weekday in the feed is Monday 20261207
    expect(sum.serviceDate).toBe('20261207')
    expect(sum.feedDates).toEqual({ first: '20261205', last: '20261208', count: 3 })
    const r1 = sum.routes.find((r) => r.id === '1')!
    const r2 = sum.routes.find((r) => r.id === '2')!
    expect(r1.tripsOnDate).toBe(3)
    expect(r2.tripsOnDate).toBe(0) // route 2 only runs Saturdays
  })

  it('keeps the most used shape per route and direction, simplified', () => {
    const r1 = build().routes.find((r) => r.id === '1')!
    expect(r1.shapes).toHaveLength(2)
    // The 1 m kink in s1 is under the 8 m tolerance and is removed.
    expect(r1.shapes[0]).toEqual([
      [-79.6, 43.6],
      [-79.599, 43.6],
    ])
    expect(r1.color).toBe('#D33517')
  })

  it('records routes and departures per stop, skips stations and unknown trips', () => {
    const sum = build()
    expect(sum.stops.map((s) => s.id)).toEqual(['0001', '0002', '0003'])
    const a = sum.stops.find((s) => s.id === '0001')!
    expect(a).toMatchObject({ code: '0001', lng: -79.6, lat: 43.6, wheelchair: 1, routeIds: ['1'], tripsOnDate: 3 })
    const c = sum.stops.find((s) => s.id === '0003')!
    expect(c.routeIds).toEqual(['2'])
    expect(c.tripsOnDate).toBe(0)
    expect(c.wheelchair).toBe(0)
    // Route 2 doesn't run on the service date but still keeps its shape.
    expect(sum.routes.find((r) => r.id === '2')!.shapes).toHaveLength(1)
  })

  it('falls back to the busiest date when the feed has no future weekday', () => {
    const byDate = new Map([
      ['20260101', new Set(['a'])],
      ['20260102', new Set(['a', 'b'])],
    ])
    expect(pickServiceDate(byDate, '20270101')).toBe('20260102')
  })

  it('simplify keeps the end points and real corners', () => {
    const line: [number, number][] = [
      [0, 43],
      [0.001, 43],
      [0.001, 43.001],
    ]
    expect(simplify(line, 1e-5)).toEqual(line)
  })

  it('works without shapes.txt (routes then have no shapes)', () => {
    const s = createGtfsSummarizer({ routesCsv: routes, tripsCsv: trips, stopsCsv: stops, calendarDatesCsv: calendarDates, shapesCsv: null, today: '20261205' })
    expect(s.finish().routes.every((r) => r.shapes.length === 0)).toBe(true)
  })
})
