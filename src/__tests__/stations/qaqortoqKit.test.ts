import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import {
  GREENLAND_ARCTIC_CLIMATE,
  GREENLAND_CLAPBOARD_PALETTE,
  QAQORTOQ_STATION_KIT
} from '../../world/greenland/qaqortoqPrinsChristianSund'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/qaqortoq.json', 'utf8'))
const terrain = JSON.parse(readFileSync('docs/landscape/stations/provisional/qaqortoq.terrain.json', 'utf8'))

describe('Qaqortoq elevated station kit, climate and colorful house palette', () => {
  it('reuses the unmodified greenland_station_kit.glb read-only with cobalt tint', () => {
    const bytes = readFileSync('public' + QAQORTOQ_STATION_KIT.modelUrl.split('?')[0])
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(hash).toBe(QAQORTOQ_STATION_KIT.expectedSha256Prefix)
    expect(QAQORTOQ_STATION_KIT.enamelMaterialName).toBe('CoastalEnamel')
    expect(QAQORTOQ_STATION_KIT.enamelHex).toBe('#245EAA')
    expect(QAQORTOQ_STATION_KIT.stationOffsetAlongM).toBe(-94)
    expect(QAQORTOQ_STATION_KIT.groundOffsetBelowRailM).toBe(10.0)
  })

  it('enforces high-Arctic climate with zero broadleaf trees or lush lawns', () => {
    expect(GREENLAND_ARCTIC_CLIMATE.profile).toBe('greenland-arctic')
    expect(GREENLAND_ARCTIC_CLIMATE.treeDensity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.woodlandAffinity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.broadleafTreesAllowed).toBe(false)
    expect(GREENLAND_ARCTIC_CLIMATE.lushLawnAllowed).toBe(false)
    expect(osm.trees).toHaveLength(0)
    expect(osm.green).toHaveLength(0)
  })

  it('applies Nordic clapboard hues to all mapped Qaqortoq houses and decodes terrain cleanly', () => {
    expect(osm.buildings.length).toBeGreaterThanOrEqual(900)
    const allowed = new Set<string>(GREENLAND_CLAPBOARD_PALETTE)
    const used = new Set<string>()
    for (const b of osm.buildings) {
      expect(allowed.has(b.colour)).toBe(true)
      used.add(b.colour)
    }
    expect(used.size).toBe(GREENLAND_CLAPBOARD_PALETTE.length)

    const decoded = decodeStationKitTerrain(terrain)
    expect(decoded.n).toBe(121)
    expect(decoded.cellM).toBe(150)
    expect(decoded.h.length).toBe(121 * 121)
    // Center cell (60, 60) sits at pad height (-10.0 m below rail datum baseM)
    expect(decoded.h[60 * 121 + 60] / 10).toBeCloseTo(-10.0, 1)
  })
})
