import { describe, expect, it } from 'vitest'
import { inRings } from '../../utils/polygon'
import { DEFAULT_SERVICE_AREA_ID, displayName, getServiceArea, SERVICE_AREAS } from '../serviceAreas'

describe('service areas', () => {
  it('loads every Mississauga neighbourhood and the Downtown Core with a unique id and name', () => {
    expect(SERVICE_AREAS).toHaveLength(26)
    expect(new Set(SERVICE_AREAS.map((a) => a.id)).size).toBe(26)
    expect(new Set(SERVICE_AREAS.map((a) => a.name)).size).toBe(26)
  })

  it('puts each area centre inside its boundary', () => {
    for (const a of SERVICE_AREAS) expect(inRings([a.center[1], a.center[0]], a.rings), a.name).toBe(true)
  })

  it('cleans the Official Plan labels', () => {
    expect(displayName('Port Credit NHD (East)')).toBe('Port Credit East')
    expect(displayName('Downtown Core DC')).toBe('Downtown Core')
    expect(displayName('Clarkson - Lorne Park NHD')).toBe('Clarkson–Lorne Park')
  })

  it('offers only neighbourhoods and the Downtown Core', () => {
    expect(new Set(SERVICE_AREAS.map((a) => a.category))).toEqual(new Set(['downtown', 'neighbourhood']))
    expect(SERVICE_AREAS.filter((a) => a.category === 'downtown').map((a) => a.name)).toEqual(['Downtown Core'])
  })

  it('maps the old demo ids to their replacements', () => {
    expect(DEFAULT_SERVICE_AREA_ID).toBe('mississauga-downtown-core-dc')
    expect(getServiceArea('mississauga-city-centre').id).toBe('mississauga-downtown-core-dc')
    expect(getServiceArea('mississauga-port-credit').id).toBe('mississauga-port-credit-nhd-east')
    expect(getServiceArea('nope').id).toBe(DEFAULT_SERVICE_AREA_ID)
  })
})
