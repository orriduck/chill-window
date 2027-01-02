import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import {
  GREENLAND_HIGH_ARCTIC_CLIMATE,
  GREENLAND_HOUSE_PALETTE,
  MANIITSOQ_STATION_KIT
} from '../../world/greenland/kangerlussuaqManiitsoq'

const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/maniitsoq.json', 'utf8'))
const terrain = JSON.parse(readFileSync('docs/landscape/stations/provisional/maniitsoq.terrain.json', 'utf8'))
const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/maniitsoq.json', 'utf8'))

describe('Maniitsoq elevated station kit, climate and house palette', () => {
  it('reuses the unmodified greenland_station_kit.glb read-only', () => {
    const bytes = readFileSync('public' + MANIITSOQ_STATION_KIT.modelUrl.split('?')[0])
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(hash).toBe('03528f00')
    expect(MANIITSOQ_STATION_KIT.enamelMaterialName).toBe('CoastalEnamel')
    expect(MANIITSOQ_STATION_KIT.stationOffsetAlongM).toBe(-94)
    expect(MANIITSOQ_STATION_KIT.groundOffsetBelowRailM).toBe(10.0)
  })

  it('enforces high-Arctic tundra/scree climate with zero broadleaf trees or lush lawns', () => {
    expect(GREENLAND_HIGH_ARCTIC_CLIMATE.treeDensityScale).toBe(0)
    expect(GREENLAND_HIGH_ARCTIC_CLIMATE.broadleafTreesAllowed).toBe(false)
    expect(GREENLAND_HIGH_ARCTIC_CLIMATE.lushLawnAllowed).toBe(false)
    expect(kit.trees).toEqual([])
    expect(kit.green).toEqual([])
    expect(osm.summary.treeCount).toBe(0)
    expect(osm.summary.greenPolygonCount).toBe(0)
  })

  it('colors Greenland houses across all five Nordic clapboard hues', () => {
    expect(GREENLAND_HOUSE_PALETTE).toHaveLength(5)
    expect(kit.a.length).toBeGreaterThan(40)
    const paletteSet = new Set(GREENLAND_HOUSE_PALETTE.map((h) => parseInt(h.slice(1), 16)))
    const usedColors = new Set<number>()
    for (const row of kit.a) {
      // kit.mjs Ring A tuple: [heightDm, roof, colour, material, kind, x0, y0, ...]
      expect(row.length).toBeGreaterThanOrEqual(11)
      expect((row.length - 5) % 2).toBe(0)
      expect(paletteSet.has(row[2])).toBe(true)
      usedColors.add(row[2])
    }
    expect(usedColors.size).toBe(5)
  })

  it('decodes the Maniitsoq Terrarium DEM grid with zero voids', () => {
    expect(terrain.n).toBe(121)
    expect(terrain.cellM).toBe(150)
    expect(terrain.voidsFixed).toBe(0)
    const decoded = decodeStationKitTerrain(terrain)
    expect(decoded.n).toBe(121)
    expect(decoded.cellM).toBe(150)
    expect(decoded.h.length).toBe(121 * 121)
    expect(decoded.h[60 * 121 + 60]).toBe(0)
  })
})
