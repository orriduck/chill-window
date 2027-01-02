import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LERWICK_ACCESS_ROAD } from '../../world/uk/ukFirstLanding'

const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/lerwick.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/lerwick.json', 'utf8'))

describe('Lerwick customs dry-land town access road', () => {
  it('links the east customs forecourt directly to Norgaet -> Ladies Drive -> A970', () => {
    expect(LERWICK_ACCESS_ROAD.forecourtSide).toBe('east')
    expect(LERWICK_ACCESS_ROAD.gradePct).toBeLessThan(4.0)
    expect(LERWICK_ACCESS_ROAD.minBuildingClearanceM).toBeGreaterThanOrEqual(12.0)

    const accessWay = streets.ways.find((w: { id: string }) => w.id === LERWICK_ACCESS_ROAD.id)
    expect(accessWay).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: LERWICK_ACCESS_ROAD.id,
      targetWay: LERWICK_ACCESS_ROAD.targetOsmWay,
      targetName: LERWICK_ACCESS_ROAD.targetStreetName,
      targetNode: LERWICK_ACCESS_ROAD.targetOsmNode
    })

    const norgaet = streets.ways.find((w: { id: string }) => w.id === LERWICK_ACCESS_ROAD.targetOsmWay)
    const ladiesDrive = streets.ways.find((w: { id: string }) => w.id === LERWICK_ACCESS_ROAD.connectorTertiaryWay)
    const a970 = streets.ways.find((w: { id: string }) => w.id === LERWICK_ACCESS_ROAD.connectorArterialWay)
    expect(norgaet?.name).toBe('Norgaet')
    expect(ladiesDrive?.name).toBe('Ladies Drive')
    expect(a970?.ref).toBe('A970')
  })

  it('stores valid road polyline tuples in the provisional Lerwick kit', () => {
    expect(kit.roads.length).toBeGreaterThan(200)
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
