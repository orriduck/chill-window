import { describe, expect, it } from 'vitest'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import { REGION_IDS } from '../../world/regions/RegionSpec'
import { COUNTRY_PLATES, REGION_TERRAIN } from '../../ui/PlacePanel'

describe('place panel data', () => {
  it('has a country plate for every station country', () => {
    const missing = [...new Set(GLOBAL_STATIONS.map((s) => s.country))].filter((c) => !COUNTRY_PLATES[c])
    expect(missing).toEqual([])
    for (const plate of Object.values(COUNTRY_PLATES)) expect(plate.code).toMatch(/^[A-Z]{2}$/)
  })

  it('has a terrain glyph for every landscape region', () => {
    expect(REGION_IDS.filter((id) => !REGION_TERRAIN[id])).toEqual([])
  })
})
