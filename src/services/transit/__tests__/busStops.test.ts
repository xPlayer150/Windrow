import { describe, expect, it } from 'vitest'
import { parseAssetFeature, yesNo } from '../busStopAssets'
import { fromSummary, parseStopsTxt } from '../gtfs'
import { mergeStops } from '../mergeStops'

// Records shaped like the real MiWay_Asset_Information layer 0.
const feature = (props: Record<string, unknown>, coords = [-79.6636, 43.5352]) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: coords },
  properties: { OBJECTID: 1, In_Service: null, Owner: 'MiWay', ...props },
})

describe('MiWay Asset Bus Stops', () => {
  it('reads the yes/no encodings the layer uses', () => {
    expect([yesNo('Yes'), yesNo('1'), yesNo('No'), yesNo('0'), yesNo('N/A'), yesNo(null), yesNo('')]).toEqual([true, true, false, false, null, null, null])
  })

  it('maps the real fields', () => {
    const s = parseAssetFeature(
      feature({ Stop: '0001', Description_Location: 'ERIN MILLS PKY north of LINCOLN GREEN WAY', Routes: '13, 35', Accessible: 'Yes', Shelter: 'Yes', ShelterType: 'Standard', ServiceStatus: 'In Service' }),
    )
    expect(s).toEqual({
      stopNumber: '0001',
      name: 'ERIN MILLS PKY north of LINCOLN GREEN WAY',
      position: [-79.6636, 43.5352],
      routeIds: ['13', '35'],
      accessible: true,
      hasShelter: true,
      shelterType: 'Standard',
      owner: 'MiWay',
      inService: true,
    })
  })

  it('leaves unknowns null and reads out-of-service stops', () => {
    const s = parseAssetFeature(feature({ Stop: '0002', Accessible: null, Shelter: null, ShelterType: 'N/A', Owner: 'N/A', ServiceStatus: 'Out of Service' }))!
    expect(s).toMatchObject({ accessible: null, hasShelter: null, shelterType: null, owner: null, inService: false, name: null, routeIds: [] })
  })

  it('skips records without a stop number or point geometry', () => {
    expect(parseAssetFeature(feature({ Stop: null }))).toBeNull()
    expect(parseAssetFeature({ geometry: null, properties: { Stop: '1' } })).toBeNull()
  })
})

describe('GTFS stops', () => {
  it('parses stops.txt with padded coordinates and skips stations', () => {
    const stops = parseStopsTxt(`stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,wheelchair_boarding
0001,0001,"Erin Mills Pky North Of Lincoln Green Way",  43.535249, -79.663644,0,1
P,,"Station",43.5,-79.6,1,
`)
    expect(stops).toHaveLength(1)
    expect(stops[0]).toMatchObject({ id: '0001', code: '0001', position: [-79.663644, 43.535249], accessible: true, accessibleSource: 'gtfs', tripsPerDay: null })
  })

  it('reads the transit summary', () => {
    const d = fromSummary({
      version: 1,
      generatedAt: '',
      serviceDate: '20261207',
      feedDates: { first: '', last: '', count: 0 },
      routes: [{ id: '1', shortName: '1', longName: 'Dundas', color: '#D33517', tripsOnDate: 200, shapes: [[[-79.6, 43.6], [-79.5, 43.6]]] }],
      stops: [{ id: '9', code: '0009', name: 'X', lng: -79.6, lat: 43.6, wheelchair: 2, routeIds: ['1'], tripsOnDate: 40 }],
    })
    expect(d.level).toBe('summary')
    expect(d.routes[0]).toMatchObject({ tripsPerDay: 200, shapes: [[[-79.6, 43.6], [-79.5, 43.6]]] })
    expect(d.stops[0]).toMatchObject({ accessible: false, tripsPerDay: 40, routeIds: ['1'] })
  })
})

describe('merging GTFS and asset stops', () => {
  const gtfs = parseStopsTxt(`stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,wheelchair_boarding
1001,0001,A,43.5,-79.6,0,2
1002,0002,B,43.5,-79.6,0,1
1003,0003,C,43.5,-79.6,0,0
`)
  const asset = (Stop: string, p: Record<string, unknown>) => parseAssetFeature(feature({ Stop, ...p }))!

  it('joins on the public stop number, ignoring leading zeros', () => {
    const m = mergeStops(gtfs, [asset('1', { Accessible: 'Yes', Shelter: 'No', ServiceStatus: 'In Service' })])
    expect(m.find((s) => s.id === '1001')).toMatchObject({ source: 'merged', accessible: true, accessibleSource: 'asset', hasShelter: false, inService: true })
  })

  it('keeps GTFS accessibility when the asset field is blank', () => {
    const m = mergeStops(gtfs, [asset('0002', { Accessible: null })])
    expect(m.find((s) => s.id === '1002')).toMatchObject({ accessible: true, accessibleSource: 'gtfs' })
  })

  it('keeps asset stops missing from GTFS and marks out-of-service ones', () => {
    const m = mergeStops(gtfs, [asset('0999', { Routes: '7', ServiceStatus: 'In Service' }), asset('0003', { ServiceStatus: 'Out of Service' })])
    expect(m.find((s) => s.id === 'asset-0999')).toMatchObject({ source: 'asset', routeIds: ['7'], tripsPerDay: null })
    expect(m.find((s) => s.id === '1003')!.inService).toBe(false)
    expect(m).toHaveLength(4)
  })

  it('keeps one stop when the asset layer repeats a stop number, preferring the in-service copy', () => {
    const m = mergeStops(gtfs, [
      asset('0388', { ServiceStatus: null, Accessible: 'No' }),
      asset('0388', { ServiceStatus: 'In Service', Accessible: 'Yes' }),
      asset('3438 ', { ServiceStatus: 'In Service' }),
      asset('3438', { ServiceStatus: null }),
    ])
    const ids = m.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(m.filter((s) => s.code === '0388')).toHaveLength(1)
    expect(m.find((s) => s.code === '0388')).toMatchObject({ inService: true, accessible: true })
    expect(m.filter((s) => s.code === '3438')).toHaveLength(1)
  })
})
